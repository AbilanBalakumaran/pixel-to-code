import { downmixAndResampleAudioBufferInto } from './audio-timeline.js';

function createAudioAccumulator(audioContext, targetSampleRate = 24_000, expectedDuration = null) {
  let sourceSampleRate = 0;
  let outputSampleRate = 0;
  let firstTimestamp = 0;
  let finalFrame = 0;
  let samples = null;

  function ensureCapacity(requiredFrames) {
    if (requiredFrames <= samples.length) return;
    const capacity = Math.max(requiredFrames, samples.length * 2);
    const expanded = new Float32Array(capacity);
    expanded.set(samples);
    samples = expanded;
  }

  function append(chunk) {
    if (!chunk?.buffer?.length) return;
    const buffer = chunk.buffer;
    const timestamp = Number(chunk.timestamp);
    if (!Number.isFinite(timestamp)) throw new Error('Horodatage audio illisible dans la capture vidéo.');

    if (!samples) {
      sourceSampleRate = Number(buffer.sampleRate);
      if (!sourceSampleRate) throw new Error('Fréquence audio illisible dans la capture vidéo.');
      outputSampleRate = Math.min(sourceSampleRate, targetSampleRate);
      firstTimestamp = timestamp;
      const expectedFrames = Number.isFinite(expectedDuration) && expectedDuration > 0
        ? Math.ceil(expectedDuration * outputSampleRate)
        : Math.ceil(buffer.length * outputSampleRate / sourceSampleRate) * 8;
      samples = new Float32Array(Math.max(1, expectedFrames));
    }
    if (buffer.sampleRate !== sourceSampleRate) throw new Error('Les blocs audio extraits ont des formats incompatibles.');

    if (timestamp < firstTimestamp) {
      const prependFrames = Math.round((firstTimestamp - timestamp) * outputSampleRate);
      const expanded = new Float32Array(samples.length + prependFrames);
      expanded.set(samples, prependFrames);
      samples = expanded;
      finalFrame += prependFrames;
      firstTimestamp = timestamp;
    }

    const destinationOffset = Math.max(0, Math.round((timestamp - firstTimestamp) * outputSampleRate));
    const outputFrames = Math.ceil(buffer.length * outputSampleRate / sourceSampleRate);
    ensureCapacity(destinationOffset + outputFrames);
    const writtenFrames = downmixAndResampleAudioBufferInto(buffer, outputSampleRate, samples, destinationOffset);
    finalFrame = Math.max(finalFrame, destinationOffset + writtenFrames);
  }

  function finish() {
    if (!samples || finalFrame < 1) throw new Error('Aucune piste audio n’a pu être décodée dans la capture vidéo.');
    const output = audioContext.createBuffer(1, finalFrame, outputSampleRate);
    output.getChannelData(0).set(samples.subarray(0, finalFrame));
    samples = null;
    return output;
  }

  return { append, finish };
}

export function combineDecodedAudioChunks(chunks, audioContext, targetSampleRate = 24_000) {
  if (!chunks.length) throw new Error('Aucune piste audio n’a pu être décodée dans la capture vidéo.');
  let firstTimestamp = Infinity;
  let finalTimestamp = -Infinity;
  for (const chunk of chunks) {
    firstTimestamp = Math.min(firstTimestamp, chunk.timestamp);
    finalTimestamp = Math.max(finalTimestamp, chunk.timestamp + chunk.buffer.length / chunk.buffer.sampleRate);
  }
  const accumulator = createAudioAccumulator(audioContext, targetSampleRate, finalTimestamp - firstTimestamp);
  for (const chunk of chunks) accumulator.append(chunk);
  return accumulator.finish();
}

export async function extractVideoAudioLocally(file, audioContext, { onProgress = () => {} } = {}) {
  if (typeof AudioDecoder === 'undefined') {
    throw new Error('Le décodage audio local n’est pas disponible dans ce navigateur. Essayez avec Chrome, Edge ou Safari à jour.');
  }

  onProgress('Lecture des pistes de la capture vidéo…');
  const { ALL_FORMATS, AudioBufferSink, BlobSource, Input } = await import('mediabunny');
  const input = new Input({ source: new BlobSource(file), formats: ALL_FORMATS });

  try {
    const audioTrack = await input.getPrimaryAudioTrack();
    if (!audioTrack) throw new Error('Aucune piste audio n’a été trouvée dans la capture vidéo.');

    const totalDuration = await audioTrack.getDurationFromMetadata().catch(() => null);
    const startTimestamp = await audioTrack.getFirstTimestampOrNull().catch(() => null);
    const sink = new AudioBufferSink(audioTrack);
    const accumulator = createAudioAccumulator(audioContext, 24_000, totalDuration);
    let decodedUntil = 0;
    let hasDecodedAudio = false;

    for await (const chunk of sink.buffers(startTimestamp ?? undefined, totalDuration ?? undefined)) {
      if (!chunk?.buffer?.length) continue;
      accumulator.append(chunk);
      hasDecodedAudio = true;
      decodedUntil = Math.max(decodedUntil, chunk.timestamp + chunk.duration);
      const percent = Number.isFinite(totalDuration) && totalDuration > 0
        ? Math.max(0, Math.min(100, Math.floor((decodedUntil / totalDuration) * 100)))
        : null;
      onProgress(percent === null
        ? 'Extraction audio locale de la capture vidéo…'
        : `Extraction audio locale de la capture vidéo · ${percent} %`);
    }

    if (!hasDecodedAudio) throw new Error('Aucune piste audio n’a pu être décodée dans la capture vidéo.');
    onProgress('Finalisation de la piste audio…');
    const output = accumulator.finish();
    onProgress('Piste audio extraite · préparation de la voix off…');
    return output;
  } finally {
    input.dispose();
  }
}
