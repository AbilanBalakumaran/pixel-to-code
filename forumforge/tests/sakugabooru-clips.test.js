import test from 'node:test';
import assert from 'node:assert/strict';
import { allocateUniqueSakugabooruSuggestions, firstSakugabooruSuggestionAssignments, rankSakugabooruClips, sakugabooruMediaProxyUrl, sceneSearchTags, stableSakugabooruClipOrder, uniqueSakugabooruClipOptions } from '../src/sakugabooru-clips.js';
import { clearSakugabooruSearchCache, readSakugabooruSnapshot, SAKUGABOORU_MEDIA_CACHE_VERSION_KEY, SEARCH_COUNT_PREFIX, SEARCH_SNAPSHOT_PREFIX, saveSakugabooruSnapshot, sakugabooruSnapshotKey } from '../src/sakugabooru-search-storage.js';

test('search snapshots restore the same catalog and proposals for a generation without replacing them with empty state', () => {
  const values = new Map();
  const storage = { getItem: (key) => values.get(key) ?? null, setItem: (key, value) => values.set(key, value) };
  const key = sakugabooruSnapshotKey('generation-42', 'series', 'My Anime');
  const snapshot = {
    clips: [{ id: 'clip-1', videoUrl: 'https://example.test/1.mp4', randomOrder: 0.123 }],
    suggestionsByScene: { '1': [{ id: 'clip-1', videoUrl: 'https://example.test/1.mp4', randomOrder: 0.123 }] },
    rotatedClipIdsByScene: { '1': ['clip-old'] },
    suggestionCycleByScene: { '1': 2 },
    globalSearchCount: 1,
  };

  saveSakugabooruSnapshot(key, snapshot, storage);
  assert.deepEqual(readSakugabooruSnapshot(key, storage), snapshot);
  assert.notEqual(sakugabooruSnapshotKey('generation-43', 'series', 'My Anime'), key);
});

test('Sakugabooru clip tie-break values are stable across search recovery', () => {
  const clip = { id: 'sakugabooru-123' };
  assert.equal(stableSakugabooruClipOrder(clip), stableSakugabooruClipOrder({ ...clip }));
  assert.equal(stableSakugabooruClipOrder(clip), stableSakugabooruClipOrder({ id: clip.id }));
});

test('new phase suggestions stay visible ahead of stale saved alternatives', () => {
  const visible = uniqueSakugabooruClipOptions(
    { id: 'selected' },
    [{ id: 'new-1' }, { id: 'new-2' }, { id: 'new-3' }],
    [{ id: 'old-1' }, { id: 'old-2' }],
    ['selected-elsewhere'],
    3,
  );
  assert.deepEqual(visible.map((clip) => clip.id), ['selected', 'new-1', 'new-2']);
});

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

test('scene text produces visual search tags and strict suggestions omit unrelated defaults', () => {
  const scene = { id: 2, narration: 'La pluie tombe sur la ville pendant que les rues se vident.' };
  const tags = sceneSearchTags(scene);
  assert.ok(tags.includes('rain'));
  assert.ok(tags.includes('cityscape'));

  const ranked = rankSakugabooruClips([
    { id: 'rainy-city', tags: ['rain', 'cityscape', 'background_animation'], durationSeconds: 12, score: 1 },
    { id: 'generic-talk', tags: ['character_acting', 'dialogue'], durationSeconds: 12, score: 9999 },
  ], scene, { limit: 3, requireSceneMatch: true });
  assert.deepEqual(ranked.map((candidate) => candidate.id), ['rainy-city']);
  assert.ok(ranked[0].visualRelevance >= 2);

  const allocated = allocateUniqueSakugabooruSuggestions([scene], [
    { id: 'rainy-city', tags: ['rain', 'cityscape', 'background_animation'], durationSeconds: 12 },
    { id: 'generic-talk', tags: ['character_acting', 'dialogue'], durationSeconds: 12 },
  ], { limit: 3, requireSceneMatch: true });
  assert.deepEqual(allocated['2'].map((candidate) => candidate.id), ['rainy-city']);
});

test('scene search normalizes accented French and falls back to neutral visual categories', () => {
  assert.ok(sceneSearchTags({ narration: 'Une élève lit à l’école.' }).includes('school_life'));
  assert.deepEqual(sceneSearchTags({ narration: 'Une idée change la perception du monde.' }), [
    'character_acting', 'dialogue', 'walking', 'background_animation', 'landscape',
  ]);
});

test('clearing Sakugabooru search cache preserves project data and stores a new media version', () => {
  const values = new Map([
    [`${SEARCH_SNAPSHOT_PREFIX}generation-1`, 'saved search'],
    [`${SEARCH_COUNT_PREFIX}generation-1`, '2'],
    ['forumforge-projects', 'project data'],
    ['forumforge-selected-scenes', 'selected rushes'],
  ]);
  const storage = {
    get length() { return values.size; },
    key(index) { return [...values.keys()][index] ?? null; },
    getItem(key) { return values.get(key) ?? null; },
    setItem(key, value) { values.set(key, value); },
    removeItem(key) { values.delete(key); },
  };
  const result = clearSakugabooruSearchCache(storage);

  assert.equal(result.snapshotsRemoved, 1);
  assert.equal(result.countersRemoved, 1);
  assert.equal(values.has(`${SEARCH_SNAPSHOT_PREFIX}generation-1`), false);
  assert.equal(values.has(`${SEARCH_COUNT_PREFIX}generation-1`), false);
  assert.equal(values.get('forumforge-projects'), 'project data');
  assert.equal(values.get('forumforge-selected-scenes'), 'selected rushes');
  assert.equal(values.get(SAKUGABOORU_MEDIA_CACHE_VERSION_KEY), result.mediaCacheVersion);
});

test('media proxy URLs use the current cache version token', (t) => {
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: { getItem: (key) => key === SAKUGABOORU_MEDIA_CACHE_VERSION_KEY ? 'cache-refresh-2' : null },
  });
  t.after(() => {
    if (previous) Object.defineProperty(globalThis, 'localStorage', previous);
    else delete globalThis.localStorage;
  });
  const proxy = new URL(sakugabooruMediaProxyUrl('https://www.sakugabooru.com/data/0123456789abcdef0123456789abcdef.mp4'), 'https://forumforge.test');
  assert.equal(proxy.searchParams.get('v'), 'cache-refresh-2');
});
