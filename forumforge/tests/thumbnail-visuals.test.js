import assert from 'node:assert/strict';
import test from 'node:test';
import { onRequestPost } from '../functions/api/thumbnail-visuals.js';

const previewUrl = `https://www.sakugabooru.com/data/preview/${'a'.repeat(32)}.jpg`;
const candidate = { id: '123', previewUrl };
const verdict = (values) => ({
  candidates: [{ content: { parts: [{ text: JSON.stringify({
    characterVisible: true,
    closeUpFace: false,
    distantInteraction: false,
    sceneryOnly: false,
    confidence: 0.99,
    ...values,
  }) }] } }],
});

function mockEnv(modelVerdict) {
  const calls = [];
  return {
    calls,
    env: {
      GEMINI_API_KEY: 'test-key',
      fetch: async (input, init = {}) => {
        const url = String(input);
        calls.push({ url, init });
        if (url.startsWith('https://www.sakugabooru.com/')) {
          return new Response(Uint8Array.from([0xff, 0xd8, 0xff]), { headers: { 'Content-Type': 'image/jpeg', 'Content-Length': '3' } });
        }
        return Response.json(modelVerdict);
      },
    },
  };
}

async function verify(candidates, env, diagnostics = false) {
  return onRequestPost({
    request: new Request('https://forumforge.test/api/thumbnail-visuals', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ candidates, diagnostics }),
    }),
    env,
  });
}

test('thumbnail vision validation accepts a clearly visible close-up face', async () => {
  const mocked = mockEnv(verdict({ closeUpFace: true }));
  const response = await verify([candidate], mocked.env);
  const body = await response.json();
  assert.equal(response.status, 200);
  assert.deepEqual(body.eligible, [{ id: '123', visualCue: 'Gros plan visage' }]);
  assert.equal(body.checked, 1);
  assert.equal(mocked.calls.length, 2);
});

test('thumbnail diagnostics count downloaded images and Gemini verdicts only when requested', async () => {
  const mocked = mockEnv(verdict({ closeUpFace: true }));
  const body = await (await verify([candidate], mocked.env, true)).json();
  assert.equal(body.diagnostics.imagesReady, 1);
  assert.equal(body.diagnostics.geminiResponses, 1);
  assert.equal(body.diagnostics.approved, 1);
  assert.equal(body.diagnostics.errors, 0);
  assert.deepEqual(body.diagnostics.geminiAttempts, [{ model: 'gemini-3.6-flash', status: 200 }]);
  assert.equal(body.diagnostics.modelResults[0].candidateCount, 1);
  assert.equal(body.diagnostics.modelResults[0].textLooksJson, true);
  assert.equal(body.diagnostics.modelResults[0].textLength > 0, true);
});

test('thumbnail vision falls back after transient Gemini 5xx responses and still requires a valid visual verdict', async () => {
  const calls = [];
  const env = {
    GEMINI_API_KEY: 'test-key',
    fetch: async (input) => {
      const url = String(input);
      calls.push(url);
      if (url.startsWith('https://www.sakugabooru.com/')) {
        return new Response(Uint8Array.from([0xff, 0xd8, 0xff]), { headers: { 'Content-Type': 'image/jpeg', 'Content-Length': '3' } });
      }
      if (url.includes('gemini-3.6-flash')) return Response.json({ error: 'rate limited' }, { status: 429 });
      if (url.includes('gemini-3.8-flash')) return Response.json({ error: 'temporarily unavailable' }, { status: 503 });
      return Response.json(verdict({ closeUpFace: true }));
    },
  };
  const body = await (await verify([candidate], env, true)).json();
  assert.deepEqual(body.eligible, [{ id: '123', visualCue: 'Gros plan visage' }]);
  assert.deepEqual(body.diagnostics.geminiAttempts.map(({ model, status }) => [model, status]), [
    ['gemini-3.6-flash', 429],
    ['gemini-3.8-flash', 503],
    ['gemini-3.5-flash-lite', 200],
  ]);
  assert.equal(body.diagnostics.approved, 1);
  assert.equal(calls.length, 4);
});

test('thumbnail vision validation accepts distant interaction only when visually declared', async () => {
  const mocked = mockEnv(verdict({ distantInteraction: true }));
  const response = await verify([candidate], mocked.env);
  const body = await response.json();
  assert.deepEqual(body.eligible, [{ id: '123', visualCue: 'Interaction en plan éloigné' }]);
});

test('thumbnail vision validation accepts a clear small-preview interaction above the confidence floor', async () => {
  const mocked = mockEnv(verdict({ distantInteraction: true, confidence: 0.85 }));
  const response = await verify([candidate], mocked.env);
  const body = await response.json();
  assert.deepEqual(body.eligible, [{ id: '123', visualCue: 'Interaction en plan éloigné' }]);
});

test('thumbnail vision validation rejects scenery and low-confidence guesses', async () => {
  const scenery = mockEnv(verdict({ characterVisible: false, sceneryOnly: true, closeUpFace: false, confidence: 0.99 }));
  const sceneryBody = await (await verify([candidate], scenery.env)).json();
  assert.deepEqual(sceneryBody.eligible, []);

  const uncertain = mockEnv(verdict({ closeUpFace: true, confidence: 0.7 }));
  const uncertainBody = await (await verify([candidate], uncertain.env)).json();
  assert.deepEqual(uncertainBody.eligible, []);
});

test('thumbnail vision validation refuses non-Sakugabooru preview URLs without fetching them', async () => {
  const mocked = mockEnv(verdict({ closeUpFace: true }));
  const response = await verify([{ ...candidate, previewUrl: 'https://attacker.example/image.jpg' }], mocked.env);
  const body = await response.json();
  assert.equal(response.status, 200);
  assert.deepEqual(body.eligible, []);
  assert.equal(body.checked, 0);
  assert.equal(mocked.calls.length, 0);
});

test('thumbnail visual route reports missing Gemini configuration', async () => {
  const response = await verify([candidate], {});
  assert.equal(response.status, 503);
});
