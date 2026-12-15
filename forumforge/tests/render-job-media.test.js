import test from 'node:test';
import assert from 'node:assert/strict';
import { audioKey, compatibleResultKey, legacyResultKey, normalizeManifest, resultKey, safeMediaId, sceneMediaKey } from '../functions/api/render-job-lib.js';
import { onRequestGet, onRequestPut } from '../functions/api/render/jobs/[id]/media/[mediaId].js';
import { onRequestGet as getJob } from '../functions/api/render/jobs/[id].js';
import { onRequestGet as getAudioInput } from '../functions/api/render/jobs/[id]/input.js';
import { onRequestGet as getRenderResult, onRequestPost as saveRenderResult } from '../functions/api/render/jobs/[id]/result.js';
import { onRequestGet as getCompatibleResult, onRequestHead as getCompatibleHead, onRequestPost as saveCompatibleResult } from '../functions/api/render/jobs/[id]/compat.js';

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
    async get(key, options = {}) {
      const object = objects.get(key);
      if (!object) return null;
      const bytes = new Uint8Array(object.bytes);
      const body = options.range
        ? bytes.slice(options.range.offset, options.range.offset + options.range.length)
        : bytes;
      return { body, size: bytes.byteLength, json: async () => JSON.parse(new TextDecoder().decode(object.bytes)) };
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

test('normalizeManifest preserves the audio MIME and chooses a matching R2 filename', () => {
  const { manifest, audio } = normalizeManifest({
    audioDataUrl: 'data:audio/mpeg;base64,SUQz',
    scenes: [{ videoUrl: 'https://media.example.test/clip.mp4' }],
  }, new Request('https://forumforge.pages.dev/api/render/jobs'), JOB_ID, TOKEN);

  assert.equal(manifest.audioContentType, 'audio/mpeg');
  assert.equal(manifest.audioKey, `render-jobs/${JOB_ID}/input.mp3`);
  assert.equal(audioKey(JOB_ID, 'audio/x-wav'), `render-jobs/${JOB_ID}/input.wav`);
  assert.deepEqual([...audio], [0x49, 0x44, 0x33]);
});

test('normalizeManifest rejects unsupported audio MIME types instead of mislabelling them as WAV', () => {
  assert.throws(() => normalizeManifest({
    audioDataUrl: 'data:audio/flac;base64,AAAA',
    scenes: [{ videoUrl: 'https://media.example.test/clip.mp4' }],
  }, new Request('https://forumforge.pages.dev/api/render/jobs'), JOB_ID, TOKEN), /Type audio non pris en charge/);
});

test('audio input endpoint serves the matching MIME while historical jobs default to WAV', async () => {
  const bucket = makeBucket();
  const mp3Job = { id: JOB_ID, token: TOKEN, manifest: { audioContentType: 'audio/mpeg' } };
  await storeJob(bucket, mp3Job);
  const mp3Bytes = new Uint8Array([0x49, 0x44, 0x33]);
  await bucket.put(audioKey(JOB_ID, 'audio/mpeg'), mp3Bytes);
  const env = { RENDER_BUCKET: bucket };
  const params = { id: JOB_ID };

  const response = await getAudioInput({ request: new Request(`https://forumforge.pages.dev/api/render/jobs/${JOB_ID}/input?token=${TOKEN}`), env, params });
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('content-type'), 'audio/mpeg');
  assert.deepEqual(new Uint8Array(await response.arrayBuffer()), mp3Bytes);

  await storeJob(bucket, { id: JOB_ID, token: TOKEN, manifest: {} });
  await bucket.put(audioKey(JOB_ID), new Uint8Array([0x52, 0x49, 0x46, 0x46]));
  const legacy = await getAudioInput({ request: new Request(`https://forumforge.pages.dev/api/render/jobs/${JOB_ID}/input?token=${TOKEN}`), env, params });
  assert.equal(legacy.headers.get('content-type'), 'audio/wav');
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


test('GitHub render stores and serves its final VP9 WebM with matching MIME and filename', async () => {
  const bucket = makeBucket();
  await storeJob(bucket, { id: JOB_ID, token: TOKEN, status: 'running' });
  const env = { RENDER_BUCKET: bucket };
  const params = { id: JOB_ID };
  const bytes = new Uint8Array([0x1a, 0x45, 0xdf, 0xa3]);
  const url = `https://forumforge.pages.dev/api/render/jobs/${JOB_ID}/result`;

  const wrongFormat = await saveRenderResult({
    request: new Request(url, { method: 'POST', headers: { Authorization: `Bearer ${TOKEN}`, 'Content-Type': 'video/mp4' }, body: bytes }),
    env,
    params,
  });
  assert.equal(wrongFormat.status, 415);

  const saved = await saveRenderResult({
    request: new Request(url, { method: 'POST', headers: { Authorization: `Bearer ${TOKEN}`, 'Content-Type': 'video/webm' }, body: bytes }),
    env,
    params,
  });
  assert.equal(saved.status, 200);
  assert.equal(resultKey(JOB_ID), `render-jobs/${JOB_ID}/result.webm`);
  assert.equal(bucket.objects.get(resultKey(JOB_ID)).options.httpMetadata.contentType, 'video/webm');

  const fetched = await getRenderResult({ request: new Request(`${url}?token=${TOKEN}`), env, params });
  assert.equal(fetched.status, 200);
  assert.equal(fetched.headers.get('content-type'), 'video/webm');
  assert.match(fetched.headers.get('content-disposition'), /\.webm/);
  assert.deepEqual(new Uint8Array(await fetched.arrayBuffer()), bytes);
});

test('historical MP4 results remain readable but new result uploads require WebM', async () => {
  const bucket = makeBucket();
  await storeJob(bucket, { id: JOB_ID, token: TOKEN, status: 'completed' });
  const env = { RENDER_BUCKET: bucket };
  const params = { id: JOB_ID };
  const url = `https://forumforge.pages.dev/api/render/jobs/${JOB_ID}/result`;
  const bytes = new Uint8Array([0, 0, 0, 24, 102, 116, 121, 112]);
  await bucket.put(legacyResultKey(JOB_ID), bytes, { httpMetadata: { contentType: 'video/mp4' } });

  const dedicatedRoute = await getRenderResult({ request: new Request(`${url}?token=${TOKEN}`), env, params });
  assert.equal(dedicatedRoute.headers.get('content-type'), 'video/mp4');
  assert.match(dedicatedRoute.headers.get('content-disposition'), /\.mp4/);
  assert.deepEqual(new Uint8Array(await dedicatedRoute.arrayBuffer()), bytes);

  const fallbackRoute = await getJob({ request: new Request(`${url}?token=${TOKEN}`), env, params });
  assert.equal(fallbackRoute.headers.get('content-type'), 'video/mp4');
  assert.match(fallbackRoute.headers.get('content-disposition'), /\.mp4/);
});

test('compatible MP4 is stored separately and callback-protected without changing the WebM master', async () => {
  const bucket = makeBucket();
  await storeJob(bucket, { id: JOB_ID, token: TOKEN, status: 'completed' });
  const env = { RENDER_BUCKET: bucket, RENDER_CALLBACK_SECRET: 'callback-secret' };
  const params = { id: JOB_ID };
  const mp4Bytes = new Uint8Array([0, 0, 0, 24, 102, 116, 121, 112, 109, 112, 52, 50]);
  const webmBytes = new Uint8Array([0x1a, 0x45, 0xdf, 0xa3]);
  await bucket.put(resultKey(JOB_ID), webmBytes, { httpMetadata: { contentType: 'video/webm' } });

  const unauthorizedWrite = await saveCompatibleResult({
    request: new Request(`https://forumforge.pages.dev/api/render/jobs/${JOB_ID}/compat?token=${TOKEN}`, { method: 'POST', headers: { 'Content-Type': 'video/mp4' }, body: mp4Bytes }),
    env,
    params,
  });
  assert.equal(unauthorizedWrite.status, 404);

  const saved = await saveCompatibleResult({
    request: new Request(`https://forumforge.pages.dev/api/render/jobs/${JOB_ID}/compat`, { method: 'POST', headers: { 'Content-Type': 'video/mp4', 'X-Render-Callback': 'callback-secret' }, body: mp4Bytes }),
    env,
    params,
  });
  assert.equal(saved.status, 200);
  assert.equal(bucket.objects.get(compatibleResultKey(JOB_ID)).options.httpMetadata.contentType, 'video/mp4');

  const fetched = await getCompatibleResult({ request: new Request(`https://forumforge.pages.dev/api/render/jobs/${JOB_ID}/compat?token=${TOKEN}`), env, params });
  assert.equal(fetched.status, 200);
  assert.equal(fetched.headers.get('content-type'), 'video/mp4');
  assert.match(fetched.headers.get('content-disposition'), /compatible\.mp4/);
  assert.deepEqual(new Uint8Array(await fetched.arrayBuffer()), mp4Bytes);
  assert.deepEqual(new Uint8Array(await bucket.get(resultKey(JOB_ID)).then((item) => item.body)), webmBytes);
});

test('compatible MP4 preview supports byte ranges and HEAD metadata for browser video playback', async () => {
  const bucket = makeBucket();
  await storeJob(bucket, { id: JOB_ID, token: TOKEN, status: 'completed' });
  const bytes = new Uint8Array([0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
  await bucket.put(compatibleResultKey(JOB_ID), bytes, { httpMetadata: { contentType: 'video/mp4' } });
  const env = { RENDER_BUCKET: bucket };
  const base = `https://forumforge.pages.dev/api/render/jobs/${JOB_ID}/compat?token=${TOKEN}&preview=1`;
  const params = { id: JOB_ID };

  const partial = await getCompatibleResult({ request: new Request(base, { headers: { Range: 'bytes=2-5' } }), env, params });
  assert.equal(partial.status, 206);
  assert.equal(partial.headers.get('content-type'), 'video/mp4');
  assert.equal(partial.headers.get('content-disposition').startsWith('inline;'), true);
  assert.equal(partial.headers.get('accept-ranges'), 'bytes');
  assert.equal(partial.headers.get('content-range'), 'bytes 2-5/10');
  assert.equal(partial.headers.get('content-length'), '4');
  assert.deepEqual(new Uint8Array(await partial.arrayBuffer()), new Uint8Array([2, 3, 4, 5]));

  const suffix = await getCompatibleResult({ request: new Request(base, { headers: { Range: 'bytes=-3' } }), env, params });
  assert.equal(suffix.status, 206);
  assert.equal(suffix.headers.get('content-range'), 'bytes 7-9/10');
  assert.deepEqual(new Uint8Array(await suffix.arrayBuffer()), new Uint8Array([7, 8, 9]));

  const invalid = await getCompatibleResult({ request: new Request(base, { headers: { Range: 'bytes=10-' } }), env, params });
  assert.equal(invalid.status, 416);
  assert.equal(invalid.headers.get('content-range'), 'bytes */10');

  const head = await getCompatibleHead({ request: new Request(base, { method: 'HEAD' }), env, params });
  assert.equal(head.status, 200);
  assert.equal(head.headers.get('content-length'), '10');
  assert.equal(await head.text(), '');
});
