import assert from 'node:assert/strict';
import test from 'node:test';
import { onRequestGet } from '../functions/api/anime-clip-media.js';

const media = 'https://www.sakugabooru.com/data/0123456789abcdef0123456789abcdef.mp4';
const request = (url = media, headers = {}) => new Request(`https://forumforge.test/api/anime-clip-media?url=${encodeURIComponent(url)}`, { headers });

test('media proxy forwards valid byte ranges and returns same-origin video headers', async (t) => {
  let requestedHeaders;
  t.mock.method(globalThis, 'fetch', async (_url, options) => {
    requestedHeaders = options.headers;
    return new Response(Uint8Array.from([1, 2, 3]), {
      status: 206,
      headers: { 'Content-Type': 'video/mp4', 'Content-Length': '3', 'Content-Range': 'bytes 0-2/300' },
    });
  });
  const response = await onRequestGet({ request: request(media, { Range: 'bytes=0-2' }) });
  assert.equal(requestedHeaders.Range, 'bytes=0-2');
  assert.equal(response.status, 206);
  assert.equal(response.headers.get('content-type'), 'video/mp4');
  assert.equal(response.headers.get('content-range'), 'bytes 0-2/300');
  assert.equal(response.headers.get('access-control-allow-origin'), '*');
  assert.deepEqual([...new Uint8Array(await response.arrayBuffer())], [1, 2, 3]);
});

test('media proxy rejects arbitrary hosts and paths before fetching', async (t) => {
  t.mock.method(globalThis, 'fetch', async () => assert.fail('Invalid source must not be fetched'));
  assert.equal((await onRequestGet({ request: request('https://example.com/video.mp4') })).status, 403);
  assert.equal((await onRequestGet({ request: request('https://www.sakugabooru.com/data/not-a-hash.mp4') })).status, 403);
  assert.equal((await onRequestGet({ request: request('https://www.sakugabooru.com/data/0123456789abcdef0123456789abcdef.mp4?redirect=https://evil.example') })).status, 403);
});

test('media proxy rejects invalid ranges, unexpected mime types and oversized files', async (t) => {
  let call = 0;
  t.mock.method(globalThis, 'fetch', async () => {
    call += 1;
    if (call === 1) return Response.json({ ok: true }, { status: 200 });
    return new Response(null, { status: 200, headers: { 'Content-Type': 'video/mp4', 'Content-Length': String(101 * 1024 * 1024) } });
  });
  assert.equal((await onRequestGet({ request: request(media, { Range: 'bytes=0-2,8-9' }) })).status, 416);
  assert.equal((await onRequestGet({ request: request(media) })).status, 415);
  assert.equal((await onRequestGet({ request: request(media) })).status, 413);
});

test('media proxy refuses unmeasurable payloads and upstreams that ignore byte ranges', async (t) => {
  t.mock.method(globalThis, 'fetch', async (_url, options) => {
    if (options.headers.Range) return new Response(new Uint8Array([1]), {
      status: 206,
      headers: { 'Content-Type': 'video/mp4', 'Content-Length': '1' },
    });
    return new Response(new Uint8Array([1]), { status: 200, headers: { 'Content-Type': 'video/mp4' } });
  });
  assert.equal((await onRequestGet({ request: request(media) })).status, 502);
  assert.equal((await onRequestGet({ request: request(media, { Range: 'bytes=0-0' }) })).status, 502);
});

test('media proxy retries a transient connection close and disables response caching', async (t) => {
  let calls = 0;
  t.mock.method(globalThis, 'fetch', async () => {
    calls += 1;
    if (calls === 1) throw new Error('connection closed');
    return new Response(Uint8Array.from([4, 5, 6]), {
      status: 200,
      headers: { 'Content-Type': 'video/mp4', 'Content-Length': '3' },
    });
  });
  const response = await onRequestGet({ request: request(media) });
  assert.equal(calls, 2);
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('cache-control'), 'private, no-store');
  assert.equal(response.headers.get('vary'), 'Range');
  assert.deepEqual([...new Uint8Array(await response.arrayBuffer())], [4, 5, 6]);
});
