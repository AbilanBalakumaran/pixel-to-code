import assert from 'node:assert/strict';
import test from 'node:test';
import { onRequestGet } from '../functions/api/anime-clip-preview.js';

const previewUrl = 'https://www.sakugabooru.com/data/preview/0123456789abcdef0123456789abcdef.jpg';
const requestFor = (url) => new Request(`https://forumforge.test/api/anime-clip-preview?url=${encodeURIComponent(url)}`);

test('preview image proxy rejects arbitrary hosts and paths before fetching', async (t) => {
  let fetchCalled = false;
  t.mock.method(globalThis, 'fetch', async () => { fetchCalled = true; return new Response(''); });
  const response = await onRequestGet({ request: requestFor('https://example.com/data/preview/0123456789abcdef0123456789abcdef.jpg') });
  assert.equal(response.status, 403);
  assert.equal(fetchCalled, false);
});

test('preview image proxy serves verified Sakugabooru JPEG bytes with cache and safety headers', async (t) => {
  let requestedUrl;
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    requestedUrl = new URL(url);
    assert.equal(options.redirect, 'manual');
    assert.equal(options.headers.Referer, 'https://www.sakugabooru.com/');
    return new Response(new Uint8Array([0xff, 0xd8, 0xff]), { headers: { 'Content-Type': 'image/jpeg' } });
  });
  const response = await onRequestGet({ request: requestFor(previewUrl) });
  assert.equal(requestedUrl.href, previewUrl);
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('Content-Type'), 'image/jpeg');
  assert.match(response.headers.get('Cache-Control'), /max-age=86400/);
  assert.equal(response.headers.get('X-Content-Type-Options'), 'nosniff');
  assert.deepEqual([...new Uint8Array(await response.arrayBuffer())], [0xff, 0xd8, 0xff]);
});

test('preview image proxy rejects mismatched image types', async (t) => {
  t.mock.method(globalThis, 'fetch', async () => new Response('not an image', { headers: { 'Content-Type': 'text/html' } }));
  const response = await onRequestGet({ request: requestFor(previewUrl) });
  assert.equal(response.status, 415);
});
