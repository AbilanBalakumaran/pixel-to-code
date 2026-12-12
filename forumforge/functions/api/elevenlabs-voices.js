import { json } from './_lib.js';

const MAX_VOICES = 1000;
const MAX_PAGES = 10;

function cleanVoice(voice) {
  const labels = voice?.labels && typeof voice.labels === 'object' ? voice.labels : {};
  const voiceId = String(voice?.voice_id || '').trim();
  const name = String(voice?.name || '').trim();
  if (!voiceId || !name || !/^[A-Za-z0-9_-]{1,128}$/u.test(voiceId)) return null;
  return {
    voice_id: voiceId,
    name: name.slice(0, 120),
    gender: String(labels.gender || '').trim().toLowerCase().slice(0, 40),
    category: String(voice?.category || '').trim().slice(0, 60),
    accent: String(labels.accent || '').trim().slice(0, 80),
    preview_url: typeof voice.preview_url === 'string' ? voice.preview_url : '',
  };
}

export async function onRequestGet({ env }) {
  const apiKey = String(env.ELEVENLABS_API_KEY || '').trim();
  if (!apiKey) return json({ error: 'ElevenLabs n’est pas configuré. Ajoutez ELEVENLABS_API_KEY dans les secrets Cloudflare Pages.' }, 503);

  const voices = new Map();
  let nextPageToken = '';
  try {
    for (let page = 0; page < MAX_PAGES && voices.size < MAX_VOICES; page++) {
      const endpoint = new URL('https://api.elevenlabs.io/v2/voices');
      endpoint.searchParams.set('page_size', '100');
      endpoint.searchParams.set('include_total_count', 'false');
      endpoint.searchParams.set('sort', 'name');
      endpoint.searchParams.set('sort_direction', 'asc');
      if (nextPageToken) endpoint.searchParams.set('next_page_token', nextPageToken);
      const response = await fetch(endpoint, {
        signal: AbortSignal.timeout(15_000),
        headers: { 'xi-api-key': apiKey, Accept: 'application/json' },
      });
      if (!response.ok) {
        const payload = await response.json().catch(() => ({}));
        const message = String(payload?.detail?.message || payload?.detail || payload?.message || '').replace(/[\r\n]+/g, ' ').slice(0, 200);
        return json({ error: 'Impossible de charger les voix ElevenLabs.', detail: `ElevenLabs ${response.status}${message ? ` : ${message}` : ''}` }, response.status === 401 || response.status === 403 ? 502 : 503);
      }
      const data = await response.json();
      for (const rawVoice of Array.isArray(data.voices) ? data.voices : []) {
        const voice = cleanVoice(rawVoice);
        if (voice) voices.set(voice.voice_id, voice);
      }
      if (!data.has_more || !data.next_page_token || data.next_page_token === nextPageToken) break;
      nextPageToken = String(data.next_page_token);
    }
    const ordered = [...voices.values()].sort((left, right) => left.name.localeCompare(right.name));
    const maleVoices = ordered.filter((voice) => ['male', 'masculine'].includes(voice.gender));
    const orbitLike = maleVoices.find((voice) => /^charlie\b.*deep.*confident.*energetic/i.test(voice.name))
      || maleVoices.sort((left, right) => {
        const orbitSimilarity = (voice) => {
          const description = `${voice.name} ${voice.accent}`.toLowerCase();
          return (description.includes('deep') ? 4 : 0)
            + (description.includes('energetic') ? 4 : 0)
            + (description.includes('confident') ? 2 : 0)
            + (description.includes('american') ? 1 : 0);
        };
        return orbitSimilarity(right) - orbitSimilarity(left) || left.name.localeCompare(right.name);
      })[0];
    return json({ voices: orbitLike ? [{ ...orbitLike, orbitMatch: true }] : [], truncated: false });
  } catch (error) {
    const timedOut = error?.name === 'TimeoutError' || error?.name === 'AbortError';
    return json({ error: 'Impossible de charger les voix ElevenLabs.', detail: timedOut ? 'Le délai de réponse ElevenLabs a expiré.' : 'La connexion à ElevenLabs a échoué.' }, 502);
  }
}
