import assert from 'node:assert/strict';
import test from 'node:test';
import { onRequestPost as voice } from '../functions/api/voice.js';
import { onRequestGet as elevenLabsVoices } from '../functions/api/elevenlabs-voices.js';
import { PHILOSOPHY_VOICE_PROFILE, PHILOSOPHY_VOICE_STYLE } from '../lib/philosophy-mode.js';
import { spokenNarration } from '../lib/narration-text.js';

const audioBytes = Uint8Array.from([82, 73, 70, 70, 1, 2, 3, 4]);
const text = 'You keep waiting for the perfect moment. Begin with one small action today.';
const expectedText = spokenNarration(text);
const request = (body = {}) => new Request('https://forumforge.test/api/voice', {
  method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ text, ...body }),
});
const geminiAudio = () => Response.json({ steps: [{ content: [{ type: 'audio', mime_type: 'audio/wav', data: Buffer.from(audioBytes).toString('base64') }] }] });
const streamAudio = () => new ReadableStream({ start(controller) { controller.enqueue(audioBytes); controller.close(); } });

async function withFetch(implementation, run) {
  const original = globalThis.fetch;
  globalThis.fetch = implementation;
  try { return await run(); } finally { globalThis.fetch = original; }
}

const noFetch = () => { throw new Error('Unexpected network call: all providers must be mocked'); };

function assertPhilosophyHeaders(response, provider, speaker) {
  assert.equal(response.headers.get('x-voice-profile'), PHILOSOPHY_VOICE_PROFILE);
  assert.equal(response.headers.get('x-voice-provider'), provider);
  assert.equal(response.headers.get('x-voice-speaker'), speaker);
  assert.equal(response.headers.get('x-voice-gender'), 'masculine');
  assert.equal(response.headers.get('x-voice-language'), 'en-US');
  assert.equal(response.headers.get('cache-control'), 'no-store');
}

test('explicit philosophy profile selects Gemini Puck with an upbeat, moderate masculine style and verbatim transcript', async () => {
  const response = await withFetch(async (url, options) => {
    assert.match(String(url), /\/v1beta\/interactions\?key=mock-key$/);
    const payload = JSON.parse(options.body);
    assert.equal(payload.generation_config.speech_config[0].voice, 'Puck');
    assert.equal(payload.input[0].content[0].text, expectedText);
    const style = payload.input[0].content[0].annotations[0].style;
    assert.equal(style, PHILOSOPHY_VOICE_STYLE);
    assert.match(style, /warm, clear, energetic masculine mid-range voice/);
    assert.match(style, /not a deep baritone/);
    assert.match(style, /avoid bass-heavy resonance/);
    assert.match(style, /lightly upbeat and natural/);
    assert.match(style, /varied sentence rhythm/);
    assert.match(style, /never imitate or clone/);
    assert.match(style, /transcript verbatim/);
    return geminiAudio();
  }, () => voice({ request: request({ voiceProfile: PHILOSOPHY_VOICE_PROFILE, provider: 'gemini' }), env: { GEMINI_API_KEY: 'mock-key' } }));
  assert.equal(response.status, 200);
  assertPhilosophyHeaders(response, 'gemini', 'Puck');
  assert.deepEqual(new Uint8Array(await response.arrayBuffer()), audioBytes);
});

test('general and every nonempty editorial theme infer the deep profile even without voiceProfile or with default', async () => {
  const cases = [
    { contentMode: 'general' },
    { contentMode: 'general', voiceProfile: 'default' },
    { contentMode: 'general', voiceProfile: 'standard' },
    { contentMode: 'series', editorialTheme: 'discipline' },
    { editorialTheme: 'purpose' },
  ];
  for (const body of cases) {
    const response = await withFetch(async (_url, options) => {
      assert.equal(JSON.parse(options.body).input[0].content[0].annotations[0].style, PHILOSOPHY_VOICE_STYLE);
      return geminiAudio();
    }, () => voice({ request: request(body), env: { GEMINI_API_KEY: 'mock-key' } }));
    assert.equal(response.status, 200);
    assertPhilosophyHeaders(response, 'gemini', 'Puck');
  }
});

test('Cloudflare Aura-2 uses the documented English masculine conversational speaker Orion', async () => {
  let calls = 0;
  const response = await withFetch(noFetch, () => voice({
    request: request({ voiceProfile: PHILOSOPHY_VOICE_PROFILE, provider: 'cloudflare-aura-2' }),
    env: { AI: { async run(model, input) {
      calls++;
      assert.equal(model, '@cf/deepgram/aura-2-en');
      assert.deepEqual(input, { text: expectedText, speaker: 'orion', encoding: 'mp3' });
      return streamAudio();
    } } },
  }));
  assert.equal(calls, 1);
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('content-type'), 'audio/mpeg');
  assertPhilosophyHeaders(response, 'cloudflare-aura-2', 'orion');
});

test('auto deep voice can fall back from Gemini to compatible Cloudflare only and exposes the actual provider', async () => {
  let fetches = 0;
  let auraCalls = 0;
  const response = await withFetch(async (url) => {
    fetches++;
    assert.ok(!String(url).includes('translate.google.com'));
    return Response.json({ error: { message: 'Quota exceeded.' } }, { status: 429 });
  }, () => voice({
    request: request({ voiceProfile: PHILOSOPHY_VOICE_PROFILE, provider: 'auto' }),
    env: { GEMINI_API_KEY: 'mock-key', AI: { async run(_model, input) {
      auraCalls++;
      assert.equal(input.speaker, 'orion');
      return streamAudio();
    } } },
  }));
  assert.equal(response.status, 200);
  assert.equal(fetches, 1);
  assert.equal(auraCalls, 1);
  assertPhilosophyHeaders(response, 'cloudflare-aura-2', 'orion');
});

test('auto deep voice uses compatible Cloudflare directly when Gemini is not configured', async () => {
  const response = await withFetch(noFetch, () => voice({
    request: request({ contentMode: 'general' }),
    env: { AI: { async run(_model, input) {
      assert.equal(input.speaker, 'orion');
      return streamAudio();
    } } },
  }));
  assert.equal(response.status, 200);
  assertPhilosophyHeaders(response, 'cloudflare-aura-2', 'orion');
});

test('an explicit Gemini deep voice failure never switches to Cloudflare or Google', async () => {
  let auraCalls = 0;
  let fetches = 0;
  const response = await withFetch(async (url) => {
    fetches++;
    assert.ok(!String(url).includes('translate.google.com'));
    return Response.json({ error: { message: 'Quota exceeded.' } }, { status: 429 });
  }, () => voice({
    request: request({ voiceProfile: PHILOSOPHY_VOICE_PROFILE, provider: 'gemini' }),
    env: { GEMINI_API_KEY: 'mock-key', AI: { async run() { auraCalls++; return streamAudio(); } } },
  }));
  assert.equal(response.status, 429);
  assert.equal(response.headers.get('x-voice-profile'), PHILOSOPHY_VOICE_PROFILE);
  assert.equal(auraCalls, 0);
  assert.equal(fetches, 1);
});

test('an explicit Cloudflare deep voice failure never switches to Gemini or Google', async () => {
  const response = await withFetch(noFetch, () => voice({
    request: request({ voiceProfile: PHILOSOPHY_VOICE_PROFILE, provider: 'cloudflare-aura-2' }),
    env: { GEMINI_API_KEY: 'mock-key', AI: { async run() { throw new Error('Aura unavailable'); } } },
  }));
  assert.equal(response.status, 502);
  assert.match((await response.json()).detail, /Aura unavailable/);
});

test('explicit Google TTS is available for philosophy without claiming a deep or masculine timbre', async () => {
  const response = await withFetch(async (url) => {
    assert.match(String(url), /translate\.google\.com\/translate_tts/);
    return new Response(audioBytes, { headers: { 'content-type': 'audio/mpeg' } });
  }, () => voice({
    request: request({ voiceProfile: PHILOSOPHY_VOICE_PROFILE, provider: 'google-translate-free' }),
    env: {},
  }));
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('x-voice-provider'), 'google-translate-free');
  assert.equal(response.headers.get('x-voice-profile'), PHILOSOPHY_VOICE_PROFILE);
  assert.equal(response.headers.get('x-voice-gender'), null);
  assert.equal(response.headers.get('x-voice-speaker'), 'default');
  assert.deepEqual(new Uint8Array(await response.arrayBuffer()), audioBytes);
});

test('auto deep profile fails closed with 503 when no compatible provider is configured', async () => {
  const response = await withFetch(noFetch, () => voice({ request: request({ voiceProfile: PHILOSOPHY_VOICE_PROFILE }), env: {} }));
  assert.equal(response.status, 503);
  const payload = await response.json();
  assert.equal(payload.code, 'DEEP_VOICE_NOT_CONFIGURED');
  assert.match(payload.error, /GEMINI_API_KEY/);
  assert.match(payload.error, /binding Cloudflare/);
  assert.equal(response.headers.get('x-voice-profile'), PHILOSOPHY_VOICE_PROFILE);
});

test('auto deep profile never requests Google after both compatible providers fail', async () => {
  let fetches = 0;
  const response = await withFetch(async (url) => {
    fetches++;
    assert.ok(!String(url).includes('translate.google.com'));
    return Response.json({ error: { message: 'Gemini unavailable.' } }, { status: 503 });
  }, () => voice({
    request: request({ contentMode: 'series', editorialTheme: 'courage' }),
    env: { GEMINI_API_KEY: 'mock-key', AI: { async run() { throw new Error('Aura unavailable.'); } } },
  }));
  assert.equal(response.status, 502);
  const payload = await response.json();
  assert.equal(payload.code, 'DEEP_VOICE_UNAVAILABLE');
  assert.match(payload.error, /aucun repli Google générique/);
  assert.match(payload.detail, /Gemini TTS 503/);
  assert.match(payload.detail, /Aura unavailable/);
  assert.equal(fetches, 1);
});

test('auto deep profile without Cloudflare fails rather than falling back to a generic Google voice', async () => {
  let fetches = 0;
  const response = await withFetch(async (url) => {
    fetches++;
    assert.ok(!String(url).includes('translate.google.com'));
    return Response.json({ error: { message: 'No audio available.' } }, { status: 403 });
  }, () => voice({ request: request({ contentMode: 'general' }), env: { GEMINI_API_KEY: 'mock-key' } }));
  assert.equal(response.status, 502);
  assert.equal((await response.json()).code, 'DEEP_VOICE_UNAVAILABLE');
  assert.equal(fetches, 1);
});

test('deep voice missing-audio responses and timeouts cannot silently relax the profile', async () => {
  for (const kind of ['missing-audio', 'timeout']) {
    const response = await withFetch(async (url) => {
      assert.ok(!String(url).includes('translate.google.com'));
      if (kind === 'missing-audio') return Response.json({ steps: [] });
      const error = new Error('Gemini timed out.');
      error.name = 'TimeoutError';
      throw error;
    }, () => voice({ request: request({ voiceProfile: PHILOSOPHY_VOICE_PROFILE }), env: { GEMINI_API_KEY: 'mock-key' } }));
    assert.equal(response.status, 502);
    assert.equal((await response.json()).code, 'DEEP_VOICE_UNAVAILABLE');
  }
});

test('deep provider failures redact API credentials even if a response or thrown URL includes them', async () => {
  const key = 'private/key+value';
  const response = await withFetch(async (url) => { throw new Error(`Rejected ${key}: ${url}`); }, () => voice({
    request: request({ voiceProfile: PHILOSOPHY_VOICE_PROFILE }), env: { GEMINI_API_KEY: key },
  }));
  const body = JSON.stringify(await response.json());
  assert.doesNotMatch(body, /private\/key\+value|private%2Fkey%2Bvalue/);
  assert.match(body, /clé masquée/);
});

test('invalid profile/provider and empty or too-long scripts return errors without generating audio', async () => {
  for (const [body, status] of [
    [{ voiceProfile: 'philosopy-deep' }, 400],
    [{ provider: 'unknown', voiceProfile: PHILOSOPHY_VOICE_PROFILE }, 400],
    [{ text: '', voiceProfile: PHILOSOPHY_VOICE_PROFILE }, 400],
    [{ text: 'x'.repeat(12001), voiceProfile: PHILOSOPHY_VOICE_PROFILE }, 413],
  ]) {
    const response = await withFetch(noFetch, () => voice({ request: request(body), env: {} }));
    assert.equal(response.status, status);
  }
});

test('an ordinary unthemed series keeps generic Google available and labels the profile default', async () => {
  const response = await withFetch(async (url) => {
    assert.match(String(url), /translate\.google\.com/);
    return new Response(audioBytes, { headers: { 'content-type': 'audio/mpeg' } });
  }, () => voice({ request: request({ contentMode: 'series', editorialTheme: '', voiceProfile: 'standard', provider: 'google-translate-free' }), env: {} }));
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('x-voice-provider'), 'google-translate-free');
  assert.equal(response.headers.get('x-voice-profile'), 'default');
  assert.equal(response.headers.get('x-voice-gender'), null);
});

test('ordinary series uses Aura-2 Orion rather than imposing the philosophical voice', async () => {
  const response = await withFetch(noFetch, () => voice({
    request: request({ contentMode: 'series' }),
    env: { AI: { async run(_model, input) { assert.equal(input.speaker, 'orion'); return streamAudio(); } } },
  }));
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('x-voice-profile'), 'default');
  assert.equal(response.headers.get('x-voice-speaker'), 'orion');
});

test('Groq Orpheus sends the selected voice, warm direction, English model and WAV audio', async () => {
  const response = await withFetch(async (url, options) => {
    assert.equal(String(url), 'https://api.groq.com/openai/v1/audio/speech');
    assert.equal(options.method, 'POST');
    assert.equal(options.headers.Authorization, 'Bearer groq-key');
    const payload = JSON.parse(options.body);
    assert.deepEqual(payload, { model: 'canopylabs/orpheus-v1-english', voice: 'troy', input: `[warm confidently] ${expectedText}`, response_format: 'wav' });
    return new Response(audioBytes, { headers: { 'content-type': 'audio/wav' } });
  }, () => voice({ request: request({ contentMode: 'series', editorialTheme: '', voiceProfile: 'standard', provider: 'groq-orpheus-troy' }), env: { GROQ_API_KEY: 'groq-key' } }));
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('content-type'), 'audio/wav');
  assert.equal(response.headers.get('x-voice-provider'), 'groq-orpheus-troy');
  assert.equal(response.headers.get('x-voice-speaker'), 'troy');
  assert.deepEqual(new Uint8Array(await response.arrayBuffer()), audioBytes);
});

test('Groq Orpheus uses a male voice and a supported vocal direction in philosophy mode', async () => {
  const response = await withFetch(async (_url, options) => {
    const payload = JSON.parse(options.body);
    assert.equal(payload.voice, 'troy');
    assert.equal(payload.input, `[warm confidently] ${expectedText}`);
    return new Response(audioBytes, { headers: { 'content-type': 'audio/wav' } });
  }, () => voice({ request: request({ editorialTheme: 'discipline', provider: 'groq-orpheus-troy' }), env: { GROQ_API_KEY: 'groq-key' } }));
  assert.equal(response.status, 200);
  assertPhilosophyHeaders(response, 'groq-orpheus-troy', 'troy');
});

test('Groq Orpheus terms-acceptance errors explain the required administrator action in French', async () => {
  const response = await withFetch(async () => Response.json({
    error: { message: 'The model canopylabs/orpheus-v1-english requires terms acceptance. Please have the org admin accept the terms.' },
  }, { status: 400 }), () => voice({
    request: request({ contentMode: 'series', provider: 'groq-orpheus-troy' }),
    env: { GROQ_API_KEY: 'groq-key' },
  }));
  assert.equal(response.status, 400);
  const payload = await response.json();
  assert.match(payload.detail, /administrateur de l’organisation doit d’abord accepter les conditions/);
  assert.match(payload.detail, /console\.groq\.com\/playground\?model=/);
});

test('Groq accepts only Troy and missing configuration for that voice returns 503', async () => {
  for (const provider of ['groq-orpheus-autumn', 'groq-orpheus-diana', 'groq-orpheus-hannah', 'groq-orpheus-austin', 'groq-orpheus-daniel']) {
    const removedVoice = await withFetch(noFetch, () => voice({ request: request({ contentMode: 'series', provider }), env: { GROQ_API_KEY: 'groq-key' } }));
    assert.equal(removedVoice.status, 400);
    assert.match((await removedVoice.json()).error, /Fournisseur vocal invalide/);
  }

  const missingKey = await withFetch(noFetch, () => voice({ request: request({ contentMode: 'series', provider: 'groq-orpheus-troy' }), env: {} }));
  assert.equal(missingKey.status, 503);
  assert.match((await missingKey.json()).error, /GROQ_API_KEY/);
});

test('Groq rejects inputs longer than 200 characters before making a request', async () => {
  const response = await withFetch(noFetch, () => voice({ request: request({ text: 'x'.repeat(201), contentMode: 'series', provider: 'groq-orpheus-troy' }), env: { GROQ_API_KEY: 'groq-key' } }));
  assert.equal(response.status, 413);
  assert.match((await response.json()).error, /200 caractères/);
});

test('auto falls back to Groq Orpheus Troy after Gemini and Aura-2 fail in philosophy mode', async () => {
  let calls = 0;
  const response = await withFetch(async (url, options) => {
    calls++;
    if (String(url).includes('generativelanguage.googleapis.com')) return Response.json({ error: { message: 'Gemini unavailable.' } }, { status: 503 });
    assert.equal(String(url), 'https://api.groq.com/openai/v1/audio/speech');
    const payload = JSON.parse(options.body);
    assert.equal(payload.voice, 'troy');
    assert.equal(payload.input, `[warm confidently] ${expectedText}`);
    return new Response(audioBytes, { headers: { 'content-type': 'audio/wav' } });
  }, () => voice({ request: request({ editorialTheme: 'discipline', provider: 'auto' }), env: { GEMINI_API_KEY: 'gemini-key', GROQ_API_KEY: 'groq-key', AI: { async run() { throw new Error('Aura unavailable.'); } } } }));
  assert.equal(calls, 2);
  assert.equal(response.status, 200);
  assertPhilosophyHeaders(response, 'groq-orpheus-troy', 'troy');
});

test('auto tries the Orbit-like masculine ElevenLabs voice after Gemini, Voxtral, Aura-2 and Groq but before Google', async () => {
  const order = [];
  const response = await withFetch(async (url, options) => {
    const endpoint = new URL(url);
    if (endpoint.hostname === 'generativelanguage.googleapis.com') {
      order.push('gemini');
      return Response.json({ error: { message: 'Gemini unavailable.' } }, { status: 503 });
    }
    if (endpoint.hostname === 'api.mistral.ai') {
      order.push('mistral');
      return Response.json({ error: { message: 'Mistral unavailable.' } }, { status: 503 });
    }
    if (endpoint.hostname === 'api.groq.com') {
      order.push('groq');
      return Response.json({ error: { message: 'Groq unavailable.' } }, { status: 503 });
    }
    if (endpoint.hostname === 'api.elevenlabs.io' && endpoint.pathname === '/v2/voices') {
      order.push('elevenlabs-list');
      assert.equal(options.headers['xi-api-key'], 'eleven-key');
      return Response.json({ voices: [{ voice_id: 'charlie-voice', name: 'Charlie - Deep, Confident, Energetic', labels: { gender: 'male', accent: 'American' } }], has_more: false });
    }
    if (endpoint.hostname === 'api.elevenlabs.io' && endpoint.pathname === '/v1/text-to-speech/charlie-voice') {
      order.push('elevenlabs-tts');
      assert.equal(options.headers['xi-api-key'], 'eleven-key');
      return new Response(audioBytes, { headers: { 'content-type': 'audio/mpeg' } });
    }
    throw new Error(`Unexpected provider request: ${url}`);
  }, () => voice({
    request: request({ contentMode: 'series', provider: 'auto' }),
    env: {
      GEMINI_API_KEY: 'gemini-key', MISTRAL_API_KEY: 'mistral-key', GROQ_API_KEY: 'groq-key', ELEVENLABS_API_KEY: 'eleven-key',
      AI: { async run() { order.push('cloudflare'); throw new Error('Aura unavailable.'); } },
    },
  }));
  assert.deepEqual(order, ['gemini', 'mistral', 'cloudflare', 'groq', 'elevenlabs-list', 'elevenlabs-tts']);
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('x-voice-provider'), 'elevenlabs:charlie-voice');
  assert.equal(response.headers.get('x-voice-speaker'), 'charlie-voice');
  assert.equal(response.headers.get('content-type'), 'audio/mpeg');
});

test('Groq provider errors redact the configured API key', async () => {
  const key = 'groq-private/key+value';
  const response = await withFetch(async () => { throw new Error(`Rejected ${key}`); }, () => voice({ request: request({ contentMode: 'series', provider: 'groq-orpheus-troy' }), env: { GROQ_API_KEY: key } }));
  assert.equal(response.status, 502);
  const payload = JSON.stringify(await response.json());
  assert.doesNotMatch(payload, /groq-private\/key\+value|groq-private%2Fkey%2Bvalue/);
  assert.match(payload, /clé masquée/);
});

test('ElevenLabs uses the dynamically selected account voice, multilingual v2 and MP3', async () => {
  const response = await withFetch(async (url, options) => {
    assert.equal(String(url), 'https://api.elevenlabs.io/v1/text-to-speech/custom-voice_123?output_format=mp3_44100_128');
    assert.equal(options.headers['xi-api-key'], 'eleven-key');
    const payload = JSON.parse(options.body);
    assert.equal(payload.text, expectedText);
    assert.equal(payload.model_id, 'eleven_multilingual_v2');
    assert.deepEqual(payload.voice_settings, { stability: 0.55, similarity_boost: 0.75, style: 0.2, use_speaker_boost: true });
    return new Response(audioBytes, { headers: { 'content-type': 'audio/mpeg' } });
  }, () => voice({ request: request({ provider: 'elevenlabs', voiceId: 'custom-voice_123', voiceGender: 'female' }), env: { ELEVENLABS_API_KEY: 'eleven-key' } }));
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('x-voice-provider'), 'elevenlabs:custom-voice_123');
  assert.equal(response.headers.get('x-voice-speaker'), 'custom-voice_123');
  assert.equal(response.headers.get('content-type'), 'audio/mpeg');
  assert.deepEqual(new Uint8Array(await response.arrayBuffer()), audioBytes);
});

test('ElevenLabs masculine account voice supports philosophy mode and confirms the masculine profile', async () => {
  const response = await withFetch(async () => new Response(audioBytes, { headers: { 'content-type': 'audio/mpeg' } }), () => voice({
    request: request({ editorialTheme: 'discipline', provider: 'elevenlabs', voiceId: 'male-voice-id', voiceGender: 'male' }),
    env: { ELEVENLABS_API_KEY: 'eleven-key' },
  }));
  assert.equal(response.status, 200);
  assertPhilosophyHeaders(response, 'elevenlabs:male-voice-id', 'male-voice-id');
});

test('ElevenLabs requires its API key and a valid selected voice ID, rejects non-masculine philosophy voices, and redacts keys', async () => {
  const missingKey = await withFetch(noFetch, () => voice({ request: request({ provider: 'elevenlabs', voiceId: 'male-voice-id', voiceGender: 'male' }), env: {} }));
  assert.equal(missingKey.status, 503);
  assert.match((await missingKey.json()).error, /ELEVENLABS_API_KEY/);

  const missingVoice = await withFetch(noFetch, () => voice({ request: request({ provider: 'elevenlabs', voiceId: 'not valid!', voiceGender: 'male' }), env: { ELEVENLABS_API_KEY: 'eleven-key' } }));
  assert.equal(missingVoice.status, 400);

  const femininePhilosophy = await withFetch(noFetch, () => voice({ request: request({ editorialTheme: 'discipline', provider: 'elevenlabs', voiceId: 'female-voice-id', voiceGender: 'female' }), env: { ELEVENLABS_API_KEY: 'eleven-key' } }));
  assert.equal(femininePhilosophy.status, 400);

  const key = 'eleven-secret/key';
  const failed = await withFetch(async () => Response.json({ detail: { message: `Rejected ${key}` } }, { status: 401 }), () => voice({
    request: request({ provider: 'elevenlabs', voiceId: 'male-voice-id', voiceGender: 'male' }),
    env: { ELEVENLABS_API_KEY: key },
  }));
  assert.equal(failed.status, 401);
  const payload = JSON.stringify(await failed.json());
  assert.doesNotMatch(payload, /eleven-secret\/key/);
  assert.match(payload, /clé masquée/);
});

test('ElevenLabs account voices are paginated but only the Orbit-like masculine voice is returned', async () => {
  let calls = 0;
  const response = await withFetch(async (url, options) => {
    calls++;
    const endpoint = new URL(url);
    assert.equal(endpoint.searchParams.get('page_size'), '100');
    assert.equal(options.headers['xi-api-key'], 'eleven-key');
    if (calls === 1) {
      assert.equal(endpoint.searchParams.has('next_page_token'), false);
      return Response.json({ voices: [{ voice_id: 'voice_001', name: 'A Voice', labels: { gender: 'female', accent: 'American' }, category: 'premade', preview_url: 'https://example.test/preview.mp3' }], has_more: true, next_page_token: 'page-2' });
    }
    assert.equal(endpoint.searchParams.get('next_page_token'), 'page-2');
    return Response.json({ voices: [{ voice_id: 'voice_002', name: 'Charlie - Deep, Confident, Energetic', labels: { gender: 'male' }, category: 'premade' }, { voice_id: 'voice_003', name: 'Another Voice', labels: { gender: 'male' }, category: 'cloned' }], has_more: false });
  }, () => elevenLabsVoices({ env: { ELEVENLABS_API_KEY: 'eleven-key' } }));
  assert.equal(response.status, 200);
  assert.equal(calls, 2);
  assert.deepEqual(await response.json(), { voices: [
    { voice_id: 'voice_002', name: 'Charlie - Deep, Confident, Energetic', gender: 'male', category: 'premade', accent: '', preview_url: '', orbitMatch: true },
  ], truncated: false });
});

test('ElevenLabs account voice list fails closed when its API key is missing', async () => {
  const response = await withFetch(noFetch, () => elevenLabsVoices({ env: {} }));
  assert.equal(response.status, 503);
  assert.match((await response.json()).error, /ELEVENLABS_API_KEY/);
});


test('Mistral Voxtral uses the official speech endpoint, Rob, warm pacing tags and decodes returned WAV base64', async () => {
  const response = await withFetch(async (url, options) => {
    assert.equal(String(url), 'https://api.mistral.ai/v1/audio/speech');
    assert.equal(options.method, 'POST');
    assert.equal(options.headers.Authorization, 'Bearer mistral-key');
    assert.ok(options.signal);
    assert.deepEqual(JSON.parse(options.body), {
      model: 'voxtral-mini-tts-3-0',
      input: `[emotion=warm][pace=moderate] ${expectedText}`,
      voice_id: 'voice_485',
      response_format: 'wav',
    });
    return Response.json({ audio_data: Buffer.from(audioBytes).toString('base64') });
  }, () => voice({ request: request({ voiceProfile: PHILOSOPHY_VOICE_PROFILE, provider: 'mistral-voxtral' }), env: { MISTRAL_API_KEY: 'mistral-key' } }));
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('content-type'), 'audio/wav');
  assertPhilosophyHeaders(response, 'mistral-voxtral', 'voice_485');
  assert.deepEqual(new Uint8Array(await response.arrayBuffer()), audioBytes);
});

test('Mistral Voxtral reports an explicit missing-key configuration error without making a request', async () => {
  const response = await withFetch(noFetch, () => voice({ request: request({ provider: 'mistral-voxtral' }), env: {} }));
  assert.equal(response.status, 503);
  assert.match((await response.json()).error, /MISTRAL_API_KEY/);
});

test('Mistral provider failures redact the API key', async () => {
  const key = 'mistral-private/key+value';
  const response = await withFetch(async () => { throw new Error(`Rejected ${key}`); }, () => voice({
    request: request({ provider: 'mistral-voxtral' }),
    env: { MISTRAL_API_KEY: key },
  }));
  assert.equal(response.status, 502);
  const payload = JSON.stringify(await response.json());
  assert.doesNotMatch(payload, /mistral-private\/key\+value|mistral-private%2Fkey%2Bvalue/);
  assert.match(payload, /clé masquée/);
});

test('auto voice prefers configured Voxtral over Aura-2 when Gemini is not configured', async () => {
  let calls = 0;
  const response = await withFetch(async (url, options) => {
    calls++;
    assert.equal(String(url), 'https://api.mistral.ai/v1/audio/speech');
    assert.equal(JSON.parse(options.body).voice_id, 'voice_485');
    return Response.json({ audio_data: Buffer.from(audioBytes).toString('base64') });
  }, () => voice({ request: request({ contentMode: 'series', provider: 'auto' }), env: { MISTRAL_API_KEY: 'mistral-key', AI: { async run() { throw new Error('Aura should not be tried'); } } } }));
  assert.equal(calls, 1);
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('x-voice-provider'), 'mistral-voxtral');
});
