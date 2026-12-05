import { analyzeYoutubeVideo } from '../../lib/video-clip-analyzer.js';
import { json } from './_lib.js';

export async function onRequestPost({ request, env }) {
  let body;
  try {
    body = await request.json();
  } catch {
    return json({ error: 'Corps de requête JSON invalide.' }, 400);
  }

  const videoUrl = String(body?.videoUrl || '').trim();
  const sentence = String(body?.sentence || '').trim();
  const durationSeconds = Number.isFinite(Number(body?.durationSeconds)) ? Number(body.durationSeconds) : undefined;

  if (!videoUrl || !sentence) return json({ error: 'videoUrl et sentence sont requis.' }, 400);

  try {
    const result = await analyzeYoutubeVideo({ videoUrl, sentence, durationSeconds, env });
    return json(result, result.status === 'failed' ? 502 : 200);
  } catch (error) {
    const requestId = crypto.randomUUID();
    console.error('[video-clips]', requestId, String(error?.message || error).slice(0, 240));
    return json({ error: String(error?.message || 'Analyse vidéo impossible.').slice(0, 240), requestId }, 400);
  }
}
