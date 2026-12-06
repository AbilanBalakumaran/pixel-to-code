import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeManifest, safeMediaId, sceneMediaKey } from '../functions/api/render-job-lib.js';
import { onRequestGet, onRequestPut } from '../functions/api/render/jobs/[id]/media/[mediaId].js';
import { onRequestGet as getJob } from '../functions/api/render/jobs/[id].js';

const JOB_ID = 'render-job-1234567890';
const TOKEN = 'a'.repeat(64);
const MEDIA_ID = '0.mp4';

function makeBucket() {
  const objects = new Map();
  return {
    objects,
    async put(key, value, options = {}) {
      const bytes = typeof value === 'string' ? new TextEncoder().encode(value) : await new Response(value).arrayBuffer();
      objects.set(key, { bytes, options, uploaded: new Date() });
    },
    async get(key) {
      const object = objects.get(key);
      if (!object) return null;
      return { body: object.bytes, json: async () => JSON.parse(new TextDecoder().decode(object.bytes)) };
    },
    async head(key) { return objects.has(key) ? { size: objects.get(key).bytes.byteLength } : null; },
  };
}

async function storeJob(bucket, job) {
  await bucket.put(`render-jobs/${JOB_ID}/job.json`, JSON.stringify(job));
}

test('normalizeManifest turns a local imported clip into a token-protected HTTPS media URL', () => {
  const request = new Request('https://forumforge.pages.dev/api/render/jobs');
  const { manifest, uploads } = normalizeManifest({
    musicVolume: 0.08,
    scenes: [{ id: 'scene-a', uploadKind: 'video', uploadContentType: 'video/mp4', videoUrl: 'blob:https://forumforge.pages.dev/clip' }],
  }, request, JOB_ID, TOKEN);

  assert.equal(uploads.length, 1);
  assert.equal(manifest.musicVolume, 0.08);
  assert.equal(manifest.frameRate, 30);
  assert.equal(manifest.frameCount, 120);
  assert.equal(manifest.durationSeconds, 4);
  assert.equal(manifest.scenes[0].frameCount, 120);
  assert.equal(uploads[0].mediaId, MEDIA_ID);
  assert.match(manifest.scenes[0].videoUrl, /^https:\/\/forumforge\.pages\.dev\/api\/render\/jobs\//);
  assert.equal(new URL(manifest.scenes[0].videoUrl).searchParams.get('token'), TOKEN);
  assert.equal(manifest.scenes[0].videoUrl.includes('blob:'), false);
  assert.equal(sceneMediaKey(JOB_ID, MEDIA_ID), `render-jobs/${JOB_ID}/media/${MEDIA_ID}`);
});

test('normalizeManifest preserves supported camera motion and replaces arbitrary motion values', () => {
  const { manifest } = normalizeManifest({ scenes: [
    { id: 'scene-pan', videoUrl: 'https://media.example.test/clip.mp4', motion: 'pan-left' },
    { id: 'scene-invalid', videoUrl: 'https://media.example.test/other.mp4', motion: "x=evil;$(touch /tmp/pwned)" },
  ] }, new Request('https://forumforge.pages.dev/api/render/jobs'), JOB_ID, TOKEN);

  assert.equal(manifest.scenes[0].motion, 'pan-left');
  assert.equal(manifest.scenes[1].motion, 'zoom-in');
});

test('normalizeManifest allocates fractional scene frames on one shared timeline', () => {
  const { manifest } = normalizeManifest({ scenes: [
    { videoUrl: 'https://media.example.test/one.mp4', seconds: 1.01 },
    { videoUrl: 'https://media.example.test/two.mp4', seconds: 1.01 },
    { videoUrl: 'https://media.example.test/three.mp4', seconds: 1.01 },
  ] }, new Request('https://forumforge.pages.dev/api/render/jobs'), JOB_ID, TOKEN);

  assert.equal(manifest.frameRate, 30);
  assert.deepEqual(manifest.scenes.map((scene) => scene.frameCount), [30, 31, 30]);
  assert.equal(manifest.frameCount, 91);
  assert.equal(manifest.durationSeconds, 91 / 30);
});

test('normalizeManifest clamps invalid background music levels to the supported range', () => {
  const request = new Request('https://forumforge.pages.dev/api/render/jobs');
  const scenes = [{ videoUrl: 'https://media.example.test/clip.mp4' }];
  assert.equal(normalizeManifest({ scenes, musicVolume: -1 }, request, JOB_ID, TOKEN).manifest.musicVolume, 0);
  assert.equal(normalizeManifest({ scenes, musicVolume: 1 }, request, JOB_ID, TOKEN).manifest.musicVolume, 0.2);
  assert.equal(normalizeManifest({ scenes }, request, JOB_ID, TOKEN).manifest.musicVolume, 0.08);
});

test('normalizeManifest still rejects blob URLs that were not registered as uploaded media', () => {
  assert.throws(() => normalizeManifest({ scenes: [{ videoUrl: 'blob:https://local/clip' }] }, new Request('https://forumforge.pages.dev'), JOB_ID, TOKEN), /aucun média HTTPS/);
});

test('media endpoint accepts only the job token and streams the expected file to/from R2', async () => {
  const bucket = makeBucket();
  const job = {
    id: JOB_ID,
    token: TOKEN,
    status: 'uploading',
    mediaUploads: [{ mediaId: MEDIA_ID, contentType: 'video/mp4', maxBytes: 1024, sceneIndex: 0, uploaded: false }],
  };
  await storeJob(bucket, job);
  const env = { RENDER_BUCKET: bucket };
  const params = { id: JOB_ID, mediaId: MEDIA_ID };

  const unauthorized = await onRequestPut({
    request: new Request(`https://forumforge.pages.dev/api/render/jobs/${JOB_ID}/media/${MEDIA_ID}`, { method: 'PUT', headers: { 'Content-Type': 'video/mp4', 'Content-Length': '4' }, body: 'clip' }),
    env,
    params,
  });
  assert.equal(unauthorized.status, 404);

  const uploaded = await onRequestPut({
    request: new Request(`https://forumforge.pages.dev/api/render/jobs/${JOB_ID}/media/${MEDIA_ID}?token=${TOKEN}`, { method: 'PUT', headers: { 'Content-Type': 'video/mp4', 'Content-Length': '4' }, body: 'clip' }),
    env,
    params,
  });
  assert.equal(uploaded.status, 200);
  assert.equal((await uploaded.json()).bytes, 4);

  const fetched = await onRequestGet({
    request: new Request(`https://forumforge.pages.dev/api/render/jobs/${JOB_ID}/media/${MEDIA_ID}?token=${TOKEN}`),
    env,
    params,
  });
  assert.equal(fetched.status, 200);
  assert.equal(fetched.headers.get('content-type'), 'video/mp4');
  assert.equal(await fetched.text(), 'clip');
});

test('media endpoint rejects invalid paths, unexpected MIME types, and oversized files', async () => {
  const bucket = makeBucket();
  await storeJob(bucket, {
    id: JOB_ID,
    token: TOKEN,
    status: 'uploading',
    mediaUploads: [{ mediaId: MEDIA_ID, contentType: 'video/mp4', maxBytes: 3, sceneIndex: 0, uploaded: false }],
  });
  const env = { RENDER_BUCKET: bucket };
  const base = `https://forumforge.pages.dev/api/render/jobs/${JOB_ID}/media/${MEDIA_ID}?token=${TOKEN}`;
  const params = { id: JOB_ID, mediaId: MEDIA_ID };
  assert.equal(safeMediaId('../secret'), false);

  const wrongType = await onRequestPut({ request: new Request(base, { method: 'PUT', headers: { 'Content-Type': 'image/png', 'Content-Length': '2' }, body: 'ab' }), env, params });
  assert.equal(wrongType.status, 415);
  const oversized = await onRequestPut({ request: new Request(base, { method: 'PUT', headers: { 'Content-Type': 'video/mp4', 'Content-Length': '4' }, body: 'abcd' }), env, params });
  assert.equal(oversized.status, 413);
  const streamedOversized = await onRequestPut({ request: new Request(base, { method: 'PUT', headers: { 'Content-Type': 'video/mp4' }, body: 'abcd' }), env, params });
  assert.equal(streamedOversized.status, 413);
});

test('GitHub callback can retrieve the manifest while normal job polling stays minimal', async () => {
  const bucket = makeBucket();
  await storeJob(bucket, { id: JOB_ID, token: TOKEN, status: 'dispatched', manifest: { scenes: [{ videoUrl: 'https://media.test/0.mp4' }] } });
  const env = { RENDER_BUCKET: bucket, RENDER_CALLBACK_SECRET: 'callback-secret' };
  const params = { id: JOB_ID };
  const callback = await getJob({ request: new Request(`https://forumforge.pages.dev/api/render/jobs/${JOB_ID}`, { headers: { 'X-Render-Callback': 'callback-secret' } }), env, params });
  const jobJson = await callback.json();
  assert.equal(jobJson.manifest.scenes.length, 1);
  assert.equal(Object.hasOwn(jobJson, 'token'), false);

  const browser = await getJob({ request: new Request(`https://forumforge.pages.dev/api/render/jobs/${JOB_ID}?token=${TOKEN}`), env, params });
  const statusJson = await browser.json();
  assert.equal(statusJson.status, 'dispatched');
  assert.equal(Object.hasOwn(statusJson, 'manifest'), false);
});
