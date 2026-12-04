import { cleanNarration } from './narration.js';
import { spokenNarration } from './narration-text.js';

export const DEFAULT_NARRATION_WPM = 140;
const DEFAULT_WPM = DEFAULT_NARRATION_WPM;
const VOICE_DURATION_TOLERANCE_SECONDS = 1;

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
  return Number.isFinite(actual) && actual >= minimumVoiceDurationSeconds(targetDurationSeconds, marginSeconds) - VOICE_DURATION_TOLERANCE_SECONDS;
}

export function countScriptWords(script) {
  return (String(script || '').match(/[\p{L}\p{N}]+(?:[’'.-][\p{L}\p{N}]+)*/gu) || []).length;
}

export function hasRepeatedNarrationSentences(script) {
  const seen = new Set();
  for (const sentence of cleanNarration(script)) {
    const normalized = sentence.toLocaleLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
    if (countScriptWords(normalized) < 4) continue;
    if (seen.has(normalized)) return true;
    seen.add(normalized);
  }
  return false;
}

/**
 * Adapt the demonstration text only by trimming it for short targets. It never
 * pads a narration by cycling through the same sentences; long targets must be
 * met by genuinely generated content.
 */
export function adaptScriptToDuration(script, durationSeconds, wordsPerMinute = DEFAULT_WPM) {
  const cleaned = spokenNarration(script);
  if (!cleaned) return '';
  const sentences = cleanNarration(cleaned);
  const target = targetWordCount(durationSeconds, wordsPerMinute);
  const baseWords = countScriptWords(cleaned);
  if (baseWords <= target * 1.08) return cleaned;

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
