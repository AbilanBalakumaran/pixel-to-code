import assert from 'node:assert/strict';
import test from 'node:test';
import { buildYoutubeThumbnailSvg, chooseThumbnailTitleAreaFromPixels, drawYoutubeThumbnailCanvas, extractSakugabooruFrame, fetchSakugabooruPreviewImage, sakugabooruPreviewImageUrl } from '../src/video-thumbnail.js';

const frame = 'data:image/jpeg;base64,aGVsbG8=';

test('YouTube thumbnail uses a full-bleed image and centered white serif title of at most four words', () => {
  const svg = buildYoutubeThumbnailSvg(frame, { title: 'Your Moment Is Here Today', titleArea: 'top-right' });
  assert.match(svg, /width="1280" height="720"/);
  assert.match(svg, /preserveAspectRatio="xMidYMid slice"/);
  assert.match(svg, /Georgia/);
  assert.match(svg, /Your Moment Is Here/);
  assert.doesNotMatch(svg, /Today/);
  assert.match(svg, /x="640" y="360"/);
  assert.match(svg, /font-weight:400/);
  assert.match(svg, /text-anchor:middle/);
  assert.doesNotMatch(svg, /<rect|SukiAMV|buildSukiWatermark|#E63946/i);
  assert.equal((svg.match(/<image href=/g) || []).length, 1);
});

test('final thumbnail canvas draws the loaded image before a centered title, with no title panel', () => {
  const operations = [];
  const context = {
    fillRect: (...args) => operations.push(['fillRect', ...args]),
    drawImage: (image, ...args) => operations.push(['drawImage', image, ...args]),
    measureText: (text) => ({ width: text.length * 20 }),
    strokeText: (text, x, y) => operations.push(['strokeText', text, x, y]),
    fillText: (text, x, y) => operations.push(['fillText', text, x, y]),
  };
  const sourceImage = { naturalWidth: 640, naturalHeight: 480 };
  const result = drawYoutubeThumbnailCanvas(context, sourceImage, { title: 'A Real Story Keeps Going' });
  const imageDrawIndex = operations.findIndex(([name]) => name === 'drawImage');
  const textDrawIndex = operations.findIndex(([name]) => name === 'fillText');
  assert.deepEqual(result, { width: 1280, height: 720, titleAlignment: 'center', fontSize: 88, lines: ['A Real Story Keeps'] });
  assert.ok(imageDrawIndex >= 0 && textDrawIndex > imageDrawIndex);
  assert.equal(operations[imageDrawIndex][1], sourceImage);
  assert.equal(operations.filter(([name]) => name === 'fillRect').length, 1, 'only the pre-image canvas clear/background fill is drawn');
  assert.equal(operations[textDrawIndex][2], 640, 'title is centered horizontally');
  assert.equal(operations[textDrawIndex][3], 360, 'single-line title is centered vertically');
  assert.throws(() => drawYoutubeThumbnailCanvas(context, { naturalWidth: 0, naturalHeight: 0 }, { title: 'Missing image' }), /source.*pas chargée/i);
});

test('thumbnail title area chooses the least detailed corner, away from the center', () => {
  const width = 160;
  const height = 90;
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const offset = (y * width + x) * 4;
      const value = x >= 83 && y < 40 ? ((x + y) % 2 ? 0 : 255) : 120;
      data[offset] = value;
      data[offset + 1] = value;
      data[offset + 2] = value;
      data[offset + 3] = 255;
    }
  }
  assert.equal(chooseThumbnailTitleAreaFromPixels(data, width, height), 'bottom-left');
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

test('static preview loader rejects unsafe URLs before making a request', async (t) => {
  let fetchCalled = false;
  t.mock.method(globalThis, 'fetch', async () => { fetchCalled = true; return new Response(''); });
  await assert.rejects(fetchSakugabooruPreviewImage('https://example.com/data/preview/0123456789abcdef0123456789abcdef.jpg'), /image d’aperçu Sakugabooru vérifiée/i);
  await assert.rejects(fetchSakugabooruPreviewImage('https://www.sakugabooru.com/data/file/0123456789abcdef0123456789abcdef.mp4'), /image d’aperçu Sakugabooru vérifiée/i);
  assert.equal(fetchCalled, false);
});

test('static preview proposals return same-origin URLs without downloading image bytes', () => {
  const preview = 'https://www.sakugabooru.com/data/preview/0123456789abcdef0123456789abcdef.jpg';
  assert.equal(sakugabooruPreviewImageUrl(preview), `/api/anime-clip-preview?url=${encodeURIComponent(preview)}`);
  assert.throws(() => sakugabooruPreviewImageUrl('https://example.com/image.jpg'), /image d’aperçu Sakugabooru vérifiée/i);
});
