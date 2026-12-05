import assert from 'node:assert/strict';
import test from 'node:test';
import { onRequestPost as voice } from '../functions/api/voice.js';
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

function assertDeepHeaders(response, provider, speaker) {
  assert.equal(response.headers.get('x-voice-profile'), PHILOSOPHY_VOICE_PROFILE);
  assert.equal(response.headers.get('x-voice-provider'), provider);
  assert.equal(response.headers.get('x-voice-speaker'), speaker);
  assert.equal(response.headers.get('x-voice-gender'), 'masculine');
  assert.equal(response.headers.get('x-voice-language'), 'en-US');
  assert.equal(response.headers.get('cache-control'), 'no-store');
}

test('explicit philosophy-deep selects Gemini Charon with a low masculine, composed style and verbatim transcript', async () => {
  const response = await withFetch(async (url, options) => {
    assert.match(String(url), /\/v1beta\/interactions\?key=mock-key$/);
    const payload = JSON.parse(options.body);
    assert.equal(payload.generation_config.speech_config[0].voice, 'Charon');
    assert.equal(payload.input[0].content[0].text, expectedText);
    const style = payload.input[0].content[0].annotations[0].style;
    assert.equal(style, PHILOSOPHY_VOICE_STYLE);
    assert.match(style, /deep, low-pitched masculine baritone/);
    assert.match(style, /calm, grounded/);
    assert.match(style, /varied sentence rhythm/);
    assert.match(style, /never imitate or clone/);
    assert.match(style, /transcript verbatim/);
    return geminiAudio();
  }, () => voice({ request: request({ voiceProfile: PHILOSOPHY_VOICE_PROFILE, provider: 'gemini' }), env: { GEMINI_API_KEY: 'mock-key' } }));
  assert.equal(response.status, 200);
  assertDeepHeaders(response, 'gemini', 'Charon');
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
    assertDeepHeaders(response, 'gemini', 'Charon');
  }
});

test('Cloudflare deep profile uses the officially supported English masculine deep speaker zeus, not luna', async () => {
  let calls = 0;
  const response = await withFetch(noFetch, () => voice({
    request: request({ voiceProfile: PHILOSOPHY_VOICE_PROFILE, provider: 'cloudflare-aura-2' }),
    env: { AI: { async run(model, input) {
      calls++;
      assert.equal(model, '@cf/deepgram/aura-2-en');
      assert.deepEqual(input, { text: expectedText, speaker: 'zeus', encoding: 'mp3' });
      return streamAudio();
    } } },
  }));
  assert.equal(calls, 1);
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('content-type'), 'audio/mpeg');
  assertDeepHeaders(response, 'cloudflare-aura-2', 'zeus');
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
      assert.equal(input.speaker, 'zeus');
      return streamAudio();
    } } },
  }));
  assert.equal(response.status, 200);
  assert.equal(fetches, 1);
  assert.equal(auraCalls, 1);
  assertDeepHeaders(response, 'cloudflare-aura-2', 'zeus');
});

test('auto deep voice uses compatible Cloudflare directly when Gemini is not configured', async () => {
  const response = await withFetch(noFetch, () => voice({
    request: request({ contentMode: 'general' }),
    env: { AI: { async run(_model, input) {
      assert.equal(input.speaker, 'zeus');
      return streamAudio();
    } } },
  }));
  assert.equal(response.status, 200);
  assertDeepHeaders(response, 'cloudflare-aura-2', 'zeus');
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

test('explicit Google plus a requested or inferred deep profile returns an actionable error without rerouting', async () => {
  for (const context of [{ voiceProfile: PHILOSOPHY_VOICE_PROFILE }, { contentMode: 'general' }, { contentMode: 'series', editorialTheme: 'purpose' }]) {
    let auraCalls = 0;
    const response = await withFetch(noFetch, () => voice({
      request: request({ ...context, provider: 'google-translate-free' }),
      env: { GEMINI_API_KEY: 'mock-key', AI: { async run() { auraCalls++; return streamAudio(); } } },
    }));
    assert.equal(response.status, 400);
    assert.equal(response.headers.get('x-voice-profile'), PHILOSOPHY_VOICE_PROFILE);
    const payload = await response.json();
    assert.equal(payload.code, 'VOICE_PROFILE_UNSUPPORTED_PROVIDER');
    assert.equal(payload.voiceProfile, PHILOSOPHY_VOICE_PROFILE);
    assert.match(payload.error, /ne peut pas garantir une voix masculine grave/);
    assert.deepEqual(payload.compatibleProviders, ['gemini', 'cloudflare-aura-2']);
    assert.equal(auraCalls, 0);
  }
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

test('ordinary series still uses Aura luna rather than imposing the philosophical voice', async () => {
  const response = await withFetch(noFetch, () => voice({
    request: request({ contentMode: 'series' }),
    env: { AI: { async run(_model, input) { assert.equal(input.speaker, 'luna'); return streamAudio(); } } },
  }));
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('x-voice-profile'), 'default');
  assert.equal(response.headers.get('x-voice-speaker'), 'luna');
});
