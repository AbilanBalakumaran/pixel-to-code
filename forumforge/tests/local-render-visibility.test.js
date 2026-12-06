import assert from 'node:assert/strict';
import test from 'node:test';
import { createLocalRenderVisibilityHandler } from '../src/local-render-visibility.js';

function createRenderHarness() {
  const events = [];
  const documentState = { hidden: false };
  const recorder = {
    state: 'recording',
    pause() { events.push('recorder:pause'); this.state = 'paused'; },
    resume() { events.push('recorder:resume'); this.state = 'recording'; },
  };
  const audioContext = {
    state: 'running',
    async suspend() { events.push('audio:suspend'); this.state = 'suspended'; },
    async resume() { events.push('audio:resume'); this.state = 'running'; },
  };
  const media = {
    ended: false,
    pause() { events.push('video:pause'); },
    async play() { events.push('video:play'); },
  };
  const handleVisibilityChange = createLocalRenderVisibilityHandler({
    getHidden: () => documentState.hidden,
    recorder,
    audioContext,
    getActiveMedia: () => media,
    pauseAnimation: () => events.push('animation:pause'),
    resumeAnimation: () => events.push('animation:resume'),
    drawFrame: () => events.push('frame:draw'),
    pauseWatchdog: () => events.push('watchdog:pause'),
    resumeWatchdog: () => events.push('watchdog:resume'),
    onPaused: () => events.push('status:paused'),
    onResumed: () => events.push('status:resumed'),
  });
  return { events, documentState, recorder, audioContext, handleVisibilityChange };
}

test('hiding the tab pauses the local recorder, audio clock, active clip and watchdog', async () => {
  const harness = createRenderHarness();
  harness.documentState.hidden = true;
  await harness.handleVisibilityChange();

  assert.equal(harness.recorder.state, 'paused');
  assert.equal(harness.audioContext.state, 'suspended');
  assert.deepEqual(harness.events, [
    'animation:pause',
    'watchdog:pause',
    'video:pause',
    'recorder:pause',
    'audio:suspend',
    'status:paused',
  ]);
});

test('returning to the tab resumes audio/video together, redraws and restarts timing', async () => {
  const harness = createRenderHarness();
  harness.documentState.hidden = true;
  await harness.handleVisibilityChange();
  harness.documentState.hidden = false;
  await harness.handleVisibilityChange();

  assert.equal(harness.recorder.state, 'recording');
  assert.equal(harness.audioContext.state, 'running');
  assert.deepEqual(harness.events.slice(-7), [
    'audio:resume',
    'video:play',
    'recorder:resume',
    'animation:resume',
    'frame:draw',
    'watchdog:resume',
    'status:resumed',
  ]);
});

test('repeated visibility events do not pause or resume the same render twice', async () => {
  const harness = createRenderHarness();
  harness.documentState.hidden = true;
  await harness.handleVisibilityChange();
  await harness.handleVisibilityChange();
  harness.documentState.hidden = false;
  await harness.handleVisibilityChange();
  await harness.handleVisibilityChange();

  assert.equal(harness.events.filter((event) => event === 'recorder:pause').length, 1);
  assert.equal(harness.events.filter((event) => event === 'recorder:resume').length, 1);
  assert.equal(harness.events.filter((event) => event === 'frame:draw').length, 1);
});

test('a stopped recorder is not resumed after the tab becomes visible', async () => {
  const harness = createRenderHarness();
  harness.documentState.hidden = true;
  await harness.handleVisibilityChange();
  harness.recorder.state = 'inactive';
  harness.documentState.hidden = false;
  await harness.handleVisibilityChange();

  assert.equal(harness.events.includes('recorder:resume'), false);
  assert.equal(harness.events.includes('animation:resume'), false);
});
