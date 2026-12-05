// Shared by the server pipeline and the UI. No provider or browser dependencies.
const STOP_WORDS = new Set(`a an and are as at be by for from he her his i in is it its of on or she that the their them they this to was we were with you your le la les un une des du de d et ou est sont être au aux avec dans sur sous par pour en ce ces cette son sa ses il elle ils elles leur leurs qui que ne pas se plus`.split(/\s+/u));

function words(value) {
  return String(value || '').normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().match(/[\p{L}\p{N}]+/gu) || [];
}

function meaningfulWords(value) {
  return words(value).filter((word) => word.length >= 3 && !STOP_WORDS.has(word));
}

function hasEditorialTheme(value) {
  return typeof value === 'string' ? Boolean(value.trim())
    : Boolean(value && typeof value === 'object' && Object.keys(value).length);
}

export function resolveVideoMatchPolicy(options = {}) {
  const contentMode = options.contentMode === 'general' ? 'general' : 'series';
  // General philosophy and explicit editorial themes may never opt out via false.
  const strictNarrationMatch = contentMode === 'general' || hasEditorialTheme(options.editorialTheme)
    || options.strictNarrationMatch === true || ['strict', 'direct', 'strictNarration'].includes(options.matchMode);
  return { contentMode, matchMode: strictNarrationMatch ? 'strict' : 'standard', strictNarrationMatch, minimumScore: strictNarrationMatch ? 0.85 : 0.55 };
}

function nonemptyStrings(value) {
  return (Array.isArray(value) ? value : []).filter((item) => typeof item === 'string' && item.trim());
}

export function narrationEvidenceCoverage(sentence, anchors) {
  const target = new Set(meaningfulWords(sentence));
  const normalizedSentence = ` ${words(sentence).join(' ')} `;
  const covered = new Set();
  for (const anchor of Array.isArray(anchors) ? anchors : []) {
    if (typeof anchor?.phrase !== 'string' || typeof anchor?.visibleEvidence !== 'string' || anchor.visibleEvidence.trim().length < 8) continue;
    const phrase = words(anchor.phrase).join(' ');
    // Anchors must actually quote the local narration, not the global topic.
    if (!phrase || !normalizedSentence.includes(` ${phrase} `)) continue;
    for (const word of meaningfulWords(anchor.phrase)) if (target.has(word)) covered.add(word);
  }
  return target.size ? covered.size / target.size : 0;
}

export function evaluateVideoMatch(match, options = {}) {
  const policy = resolveVideoMatchPolicy(options);
  const reasons = [];
  const score = typeof match?.score === 'number' && Number.isFinite(match.score) ? match.score : -1;
  if (score < policy.minimumScore || score > 1) reasons.push('score_below_threshold');
  if (typeof match?.start !== 'number' || typeof match?.end !== 'number' || !Number.isFinite(match.start) || !Number.isFinite(match.end)
    || match.start < 0 || match.end - match.start < 2 || match.end - match.start > 8) reasons.push('invalid_time_range');
  if (!String(match?.description || '').trim() || !String(match?.reason || '').trim()) reasons.push('missing_description');

  let effectiveScore = score;
  let narrationCoverage = 0;
  if (policy.strictNarrationMatch) {
    if (match?.matchType !== 'direct') reasons.push('not_direct');
    const directness = typeof match?.directnessScore === 'number' && Number.isFinite(match.directnessScore) ? match.directnessScore : -1;
    if (directness < policy.minimumScore || directness > 1) reasons.push('insufficient_directness');
    effectiveScore = Math.min(score, directness);
    if (!['high', 'medium'].includes(match?.visualQuality)) reasons.push('insufficient_visual_quality');
    // Provenance is assigned by the analyzer, never trusted from model JSON.
    if (match?.evidenceSource !== 'video' || match?.timestampAccuracy !== 'video' || match?.timestampVerified !== true) reasons.push('unverified_timestamps');
    const evidence = match?.evidence;
    if (!['actions', 'objects', 'context'].every((key) => Array.isArray(evidence?.[key])
      && evidence[key].every((item) => typeof item === 'string' && item.trim()))) reasons.push('malformed_visible_evidence');
    if (![evidence?.actions, evidence?.objects, evidence?.context].some((items) => nonemptyStrings(items).length)) reasons.push('missing_visible_evidence');
    if (!Array.isArray(evidence?.unsupportedClaims) || evidence.unsupportedClaims.length) reasons.push('unsupported_claims');
    narrationCoverage = narrationEvidenceCoverage(options.sentence, evidence?.narrationAnchors);
    if (narrationCoverage < 0.6) reasons.push('insufficient_narration_coverage');
  }
  return { accepted: reasons.length === 0, score: effectiveScore, narrationCoverage, reasons, ...policy };
}

export function selectVideoMatches(matches, options = {}) {
  return (Array.isArray(matches) ? matches : []).map((match) => {
    const evaluation = evaluateVideoMatch(match, options);
    if (!evaluation.accepted) return null;
    return {
      ...match,
      score: Number(evaluation.score.toFixed(3)),
      ...(evaluation.strictNarrationMatch ? { narrationCoverage: Number(evaluation.narrationCoverage.toFixed(3)) } : {}),
      strictlyEligible: evaluation.strictNarrationMatch,
      // A model review is not a human review or a guarantee of factual accuracy.
      verification: evaluation.strictNarrationMatch ? 'model-verified' : 'unverified',
    };
  }).filter(Boolean).sort((left, right) => right.score - left.score).slice(0, 3);
}
