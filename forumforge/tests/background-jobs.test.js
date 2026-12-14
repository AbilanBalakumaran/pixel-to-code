import test from 'node:test';
import assert from 'node:assert/strict';
import { onRequestGet as readStatus } from '../functions/api/background-jobs/[id].js';
import { onRequestPost as createJob } from '../functions/api/background-jobs.js';
import { onRequestPost as dispatchJob } from '../functions/api/background-jobs/[id]/dispatch.js';
import { onRequestGet as readInput } from '../functions/api/background-jobs/[id]/input.js';
import { onRequestPost as saveProgress } from '../functions/api/background-jobs/[id]/progress.js';
import { onRequestPost as saveResult } from '../functions/api/background-jobs/[id]/result.js';
import { backgroundInputKey, backgroundJobKey, backgroundResultKey } from '../functions/api/background-job-lib.js';

const SECRET = 'callback-test-secret';
const TOKEN = 'private-job-access-token';
const JOB_ID = 'bg-m1abc123-12345678901234567890';

function fakeBucket(seed = {}) {
  const values = new Map(Object.entries(seed));
  return {
    values,
    async get(key) {
      const value = values.get(key);
      if (value === undefined) return null;
      const raw = typeof value === 'string' ? value : JSON.stringify(value);
      return { body: new Response(raw).body, async json() { return JSON.parse(raw); } };
    },
    async put(key, value) { values.set(key, typeof value === 'string' ? value : await new Response(value).text()); },
    async list() { return { objects: [], truncated: false }; },
    async delete(keys) { for (const key of Array.isArray(keys) ? keys : [keys]) values.delete(key); },
  };
}

function makeJob(bucket, status = 'dispatched') {
  bucket.values.set(backgroundJobKey(JOB_ID), JSON.stringify({
    id: JOB_ID,
    token: TOKEN,
    kind: 'script',
    status,
    createdAt: '2026-12-10T00:00:00.000Z',
  }));
  bucket.values.set(backgroundInputKey(JOB_ID), JSON.stringify({ kind: 'script', payload: { request: { sources: [], prompt: 'test' } } }));
}

test('background job status requires its private token and returns the saved result after completion', async () => {
  const bucket = fakeBucket();
  makeJob(bucket, 'completed');
  bucket.values.set(backgroundResultKey(JOB_ID), JSON.stringify({ analysis: { script: 'A completed script.' } }));
  const env = { RENDER_BUCKET: bucket };

  const unauthorized = await readStatus({ request: new Request(`https://forumforge.pages.dev/api/background-jobs/${JOB_ID}`), env, params: { id: JOB_ID } });
  assert.equal(unauthorized.status, 404);

  const response = await readStatus({ request: new Request(`https://forumforge.pages.dev/api/background-jobs/${JOB_ID}?token=${TOKEN}`), env, params: { id: JOB_ID } });
  assert.equal(response.status, 200);
  assert.deepEqual((await response.json()).result, { analysis: { script: 'A completed script.' } });
});

test('job creation stores a queued task and recovery token before any runner dispatch', async () => {
  const bucket = fakeBucket();
  const response = await createJob({
    request: new Request('https://forumforge.pages.dev/api/background-jobs', {
      method: 'POST',
      headers: { Origin: 'https://forumforge.pages.dev', 'Content-Type': 'application/json' },
      body: JSON.stringify({ kind: 'script', payload: { request: { sources: [], prompt: 'Write a short test script.' } } }),
    }),
    env: { RENDER_BUCKET: bucket },
  });
  assert.equal(response.status, 201);
  const created = await response.json();
  assert.ok(created.jobId && created.token);
  assert.equal(created.status, 'queued');
  assert.ok(bucket.values.has(backgroundJobKey(created.jobId)));
  assert.ok(bucket.values.has(backgroundInputKey(created.jobId)));
});

test('rush job validation preserves the scene text used for personalized Sakugabooru searches', async () => {
  const bucket = fakeBucket();
  const scene = JSON.stringify({ id: 4, title: 'Rue sous la pluie', narration: 'La pluie tombe sur la ville.' });
  const response = await createJob({
    request: new Request('https://forumforge.pages.dev/api/background-jobs', {
      method: 'POST',
      headers: { Origin: 'https://forumforge.pages.dev', 'Content-Type': 'application/json' },
      body: JSON.stringify({ kind: 'rush-search', payload: { query: { mode: 'scene', refresh: '4', scene } } }),
    }),
    env: { RENDER_BUCKET: bucket },
  });
  assert.equal(response.status, 201);
  const { jobId } = await response.json();
  const input = await (await bucket.get(backgroundInputKey(jobId))).json();
  assert.equal(input.payload.query.mode, 'scene');
  assert.equal(input.payload.query.scene, scene);
});

test('job creation rejects cross-origin browser submissions', async () => {
  const response = await createJob({
    request: new Request('https://forumforge.pages.dev/api/background-jobs', {
      method: 'POST',
      headers: { Origin: 'https://attacker.example', 'Content-Type': 'application/json' },
      body: JSON.stringify({ kind: 'script', payload: { request: { sources: [], prompt: 'test' } } }),
    }),
    env: { RENDER_BUCKET: fakeBucket() },
  });
  assert.equal(response.status, 403);
});

test('runner dispatch requires the private task token and same-origin request', async () => {
  const bucket = fakeBucket();
  makeJob(bucket, 'queued');
  const env = { RENDER_BUCKET: bucket };
  const denied = await dispatchJob({
    request: new Request(`https://forumforge.pages.dev/api/background-jobs/${JOB_ID}/dispatch?token=wrong`, { method: 'POST', headers: { Origin: 'https://forumforge.pages.dev' } }),
    env,
    params: { id: JOB_ID },
  });
  assert.equal(denied.status, 404);

  makeJob(bucket, 'processing');
  bucket.values.set(backgroundJobKey(JOB_ID), JSON.stringify({
    id: JOB_ID, token: TOKEN, kind: 'script', status: 'processing', progress: 25,
  }));
  const resumed = await dispatchJob({
    request: new Request(`https://forumforge.pages.dev/api/background-jobs/${JOB_ID}/dispatch?token=${TOKEN}`, { method: 'POST', headers: { Origin: 'https://forumforge.pages.dev' } }),
    env,
    params: { id: JOB_ID },
  });
  assert.equal(resumed.status, 200);
  assert.equal((await resumed.json()).status, 'processing');
});

test('only the server callback secret can retrieve worker input', async () => {
  const bucket = fakeBucket();
  makeJob(bucket);
  const env = { RENDER_BUCKET: bucket, RENDER_CALLBACK_SECRET: SECRET };
  const denied = await readInput({ request: new Request(`https://forumforge.pages.dev/api/background-jobs/${JOB_ID}/input`), env, params: { id: JOB_ID } });
  assert.equal(denied.status, 404);

  const allowed = await readInput({
    request: new Request(`https://forumforge.pages.dev/api/background-jobs/${JOB_ID}/input`, { headers: { 'X-Render-Callback': SECRET } }),
    env,
    params: { id: JOB_ID },
  });
  assert.equal(allowed.status, 200);
  assert.deepEqual(await allowed.json(), { kind: 'script', payload: { request: { sources: [], prompt: 'test' } } });
});

test('runner progress is callback-secret protected, monotonic and visible through status polling', async () => {
  const bucket = fakeBucket();
  makeJob(bucket);
  const env = { RENDER_BUCKET: bucket, RENDER_CALLBACK_SECRET: SECRET };
  const denied = await saveProgress({
    request: new Request(`https://forumforge.pages.dev/api/background-jobs/${JOB_ID}/progress`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ progress: 40 }),
    }),
    env,
    params: { id: JOB_ID },
  });
  assert.equal(denied.status, 404);

  for (const progress of [40, 25]) {
    const response = await saveProgress({
      request: new Request(`https://forumforge.pages.dev/api/background-jobs/${JOB_ID}/progress`, {
        method: 'POST', headers: { 'X-Render-Callback': SECRET, 'Content-Type': 'application/json' }, body: JSON.stringify({ progress }),
      }),
      env,
      params: { id: JOB_ID },
    });
    assert.equal(response.status, 200);
  }
  const job = await (await bucket.get(backgroundJobKey(JOB_ID))).json();
  assert.equal(job.status, 'processing');
  assert.equal(job.progress, 40);
  const status = await readStatus({
    request: new Request(`https://forumforge.pages.dev/api/background-jobs/${JOB_ID}?token=${TOKEN}`),
    env,
    params: { id: JOB_ID },
  });
  assert.equal((await status.json()).progress, 40);
});

test('callback stores a completed result in R2 and updates task status', async () => {
  const bucket = fakeBucket();
  makeJob(bucket);
  const env = { RENDER_BUCKET: bucket, RENDER_CALLBACK_SECRET: SECRET };
  const response = await saveResult({
    request: new Request(`https://forumforge.pages.dev/api/background-jobs/${JOB_ID}/result`, {
      method: 'POST',
      headers: { 'X-Render-Callback': SECRET, 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'completed', result: { clips: [{ id: '42' }] } }),
    }),
    env,
    params: { id: JOB_ID },
  });
  assert.equal(response.status, 200);
  const completedJob = await (await bucket.get(backgroundJobKey(JOB_ID))).json();
  assert.equal(completedJob.status, 'completed');
  assert.equal(completedJob.progress, 75);
  assert.deepEqual(await (await bucket.get(backgroundResultKey(JOB_ID))).json(), { clips: [{ id: '42' }] });
});
