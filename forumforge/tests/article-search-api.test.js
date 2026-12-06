import test from 'node:test';
import assert from 'node:assert/strict';
import { onRequestPost } from '../functions/api/search.js';

function searchRequest(body) {
  return new Request('https://forumforge.test/api/search', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

test('article search requires a selected anime', async () => {
  const response = await onRequestPost({ request: searchRequest({ query: 'anime news' }), env: {} });
  assert.equal(response.status, 400);
  assert.match((await response.json()).error, /anime/i);
});

test('Cloudflare article search returns up to thirty dated proposals', async () => {
  const originalFetch = globalThis.fetch;
  let calls = 0;
  globalThis.fetch = async (_url, options) => {
    const body = JSON.parse(options.body);
    calls += 1;
    const offset = calls === 1 ? 0 : 15;
    return Response.json({ results: Array.from({ length: 20 }, (_, index) => {
      const number = offset + index;
      return {
        title: `Naruto news article ${number}`,
        url: `https://articles.example/naruto/${number}`,
        content: 'Naruto manga and anime update.',
        published_date: new Date(Date.UTC(2026, 0, 1 + number)).toISOString(),
      };
    }) });
  };
  try {
    const response = await onRequestPost({ request: searchRequest({ query: 'Naruto anime article', anime: 'Naruto' }), env: { TAVILY_API_KEY: 'test-key' } });
    const payload = await response.json();
    assert.equal(response.status, 200);
    assert.equal(calls, 2);
    assert.equal(payload.sources.length, 30);
    assert.equal(payload.sources[0].title, 'Naruto news article 34');
    assert.ok(payload.updatedAt);
    assert.ok(payload.sources.every((source) => source.anime === 'Naruto' && source.publishedAt));
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('philosophy search discloses Tavily quota failures instead of silently showing only permanent themes', async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => Response.json({ error: { message: 'Quota exceeded.' } }, { status: 429 });
  try {
    const response = await onRequestPost({ request: searchRequest({ mode: 'philosophy', query: 'philosophie développement personnel' }), env: { TAVILY_API_KEY: 'test-key' } });
    const payload = await response.json();
    assert.equal(response.status, 200);
    assert.equal(payload.mode, 'fallback');
    assert.deepEqual(payload.sources, []);
    assert.match(payload.warning, /Limite ou quota Tavily atteint \(HTTP 429\)/);
    assert.doesNotMatch(JSON.stringify(payload), /test-key|Quota exceeded/);
  } finally {
    globalThis.fetch = originalFetch;
  }
});
