import test from 'node:test';
import assert from 'node:assert/strict';
import { generateKeyPairSync } from 'node:crypto';
import { onRequestPost as createJob } from '../functions/api/video-clips/index.js';
import { onRequestGet as getJob } from '../functions/api/video-clips/[id].js';
import { onRequestPost as callbackResult } from '../functions/api/video-clips/[id]/result.js';
import { onRequestGet as getMedia } from '../functions/api/video-clips/[id]/media.js';

const ID = 'clip-job-12345678';
const TOKEN = 'a'.repeat(64);
const CALLBACK = 'callback-secret';
function pem(bytes) { return `-----BEGIN PRIVATE KEY-----\n${bytes.toString('base64').match(/.{1,64}/g).join('\n')}\n-----END PRIVATE KEY-----`; }
function bucket() {
  const objects = new Map();
  return { objects,
    async put(key, value, options = {}) { objects.set(key, { bytes: new Uint8Array(await new Response(value).arrayBuffer()), options, uploaded: new Date() }); },
    async get(key) { const item = objects.get(key); return item ? { body: item.bytes, json: async () => JSON.parse(new TextDecoder().decode(item.bytes)) } : null; },
    async head(key) { return objects.has(key) ? { size: objects.get(key).bytes.byteLength } : null; },
    async list() { return { objects: [...objects.entries()].map(([key, value]) => ({ key, size: value.bytes.byteLength, uploaded: value.uploaded })) }; },
  };
}
function jobObject(id = ID) { return { id, token: TOKEN, sceneId: 'scene-1', status: 'dispatched', progress: 0, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() }; }

 test('création refuse un clip YouTube sans confirmation des droits', async () => {
  const response = await createJob({ request: new Request('https://forumforge.pages.dev/api/video-clips', { method: 'POST', body: JSON.stringify({ sceneId: '1', youtubeUrl: 'https://youtu.be/abc', startSeconds: 0, endSeconds: 4, rightsConfirmed: false }) }), env: { RENDER_BUCKET: bucket() } });
  assert.equal(response.status, 400);
  assert.match((await response.json()).error, /droits/);
});

test('callback R2 stocke un WebM et le suivi expose une URL protégée', async () => {
  const store = bucket();
  await store.put(`video-clip-jobs/${ID}/job.json`, JSON.stringify(jobObject()));
  const env = { RENDER_BUCKET: store, RENDER_CALLBACK_SECRET: CALLBACK };
  const result = await callbackResult({ request: new Request(`https://forumforge.pages.dev/api/video-clips/${ID}/result`, { method: 'POST', headers: { 'X-Render-Callback': CALLBACK, 'Content-Type': 'video/webm' }, body: 'webm-bytes' }), env, params: { id: ID } });
  assert.equal(result.status, 200);
  const status = await getJob({ request: new Request(`https://forumforge.pages.dev/api/video-clips/${ID}?token=${TOKEN}`), env, params: { id: ID } });
  const statusJson = await status.json();
  assert.equal(statusJson.status, 'completed');
  assert.match(statusJson.mediaUrl, /\/media\?token=/);
  const media = await getMedia({ request: new Request(statusJson.mediaUrl), env, params: { id: ID } });
  assert.equal(media.status, 200);
  assert.equal(media.headers.get('content-type'), 'video/webm');
  assert.equal(await media.text(), 'webm-bytes');
});

test('création valide la fenêtre et déclenche le workflow vidéo dédié', async () => {
  const store = bucket();
  const { privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
  const calls = [];
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (url, options) => { calls.push({ url: String(url), options }); return calls.length === 1 ? Response.json({ token: 'installation-token' }) : new Response(null, { status: 204 }); };
  try {
    const response = await createJob({ request: new Request('https://forumforge.pages.dev/api/video-clips', { method: 'POST', body: JSON.stringify({ sceneId: 'scene-7', youtubeUrl: 'https://www.youtube.com/watch?v=abc', startSeconds: 12.25, endSeconds: 18.5, rightsConfirmed: true }) }), env: { RENDER_BUCKET: store, GITHUB_APP_ID: '123', GITHUB_APP_PRIVATE_KEY: pem(privateKey.export({ type: 'pkcs8', format: 'der' })), GITHUB_APP_INSTALLATION_ID: '456', GITHUB_REPOSITORY: 'AbilanBalakumaran/pixel-to-code' } });
    assert.equal(response.status, 201);
    const body = await response.json();
    assert.equal(body.sceneId, 'scene-7');
    assert.equal(calls[1].url.endsWith('/actions/workflows/forumforge-video-clip.yml/dispatches'), true);
    const inputs = JSON.parse(calls[1].options.body).inputs;
    assert.equal(inputs.startSeconds, '12.25');
    assert.equal(inputs.endSeconds, '18.5');
    assert.equal(inputs.sceneId, 'scene-7');
  } finally { globalThis.fetch = originalFetch; }
});
