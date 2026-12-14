// Each track contains exactly one narration group; boundaries are measured,
// never estimated from the word count or from the old fixed storyboard.
export function trimSentenceAudio(samples, sampleRate) {
  let first = 0;
  let last = samples.length;
  while (first < last && Math.abs(samples[first]) < 0.001) first++;
  if (first === last) throw new Error('La piste audio est silencieuse ou illisible. Vérifiez le fichier puis réessayez.');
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

function normalizeVoiceLevel(samples, maxGain) {
  let sumSquares = 0;
  let peak = 0;
  for (const sample of samples) {
    sumSquares += sample * sample;
    peak = Math.max(peak, Math.abs(sample));
  }
  const rms = Math.sqrt(sumSquares / Math.max(1, samples.length));
  if (rms < 0.00001 || peak < 0.00001) return samples;
  const gain = Math.min(0.085 / rms, maxGain, 0.94 / peak);
  if (Math.abs(gain - 1) < 0.001) return samples;
  const adjusted = new Float32Array(samples.length);
  for (let index = 0; index < samples.length; index++) adjusted[index] = samples[index] * gain;
  return adjusted;
}

function normalizeGoogleVoiceLevel(samples) {
  return normalizeVoiceLevel(samples, 1.8);
}

export function prepareImportedVoiceAudio(samples, sampleRate) {
  if (!sampleRate || !samples?.length) throw new Error('Piste audio importée invalide.');
  return normalizeVoiceLevel(trimSentenceAudio(samples, sampleRate), 3);
}

export function downmixAndResampleAudioBufferInto(audioBuffer, targetSampleRate, output, destinationOffset = 0) {
  const sourceSampleRate = Number(audioBuffer?.sampleRate);
  const channelCount = Number(audioBuffer?.numberOfChannels);
  const frameCount = Number(audioBuffer?.length);
  if (!sourceSampleRate || !channelCount || !frameCount || !targetSampleRate || !output) {
    throw new Error('Piste audio importée invalide.');
  }
  const sourceChannels = Array.from({ length: channelCount }, (_, channel) => audioBuffer.getChannelData(channel));
  const outputFrameCount = Math.ceil(frameCount * targetSampleRate / sourceSampleRate);
  if (destinationOffset < 0 || destinationOffset + outputFrameCount > output.length) {
    throw new Error('Le buffer audio de destination est trop court.');
  }
  if (sourceSampleRate === targetSampleRate && channelCount === 1) {
    output.set(sourceChannels[0], destinationOffset);
    return outputFrameCount;
  }

  const sourceFramesPerOutputFrame = sourceSampleRate / targetSampleRate;
  if (Number.isInteger(sourceFramesPerOutputFrame) && sourceFramesPerOutputFrame >= 1) {
    for (let outputIndex = 0; outputIndex < outputFrameCount; outputIndex++) {
      const sourceStart = outputIndex * sourceFramesPerOutputFrame;
      const sourceEnd = Math.min(frameCount, sourceStart + sourceFramesPerOutputFrame);
      let sum = 0;
      for (let sourceIndex = sourceStart; sourceIndex < sourceEnd; sourceIndex++) {
        for (const channel of sourceChannels) sum += channel[sourceIndex];
      }
      output[destinationOffset + outputIndex] = sum / ((sourceEnd - sourceStart) * channelCount);
    }
    return outputFrameCount;
  }

  for (let outputIndex = 0; outputIndex < outputFrameCount; outputIndex++) {
    const intervalStart = outputIndex * sourceFramesPerOutputFrame;
    const intervalEnd = Math.min(frameCount, (outputIndex + 1) * sourceFramesPerOutputFrame);
    const firstSourceIndex = Math.floor(intervalStart);
    const lastSourceIndex = Math.ceil(intervalEnd);
    let weightedSum = 0;
    let totalWeight = 0;
    for (let sourceIndex = firstSourceIndex; sourceIndex < lastSourceIndex; sourceIndex++) {
      const weight = Math.min(intervalEnd, sourceIndex + 1) - Math.max(intervalStart, sourceIndex);
      if (weight <= 0) continue;
      let frameSum = 0;
      for (const channel of sourceChannels) frameSum += channel[sourceIndex];
      weightedSum += (frameSum / channelCount) * weight;
      totalWeight += weight;
    }
    output[destinationOffset + outputIndex] = totalWeight ? weightedSum / totalWeight : 0;
  }
  return outputFrameCount;
}

export function downmixAndResampleAudioBuffer(audioBuffer, targetSampleRate = 24_000) {
  const sourceSampleRate = Number(audioBuffer?.sampleRate);
  const frameCount = Number(audioBuffer?.length);
  if (!sourceSampleRate || !frameCount || !targetSampleRate) throw new Error('Piste audio importée invalide.');
  if (sourceSampleRate === targetSampleRate && audioBuffer.numberOfChannels === 1) return audioBuffer.getChannelData(0);
  const output = new Float32Array(Math.ceil(frameCount * targetSampleRate / sourceSampleRate));
  downmixAndResampleAudioBufferInto(audioBuffer, targetSampleRate, output);
  return output;
}

export function estimateNarrationTimeline(groups, duration) {
  const narration = (groups || []).map((text) => String(text || '').trim()).filter(Boolean);
  const totalDuration = Number(duration);
  if (!narration.length || !Number.isFinite(totalDuration) || totalDuration <= 0) throw new Error('Impossible d’estimer la timeline de narration.');
  const weights = narration.map((text) => Math.max(1, (text.match(/\S+/gu) || []).length));
  const totalWeight = weights.reduce((sum, weight) => sum + weight, 0);
  let elapsed = 0;
  let cumulativeWeight = 0;
  return narration.map((text, index) => {
    const start = elapsed;
    cumulativeWeight += weights[index];
    const end = index === narration.length - 1 ? totalDuration : totalDuration * cumulativeWeight / totalWeight;
    elapsed = end;
    return { text, start, end, seconds: end - start };
  });
}

function googlePauseSamples(text, sampleRate) {
  const ending = String(text || '').trim().replace(/["'’”»)}\]]+$/u, '');
  const seconds = /[.!?…]+$/u.test(ending) ? 0.16 : /[,;:—–]$/u.test(ending) ? 0.09 : 0.045;
  return Math.round(sampleRate * seconds);
}

export function assembleSentenceAudio(tracks, { provider = '' } = {}) {
  if (!tracks.length) throw new Error('Aucune phrase à assembler.');
  const sampleRate = tracks[0].sampleRate;
  if (!sampleRate || tracks.some((track) => track.sampleRate !== sampleRate)) throw new Error('Fréquences audio incompatibles.');
  const googleFallback = provider === 'google-translate-free';
  const prepared = tracks.map((track) => {
    const trimmed = trimSentenceAudio(track.samples, sampleRate);
    return googleFallback ? normalizeGoogleVoiceLevel(trimmed) : trimmed;
  });
  const pauses = tracks.map((track, index) => googleFallback && index < tracks.length - 1 ? googlePauseSamples(track.text, sampleRate) : 0);
  const length = prepared.reduce((sum, samples, index) => sum + samples.length + pauses[index], 0);
  const samples = new Float32Array(length);
  let offset = 0;
  const timeline = prepared.map((chunk, index) => {
    const trackStart = offset;
    const start = trackStart / sampleRate;
    samples.set(chunk, offset);
    offset += chunk.length;
    offset += pauses[index];
    return { text: tracks[index].text, start, end: offset / sampleRate, seconds: (offset - trackStart) / sampleRate };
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
