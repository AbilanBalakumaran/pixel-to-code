import test from 'node:test';
import assert from 'node:assert/strict';
import { runBackgroundScriptWithQuotaFallback } from '../src/background-jobs.js';

const quotaMessage = 'Le quota gratuit de tâches quotidiennes est atteint. Réessayez demain.';

async function withFetch(fetchImpl, operation) {
  const original = globalThis.fetch;
  globalThis.fetch = fetchImpl;
  try { return await operation(); } finally { globalThis.fetch = original; }
}

test('script generation switches to the free-only direct API when the daily background quota is reached', async () => {
  const calls = [];
  const result = await withFetch(async (url, options) => {
    calls.push({ url: String(url), options });
    if (url === '/api/background-jobs') return Response.json({ error: quotaMessage }, { status: 429 });
    assert.equal(url, '/api/analyze');
    assert.equal(options.method, 'POST');
    assert.equal(JSON.parse(options.body).fallbackMode, 'free');
    return Response.json({ provider: 'gemini', analysis: { script: 'Generated with a configured free provider.' } });
  }, () => runBackgroundScriptWithQuotaFallback(
    { sources: [], prompt: 'A test prompt', contentMode: 'general', durationSeconds: 60 },
    { flow: 'script' },
  ));

  assert.equal(calls.length, 2);
  assert.deepEqual(calls.map((call) => call.url), ['/api/background-jobs', '/api/analyze']);
  assert.equal(result.usedFreeFallback, true);
  assert.equal(result.job, null);
  assert.equal(result.result.provider, 'gemini');
  assert.equal(result.result.analysis.script, 'Generated with a configured free provider.');
});

test('background quota fallback does not run for other flows or unrelated errors', async () => {
  let calls = 0;
  await withFetch(async () => {
    calls++;
    return Response.json({ error: quotaMessage }, { status: 429 });
  }, async () => {
    await assert.rejects(
      runBackgroundScriptWithQuotaFallback({ sources: [], prompt: 'test' }, { flow: 'source-analysis' }),
      (error) => error.status === 429 && error.message === quotaMessage,
    );
  });
  assert.equal(calls, 1);

  calls = 0;
  await withFetch(async () => {
    calls++;
    return Response.json({ error: 'Service unavailable.' }, { status: 503 });
  }, async () => {
    await assert.rejects(
      runBackgroundScriptWithQuotaFallback({ sources: [], prompt: 'test' }, { flow: 'script' }),
      (error) => error.status === 503,
    );
  });
  assert.equal(calls, 1);
});
