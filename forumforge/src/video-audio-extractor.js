export function combineDecodedAudioChunks(chunks, audioContext) {
  if (!chunks.length) throw new Error('Aucune piste audio n’a pu être décodée dans la capture vidéo.');

  const sampleRate = chunks[0].buffer.sampleRate;
  const channelCount = chunks[0].buffer.numberOfChannels;
  let firstTimestamp = Infinity;
  let finalTimestamp = -Infinity;
  for (const chunk of chunks) {
    if (chunk.buffer.sampleRate !== sampleRate || chunk.buffer.numberOfChannels !== channelCount) {
      throw new Error('Les blocs audio extraits ont des formats incompatibles.');
    }
    firstTimestamp = Math.min(firstTimestamp, chunk.timestamp);
    finalTimestamp = Math.max(finalTimestamp, chunk.timestamp + chunk.buffer.length / sampleRate);
  }

  const frameCount = Math.ceil((finalTimestamp - firstTimestamp) * sampleRate);
  if (!Number.isFinite(frameCount) || frameCount < 1) throw new Error('La durée de la piste audio est illisible.');

  const output = audioContext.createBuffer(channelCount, frameCount, sampleRate);
  for (const chunk of chunks) {
    const sourceOffset = Math.max(0, Math.round((firstTimestamp - chunk.timestamp) * sampleRate));
    const destinationOffset = Math.max(0, Math.round((chunk.timestamp - firstTimestamp) * sampleRate));
    for (let channel = 0; channel < channelCount; channel++) {
      const source = chunk.buffer.getChannelData(channel).subarray(sourceOffset);
      const destination = output.getChannelData(channel);
      const availableFrames = Math.max(0, Math.min(source.length, destination.length - destinationOffset));
      if (availableFrames) destination.set(source.subarray(0, availableFrames), destinationOffset);
    }
  }
  return output;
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
    const chunks = [];
    let decodedUntil = 0;

    for await (const chunk of sink.buffers(startTimestamp ?? undefined, totalDuration ?? undefined)) {
      if (!chunk?.buffer?.length) continue;
      chunks.push(chunk);
      decodedUntil = Math.max(decodedUntil, chunk.timestamp + chunk.duration);
      const percent = Number.isFinite(totalDuration) && totalDuration > 0
        ? Math.max(0, Math.min(100, Math.floor((decodedUntil / totalDuration) * 100)))
        : null;
      onProgress(percent === null
        ? 'Extraction audio locale de la capture vidéo…'
        : `Extraction audio locale de la capture vidéo · ${percent} %`);
    }

    onProgress('Assemblage de la piste audio extraite…');
    const output = combineDecodedAudioChunks(chunks, audioContext);
    chunks.length = 0;
    onProgress('Piste audio extraite · préparation de la voix off…');
    return output;
  } finally {
    input.dispose();
  }
}
