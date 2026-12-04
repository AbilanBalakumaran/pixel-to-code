import test from 'node:test';
import assert from 'node:assert/strict';
import { buildNarrationScenes, avoidAdjacentDuplicates, ensureFallbackScenes, FALLBACK_SCENE_COUNT } from '../src/narration-scenes.js';

const timeline = Array.from({ length: 12 }, (_, index) => ({ text: `Narration sentence number ${index + 1}.`, start: index * 3, end: index * 3 + 3, seconds: 3 }));

test('every narration group becomes a shot instead of stretching five fixed scenes', () => {
  const scenes = buildNarrationScenes(timeline, [], 'Naruto');
  assert.equal(scenes.length, timeline.length + FALLBACK_SCENE_COUNT);
  for (let index = 0; index < timeline.length; index++) {
    assert.equal(scenes[index].narration, timeline[index].text);
    assert.equal(scenes[index].seconds, 3);
    assert.equal(scenes[index].start, timeline[index].start);
    assert.equal(scenes[index].imageUrl, '');
    if (index && scenes[index].imageUrl && scenes[index - 1].imageUrl) assert.notEqual(scenes[index].imageUrl, scenes[index - 1].imageUrl);
  }
  assert.deepEqual(scenes.slice(0, 6).map((scene) => scene.motion), ['zoom-in', 'zoom-out', 'pan-left', 'pan-right', 'drift-up', 'drift-down']);
  assert.deepEqual(scenes.slice(-5).map((scene) => scene.title), ['Phase extra 1', 'Phase extra 2', 'Phase extra 3', 'Phase extra 4', 'Phase extra 5']);
  assert.ok(scenes.slice(-5).every((scene) => scene.isFallbackScene && scene.narration === ''));
});

test('fallback scenes are always appended and preserve already assigned backup videos', () => {
  const scenes = ensureFallbackScenes([{ id: 1, narration: 'Main shot', end: 4 }, { id: 2, isFallbackScene: true, videoUrl: 'blob:backup-1' }]);
  assert.equal(scenes.length, 6);
  assert.equal(scenes[1].videoUrl, 'blob:backup-1');
  assert.deepEqual(scenes.slice(-5).map((scene) => scene.title), ['Phase extra 1', 'Phase extra 2', 'Phase extra 3', 'Phase extra 4', 'Phase extra 5']);
});

test('rebuilding a phrase without a matching local tag does not add a generic bundled image', () => {
  const scenes = buildNarrationScenes([
    { text: 'An unrelated production theory with no named character or arc.', start: 0, end: 3, seconds: 3 },
  ], [], 'Dragon Ball');
  assert.equal(scenes[0].imageUrl, '');
  assert.deepEqual(scenes[0].suggestions, []);
});

test('rebuilding an unchanged narration phrase retains its uploaded video clip', () => {
  const text = 'Keep this exact narration with its uploaded clip.';
  const scenes = buildNarrationScenes(
    [{ text, start: 0, end: 3, seconds: 3 }],
    [{ id: 1, narration: text, videoUrl: 'blob:scene-clip', videoFilename: 'scene.mp4' }],
    'Naruto',
  );
  assert.equal(scenes[0].videoUrl, 'blob:scene-clip');
  assert.equal(scenes[0].videoFilename, 'scene.mp4');
});

test('rebuilding narration cannot leak an image from a different anime', () => {
  const previous = [{ id: 1, imageUrl: 'https://example.org/one-piece.jpg', imageSource: 'search', animeContext: 'One Piece', narration: timeline[0].text }];
  const scenes = buildNarrationScenes(timeline, previous, 'Naruto');
  assert.ok(scenes.every((scene) => !scene.imageUrl));
});

test('rebuilding retains the existing same-anime image choices where no bundled library is available', () => {
  const previous = [1, 2].map((id) => ({ id, imageUrl: `https://example.org/naruto-${id}.jpg`, imageSource: 'search', animeContext: 'Naruto' }));
  const scenes = buildNarrationScenes(timeline.slice(0, 3), previous, 'Naruto');
  assert.ok(scenes.every((scene) => scene.animeContext === 'Naruto'));
  assert.notEqual(scenes[0].imageUrl, scenes[1].imageUrl);
  assert.notEqual(scenes[1].imageUrl, scenes[2].imageUrl);
});


test('fallback results cannot leave two identical neighbouring images if an alternative is available', () => {
  const scenes = [
    { id: 1, imageUrl: 'https://example.org/naruto-1.jpg', suggestions: ['https://example.org/naruto-1.jpg', 'https://example.org/naruto-2.jpg'] },
    { id: 2, imageUrl: 'https://example.org/naruto-1.jpg', suggestions: ['https://example.org/naruto-1.jpg', 'https://example.org/naruto-2.jpg'] },
  ];
  const result = avoidAdjacentDuplicates(scenes, 'Naruto');
  assert.notEqual(result[0].imageUrl, result[1].imageUrl);
  assert.equal(result[1].animeContext, 'Naruto');
  assert.equal(scenes[1].imageUrl, scenes[0].imageUrl);
});

test('fallback results remove non-adjacent duplicates across the entire storyboard', () => {
  const first = 'https://example.org/naruto-1.jpg';
  const second = 'https://example.org/naruto-2.jpg';
  const third = 'https://example.org/naruto-3.jpg';
  const scenes = [
    { id: 1, imageUrl: first, suggestions: [first] },
    { id: 2, imageUrl: second, suggestions: [second] },
    { id: 3, imageUrl: first, suggestions: [first, third] },
  ];
  const result = avoidAdjacentDuplicates(scenes, 'Naruto');
  assert.deepEqual(result.map((scene) => scene.imageUrl), [first, second, third]);
  assert.equal(scenes[2].imageUrl, first, 'the input scene list remains immutable');
});

test('a duplicate with no unique alternative is left blank instead of repeating across scenes', () => {
  const url = 'https://example.org/naruto-1.jpg';
  const result = avoidAdjacentDuplicates([
    { id: 1, imageUrl: url, suggestions: [url] },
    { id: 2, imageUrl: url, suggestions: [url] },
  ], 'Naruto');
  assert.deepEqual(result.map((scene) => scene.imageUrl), [url, '']);
});
