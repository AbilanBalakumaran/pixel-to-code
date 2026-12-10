import assert from 'node:assert/strict';
import test from 'node:test';
import { buildYoutubeThumbnailSvg, chooseThumbnailTitleAreaFromPixels, drawYoutubeThumbnailCanvas, extractSakugabooruFrame, fetchSakugabooruPreviewImage, fetchYoutubeThumbnailHook, sakugabooruPreviewImageUrl, THUMBNAIL_COLOR_GRADE_VERSION, thumbnailColorGradeStorageKey } from '../src/video-thumbnail.js';

const frame = 'data:image/jpeg;base64,aGVsbG8=';

test('YouTube thumbnail uses a full-bleed image and centered white serif title of at most four words', () => {
  const svg = buildYoutubeThumbnailSvg(frame, { title: 'Your Moment Is Here', titleArea: 'top-right' });
  assert.match(svg, /width="1280" height="720"/);
  assert.match(svg, /preserveAspectRatio="xMidYMid slice"/);
  assert.match(svg, /Georgia/);
  assert.match(svg, /your moment is here/);
  assert.doesNotMatch(svg, /Your Moment Is Here/);
  assert.match(svg, /x="640" y="360"/);
  assert.match(svg, /font-weight:400/);
  assert.match(svg, /text-anchor:middle/);
  assert.match(svg, /SukiAMV/);
  assert.match(svg, /class="suki-watermark-badge"[^>]*fill="#E63946"/);
  assert.match(svg, /class="suki-watermark-bar"[^>]*fill="#E63946"/);
  assert.match(svg, /id="cinematic-grade"/);
  assert.match(svg, /feColorMatrix type="saturate" values="1\.20"/);
  assert.match(svg, /amplitude="\.80" exponent="1\.08"/);
  assert.match(svg, /preserveAspectRatio="xMidYMid slice" filter="url\(#cinematic-grade\)"/);
  assert.doesNotMatch(svg, /<rect[^>]+fill="#000000"[^>]*opacity=/);
  assert.equal((svg.match(/<image href=/g) || []).length, 1);
});

test('final thumbnail canvas grades the image colors without a black overlay before adding title and branding', () => {
  const operations = [];
  const context = {
    fillRect(...args) { operations.push(['fillRect', ...args, this.fillStyle]); },
    save() { operations.push(['save']); },
    restore() { operations.push(['restore']); },
    beginPath() { operations.push(['beginPath']); },
    moveTo(...args) { operations.push(['moveTo', ...args]); },
    lineTo(...args) { operations.push(['lineTo', ...args]); },
    arcTo(...args) { operations.push(['arcTo', ...args]); },
    closePath() { operations.push(['closePath']); },
    fill() { operations.push(['fill', this.fillStyle]); },
    filter: 'none',
    drawImage(image, ...args) { operations.push(['drawImage', image, ...args, this.filter]); },
    measureText: (text) => ({ width: text.length * 20 }),
    strokeText: (text, x, y) => operations.push(['strokeText', text, x, y]),
    fillText: (text, x, y) => operations.push(['fillText', text, x, y]),
  };
  const sourceImage = { naturalWidth: 640, naturalHeight: 480 };
  const result = drawYoutubeThumbnailCanvas(context, sourceImage, { title: 'A Real Story' });
  const imageDrawIndex = operations.findIndex(([name]) => name === 'drawImage');
  const textDrawIndex = operations.findIndex(([name]) => name === 'fillText');
  const watermarkTextIndex = operations.findIndex((operation) => operation[0] === 'fillText' && operation[1] === 'SukiAMV');
  const redBarIndex = operations.findIndex((operation) => operation[0] === 'fillRect' && operation[5] === '#E63946');
  assert.deepEqual(result, { width: 1280, height: 720, titleAlignment: 'center', fontSize: 88, lines: ['a real story'] });
  assert.ok(imageDrawIndex >= 0 && textDrawIndex > imageDrawIndex);
  assert.ok(watermarkTextIndex > textDrawIndex && redBarIndex > textDrawIndex, 'the brand is drawn over the image after the title');
  assert.equal(operations[imageDrawIndex][1], sourceImage);
  assert.equal(operations[imageDrawIndex][6], 'brightness(0.78) contrast(1.18) saturate(1.20) sepia(0.05)');
  assert.equal(context.filter, 'none', 'the color grade is removed before drawing title and brand');
  assert.equal(operations[watermarkTextIndex][1], 'SukiAMV');
  assert.equal(operations[redBarIndex][5], '#E63946');
  assert.equal(operations.filter(([name]) => name === 'fillRect').length, 2, 'only the canvas background and red bottom bar are filled');
  assert.equal(operations.filter((operation) => operation[0] === 'fillRect' && String(operation[5] || '').startsWith('rgba(0, 0, 0')).length, 0, 'no semi-transparent black overlay is drawn');
  assert.equal(operations[textDrawIndex][1], 'a real story', 'all visible title letters are lowercase');
  assert.equal(operations[textDrawIndex][2], 640, 'title is centered horizontally');
  assert.equal(operations[textDrawIndex][3], 360, 'single-line title is centered vertically');
  assert.throws(() => drawYoutubeThumbnailCanvas(context, { naturalWidth: 0, naturalHeight: 0 }, { title: 'Missing image' }), /source.*pas chargée/i);
  assert.throws(() => drawYoutubeThumbnailCanvas(context, sourceImage, { title: 'A Real Story Keeps Going' }), /doit être reformulée/i);
});

test('thumbnail grading falls back to per-pixel color correction when Canvas filter is unavailable', () => {
  const data = new Uint8ClampedArray([200, 120, 80, 255]);
  const context = {
    fillRect() {}, save() {}, restore() {}, beginPath() {}, moveTo() {}, lineTo() {}, arcTo() {}, closePath() {}, fill() {},
    drawImage() {}, getImageData() { return { data }; }, putImageData() {},
    measureText: (text) => ({ width: text.length * 20 }), fillText() {}, strokeText() {},
  };
  drawYoutubeThumbnailCanvas(context, { naturalWidth: 640, naturalHeight: 480 }, { title: 'A Real Story' });
  assert.notDeepEqual([...data.slice(0, 3)], [200, 120, 80], 'RGB values are graded rather than left untouched');
  assert.equal(data[3], 255, 'pixel alpha remains unchanged; no opacity overlay is applied');
  assert.equal(THUMBNAIL_COLOR_GRADE_VERSION, 'deep-color-grade-v2');
  assert.equal(thumbnailColorGradeStorageKey('project / 12'), 'forumforge-thumbnail-color-grade:project%20%2F%2012');
});

test('thumbnail headline client accepts a semantic hook from the same-origin API', async (t) => {
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(url, '/api/thumbnail-title');
    assert.deepEqual(JSON.parse(options.body), { title: 'How to stop letting fear decide your life', angle: 'Choose courage before you feel ready', script: '' });
    return Response.json({ hook: 'Choose Courage Today', words: 3 });
  });
  assert.equal(await fetchYoutubeThumbnailHook({ title: 'How to stop letting fear decide your life', angle: 'Choose courage before you feel ready' }), 'Choose Courage Today');
});

test('thumbnail headline client rejects a response that exceeds four words instead of truncating it', async (t) => {
  t.mock.method(globalThis, 'fetch', async () => Response.json({ hook: 'A War Against Your Own Self', words: 6 }));
  await assert.rejects(fetchYoutubeThumbnailHook({ title: 'A long video title' }), /limite de quatre mots/i);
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
