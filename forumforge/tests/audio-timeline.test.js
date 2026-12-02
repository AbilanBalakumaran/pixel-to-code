import test from 'node:test';
import assert from 'node:assert/strict';
import { assembleSentenceAudio, encodeMonoWav, shotAtTime, trimSentenceAudio } from '../src/audio-timeline.js';

const track = (text, seconds) => ({ text, sampleRate: 1000, samples: new Float32Array(seconds * 1000).fill(0.1) });

test('cuts follow the actual sentence durations, including shots shorter than two seconds', () => {
  const result = assembleSentenceAudio([track('A short sentence.', 1.4), track('A longer narrated sentence.', 4.5), track('The last sentence.', 2)]);
  assert.deepEqual(result.timeline.map((item) => item.seconds), [1.4, 4.5, 2]);
  assert.equal(result.duration, 7.9);
  assert.equal(result.timeline[1].start, result.timeline[0].end);
  assert.deepEqual(shotAtTime(result.timeline, 1.4), { index: 1, progress: 0 });
  assert.equal(shotAtTime(result.timeline, 5.89).index, 1);
  assert.equal(shotAtTime(result.timeline, 5.9).index, 2);
  assert.deepEqual(shotAtTime(result.timeline, 20), { index: 2, progress: 1 });
});

test('silence is shortened conservatively without removing spoken samples', () => {
  const samples = new Float32Array(3000);
  samples.fill(0.15, 1000, 2000);
  const trimmed = trimSentenceAudio(samples, 1000);
  assert.equal(trimmed.length, 1160);
  assert.equal(trimmed[60], samples[1000]);
  assert.equal(trimmed[1059], samples[1999]);
  assert.equal(trimmed[60], samples[1000], 'the first word sample is preserved');
  assert.equal(trimmed[1059], samples[1999], 'the last word sample is preserved');
  assert.throws(() => trimSentenceAudio(new Float32Array(1000), 1000), /silencieuse/);
});

test('a three-millisecond edge fade is applied without changing segment length', () => {
  const samples = new Float32Array(10).fill(0.2);
  const trimmed = trimSentenceAudio(samples, 1000);
  assert.equal(trimmed.length, samples.length);
  assert.ok(trimmed[0] > 0 && trimmed[0] < 0.2);
  assert.equal(trimmed[1], Math.fround(0.2 * 2 / 3));
  assert.equal(trimmed[2], samples[0]);
  assert.equal(trimmed.at(-1), trimmed[0]);
  assert.equal(trimmed.at(-2), trimmed[1]);
});

test('WAV metadata and PCM bytes match the measured mono timeline', () => {
  const assembled = assembleSentenceAudio([track('A complete narrated sentence.', 2)]);
  const buffer = encodeMonoWav(assembled.samples, assembled.sampleRate);
  const view = new DataView(buffer);
  assert.equal(Buffer.from(buffer, 0, 4).toString(), 'RIFF');
  assert.equal(Buffer.from(buffer, 8, 4).toString(), 'WAVE');
  assert.equal(view.getUint16(22, true), 1);
  assert.equal(view.getUint32(24, true), 1000);
  assert.equal(view.getUint32(40, true), 4000);
  assert.equal(buffer.byteLength, 4044);
});

test('incompatible input cannot silently create a broken timeline', () => {
  assert.throws(() => assembleSentenceAudio([]), /Aucune phrase/);
  assert.throws(() => assembleSentenceAudio([track('A sentence.', 1), { ...track('Another sentence.', 1), sampleRate: 2000 }]), /incompatibles/);
});
