export const RENDER_FPS = 30;

/**
 * Convert scene durations to frame counts on one shared CFR timeline.
 *
 * Rounding every scene independently (especially with ceil) makes the montage
 * longer by up to one frame per cut. Instead, round cumulative boundaries and
 * assign each scene the difference from the previous boundary. The sum is then
 * exactly the rounded duration of the whole montage.
 */
export function allocateCfrFrameCounts(durations, fps = RENDER_FPS) {
  if (!Array.isArray(durations)) throw new TypeError('Les durées de scène doivent être un tableau.');
  if (!Number.isInteger(fps) || fps <= 0) throw new RangeError('La cadence doit être un entier positif.');

  let elapsedMicroseconds = 0;
  let previousFrameBoundary = 0;

  return durations.map((duration, index) => {
    const seconds = Number(duration);
    if (!Number.isFinite(seconds) || seconds <= 0) {
      throw new RangeError(`Durée invalide pour la scène ${index + 1}.`);
    }

    elapsedMicroseconds += Math.round(seconds * 1_000_000);
    const frameBoundary = Math.round((elapsedMicroseconds * fps) / 1_000_000);
    const frameCount = frameBoundary - previousFrameBoundary;
    if (frameCount < 1) {
      throw new RangeError(`La scène ${index + 1} est plus courte qu’une image à ${fps} i/s.`);
    }
    previousFrameBoundary = frameBoundary;
    return frameCount;
  });
}
