import test from 'node:test';
import assert from 'node:assert/strict';
import { onRequestPost } from '../functions/api/images.js';

const request = (body) => new Request('https://forumforge.test/api/images', {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body,
});

test('image route returns a JSON 400 for malformed request bodies', async () => {
  const response = await onRequestPost({ request: request('{invalid'), env: {} });
  assert.equal(response.status, 400);
  assert.match(response.headers.get('content-type'), /application\/json/);
  assert.match((await response.json()).error, /JSON invalide/);
});

test('image route returns structured JSON when image providers are not configured', async () => {
  const response = await onRequestPost({
    request: request(JSON.stringify({ anime: 'One Piece', scenes: [{ id: 1, title: 'Luffy' }] })),
    env: {},
  });
  assert.equal(response.status, 200);
  assert.match(response.headers.get('content-type'), /application\/json/);
  const body = await response.json();
  assert.equal(body.mode, 'unavailable');
  assert.equal(body.imagesByScene[0].reason, 'image_providers_not_configured');
});

test('image route rejects grouped scenes before they can exceed Cloudflare subrequest limits', async () => {
  const response = await onRequestPost({
    request: request(JSON.stringify({ anime: 'One Piece', scenes: [{ id: 1 }, { id: 2 }] })),
    env: {},
  });
  assert.equal(response.status, 400);
  assert.match((await response.json()).error, /une seule scène/i);
});
