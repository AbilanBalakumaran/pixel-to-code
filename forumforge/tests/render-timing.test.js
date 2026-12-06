import test from 'node:test';
import assert from 'node:assert/strict';
import { allocateCfrFrameCounts, RENDER_FPS } from '../functions/api/render-timing.js';

test('CFR allocation follows cumulative scene boundaries instead of rounding each cut upward', () => {
  const durations = [1.01, 1.01, 1.01];
  const frameCounts = allocateCfrFrameCounts(durations);

  assert.deepEqual(frameCounts, [30, 31, 30]);
  assert.equal(frameCounts.reduce((sum, count) => sum + count, 0), 91);
  assert.equal(frameCounts.reduce((sum, count) => sum + count, 0), Math.round(durations.reduce((sum, seconds) => sum + seconds, 0) * RENDER_FPS));
  const independentlyCeiledFrames = durations.reduce((sum, seconds) => sum + Math.ceil(seconds * RENDER_FPS), 0);
  assert.equal(independentlyCeiledFrames, 93);
  assert.ok(independentlyCeiledFrames > frameCounts.reduce((sum, count) => sum + count, 0));
});

test('integer-length scene durations retain their exact frame counts', () => {
  assert.deepEqual(allocateCfrFrameCounts([0.2, 0.2, 4]), [6, 6, 120]);
});

test('invalid durations and frame rates fail instead of creating malformed manifests', () => {
  assert.throws(() => allocateCfrFrameCounts([0]), /Durée invalide/);
  assert.throws(() => allocateCfrFrameCounts([Number.NaN]), /Durée invalide/);
  assert.throws(() => allocateCfrFrameCounts([0.01]), /plus courte qu’une image/);
  assert.throws(() => allocateCfrFrameCounts([1], 29.97), /cadence/i);
});
