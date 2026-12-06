import assert from 'node:assert/strict';
import test from 'node:test';
import { buildYoutubeThumbnailSvg, extractSakugabooruFrame } from '../src/video-thumbnail.js';

const frame = 'data:image/jpeg;base64,aGVsbG8=';

test('YouTube thumbnail uses a single generated-video frame and centered editorial title', () => {
  const svg = buildYoutubeThumbnailSvg(frame, { title: 'Your Moment Is Here' });
  assert.match(svg, /width="1280" height="720"/);
  assert.match(svg, /preserveAspectRatio="xMidYMid slice"/);
  assert.match(svg, /Georgia/);
  assert.match(svg, /Your Moment Is Here/);
  assert.match(svg, /SukiAMV/);
  assert.equal((svg.match(/<image href=/g) || []).length, 1);
});

test('YouTube thumbnail rejects external image URLs', () => {
  assert.throws(() => buildYoutubeThumbnailSvg('https://example.com/frame.jpg', { title: 'Safe' }), /image intégrée/i);
});

test('Sakugabooru frame extraction rejects direct or unrelated external video URLs', async () => {
  const previousWindow = globalThis.window;
  globalThis.window = { location: { origin: 'https://forumforge.pages.dev' } };
  try {
    await assert.rejects(extractSakugabooruFrame('https://example.com/video.mp4'), /proxy ForumForge/i);
  } finally {
    if (previousWindow === undefined) delete globalThis.window;
    else globalThis.window = previousWindow;
  }
});
