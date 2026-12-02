import test from 'node:test';
import assert from 'node:assert/strict';
import { onRequestGet } from '../functions/api/image-proxy.js';

const target = 'https://s4.anilist.co/file/anilistcdn/media/anime/banner/813-03ZLvWJgR6Wd.jpg';
const request = (url = target) => new Request(`https://forumforge.example/api/image-proxy?url=${encodeURIComponent(url)}`);

test('image proxy retries upstream 5xx without caching the error and serves the recovered image', async (t) => {
  let calls = 0;
  t.mock.method(globalThis, 'fetch', async (_url, options) => {
    calls += 1;
    assert.equal(options.cf.cacheTtlByStatus['500-599'], 0);
    if (calls === 1) return new Response('temporary error', { status: 502 });
    return new Response(Uint8Array.from([0xff, 0xd8, 0xff]), { status: 200, headers: { 'Content-Type': 'image/jpeg' } });
  });

  const response = await onRequestGet({ request: request() });
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('content-type'), 'image/jpeg');
  assert.deepEqual([...new Uint8Array(await response.arrayBuffer())], [0xff, 0xd8, 0xff]);
  assert.equal(calls, 2);
});

test('image proxy refuses an unapproved host without fetching it', async (t) => {
  t.mock.method(globalThis, 'fetch', async () => assert.fail('Unapproved image host must not be fetched'));
  const response = await onRequestGet({ request: request('https://example.org/image.jpg') });
  assert.equal(response.status, 403);
});
