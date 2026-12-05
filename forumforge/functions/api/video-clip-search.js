import { searchYoutubeVideos } from '../../lib/video-clip-search.js';
import { resolveVideoMatchPolicy } from '../../lib/video-clip-selection.js';
import { json } from './_lib.js';

export async function onRequestPost({ request, env }) {
  let body;
  try { body = await request.json(); } catch { return json({ error: 'Corps JSON invalide.' }, 400); }
  const sentence = String(body?.sentence || '').trim();
  const anime = String(body?.anime || '').trim();
  const articleTitle = String(body?.articleTitle || '').trim().slice(0, 300);
  if (!sentence) return json({ error: 'sentence est requis.' }, 400);
  const policy = resolveVideoMatchPolicy(body);
  try { return json(await searchYoutubeVideos({ sentence, anime, articleTitle, ...policy, creativeCommonsOnly: body?.creativeCommonsOnly === true, apiKey: env.YOUTUBE_API_KEY })); }
  catch (error) { return json({ error: String(error?.message || 'Recherche YouTube impossible.').slice(0, 240), videos: [] }, 502); }
}
