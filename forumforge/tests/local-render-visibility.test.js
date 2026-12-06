import assert from 'node:assert/strict';
import test from 'node:test';
import { createLocalRenderClock } from '../src/local-render-visibility.js';

test('the local render clock continues to request frames without visibility state', async () => {
  const previousWindow = globalThis.window;
  globalThis.window = globalThis;
  let frames = 0;
  const clock = createLocalRenderClock({ onTick: () => { frames += 1; }, intervalMs: 5 });
  clock.start();
  await new Promise((resolve) => setTimeout(resolve, 22));
  clock.stop();
  globalThis.window = previousWindow;
  assert.ok(frames >= 2, `expected background frame requests, got ${frames}`);
});

test('stopping the local render clock prevents further frame requests', async () => {
  const previousWindow = globalThis.window;
  globalThis.window = globalThis;
  let frames = 0;
  const clock = createLocalRenderClock({ onTick: () => { frames += 1; }, intervalMs: 5 });
  clock.start();
  await new Promise((resolve) => setTimeout(resolve, 12));
  clock.stop();
  const stoppedAt = frames;
  await new Promise((resolve) => setTimeout(resolve, 15));
  globalThis.window = previousWindow;
  assert.equal(frames, stoppedAt);
});
