import test from 'node:test';
import assert from 'node:assert/strict';
import { decodeImportedVoiceFile } from '../src/voice-file-import.js';
import { combineDecodedAudioChunks } from '../src/video-audio-extractor.js';

function makeAudioBuffer(channels, sampleRate) {
  return {
    sampleRate,
    numberOfChannels: channels.length,
    length: channels[0].length,
    getChannelData: (channel) => channels[channel],
  };
}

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

test('extracts the audio track directly before attempting real-time video playback', async () => {
  const file = { name: 'screen-recording-hevc.mov', type: 'video/quicktime', size: 10 };
  const decoded = { duration: 3 };
  const progress = [];
  let received;
  const result = await decodeImportedVoiceFile(file, {}, {
    onProgress: (message) => progress.push(message),
    videoAudioExtractor: async (selectedFile, audioContext, options) => {
      received = { selectedFile, audioContext, options };
      return decoded;
    },
  });
  assert.equal(result, decoded);
  assert.equal(received.selectedFile, file);
  assert.deepEqual(progress, ['Extraction directe de la piste audio…']);
  assert.equal(typeof received.options.onProgress, 'function');
});

test('reports clearly when a video has no audio track', async () => {
  const file = { name: 'silent-capture.mp4', type: 'video/mp4', size: 10 };
  await assert.rejects(decodeImportedVoiceFile(file, {}, {
    videoAudioExtractor: async () => { throw new Error('Aucune piste audio n’a été trouvée dans la capture vidéo.'); },
  }), /Aucune piste audio n’a été trouvée/u);
});

test('assembles stereo high-rate video audio as a mono 24 kHz track', () => {
  const stereo = makeAudioBuffer([
    new Float32Array([0.2, 0.4, 0.6, 0.8]),
    new Float32Array([0.4, 0.6, 0.8, 1]),
  ], 48000);
  let output;
  const audioContext = {
    createBuffer: (channels, length, sampleRate) => {
      output = makeAudioBuffer(Array.from({ length: channels }, () => new Float32Array(length)), sampleRate);
      return output;
    },
  };
  const result = combineDecodedAudioChunks([
    { buffer: stereo, timestamp: 0, duration: stereo.length / stereo.sampleRate },
  ], audioContext);
  assert.equal(result, output);
  assert.equal(result.sampleRate, 24000);
  assert.equal(result.numberOfChannels, 1);
  assert.equal(result.length, 2);
  assert.ok(Math.abs(result.getChannelData(0)[0] - 0.4) < 1e-6);
  assert.ok(Math.abs(result.getChannelData(0)[1] - 0.8) < 1e-6);
});

test('combines locally decoded audio chunks in timestamp order and preserves gaps', () => {
  const first = makeAudioBuffer([new Float32Array([0.1, 0.2, 0.3, 0.4])], 1000);
  const second = makeAudioBuffer([new Float32Array([0.7, 0.8])], 1000);
  let output;
  const audioContext = {
    createBuffer: (channels, length, sampleRate) => {
      output = makeAudioBuffer(Array.from({ length: channels }, () => new Float32Array(length)), sampleRate);
      return output;
    },
  };
  const result = combineDecodedAudioChunks([
    { buffer: first, timestamp: 0, duration: 0.004 },
    { buffer: second, timestamp: 0.006, duration: 0.002 },
  ], audioContext);
  assert.equal(result, output);
  assert.equal(result.length, 8);
  assert.deepEqual([...result.getChannelData(0)].map((value) => Math.round(value * 10) / 10), [0.1, 0.2, 0.3, 0.4, 0, 0, 0.7, 0.8]);
});
