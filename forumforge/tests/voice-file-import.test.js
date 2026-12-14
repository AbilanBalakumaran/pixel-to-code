import test from 'node:test';
import assert from 'node:assert/strict';
import { decodeImportedVoiceFile } from '../src/voice-file-import.js';

test('decodes supported audio files locally and reports preparation progress', async () => {
  const data = new ArrayBuffer(8);
  const decoded = { duration: 3 };
  const progress = [];
  let received;
  const file = { name: 'narration.mp3', type: 'audio/mpeg', size: data.byteLength, arrayBuffer: async () => data };
  const result = await decodeImportedVoiceFile(file, {
    decodeAudioData: async (buffer) => { received = buffer; return decoded; },
  }, { onProgress: (message) => progress.push(message) });
  assert.equal(result, decoded);
  assert.equal(received, data);
  assert.deepEqual(progress, ['Lecture et préparation du fichier audio…']);
});

test('rejects unsupported imports with an actionable format message', async () => {
  const file = { name: 'notes.txt', type: 'text/plain', size: 10 };
  await assert.rejects(decodeImportedVoiceFile(file, {}), /MP3, WAV, M4A/u);
});

test('explains how to proceed when the current browser cannot extract a video soundtrack', async () => {
  const file = { name: 'screen-recording.mov', type: 'video/quicktime', size: 10 };
  await assert.rejects(decodeImportedVoiceFile(file, {}), /Convertissez la capture en MP3/u);
});
