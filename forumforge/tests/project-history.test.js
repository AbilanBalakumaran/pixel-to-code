import test from 'node:test';
import assert from 'node:assert/strict';
import { restoreActiveProjectHistory, selectArchivedProjectHistory } from '../src/project-history.js';

const activeDraft = {
  id: 'active-voice',
  createdAt: '2026-12-14T14:00:00.000Z',
  snapshot: { version: 2, script: 'Script sauvegardé', scriptReady: true, voiceReady: false, voiceValidated: false },
};

test('active in-progress project with a snapshot is retained and pinned first without a completed render', () => {
  const history = [
    { id: 'older-render', hasVideo: true },
    { id: 'active-voice', ...activeDraft },
    { id: 'unrecoverable', createdAt: '2026-12-14T14:30:00.000Z' },
  ];

  const archived = selectArchivedProjectHistory(history, 'active-voice');
  assert.deepEqual(archived.map((entry) => entry.id), ['active-voice', 'older-render']);
  assert.equal(archived[0].hasVideo, undefined);
  assert.equal(archived[0].snapshot.voiceReady, false);
});

test('saved active draft is merged into restored history and placed first after reload', () => {
  const staleHistory = [
    { id: 'active-voice', createdAt: activeDraft.createdAt, script: 'Ancienne version' },
    { id: 'older-render', hasVideo: true },
  ];

  const restored = restoreActiveProjectHistory(staleHistory, activeDraft);
  assert.deepEqual(restored.map((entry) => entry.id), ['active-voice', 'older-render']);
  assert.equal(restored[0].snapshot.script, 'Script sauvegardé');
  assert.equal(restored[0].hasVideo, undefined);
});

test('a saved active draft missing from history is restored as a reopenable archive entry', () => {
  const restored = restoreActiveProjectHistory([{ id: 'older-render', hasVideo: true }], activeDraft);
  const archived = selectArchivedProjectHistory(restored, '');

  assert.equal(archived[0].id, 'active-voice');
  assert.equal(archived[0].snapshot.voiceReady, false);
});
