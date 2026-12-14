import test from 'node:test';
import assert from 'node:assert/strict';
import { assembleSentenceAudio, downmixAndResampleAudioBuffer, encodeMonoWav, estimateNarrationTimeline, prepareImportedVoiceAudio, shotAtTime, trimSentenceAudio } from '../src/audio-timeline.js';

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

test('Google fallback adds a measured pause after punctuation and keeps the timeline aligned', () => {
  const result = assembleSentenceAudio([track('A complete sentence.', 1), track('A short clause,', 1), track('Last words.', 1)], { provider: 'google-translate-free' });
  assert.equal(result.timeline[0].seconds, 1.16);
  assert.equal(result.timeline[0].end, result.timeline[1].start);
  assert.equal(result.timeline[1].seconds, 1.09);
  assert.equal(result.timeline[1].end, result.timeline[2].start);
  assert.equal(result.duration, 3.25);
});

test('Google fallback levels quiet phrases without exceeding the peak ceiling', () => {
  const quiet = { ...track('A quiet phrase.', 1), samples: new Float32Array(1000).fill(0.025) };
  const google = assembleSentenceAudio([quiet], { provider: 'google-translate-free' });
  const other = assembleSentenceAudio([quiet], { provider: 'gemini' });
  assert.ok(Math.abs(google.samples[60]) > Math.abs(other.samples[60]));
  assert.ok(Math.max(...google.samples) <= 0.94);
});

test('downmixes stereo 48 kHz directly to mono 24 kHz and preserves existing mono buffers', () => {
  const decoded = {
    sampleRate: 48000,
    numberOfChannels: 2,
    length: 4,
    getChannelData: (channel) => [new Float32Array([0.2, 0.4, 0.6, 0.8]), new Float32Array([0.4, 0.6, 0.8, 1])][channel],
  };
  const mono = downmixAndResampleAudioBuffer(decoded, 24000);
  assert.equal(mono.length, 2);
  assert.ok(Math.abs(mono[0] - 0.4) < 1e-6);
  assert.ok(Math.abs(mono[1] - 0.8) < 1e-6);

  const existingMono = new Float32Array([0.1, 0.2]);
  const unchanged = downmixAndResampleAudioBuffer({
    sampleRate: 24000,
    numberOfChannels: 1,
    length: existingMono.length,
    getChannelData: () => existingMono,
  }, 24000);
  assert.equal(unchanged, existingMono);
});

test('fractional downsampling preserves a constant signal and exact duration', () => {
  const source = new Float32Array(441).fill(0.35);
  const output = downmixAndResampleAudioBuffer({
    sampleRate: 44100,
    numberOfChannels: 1,
    length: source.length,
    getChannelData: () => source,
  }, 24000);
  assert.equal(output.length, 240);
  assert.ok(output.every((sample) => Math.abs(sample - 0.35) < 1e-6));
});

test('imported voice trims edge silence and gently raises a quiet recording', () => {
  const samples = new Float32Array(5000);
  samples.fill(0.04, 1000, 3000);
  const prepared = prepareImportedVoiceAudio(samples, 1000);
  assert.equal(prepared.length, 2160);
  assert.ok(prepared[100] > 0.07 && prepared[100] < 0.1);
  assert.ok(Math.max(...prepared) <= 0.94);
});

test('imported narration scene durations are estimated by word count and end at the exact audio duration', () => {
  const timeline = estimateNarrationTimeline(['A short line.', 'A longer sentence with more words.'], 12);
  assert.deepEqual(timeline.map(({ start, end, seconds }) => ({ start, end, seconds })), [
    { start: 0, end: 4, seconds: 4 },
    { start: 4, end: 12, seconds: 8 },
  ]);
  assert.equal(timeline.at(-1).end, 12);
  assert.throws(() => estimateNarrationTimeline([], 10), /timeline/);
});
