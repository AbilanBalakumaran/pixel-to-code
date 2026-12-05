import test from 'node:test';
import assert from 'node:assert/strict';
import { firstSakugabooruSuggestionAssignments } from '../src/sakugabooru-clips.js';

test('the bulk action selects only the first distinct suggestion for each empty scene', () => {
  const scenes = [
    { id: 1 },
    { id: 2 },
    { id: 3, videoUrl: 'https://clips.example/selected.mp4' },
    { id: 4 },
  ];
  const suggestions = {
    '1': [{ id: 'a' }, { id: 'b' }],
    '2': [{ id: 'c' }, { id: 'd' }],
    '3': [{ id: 'e' }],
    '4': [],
  };

  assert.deepEqual(firstSakugabooruSuggestionAssignments(scenes, suggestions), [
    { sceneId: 1, clip: { id: 'a' } },
    { sceneId: 2, clip: { id: 'c' } },
  ]);
});

test('the bulk action cycles through suggestions for automatic clips but leaves manual and locked scenes alone', () => {
  const scenes = [
    { id: 1 },
    { id: 2, videoUrl: '/auto.mp4', videoSource: 'sakugabooru', videoClipId: 'old', videoRightsConfirmed: false },
    { id: 3, videoUrl: '/manual.mp4', videoSource: 'sakugabooru', videoClipId: 'manual', videoRightsConfirmed: true },
    { id: 4, videoUrl: '/locked.mp4', videoSource: 'sakugabooru', videoClipId: 'locked', videoRightsConfirmed: false, videoLocked: true },
  ];
  const suggestions = {
    '1': [{ id: 'a' }, { id: 'b' }],
    '2': [{ id: 'c' }, { id: 'd' }, { id: 'e' }],
    '3': [{ id: 'f' }],
    '4': [{ id: 'g' }],
  };

  assert.deepEqual(firstSakugabooruSuggestionAssignments(scenes, suggestions, {
    includeAutomatic: true,
    rotationByScene: { 1: 8, 2: 2 },
  }), [
    { sceneId: 1, clip: { id: 'a' } },
    { sceneId: 2, clip: { id: 'd' } },
  ]);
});
