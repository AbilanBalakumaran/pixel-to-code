export const SUKI_LABEL = 'SukiAMV';
export const SUKI_RED = '#E63946';
export const SUKI_FONT_FAMILY = '"Obelix Pro", "Arial Black", sans-serif';
const SVG_FONT_FAMILY = SUKI_FONT_FAMILY.replaceAll('"', '&quot;');
const REFERENCE_WIDTH = 1080;

export function getSukiWatermarkLayout(width, height, textWidth) {
  const scale = Number(width) / REFERENCE_WIDTH;
  const badgeHeight = 44 * scale;
  const barHeight = 24 * scale;
  const margin = 36 * scale;
  const padding = 16 * scale;
  const badgeWidth = Number(textWidth) + 2 * padding;
  const x = Number(width) - margin - badgeWidth;
  const y = 36 * scale;
  return {
    scale,
    x,
    y,
    badgeHeight,
    badgeRadius: 12 * scale,
    badgeWidth,
    textX: x + padding,
    textY: y + badgeHeight / 2 + 2 * scale,
    textSize: 24 * scale,
    shadowBlur: 10 * scale,
    shadowOffsetY: 4 * scale,
    barHeight,
    barY: Number(height) - barHeight,
  };
}

function roundedRect(context, x, y, width, height, radius) {
  const r = Math.min(radius, width / 2, height / 2);
  context.beginPath();
  context.moveTo(x + r, y);
  context.lineTo(x + width - r, y);
  context.arcTo(x + width, y, x + width, y + r, r);
  context.lineTo(x + width, y + height - r);
  context.arcTo(x + width, y + height, x + width - r, y + height, r);
  context.lineTo(x + r, y + height);
  context.arcTo(x, y + height, x, y + height - r, r);
  context.lineTo(x, y + r);
  context.arcTo(x, y, x + r, y, r);
  context.closePath();
}

export function drawSukiWatermark(context, width, height) {
  if (!context || !Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) return;
  context.save();
  const scale = width / REFERENCE_WIDTH;
  const textSize = 24 * scale;
  context.font = `700 ${textSize}px ${SUKI_FONT_FAMILY}`;
  const textWidth = context.measureText(SUKI_LABEL).width;
  const layout = getSukiWatermarkLayout(width, height, textWidth);

  context.save();
  context.shadowColor = 'rgba(0, 0, 0, 0.5)';
  context.shadowBlur = layout.shadowBlur;
  context.shadowOffsetX = 0;
  context.shadowOffsetY = layout.shadowOffsetY;
  context.fillStyle = SUKI_RED;
  roundedRect(context, layout.x, layout.y, layout.badgeWidth, layout.badgeHeight, layout.badgeRadius);
  context.fill();
  context.restore();

  context.fillStyle = '#FFFFFF';
  context.font = `700 ${layout.textSize}px ${SUKI_FONT_FAMILY}`;
  context.textAlign = 'left';
  context.textBaseline = 'middle';
  context.fillText(SUKI_LABEL, layout.textX, layout.textY);
  context.fillStyle = SUKI_RED;
  context.fillRect(0, layout.barY, width, layout.barHeight);
  context.restore();
}

function fallbackTextWidth(fontSize) {
  return fontSize * 4.46;
}

function measureSukiText(fontSize) {
  if (typeof document !== 'undefined') {
    const canvas = document.createElement('canvas');
    const context = canvas.getContext('2d');
    if (context) {
      context.font = `700 ${fontSize}px ${SUKI_FONT_FAMILY}`;
      return context.measureText(SUKI_LABEL).width;
    }
  }
  return fallbackTextWidth(fontSize);
}

function fmt(value) {
  return Number(value.toFixed(3));
}

export function buildSukiWatermarkSvg(width, height) {
  const scale = Number(width) / REFERENCE_WIDTH;
  const textSize = 24 * scale;
  const layout = getSukiWatermarkLayout(width, height, measureSukiText(textSize));
  const filterX = -Math.max(64, layout.shadowBlur * 4);
  const filterY = -Math.max(64, layout.shadowBlur * 4);
  const filterWidth = layout.badgeWidth + Math.max(128, layout.shadowBlur * 8);
  const filterHeight = layout.badgeHeight + Math.max(128, layout.shadowBlur * 8);
  return `<defs><filter id="sukiBadgeShadow" x="${fmt(filterX)}" y="${fmt(filterY)}" width="${fmt(filterWidth)}" height="${fmt(filterHeight)}" filterUnits="userSpaceOnUse"><feGaussianBlur in="SourceAlpha" stdDeviation="${fmt(layout.shadowBlur)}" result="badgeBlur"/><feOffset in="badgeBlur" dx="0" dy="${fmt(layout.shadowOffsetY)}" result="badgeOffset"/><feFlood flood-color="#000000" flood-opacity="0.5" result="badgeShadowColor"/><feComposite in="badgeShadowColor" in2="badgeOffset" operator="in" result="badgeShadow"/><feMerge><feMergeNode in="badgeShadow"/><feMergeNode in="SourceGraphic"/></feMerge></filter></defs><rect class="suki-watermark-badge" x="${fmt(layout.x)}" y="${fmt(layout.y)}" width="${fmt(layout.badgeWidth)}" height="${fmt(layout.badgeHeight)}" rx="${fmt(layout.badgeRadius)}" fill="${SUKI_RED}" filter="url(#sukiBadgeShadow)"/><text class="suki-watermark-label" x="${fmt(layout.textX)}" y="${fmt(layout.textY)}" fill="#FFFFFF" font-family="${SVG_FONT_FAMILY}" font-size="${fmt(layout.textSize)}" font-weight="700" text-anchor="start" dominant-baseline="middle">${SUKI_LABEL}</text><rect class="suki-watermark-bar" x="0" y="${fmt(layout.barY)}" width="${fmt(width)}" height="${fmt(layout.barHeight)}" fill="${SUKI_RED}"/>`;
}
