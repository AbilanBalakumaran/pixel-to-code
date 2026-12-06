import assert from 'node:assert/strict';
import test from 'node:test';
import { synthesizeBoundedNarration } from '../lib/bounded-narration-audio.js';
import { MAX_NARRATION_SEGMENT_SECONDS } from '../lib/narration.js';

test('measured overlong audio is automatically split and re-synthesized below 20 seconds', async () => {
  const original = 'un deux trois quatre cinq six sept huit neuf dix onze douze';
  const requests = [];
  const tracks = await synthesizeBoundedNarration(original, async (text, provider) => {
    requests.push({ text, provider });
    const wordCount = text.trim().split(/\s+/u).length;
    return { text, samples: new Float32Array(wordCount * 2), sampleRate: 1, provider: 'mock-voice' };
  });

  assert.ok(requests.length > 1);
  assert.ok(tracks.every((track) => track.samples.length / track.sampleRate <= MAX_NARRATION_SEGMENT_SECONDS));
  assert.deepEqual(tracks.map((track) => track.provider), tracks.map(() => 'mock-voice'));
  assert.equal(tracks.map((track) => track.text).join(' ').replace(/[,;:]/gu, ''), original);
});

test('a single indivisible overlong audio track is rejected rather than allowed through', async () => {
  await assert.rejects(
    synthesizeBoundedNarration('bonjour', async (text) => ({
      text,
      samples: new Float32Array(25),
      sampleRate: 1,
      provider: 'mock-voice',
    }), { errorMessage: 'phrase trop longue' }),
    /phrase trop longue/u,
  );
});
