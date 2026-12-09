import test from 'node:test';
import assert from 'node:assert/strict';
import { allocateUniqueSakugabooruSuggestions, firstSakugabooruSuggestionAssignments } from '../src/sakugabooru-clips.js';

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

test('the bulk action can apply the first suggestion to an already populated, unlocked scene', () => {
  const scenes = [
    { id: 1, videoUrl: '/selected.mp4', videoSource: 'sakugabooru', videoClipId: 'old' },
    { id: 2, videoUrl: '/locked.mp4', videoLocked: true },
  ];
  const suggestions = { '1': [{ id: 'new' }], '2': [{ id: 'locked-choice' }] };

  assert.deepEqual(firstSakugabooruSuggestionAssignments(scenes, suggestions, { includeExisting: true }), [
    { sceneId: 1, clip: { id: 'new' } },
  ]);
});

test('each phase receives three eligible clips when the catalog has enough, prioritizing its theme', () => {
  const scene = { id: 1, title: 'Leçon à l’école' };
  const clips = [
    { id: 'school', tags: ['school', 'character_acting'], durationSeconds: 12 },
    { id: 'portrait', tags: ['portrait'], durationSeconds: 12 },
    { id: 'landscape', tags: ['landscape'], durationSeconds: 12 },
    { id: 'food', tags: ['food'], durationSeconds: 12 },
  ];
  const suggestions = allocateUniqueSakugabooruSuggestions([scene], clips, { limit: 3 });

  assert.equal(suggestions['1'].length, 3);
  assert.equal(suggestions['1'][0].id, 'school');
});
