import assert from 'node:assert/strict';
import test from 'node:test';
import { onRequestPost as analyze } from '../functions/api/analyze.js';
import { onRequestPost as voice } from '../functions/api/voice.js';

const request = (path, body) => new Request(`https://forumforge.test${path}`, {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify(body),
});

async function withFetch(fetchImpl, operation) {
  const original = globalThis.fetch;
  globalThis.fetch = fetchImpl;
  try { return await operation(); } finally { globalThis.fetch = original; }
}

test('analysis uses one current default text model without first fetching the full model catalog', async () => {
  let callCount = 0;
  const response = await withFetch(async (url, options) => {
    callCount += 1;
    assert.match(String(url), /models\/gemini-3\.5-flash-lite:generateContent/);
    assert.ok(options.signal);
    const payload = JSON.parse(options.body);
    assert.equal(payload.generationConfig.responseMimeType, 'application/json');
    return Response.json({ candidates: [{ content: { parts: [{ text: JSON.stringify({ anime: 'Naruto', angle: 'A debate', ideas: [], tensions: [], script: 'HOOK\nA test script' }) }] } }] });
  }, () => analyze({ request: request('/api/analyze', { anime: 'Naruto', sources: [{ title: 'Naruto debate', excerpt: 'A source excerpt' }] }), env: { GEMINI_API_KEY: 'test-key', GEMINI_MODEL: 'gemini-2.5-flash' } }));
  const body = await response.json();
  assert.equal(response.status, 200);
  assert.equal(body.model, 'gemini-3.5-flash-lite');
  assert.equal(body.analysis.anime, 'Naruto');
  assert.equal(body.analysis.script, 'A test script');
  assert.equal(callCount, 1);
});

test('analysis returns a bounded timeout message and does not invent a fallback script', async () => {
  const response = await withFetch(async () => {
    const error = new Error('deadline');
    error.name = 'TimeoutError';
    throw error;
  }, () => analyze({ request: request('/api/analyze', { anime: 'One Piece', sources: [{ title: 'One Piece story', excerpt: 'Source excerpt' }] }), env: { GEMINI_API_KEY: 'test-key' } }));
  const body = await response.json();
  assert.equal(response.status, 504);
  assert.equal(body.analysis.anime, 'One Piece');
  assert.equal(body.analysis.script, '');
  assert.match(body.error, /trop de temps/i);
});

test('voice uses Gemini Interactions and returns its WAV audio', async () => {
  const audioBytes = Uint8Array.from([82, 73, 70, 70, 0, 0, 0, 0]);
  const encoded = Buffer.from(audioBytes).toString('base64');
  const response = await withFetch(async (url, options) => {
    assert.match(String(url), /\/v1beta\/interactions\?key=test-key$/);
    assert.ok(options.signal);
    const payload = JSON.parse(options.body);
    assert.equal(payload.model, 'gemini-3.8-flash-tts');
    assert.equal(payload.response_format.type, 'audio');
    assert.equal(payload.generation_config.speech_config[0].voice, 'Charon');
    assert.equal(payload.input[0].content[0].text, 'Hello listeners.');
    return Response.json({ steps: [{ type: 'model_output', content: [{ type: 'audio', mime_type: 'audio/wav', data: encoded }] }] });
  }, () => voice({ request: request('/api/voice', { text: 'Hello listeners.' }), env: { GEMINI_API_KEY: 'test-key' } }));
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('content-type'), 'audio/wav');
  assert.deepEqual(new Uint8Array(await response.arrayBuffer()), audioBytes);
});

test('voice exposes provider status/detail but never echoes the API key', async () => {
  const response = await withFetch(async () => Response.json({ error: { message: 'Quota exceeded for this model.' } }, { status: 403 }), () => voice({ request: request('/api/voice', { text: 'Short narration.' }), env: { GEMINI_API_KEY: 'super-secret-test-key' } }));
  const body = await response.json();
  assert.equal(response.status, 502);
  assert.match(body.detail, /Gemini TTS 403/);
  assert.match(body.detail, /Quota exceeded/);
  assert.doesNotMatch(JSON.stringify(body), /super-secret-test-key/);
});

test('voice strips legacy headings even when a client submits them, but keeps a spoken transition', async () => {
  await withFetch(async (url, options) => {
    const payload = JSON.parse(options.body);
    assert.equal(payload.input[0].content[0].text, 'This story speaks to anime fans.\n\nIn conclusion, what would you choose?');
    return Response.json({ steps: [{ type: 'model_output', content: [{ type: 'audio', mime_type: 'audio/wav', data: Buffer.from('RIFFtest').toString('base64') }] }] });
  }, () => voice({ request: request('/api/voice', { text: '**HOOK**\nThis story speaks to anime fans.\n\n## CONCLUSION\nIn conclusion, what would you choose?' }), env: { GEMINI_API_KEY: 'test-key' } }));
});
