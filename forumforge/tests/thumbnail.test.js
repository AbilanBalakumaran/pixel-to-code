import assert from 'node:assert/strict';
import test from 'node:test';
import { buildThumbnailSvg, fallbackVideoTitle } from '../src/thumbnail.js';

const pixel = 'data:image/png;base64,aGVsbG8=';

test('fallback title is English, anime-specific and editable', () => {
  assert.equal(fallbackVideoTitle('One Piece'), "Why Fans Can't Agree About One Piece");
  assert.match(fallbackVideoTitle(''), /Anime/);
});

test('thumbnail SVG layers up to three embedded anime images and AutoShort colors', () => {
  const svg = buildThumbnailSvg([pixel, pixel, pixel, pixel], { title: "The rejected manga's rise (One Piece)", anime: 'One Piece' });
  assert.equal((svg.match(/<image href=/g) || []).length, 3);
  assert.match(svg, /#f4cf40/i);
  assert.match(svg, /#ef4658/i);
  assert.match(svg, /SukiAMV/);
  assert.match(svg, /stroke-width=\"30\"/);
  assert.match(svg, /M720 0L690 170L765 410L600 720/);
  assert.match(svg, /M850 340H1245V625H850Z/);
  assert.match(svg, /&apos;/);
  assert.match(svg, /One Piece/);
  assert.doesNotMatch(svg, /<image href="https?:\/\//);
});

test('thumbnail rejects external or unsafe image URLs instead of exporting broken layers', () => {
  assert.throws(() => buildThumbnailSvg(['https://example.com/frame.jpg'], { title: 'Safe title' }), /images intégrées/i);
  assert.throws(() => buildThumbnailSvg([], { title: 'Safe title' }), /Aucune image/i);
});
