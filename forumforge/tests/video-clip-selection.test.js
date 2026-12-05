import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluateVideoMatch, narrationEvidenceCoverage, resolveVideoMatchPolicy, selectVideoMatches } from '../lib/video-clip-selection.js';

const sentence = 'Elle tombe puis reprend le même exercice.';
const strict = { contentMode: 'general', sentence };
function directMatch(overrides = {}) {
  return {
    start: 4, end: 8, score: 0.94, description: 'Une personne tombe puis recommence son exercice.',
    reason: 'La chute et la reprise du même exercice sont visibles.', visualQuality: 'high',
    matchType: 'direct', directnessScore: 0.91,
    evidenceSource: 'video', timestampAccuracy: 'video', timestampVerified: true,
    evidence: {
      actions: ['tomber', 'reprendre le même exercice'], objects: ['barre de gymnastique'], context: ['salle de sport'],
      narrationAnchors: [{ phrase: 'tombe puis reprend le même exercice', visibleEvidence: 'La personne chute, se relève et refait le mouvement à la même barre.' }],
      unsupportedClaims: [],
    },
    ...overrides,
  };
}

test('series remains standard by default, while philosophy flags enforce strict matching', () => {
  assert.deepEqual(resolveVideoMatchPolicy(), { contentMode: 'series', matchMode: 'standard', strictNarrationMatch: false, minimumScore: 0.55 });
  for (const options of [
    { contentMode: 'general' }, { editorialTheme: 'discipline' }, { editorialTheme: { id: 'discipline' } },
    { matchMode: 'strict' }, { strictNarrationMatch: true },
    { contentMode: 'general', strictNarrationMatch: false, matchMode: 'standard' },
  ]) {
    assert.equal(resolveVideoMatchPolicy(options).strictNarrationMatch, true);
    assert.equal(resolveVideoMatchPolicy(options).minimumScore, 0.85);
  }
  assert.equal(resolveVideoMatchPolicy({ editorialTheme: '', contentMode: 'series' }).strictNarrationMatch, false);
});

test('strict selection uses the lower of relevance and action/object/context directness', () => {
  const matches = selectVideoMatches([directMatch()], strict);
  assert.equal(matches.length, 1);
  assert.equal(matches[0].score, 0.91);
  assert.equal(matches[0].strictlyEligible, true);
  assert.equal(matches[0].verification, 'model-verified');
  assert.equal(matches[0].narrationCoverage, 1);
});

for (const [label, override, expectedReason] of [
  ['mood despite an inflated relevance score', { score: 0.99, matchType: 'mood' }, 'not_direct'],
  ['same theme or same anime only', { score: 0.99, matchType: 'thematic' }, 'not_direct'],
  ['uncertain correspondence', { matchType: 'uncertain' }, 'not_direct'],
  ['a low score', { score: 0.84 }, 'score_below_threshold'],
  ['high visual quality without narrative directness', { score: 0.99, directnessScore: 0.42 }, 'insufficient_directness'],
  ['missing model evidence fields', { evidence: undefined }, 'missing_visible_evidence'],
  ['unknown quality', { visualQuality: 'unknown' }, 'insufficient_visual_quality'],
  ['low-quality video', { visualQuality: 'low' }, 'insufficient_visual_quality'],
  ['thumbnails masquerading as a clip', { evidenceSource: 'thumbnail' }, 'unverified_timestamps'],
  ['sampled storyboard windows', { evidenceSource: 'storyboard' }, 'unverified_timestamps'],
  ['approximate boundaries', { timestampAccuracy: 'approximate' }, 'unverified_timestamps'],
  ['uninspected video timing', { timestampVerified: false }, 'unverified_timestamps'],
  ['missing time verification', { timestampVerified: undefined }, 'unverified_timestamps'],
]) {
  test(`strict selection rejects ${label}`, () => {
    const candidate = directMatch(override);
    assert.ok(evaluateVideoMatch(candidate, strict).reasons.includes(expectedReason));
    assert.deepEqual(selectVideoMatches([candidate], strict), []);
  });
}

test('one shared noun cannot cover an entire narration or replace its central action', () => {
  const candidate = directMatch();
  candidate.evidence.narrationAnchors = [{ phrase: 'exercice', visibleEvidence: 'Une personne dans une salle de sport regarde au loin.' }];
  assert.ok(evaluateVideoMatch(candidate, strict).reasons.includes('insufficient_narration_coverage'));
  assert.deepEqual(selectVideoMatches([candidate], strict), []);
});

test('unsupported narrated claims prevent selection even when the score is high', () => {
  const candidate = directMatch();
  candidate.evidence.unsupportedClaims = ['La reprise du même exercice n’est pas visible.'];
  assert.deepEqual(selectVideoMatches([candidate], strict), []);
  delete candidate.evidence.unsupportedClaims;
  assert.deepEqual(selectVideoMatches([candidate], strict), []);
});

test('narration anchors must quote the local sentence, not the editorial theme', () => {
  assert.equal(narrationEvidenceCoverage(sentence, [{ phrase: 'discipline et motivation', visibleEvidence: 'Un héros contemple le soleil couchant.' }]), 0);
  assert.equal(narrationEvidenceCoverage(sentence, [{ phrase: sentence, visibleEvidence: '' }]), 0);
  assert.equal(narrationEvidenceCoverage('Il répète cet exercice.', [{ phrase: 'repete cet exercice', visibleEvidence: 'Le personnage répète le même mouvement avec les bras.' }]), 1);
});

test('strict selection does not take the first result or fill a vacancy with mood footage', () => {
  const weak = directMatch({ score: 0.99, matchType: 'mood' });
  const good = directMatch({ start: 12, end: 16, score: 0.9 });
  assert.deepEqual(selectVideoMatches([weak, good], strict).map((item) => item.start), [12]);
  assert.deepEqual(selectVideoMatches([weak], strict), []);
  assert.deepEqual(selectVideoMatches([], strict), []);
});

test('series retains legacy match support but never returns a below-threshold first result', () => {
  const legacy = { start: 1, end: 5, score: 0.7, description: 'Visible event', reason: 'Relevant moment', visualQuality: 'medium' };
  const matches = selectVideoMatches([legacy, { ...legacy, score: 0.4 }]);
  assert.equal(matches.length, 1);
  assert.equal(matches[0].verification, 'unverified');
  assert.equal(matches[0].strictlyEligible, false);
  assert.deepEqual(selectVideoMatches([legacy], strict), []);
});

test('invalid timestamps are not suitable for selection in any mode', () => {
  for (const override of [{ start: -1 }, { start: null }, { end: Infinity }, { end: 50 }, { end: 5 }]) {
    assert.deepEqual(selectVideoMatches([directMatch(override)], strict), []);
  }
});


test('strict evidence arrays must actually be present and contain textual observations', () => {
  for (const override of [{ actions: undefined }, { context: 'motivational atmosphere' }, { objects: [null] }]) {
    const candidate = directMatch();
    Object.assign(candidate.evidence, override);
    assert.ok(evaluateVideoMatch(candidate, strict).reasons.includes('malformed_visible_evidence'));
    assert.deepEqual(selectVideoMatches([candidate], strict), []);
  }
});
