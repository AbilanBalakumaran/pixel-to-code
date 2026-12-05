// A disabled soundtrack must not fetch, decode, or connect even a near-silent bed.
export async function prepareBackgroundMusic(audioContext, destination, volume, fetchImpl = fetch) {
  if (!(Number(volume) > 0)) return { source: null, gain: null, unavailable: false };
  try {
    const response = await fetchImpl('/audio/forumforge-ambient-bed.mp3');
    if (!response.ok) throw new Error(`Piste absente (${response.status})`);
    const buffer = await audioContext.decodeAudioData(await response.arrayBuffer());
    const source = audioContext.createBufferSource();
    const gain = audioContext.createGain();
    source.buffer = buffer;
    source.loop = true;
    gain.gain.value = 0;
    source.connect(gain);
    gain.connect(destination);
    return { source, gain, unavailable: false };
  } catch (error) {
    console.warn('[music]', error);
    return { source: null, gain: null, unavailable: true };
  }
}
