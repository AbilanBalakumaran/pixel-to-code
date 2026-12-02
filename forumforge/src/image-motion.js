const MOTIONS = ['zoom-in', 'zoom-out', 'pan-left', 'pan-right', 'drift-up', 'drift-down'];
const MIN_ZOOM = 1.05;
const MAX_ZOOM = 1.14;
const PAN_ZOOM = 1.1;

/** Return a repeatable motion name for a zero-based shot index. */
export function motionForShot(index = 0) {
  const integer = Number.isFinite(index) ? Math.trunc(index) : 0;
  return MOTIONS[((integer % MOTIONS.length) + MOTIONS.length) % MOTIONS.length];
}

/**
 * Canvas drawImage destination rectangle, preserving the source aspect ratio.
 * Progress is clamped to [0, 1] and eased with smoothstep; NaN starts at 0.
 * Positive, finite dimensions are required. Pan names describe image movement,
 * not camera movement. There is no state, randomness, or animation reversal.
 */
export function imageMotionRect(imageWidth, imageHeight, canvasWidth, canvasHeight, progress = 0, index = 0) {
  if (![imageWidth, imageHeight, canvasWidth, canvasHeight]
    .every((dimension) => Number.isFinite(dimension) && dimension > 0)) {
    throw new RangeError('Image and canvas dimensions must be positive finite numbers.');
  }

  const clamped = typeof progress === 'number' && !Number.isNaN(progress)
    ? Math.min(1, Math.max(0, progress)) : 0;
  const eased = clamped * clamped * (3 - 2 * clamped);
  const motion = motionForShot(index);
  const zoom = motion === 'zoom-in' ? MIN_ZOOM + (MAX_ZOOM - MIN_ZOOM) * eased
    : motion === 'zoom-out' ? MAX_ZOOM - (MAX_ZOOM - MIN_ZOOM) * eased
      : PAN_ZOOM;
  const scale = Math.max(canvasWidth / imageWidth, canvasHeight / imageHeight) * zoom;
  const width = imageWidth * scale;
  const height = imageHeight * scale;
  const marginX = (width - canvasWidth) / 2;
  const marginY = (height - canvasHeight) / 2;
  let x = -marginX;
  let y = -marginY;

  // Keep travel subtle even when cover crops a very wide or very tall image.
  // Use at most 35% of either half-margin, leaving ample overscan at both ends.
  const travelX = Math.min(marginX * 0.35, canvasWidth * 0.03);
  const travelY = Math.min(marginY * 0.35, canvasHeight * 0.03);
  const displacement = 2 * eased - 1;
  if (motion === 'pan-left') x -= travelX * displacement;
  if (motion === 'pan-right') x += travelX * displacement;
  if (motion === 'drift-up') y -= travelY * displacement;
  if (motion === 'drift-down') y += travelY * displacement;

  return { x, y, width, height };
}
