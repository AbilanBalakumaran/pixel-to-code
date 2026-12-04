import assert from 'node:assert/strict';
import test from 'node:test';
import { buildThumbnailSvg, fallbackVideoTitle } from '../src/thumbnail.js';

const pixel = 'data:image/png;base64,aGVsbG8=';

test('fallback title is English, anime-specific and editable', () => {
  assert.equal(fallbackVideoTitle('One Piece'), "Why Fans Can't Agree About One Piece");
  assert.match(fallbackVideoTitle(''), /Anime/);
});

test('thumbnail SVG layers images and applies the precise SukiAMV badge and bottom bar', () => {
  const svg = buildThumbnailSvg([pixel, pixel, pixel, pixel], { title: "The rejected manga's rise (One Piece)", anime: 'One Piece' });
  assert.equal((svg.match(/<image href=/g) || []).length, 3);
  assert.match(svg, /#f4cf40/i);
  assert.match(svg, /#ef4658/i);
  assert.match(svg, /SukiAMV/);
  assert.match(svg, /class="suki-watermark-badge" x="123\.259" y="246\.519"[^>]*height="104\.296" rx="28\.444" fill="#E63946"/);
  assert.match(svg, /class="suki-watermark-label"[^>]*fill="#FFFFFF"[^>]*font-family="&quot;Obelix Pro&quot;, &quot;Arial Black&quot;, sans-serif"[^>]*font-size="56\.889"/);
  assert.match(svg, /flood-color="#000000" flood-opacity="0\.5"/);
  assert.match(svg, /class="suki-watermark-bar" x="0" y="691\.556" width="1280" height="28\.444" fill="#E63946"/);
  assert.doesNotMatch(svg, /translate\(1000 38\)|<circle/);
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
