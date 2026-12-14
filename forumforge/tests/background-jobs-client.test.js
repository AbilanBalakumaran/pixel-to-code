import test from 'node:test';
import assert from 'node:assert/strict';
import { runBackgroundRushSearchWithQuotaFallback, runBackgroundScriptWithQuotaFallback } from '../src/background-jobs.js';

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

test('source analysis uses the configured free provider chain when the background quota is reached', async () => {
  const calls = [];
  const result = await withFetch(async (url, options) => {
    calls.push({ url: String(url), options });
    if (url === '/api/background-jobs') return Response.json({ error: quotaMessage }, { status: 429 });
    assert.equal(url, '/api/analyze');
    assert.equal(JSON.parse(options.body).fallbackMode, 'free');
    return Response.json({ provider: 'openrouter', analysis: { script: 'A free fallback analysis.' } });
  }, () => runBackgroundScriptWithQuotaFallback(
    { sources: [{ title: 'Topic', excerpt: 'Source excerpt', url: 'https://example.com' }], anime: 'Test', durationSeconds: 60 },
    { flow: 'source-analysis' },
  ));

  assert.equal(calls.length, 2);
  assert.equal(result.usedFreeFallback, true);
  assert.equal(result.result.provider, 'openrouter');
});

test('phase-specific rush searches preserve their text when bypassing the exhausted background-task counter', async () => {
  const calls = [];
  const scene = JSON.stringify({ narration: 'La pluie tombe sur la ville.', title: 'Une rue sous la pluie' });
  const result = await withFetch(async (url, options) => {
    calls.push({ url: String(url), options });
    if (url === '/api/background-jobs') return Response.json({ error: quotaMessage }, { status: 429 });
    assert.match(String(url), /^\/api\/anime-clips\?/);
    assert.equal(options.cache, 'no-store');
    return Response.json({ source: 'Sakugabooru', clips: [{ id: '42' }] });
  }, () => runBackgroundRushSearchWithQuotaFallback(
    { mode: 'scene', scene, refresh: '2' },
    { scope: 'generation-1', mode: 'scene' },
  ));

  assert.equal(calls.length, 2);
  assert.match(calls[1].url, /mode=scene.*refresh=2/);
  assert.equal(new URL(`https://forumforge.test${calls[1].url}`).searchParams.get('scene'), scene);
  assert.equal(result.job, null);
  assert.equal(result.usedDirectFallback, true);
  assert.equal(result.usedFreeFallback, false);
  assert.deepEqual(result.result.clips, [{ id: '42' }]);
});

test('unrelated background errors are not hidden by quota fallback', async () => {
  let calls = 0;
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
