export const SUKI_LABEL = 'SukiAMV';
export const SUKI_RED = '#E63946';

// Outlines traced from the original transparent watermark WebP (2048 x 1152).
// The nine contours include all seven glyphs and the two counters in the A's.
// Keeping paths in master-frame coordinates makes browser and FFmpeg renders
// independent of installed fonts and font rasterizers.
export const SUKI_GLYPH_PATH = [
  'M1750 125.22 L1744 125.83 L1737 125.32 L1732.42 123 L1729.67 119 L1728.96 115 L1730 114.56 L1738 114.45 L1739.8 118 L1743 119.51 L1746 119.29 L1748 116.91 L1747 113.98 L1735.16 110 L1730.82 106 L1729.97 103 L1730.59 99 L1733 95.7 L1737 93.49 L1744 92.81 L1750 93.62 L1754 95.92 L1756 99.02 L1756.51 102 L1755 102.56 L1748 102.67 L1746 99.98 L1743 98.73 L1739.59 100 L1739.53 102 L1741 103.24 L1751 105.83 L1754 107.45 L1757.24 111 L1757.33 119 L1754 123.22 Z',
  'M1819 125.31 L1810 125.46 L1805 116.62 L1801.83 119 L1801 125.48 L1792.49 125 L1792.4 95 L1793 93.55 L1801.44 94 L1802 109.3 L1808 102.3 L1818 102.47 L1811.34 111 Z',
  'M1831 99.42 L1823 99.45 L1822.54 94 L1831 93.51 Z',
  'M1869 125.37 L1860 125.48 L1859 125 L1857 120.19 L1856 120.07 L1847 120.08 L1844 125.43 L1834.67 125 L1844.6 98 L1847 93.5 L1857.64 94 L1868.38 122 Z',
  'M1908 125.33 L1900.5 125 L1900 103.68 L1894.41 125 L1887 125.39 L1881 103.17 L1880.57 125 L1873 125.42 L1872.61 94 L1885 93.52 L1886.4 96 L1889.71 110 L1891 110.86 L1895.48 94 L1908 93.56 Z',
  'M1934 125.47 L1923.52 125 L1912 93.7 L1922.21 94 L1929 115.21 L1930.41 113 L1936.21 94 L1938 93.41 L1946.39 94 L1935.33 124 Z',
  'M1786 125.5 L1779 125.44 L1778 122.62 L1773 125.67 L1768 125.78 L1765 124.35 L1762.59 120 L1763 102.39 L1771 102.3 L1771.54 117 L1774 118.87 L1776 118.53 L1777.46 117 L1778.15 103 L1779 102.25 L1784 102.07 L1786.82 103 L1786.89 124 Z',
  'M1831 125.44 L1822.5 125 L1823 102.26 L1831 102.33 L1831.46 103 Z',
  'M1855.14 113 L1852 103.06 L1848.86 113 Z',
].join(' ');

const MASTER_WIDTH = 2048;
const MASTER = Object.freeze({
  badgeX: 1697,
  badgeY: 68.5,
  badgeWidth: 282,
  badgeHeight: 82,
  badgeRadius: 21,
  textX: 1730,
  textBaselineY: 126,
  barHeight: 48,
});

let cachedSukiGlyphPath;

function getSukiGlyphPath() {
  if (typeof Path2D === 'undefined') throw new Error('Ce navigateur ne prend pas en charge Path2D pour dessiner le watermark.');
  cachedSukiGlyphPath ||= new Path2D(SUKI_GLYPH_PATH);
  return cachedSukiGlyphPath;
}

export function getSukiWatermarkLayout(width, height) {
  const scale = Number(width) / MASTER_WIDTH;
  const barHeight = MASTER.barHeight * scale;
  return {
    scale,
    x: MASTER.badgeX * scale,
    y: MASTER.badgeY * scale,
    badgeHeight: MASTER.badgeHeight * scale,
    badgeRadius: MASTER.badgeRadius * scale,
    badgeWidth: MASTER.badgeWidth * scale,
    textX: MASTER.textX * scale,
    textBaselineY: MASTER.textBaselineY * scale,
    barHeight,
    barY: Number(height) - barHeight,
  };
}

export function drawSukiWatermark(context, width, height) {
  if (!context || !Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) return;
  const layout = getSukiWatermarkLayout(width, height);
  const right = layout.x + layout.badgeWidth;
  const bottom = layout.y + layout.badgeHeight;
  const radius = Math.min(layout.badgeRadius, layout.badgeWidth / 2, layout.badgeHeight / 2);
  context.save();
  context.beginPath();
  context.moveTo(layout.x + radius, layout.y);
  context.lineTo(right - radius, layout.y);
  context.arcTo(right, layout.y, right, layout.y + radius, radius);
  context.lineTo(right, bottom - radius);
  context.arcTo(right, bottom, right - radius, bottom, radius);
  context.lineTo(layout.x + radius, bottom);
  context.arcTo(layout.x, bottom, layout.x, bottom - radius, radius);
  context.lineTo(layout.x, layout.y + radius);
  context.arcTo(layout.x, layout.y, layout.x + radius, layout.y, radius);
  context.closePath();
  context.fillStyle = SUKI_RED;
  context.fill();
  context.save();
  context.scale(layout.scale, layout.scale);
  context.fillStyle = '#FFFFFF';
  context.fill(getSukiGlyphPath(), 'evenodd');
  context.restore();
  context.fillStyle = SUKI_RED;
  context.fillRect(0, layout.barY, width, layout.barHeight);
  context.restore();
}

function fmt(value) {
  return Number(value.toFixed(3));
}

export function buildSukiWatermarkSvg(width, height) {
  if (!Number.isFinite(Number(width)) || !Number.isFinite(Number(height)) || width <= 0 || height <= 0) return '';
  const layout = getSukiWatermarkLayout(Number(width), Number(height));
  return `<rect class="suki-watermark-badge" x="${fmt(layout.x)}" y="${fmt(layout.y)}" width="${fmt(layout.badgeWidth)}" height="${fmt(layout.badgeHeight)}" rx="${fmt(layout.badgeRadius)}" fill="${SUKI_RED}"/><path class="suki-watermark-label" d="${SUKI_GLYPH_PATH}" transform="scale(${fmt(layout.scale)})" fill="#FFFFFF" fill-rule="evenodd"/><rect class="suki-watermark-bar" x="0" y="${fmt(layout.barY)}" width="${fmt(Number(width))}" height="${fmt(layout.barHeight)}" fill="${SUKI_RED}"/>`;
}
