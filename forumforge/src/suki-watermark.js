export const SUKI_LABEL = 'SukiAMV';
export const SUKI_RED = '#E63946';
export const SUKI_FONT_FAMILY = '"Obelix Pro", "ObelixPro", "Arial Black", sans-serif';
const SVG_FONT_FAMILY = SUKI_FONT_FAMILY.replaceAll('"', '&quot;');

// Layout measured from framewatermarksukiamv.webp (2048 x 1152).
// The exact brand red is taken from AutoShort's drawBrandBadge implementation.
const MASTER_WIDTH = 2048;
const MASTER = Object.freeze({
  badgeX: 1697,
  badgeY: 68.5,
  badgeWidth: 282,
  badgeHeight: 82,
  badgeRadius: 21,
  textX: 1730,
  textBaselineY: 126,
  textScaleY: 0.82,
  textSize: 37,
  barHeight: 48,
});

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
    textScaleY: MASTER.textScaleY,
    textSize: MASTER.textSize * scale,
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
  context.fillStyle = '#FFFFFF';
  context.font = `700 ${layout.textSize}px ${SUKI_FONT_FAMILY}`;
  context.textAlign = 'left';
  context.textBaseline = 'alphabetic';
  context.save();
  context.translate(0, layout.textBaselineY * (1 - layout.textScaleY));
  context.scale(1, layout.textScaleY);
  context.fillText(SUKI_LABEL, layout.textX, layout.textBaselineY);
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
  const textTranslationY = layout.textBaselineY * (1 - layout.textScaleY);
  return `<rect class="suki-watermark-badge" x="${fmt(layout.x)}" y="${fmt(layout.y)}" width="${fmt(layout.badgeWidth)}" height="${fmt(layout.badgeHeight)}" rx="${fmt(layout.badgeRadius)}" fill="${SUKI_RED}"/><text class="suki-watermark-label" x="${fmt(layout.textX)}" y="${fmt(layout.textBaselineY)}" transform="translate(0 ${fmt(textTranslationY)}) scale(1 ${layout.textScaleY})" fill="#FFFFFF" font-family="${SVG_FONT_FAMILY}" font-size="${fmt(layout.textSize)}" font-weight="700" text-anchor="start">${SUKI_LABEL}</text><rect class="suki-watermark-bar" x="0" y="${fmt(layout.barY)}" width="${fmt(width)}" height="${fmt(layout.barHeight)}" fill="${SUKI_RED}"/>`;
}
