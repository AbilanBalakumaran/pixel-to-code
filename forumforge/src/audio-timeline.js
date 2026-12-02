// Each track contains exactly one narration group; boundaries are measured,
// never estimated from the word count or from the old fixed storyboard.
export function trimSentenceAudio(samples, sampleRate) {
  let first = 0;
  let last = samples.length;
  while (first < last && Math.abs(samples[first]) < 0.001) first++;
  if (first === last) throw new Error('Gemini a renvoyé une phrase silencieuse. Réessayez la voix off.');
  while (last > first && Math.abs(samples[last - 1]) < 0.001) last--;
  // Keep a generous guard around the detected speech: quiet consonants and
  // natural breaths must survive, while excessive leading/trailing silence is reduced.
  const start = Math.max(0, first - Math.round(sampleRate * 0.06));
  const end = Math.min(samples.length, last + Math.round(sampleRate * 0.1));
  const trimmed = samples.slice(start, end);
  // A very short edge ramp suppresses discontinuity clicks without inserting
  // samples or moving the measured sentence boundaries.
  const fadeSamples = Math.min(Math.round(sampleRate * 0.003), Math.floor(trimmed.length / 2));
  for (let index = 0; index < fadeSamples; index++) {
    const gain = (index + 1) / fadeSamples;
    trimmed[index] *= gain;
    trimmed[trimmed.length - 1 - index] *= gain;
  }
  return trimmed;
}

export function assembleSentenceAudio(tracks) {
  if (!tracks.length) throw new Error('Aucune phrase à assembler.');
  const sampleRate = tracks[0].sampleRate;
  if (!sampleRate || tracks.some((track) => track.sampleRate !== sampleRate)) throw new Error('Fréquences audio incompatibles.');
  const prepared = tracks.map((track) => trimSentenceAudio(track.samples, sampleRate));
  const length = prepared.reduce((sum, samples) => sum + samples.length, 0);
  const samples = new Float32Array(length);
  let offset = 0;
  const timeline = prepared.map((chunk, index) => {
    const start = offset / sampleRate;
    samples.set(chunk, offset);
    offset += chunk.length;
    return { text: tracks[index].text, start, end: offset / sampleRate, seconds: chunk.length / sampleRate };
  });
  return { samples, sampleRate, timeline, duration: length / sampleRate };
}

export function encodeMonoWav(samples, sampleRate) {
  const buffer = new ArrayBuffer(44 + samples.length * 2);
  const view = new DataView(buffer);
  const writeText = (text, offset) => [...text].forEach((character, index) => view.setUint8(offset + index, character.charCodeAt(0)));
  writeText('RIFF', 0); view.setUint32(4, buffer.byteLength - 8, true);
  writeText('WAVE', 8); writeText('fmt ', 12); view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true); view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true); view.setUint16(34, 16, true);
  writeText('data', 36); view.setUint32(40, samples.length * 2, true);
  samples.forEach((sample, index) => {
    const value = Math.max(-1, Math.min(1, sample));
    view.setInt16(44 + index * 2, Math.round(value * (value < 0 ? 32768 : 32767)), true);
  });
  return buffer;
}

export function shotAtTime(timeline, seconds) {
  if (!timeline.length) return { index: 0, progress: 0 };
  const found = timeline.findIndex((shot) => seconds < shot.end);
  const index = found < 0 ? timeline.length - 1 : found;
  const shot = timeline[index];
  const progress = Math.max(0, Math.min(1, (seconds - shot.start) / (shot.end - shot.start)));
  return { index, progress };
}
