import assert from 'node:assert/strict';
import test from 'node:test';
import { applyOpeningVariant, isOpeningVariantSelected, normalizeOpeningVariants } from '../lib/opening-variants.js';

const variants = [
  'You know the moment when a plan falls apart.',
  'Picture getting a result you did not expect.',
  'A setback is information, not a verdict.',
  'What can this mistake teach you?',
  'Look at what happened before you judge yourself.',
];

test('opening variants are trimmed, deduplicated and capped at five', () => {
  assert.deepEqual(normalizeOpeningVariants([...variants, variants[0], '  ']), variants);
});

test('applying another opening preserves every character after the original opening, including the ending', () => {
  const bodyAndEnding = ' The body develops the idea. Today, try one small next step.';
  const script = `${variants[0]}${bodyAndEnding}`;
  const changed = applyOpeningVariant(script, variants, 3);
  assert.equal(changed, `${variants[3]}${bodyAndEnding}`);
});

test('a second selection can replace the variant that is already active', () => {
  const bodyAndEnding = '\n\nThe body stays here.\n\nToday, take one step.';
  const firstChoice = applyOpeningVariant(`${variants[0]}${bodyAndEnding}`, variants, 1);
  const secondChoice = applyOpeningVariant(firstChoice, variants, 4);
  assert.equal(secondChoice, `${variants[4]}${bodyAndEnding}`);
});

test('opening selection handles narration that separates sentences with paragraph breaks', () => {
  const script = `${variants[0]}\n\nThe body continues.\n\nToday, take one step.`;
  assert.equal(isOpeningVariantSelected(script, variants, 0), true);
  assert.equal(applyOpeningVariant(script, variants, 2), `${variants[2]}\n\nThe body continues.\n\nToday, take one step.`);
});

test('opening selection leaves a manually edited script unchanged when the original opening is no longer a prefix', () => {
  const script = 'A manually rewritten opening. The remainder must not be guessed or replaced.';
  assert.equal(applyOpeningVariant(script, variants, 2), script);
});
