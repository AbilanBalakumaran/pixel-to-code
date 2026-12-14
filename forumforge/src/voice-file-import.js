const AUDIO_EXTENSION = /\.(?:mp3|wav|m4a|aac|ogg|oga|opus|flac)$/iu;
const VIDEO_EXTENSION = /\.(?:mp4|m4v|mov|webm|ogv)$/iu;

async function decodeVideoAudioNatively(file, audioContext, onProgress) {
  if (typeof document === 'undefined' || typeof MediaRecorder === 'undefined') {
    throw new Error('La lecture vidéo native n’est pas disponible dans ce navigateur.');
  }
  const sourceUrl = URL.createObjectURL(file);
  const video = document.createElement('video');
  let sourceNode;
  let destination;
  let recorder;
  let recorderStopped;
  const parts = [];

  try {
    video.preload = 'auto';
    video.playsInline = true;
    const metadataReady = new Promise((resolve, reject) => {
      video.addEventListener('loadedmetadata', resolve, { once: true });
      video.addEventListener('error', () => reject(new Error('Le navigateur ne peut pas lire le codec vidéo de cette capture.')), { once: true });
    });
    video.src = sourceUrl;
    video.load();
    await metadataReady;
    if (!Number.isFinite(video.duration) || video.duration <= 0) throw new Error('La durée de la capture vidéo est illisible.');

    destination = audioContext.createMediaStreamDestination();
    sourceNode = audioContext.createMediaElementSource(video);
    sourceNode.connect(destination);

    const recorderTypes = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/webm', 'audio/ogg;codecs=opus'];
    const mimeType = recorderTypes.find((type) => typeof MediaRecorder.isTypeSupported === 'function' && MediaRecorder.isTypeSupported(type));
    recorder = new MediaRecorder(destination.stream, mimeType ? { mimeType } : undefined);
    recorder.addEventListener('dataavailable', (event) => { if (event.data?.size) parts.push(event.data); });
    recorderStopped = new Promise((resolve, reject) => {
      recorder.addEventListener('stop', resolve, { once: true });
      recorder.addEventListener('error', (event) => reject(event.error || new Error('L’extraction audio de la vidéo a échoué.')), { once: true });
    });

    const playbackEnded = new Promise((resolve, reject) => {
      video.addEventListener('ended', resolve, { once: true });
      video.addEventListener('error', () => reject(new Error('La lecture de la capture vidéo a été interrompue.')), { once: true });
      video.addEventListener('timeupdate', () => {
        const percent = Math.max(0, Math.min(100, Math.floor((video.currentTime / video.duration) * 100)));
        onProgress(`Extraction audio de la capture vidéo · ${percent} %`);
      });
    });

    await audioContext.resume();
    recorder.start(1000);
    await video.play();
    await playbackEnded;
    if (recorder.state !== 'inactive') recorder.stop();
    await recorderStopped;

    const recording = new Blob(parts, { type: recorder.mimeType || mimeType || 'audio/webm' });
    if (!recording.size) throw new Error('Aucune piste audio n’a été trouvée dans la capture vidéo.');
    return await audioContext.decodeAudioData(await recording.arrayBuffer());
  } catch (error) {
    if (recorder && recorder.state !== 'inactive') {
      try { recorder.stop(); } catch {}
      await recorderStopped?.catch(() => {});
    }
    throw error;
  } finally {
    video.pause();
    sourceNode?.disconnect();
    destination?.stream.getTracks().forEach((track) => track.stop());
    video.removeAttribute('src');
    video.load();
    URL.revokeObjectURL(sourceUrl);
  }
}

async function decodeVideoAudio(file, audioContext, onProgress, videoAudioExtractor) {
  let extractionError;
  try {
    onProgress('Extraction directe de la piste audio…');
    return await videoAudioExtractor(file, audioContext, { onProgress });
  } catch (error) {
    if (/Aucune piste audio/u.test(error?.message || '')) throw error;
    extractionError = error;
  }

  onProgress('Extraction directe indisponible · lecture audio de secours…');
  try {
    return await decodeVideoAudioNatively(file, audioContext, onProgress);
  } catch (nativeError) {
    if (typeof AudioDecoder === 'undefined') {
      throw new Error('Cette capture ne peut pas être lue ou extraite par ce navigateur. Essayez Chrome, Edge ou Safari à jour.');
    }
    const detail = [extractionError?.message, nativeError?.message].filter(Boolean).join(' — ');
    throw new Error(`Impossible d’extraire l’audio de cette capture. Vérifiez qu’elle contient une piste sonore, puis réessayez avec un navigateur à jour.${detail ? ` Détail : ${detail}` : ''}`);
  }
}

export async function decodeImportedVoiceFile(file, audioContext, { onProgress = () => {}, videoAudioExtractor } = {}) {
  if (!file || !file.size) throw new Error('Le fichier choisi est vide.');
  const isAudio = String(file.type || '').startsWith('audio/') || AUDIO_EXTENSION.test(file.name || '');
  if (isAudio) {
    try {
      onProgress('Lecture et préparation du fichier audio…');
      return await audioContext.decodeAudioData(await file.arrayBuffer());
    } catch (error) {
      if (error instanceof Error && /Convertissez|Format audio/u.test(error.message)) throw error;
      throw new Error('Le navigateur ne peut pas décoder ce fichier audio. Essayez un MP3, WAV ou M4A.');
    }
  }

  const isVideo = String(file.type || '').startsWith('video/') || VIDEO_EXTENSION.test(file.name || '');
  if (isVideo) {
    const extractor = videoAudioExtractor || (async (...args) => {
      const { extractVideoAudioLocally } = await import('./video-audio-extractor.js');
      return extractVideoAudioLocally(...args);
    });
    return decodeVideoAudio(file, audioContext, onProgress, extractor);
  }
  throw new Error('Format non reconnu. Choisissez un fichier MP3, WAV, M4A ou une capture vidéo MP4, MOV ou WebM.');
}
