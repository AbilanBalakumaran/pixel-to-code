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
