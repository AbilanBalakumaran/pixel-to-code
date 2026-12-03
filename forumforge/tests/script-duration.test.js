import assert from 'node:assert/strict';
import test from 'node:test';
import { adaptScriptToDuration, countScriptWords, targetWordCount } from '../lib/script-duration.js';

test('target word count scales with every selected duration', () => {
  assert.equal(targetWordCount(20), 47);
  assert.equal(targetWordCount(240), 560);
  assert.equal(targetWordCount(300), 700);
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
