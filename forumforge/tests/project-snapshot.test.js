import test from 'node:test';
import assert from 'node:assert/strict';
import { createProjectSnapshot, readProjectSnapshot } from '../src/project-snapshot.js';

const sampleState = {
  query: 'One Piece arc débat',
  sources: [{ id: 'src-1', title: 'Discussion', url: 'https://example.test' }],
  selectedIds: ['src-1'],
  analysis: { angle: 'Un angle', ideas: [{ label: 'Indice', text: 'Détail' }], script: 'Narration' },
  script: 'Narration complète',
  scriptReady: true,
  scriptValidated: true,
  editorialTheme: 'resilience',
  contentMode: 'series',
  anime: { title: 'One Piece', synopsis: 'Synopsis', coverUrl: 'https://example.test/cover.jpg' },
  targetDurationSeconds: 180,
  stage: 'script',
  wizardStep: 'done',
  voiceReady: true,
  voiceValidated: true,
  voiceTimeline: [{ text: 'phrase', start: 0, end: 2 }],
  voicedScript: 'phrase',
  voiceArchiveSaved: true,
  imagesValidated: true,
  imageSearchDone: true,
  scenes: [{ id: 1, title: 'Plan', imageUrl: '/anime-images/one-piece/01.jpg', suggestions: ['/anime-images/one-piece/02.jpg'], videoUrl: 'blob:temporary-clip', videoFilename: 'episode-cut.mp4' }, { id: 2, imageUrl: 'blob:temporary', narration: 'suite' }],
  videoTitle: 'Titre vidéo',
  renderedMusicVolume: 0.08,
  musicVolume: 0.1,
};

test('project snapshot stores every validated production step and serializable scene assets', () => {
  const snapshot = createProjectSnapshot(sampleState);
  assert.equal(snapshot.version, 2);
  assert.equal(snapshot.anime.title, 'One Piece');
  assert.equal(snapshot.scriptValidated, true);
  assert.equal(snapshot.editorialTheme, 'resilience');
  assert.equal(snapshot.contentMode, 'series');
  assert.equal(snapshot.voiceValidated, true);
  assert.equal(snapshot.imagesValidated, true);
  assert.equal(snapshot.wizardStep, 'done');
  assert.equal(snapshot.voiceArchiveSaved, true);
  assert.equal(snapshot.scenes[0].imageUrl, '/anime-images/one-piece/01.jpg');
  assert.equal(snapshot.scenes[0].videoUrl, '');
  assert.equal(snapshot.scenes[0].videoFilename, 'episode-cut.mp4');
  assert.equal(snapshot.scenes[1].imageUrl, '');
  assert.doesNotThrow(() => JSON.stringify(snapshot));
});

test('versioned project snapshot round-trips sources, analysis, scenes and timing data', () => {
  const entry = { id: 'gen-1', anime: 'One Piece', script: 'legacy script', snapshot: createProjectSnapshot(sampleState) };
  const restored = readProjectSnapshot(entry);
  assert.deepEqual(restored.sources, sampleState.sources);
  assert.deepEqual(restored.selectedIds, sampleState.selectedIds);
  assert.deepEqual(restored.analysis, sampleState.analysis);
  assert.deepEqual(restored.voiceTimeline, sampleState.voiceTimeline);
  assert.deepEqual(restored.scenes, entry.snapshot.scenes);
  assert.equal(restored.targetDurationSeconds, 180);
  assert.equal(restored.videoTitle, 'Titre vidéo');
  assert.equal(restored.editorialTheme, 'resilience');
  assert.equal(restored.contentMode, 'series');
});

test('legacy philosophy snapshots restore the new default music while new snapshots preserve an explicit mute', () => {
  const legacy = { ...createProjectSnapshot({ ...sampleState, contentMode: 'general' }), version: 1, musicVolume: 0 };
  const migrated = readProjectSnapshot({ id: 'gen-old-philosophy', snapshot: legacy });
  assert.equal(migrated.version, 2);
  assert.equal(migrated.musicVolume, 0.08);

  const muted = createProjectSnapshot({ ...sampleState, contentMode: 'general', musicVolume: 0 });
  const restored = readProjectSnapshot({ id: 'gen-muted-philosophy', snapshot: muted });
  assert.equal(restored.musicVolume, 0);
});

test('general editorial mode survives snapshot round-trip without assigning one anime series', () => {
  const general = { ...sampleState, contentMode: 'general', anime: { title: 'Anime mixte' } };
  const snapshot = createProjectSnapshot(general);
  const restored = readProjectSnapshot({ id: 'gen-general', anime: 'Anime mixte', snapshot });
  assert.equal(restored.contentMode, 'general');
  assert.equal(restored.anime.title, 'Anime mixte');
  assert.equal(restored.editorialTheme, 'resilience');
});

test('legacy entries without a snapshot remain restorable as script-only projects', () => {
  const restored = readProjectSnapshot({
    id: 'old-1', anime: 'Naruto', query: 'Naruto discussion', sourceTitle: 'Forum thread',
    sourceUrl: 'https://example.test/thread', angle: 'Un angle', script: 'Ancien script', durationSeconds: 90,
  });
  assert.equal(restored.version, 0);
  assert.equal(restored.anime.title, 'Naruto');
  assert.equal(restored.script, 'Ancien script');
  assert.equal(restored.scriptReady, true);
  assert.equal(restored.scriptValidated, false);
  assert.equal(restored.editorialTheme, '');
  assert.equal(restored.contentMode, 'series');
  assert.equal(restored.voiceReady, false);
  assert.deepEqual(restored.sources, [{ id: 'old-1', title: 'Forum thread', url: 'https://example.test/thread', anime: 'Naruto' }]);
});
