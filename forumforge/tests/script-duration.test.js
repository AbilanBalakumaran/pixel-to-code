import assert from 'node:assert/strict';
import test from 'node:test';
import { adaptScriptToDuration, countScriptWords, extendScriptToMinimumWords, meetsMinimumVoiceDuration, minimumNarrationWords, minimumVoiceDurationSeconds, targetWordCount } from '../lib/script-duration.js';

test('target word count scales with every selected duration', () => {
  assert.equal(targetWordCount(20), 47);
  assert.equal(targetWordCount(240), 560);
  assert.equal(targetWordCount(300), 700);
});

test('minimum narration words correspond to the selected duration minus ten seconds', () => {
  assert.equal(minimumNarrationWords(240), 537);
  assert.equal(minimumNarrationWords(20), 23);
  assert.equal(minimumVoiceDurationSeconds(240), 230);
  assert.equal(meetsMinimumVoiceDuration(229.99, 240), false);
  assert.equal(meetsMinimumVoiceDuration(230, 240), true);
});

test('short scripts are extended to the required word floor while sufficient scripts stay unchanged', () => {
  const source = 'The first point matters. The second point changes the debate.';
  const extended = extendScriptToMinimumWords(source, 80);
  assert.ok(countScriptWords(extended) >= 80);
  assert.match(extended, /The first point matters/);
  assert.match(extended, /The second point changes the debate/);
  assert.ok(extended.includes('\n\n'));
  assert.equal(countScriptWords(extendScriptToMinimumWords(source, 5)), countScriptWords(source));
});

test('demo narration is shortened for short videos and expanded for long videos', () => {
  const source = 'The first point matters. The second point changes the debate. The final question remains open.';
  const short = adaptScriptToDuration(source, 20);
  const long = adaptScriptToDuration(source, 300);
  assert.ok(countScriptWords(short) >= 42 && countScriptWords(short) <= 52);
  assert.ok(countScriptWords(long) >= 672 && countScriptWords(long) <= 780);
  assert.match(long, /The first point matters/);
  assert.match(long, /That distinction is worth staying with/);
});
