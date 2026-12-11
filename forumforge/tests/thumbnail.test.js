import assert from 'node:assert/strict';
import test from 'node:test';
import { buildThumbnailSvg, fallbackVideoTitle } from '../src/thumbnail.js';

const pixel = 'data:image/png;base64,aGVsbG8=';

test('fallback title is English, anime-specific and editable', () => {
  assert.equal(fallbackVideoTitle('One Piece'), "Why Fans Can't Agree About One Piece");
  assert.match(fallbackVideoTitle(''), /Anime/);
});

test('thumbnail SVG layers images and applies a compact upper-right SukiAMV badge and bottom bar', () => {
  const svg = buildThumbnailSvg([pixel, pixel, pixel, pixel], { title: "The rejected manga's rise (One Piece)", anime: 'One Piece' });
  assert.equal((svg.match(/<image href=/g) || []).length, 3);
  assert.match(svg, /#f4cf40/i);
  assert.match(svg, /#ef4658/i);
  assert.match(svg, /SukiAMV/);
  const badge = svg.match(/<rect class="suki-watermark-badge"([^>]*)\/>/);
  assert.ok(badge, 'the small red badge exists');
  const numericAttribute = (name) => Number(badge[1].match(new RegExp(`${name}="([0-9.]+)"`))[1]);
  const badgeX = numericAttribute('x');
  const badgeY = numericAttribute('y');
  const badgeWidth = numericAttribute('width');
  const badgeHeight = numericAttribute('height');
  assert.ok(badgeX > 1000 && badgeX + badgeWidth > 1230 && badgeX + badgeWidth < 1240, 'badge sits near the upper-right edge with a safe margin');
  assert.ok(badgeY < 50 && badgeHeight < 55 && badgeWidth < 180, 'badge is much smaller than the previous version');
  assert.equal(badgeX, 1060.625);
  assert.equal(badgeY, 42.813);
  assert.equal(badgeWidth, 176.25);
  assert.equal(badgeHeight, 51.25);
  assert.match(badge[1], /rx="13\.125" fill="#E63946"/);
  assert.match(svg, /class="suki-watermark-label"[^>]*fill="#FFFFFF"[^>]*font-family="&quot;Obelix Pro&quot;, &quot;ObelixPro&quot;, &quot;Arial Black&quot;, sans-serif"[^>]*font-size="23\.125"/);
  assert.match(svg, /class="suki-watermark-bar" x="0" y="690" width="1280" height="30" fill="#E63946"/);
  assert.doesNotMatch(svg, /sukiBadgeShadow|flood-color=/);
  assert.doesNotMatch(svg, /translate\(1000 38\)|x="123\.259" y="246\.519"|<circle/);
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
