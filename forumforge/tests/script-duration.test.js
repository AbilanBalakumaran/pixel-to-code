import assert from 'node:assert/strict';
import test from 'node:test';
import { adaptScriptToDuration, countScriptWords, hasRepeatedNarrationSentences, meetsMinimumVoiceDuration, minimumNarrationWords, minimumVoiceDurationSeconds, targetWordCount } from '../lib/script-duration.js';

test('target word count scales with every selected duration', () => {
  assert.equal(targetWordCount(20), 47);
  assert.equal(targetWordCount(240), 560);
  assert.equal(targetWordCount(300), 700);
});

test('minimum narration words correspond to the selected duration minus ten seconds', () => {
  assert.equal(minimumNarrationWords(240), 537);
  assert.equal(minimumNarrationWords(20), 23);
  assert.equal(minimumVoiceDurationSeconds(240), 230);
  assert.equal(meetsMinimumVoiceDuration(228.99, 240), false);
  assert.equal(meetsMinimumVoiceDuration(229, 240), true);
  assert.equal(meetsMinimumVoiceDuration(229.99, 240), true);
  assert.equal(meetsMinimumVoiceDuration(230, 240), true);
});

test('short scripts remain short rather than being cyclically padded', () => {
  const source = 'The first point matters. The second point changes the debate.';
  const adapted = adaptScriptToDuration(source, 300);
  assert.equal(countScriptWords(adapted), countScriptWords(source));
  assert.match(adapted, /The first point matters/);
  assert.match(adapted, /The second point changes the debate/);
  assert.equal(hasRepeatedNarrationSentences(adapted), false);
});

test('demo narration is trimmed for a short target but never expanded for a long target', () => {
  const manyDistinctSentences = Array.from({ length: 100 }, (_, index) => `Point ${index + 1} adds a fresh detail to the discussion.`).join(' ');
  const short = adaptScriptToDuration(manyDistinctSentences, 20);
  const long = adaptScriptToDuration('The first point matters. The second point changes the debate. The final question remains open.', 300);
  assert.ok(countScriptWords(short) >= 42 && countScriptWords(short) <= 52);
  assert.ok(countScriptWords(short) < countScriptWords(manyDistinctSentences));
  assert.equal(countScriptWords(long), 15);
  assert.equal(hasRepeatedNarrationSentences(short), false);
});

test('identical narration sentences are detected but distinct sentences are accepted', () => {
  assert.equal(hasRepeatedNarrationSentences('The same point matters for every fan. Another angle changes the debate. The same point matters for every fan.'), true);
  assert.equal(hasRepeatedNarrationSentences('One idea starts the discussion. Another example makes the contrast clearer.'), false);
});
