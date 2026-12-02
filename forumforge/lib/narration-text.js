import { cleanNarration } from './narration.js';

// Keep sentence segmentation reusable while the TTS provider receives plain text.
export function spokenNarration(script) {
  return cleanNarration(script).join('\n\n');
}
