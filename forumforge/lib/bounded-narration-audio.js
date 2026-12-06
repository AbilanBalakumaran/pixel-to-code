import { MAX_NARRATION_SEGMENT_SECONDS, splitNarrationGroup } from './narration.js';

/**
 * Synthesize a phrase and recursively re-synthesize smaller pieces until every
 * returned audio track is within the measured-duration limit.
 */
export async function synthesizeBoundedNarration(text, requestTrack, {
  maxSeconds = MAX_NARRATION_SEGMENT_SECONDS,
  maxDepth = 8,
  provider = null,
  onSplit = () => {},
  onComplete = () => {},
  errorMessage = `Une phrase vocale dépasse ${MAX_NARRATION_SEGMENT_SECONDS} secondes et ne peut pas être découpée davantage.`,
  depth = 0,
} = {}) {
  const track = await requestTrack(text, provider);
  const duration = track.samples.length / track.sampleRate;
  if (duration <= maxSeconds) {
    onComplete(track);
    return [track];
  }

  const wordCount = (String(text).trim().match(/\S+/gu) || []).length;
  const pieces = splitNarrationGroup(text, Math.max(1, Math.floor(wordCount / 2)));
  if (pieces.length < 2 || depth >= maxDepth) throw new Error(errorMessage);

  onSplit({ text, duration, pieces });
  const boundedTracks = [];
  for (const piece of pieces) {
    boundedTracks.push(...await synthesizeBoundedNarration(piece, requestTrack, {
      maxSeconds,
      maxDepth,
      provider: track.provider || provider,
      onSplit,
      onComplete,
      errorMessage,
      depth: depth + 1,
    }));
  }
  return boundedTracks;
}
