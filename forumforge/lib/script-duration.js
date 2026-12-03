import { spokenNarration } from './narration-text.js';

export const DEFAULT_NARRATION_WPM = 140;
const DEFAULT_WPM = DEFAULT_NARRATION_WPM;
const BRIDGES = [
  'That distinction is worth staying with for a moment.',
  'Look at the debate from another angle, and the same tension appears again.',
  'This is where the subject becomes more precise for the audience.',
  'The important point is not to force one answer, but to understand what the argument reveals.',
  'Returning to that detail helps us see why people continue to discuss it.',
];

export function targetWordCount(durationSeconds, wordsPerMinute = DEFAULT_WPM) {
  const seconds = Number(durationSeconds);
  const wpm = Number(wordsPerMinute);
  if (!Number.isFinite(seconds) || !Number.isFinite(wpm) || seconds <= 0 || wpm <= 0) return 1;
  return Math.max(1, Math.round(seconds * wpm / 60));
}

export function minimumNarrationWords(durationSeconds, wordsPerMinute = DEFAULT_NARRATION_WPM, marginSeconds = 10) {
  const seconds = Number(durationSeconds);
  const margin = Number(marginSeconds);
  if (!Number.isFinite(seconds) || seconds <= 0) return 1;
  return targetWordCount(Math.max(1, seconds - (Number.isFinite(margin) ? Math.max(0, margin) : 10)), wordsPerMinute);
}

export function minimumVoiceDurationSeconds(targetDurationSeconds, marginSeconds = 10) {
  const target = Number(targetDurationSeconds);
  const margin = Number(marginSeconds);
  if (!Number.isFinite(target) || target <= 0) return 0;
  return Math.max(0, target - (Number.isFinite(margin) ? Math.max(0, margin) : 10));
}

export function meetsMinimumVoiceDuration(actualSeconds, targetDurationSeconds, marginSeconds = 10) {
  const actual = Number(actualSeconds);
  return Number.isFinite(actual) && actual >= minimumVoiceDurationSeconds(targetDurationSeconds, marginSeconds);
}

export function countScriptWords(script) {
  return (String(script || '').match(/[\p{L}\p{N}]+(?:[’'.-][\p{L}\p{N}]+)*/gu) || []).length;
}

function takeWords(text, limit) {
  const words = String(text || '').trim().split(/\s+/u).filter(Boolean);
  return words.slice(0, Math.max(0, limit)).join(' ');
}

export function extendScriptToMinimumWords(script, minimumWords) {
  const cleaned = spokenNarration(script);
  const sentences = cleaned.split(/\n+/u).map((sentence) => sentence.trim()).filter(Boolean);
  if (!sentences.length) return '';
  const target = Math.max(1, Math.ceil(Number(minimumWords) || 1));
  const existingWords = countScriptWords(cleaned);
  if (existingWords >= target) return cleaned;
  const output = [...sentences];
  let words = existingWords;
  let cursor = 0;
  let bridgeIndex = 0;
  while (words < target) {
    const addition = `${BRIDGES[bridgeIndex % BRIDGES.length]} ${sentences[cursor % sentences.length]}`;
    output.push(addition);
    words += countScriptWords(addition);
    cursor += 1;
    bridgeIndex += 1;
  }
  return output.join('\n\n');
}

/**
 * The no-key demo path still needs to honour the requested speaking time.
 * It keeps the original narration intact, trims it for short targets, and
 * expands it with clearly signposted, topic-neutral analysis instead of adding
 * silence or silently returning the same short demo script for every duration.
 */
export function adaptScriptToDuration(script, durationSeconds, wordsPerMinute = DEFAULT_WPM) {
  const cleaned = spokenNarration(script);
  const sentences = cleaned.split(/\n+/u).map((sentence) => sentence.trim()).filter(Boolean);
  if (!sentences.length) return '';
  const target = targetWordCount(durationSeconds, wordsPerMinute);
  const baseWords = countScriptWords(cleaned);
  if (baseWords >= target * 0.9) {
    const kept = [];
    let words = 0;
    for (const sentence of sentences) {
      const next = countScriptWords(sentence);
      if (kept.length && words + next > target * 1.08) break;
      kept.push(sentence);
      words += next;
      if (words >= target * 0.9) break;
    }
    return kept.join(' ');
  }

  const output = [...sentences];
  let words = countScriptWords(output.join(' '));
  let cursor = 0;
  let bridgeIndex = 0;
  while (words < target * 0.96) {
    const sentence = sentences[cursor % sentences.length];
    const bridge = BRIDGES[bridgeIndex % BRIDGES.length];
    const addition = `${bridge} ${sentence}`;
    const remaining = Math.ceil(target * 1.08) - words;
    const boundedAddition = takeWords(addition, remaining);
    output.push(boundedAddition);
    words += countScriptWords(boundedAddition);
    if (!boundedAddition) break;
    cursor += 1;
    bridgeIndex += 1;
  }
  return output.join(' ');
}
