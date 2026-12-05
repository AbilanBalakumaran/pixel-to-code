import { analyzeYoutubeVideo } from '../../../lib/video-clip-analyzer.js';
import { resolveVideoMatchPolicy } from '../../../lib/video-clip-selection.js';
import { json } from '../_lib.js';

export async function onRequestPost({ request, env }) {
  let body;
  try { body = await request.json(); }
  catch { return json({ error: 'Corps de requête JSON invalide.' }, 400); }
  const videoUrl = String(body?.videoUrl || '').trim();
  const sentence = String(body?.sentence || '').trim();
  const articleTitle = String(body?.articleTitle || '').trim().slice(0, 300);
  const articleContext = String(body?.articleContext || '').trim().slice(0, 1400);
  const animeTitle = String(body?.animeTitle || '').trim().slice(0, 200);
  const durationSeconds = Number.isFinite(Number(body?.durationSeconds)) && Number(body.durationSeconds) > 0 ? Number(body.durationSeconds) : undefined;
  if (!videoUrl || !sentence) return json({ error: 'videoUrl et sentence sont requis.' }, 400);
  const policy = resolveVideoMatchPolicy(body);
  try {
    const result = await analyzeYoutubeVideo({ videoUrl, sentence, durationSeconds, articleTitle, articleContext, animeTitle, ...policy, env });
    return json(result, result.status === 'failed' ? 502 : 200);
  } catch (error) {
    const requestId = crypto.randomUUID();
    console.error('[video-clips/analyze]', requestId, String(error?.message || error).slice(0, 240));
    return json({ error: String(error?.message || 'Analyse vidéo impossible.').slice(0, 240), requestId }, 400);
  }
}
