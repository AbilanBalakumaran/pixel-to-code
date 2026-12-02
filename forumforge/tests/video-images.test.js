import test from 'node:test';
import assert from 'node:assert/strict';
import { preloadSceneImages } from '../src/video-images.js';

test('preloads scenes with bounded concurrency and falls back to the next candidate', async () => {
  const scenes = [
    { id: 1, title: 'Gojo', imageUrl: 'slow', suggestions: ['backup'] },
    { id: 2, title: 'Luffy', imageUrl: 'ok' },
    { id: 3, title: 'Goku', imageUrl: 'ok-2' },
    { id: 4, title: 'Sukuna', imageUrl: 'ok-3' },
  ];
  let active = 0;
  let peak = 0;
  const images = await preloadSceneImages(scenes, async (url) => {
    active++; peak = Math.max(peak, active);
    await new Promise((resolve) => setTimeout(resolve, 3));
    active--;
    return url === 'slow' ? null : { url };
  }, 2);
  assert.equal(peak, 2);
  assert.deepEqual(images.map((image) => image.url), ['backup', 'ok', 'ok-2', 'ok-3']);
});

test('fails before capture with a precise list if all candidates for a scene fail', async () => {
  await assert.rejects(preloadSceneImages([
    { id: 1, title: 'Gojo', imageUrl: 'bad', suggestions: ['also-bad'] },
  ], async () => null), /Gojo/);
});
