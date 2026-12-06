import { classifyArticlesForAnime, demoSources, json, searchAnimeArticles, searchPhilosophyArticles } from './_lib.js';

export async function onRequestPost({ request, env }) {
  const body = await request.json().catch(() => ({}));
  const mode = String(body.mode || '').trim();
  const philosophy = mode === 'philosophy';
  const query = String(body.query || (philosophy ? 'philosophie développement personnel réflexion' : '')).trim();
  const requestedAnime = String(body.anime || '').trim().slice(0, 200);
  if (!query) return json({ error: 'Une recherche est requise.' }, 400);
  if (!philosophy && !requestedAnime) return json({ error: 'Choisissez un anime avant de rechercher des articles.' }, 400);
  if (!env.TAVILY_API_KEY) return json({ mode: 'demo', query, warning: 'TAVILY_API_KEY manquante dans les secrets Cloudflare.', sources: philosophy ? demoSources.map((source) => ({ ...source, anime: 'Anime mixte' })) : classifyArticlesForAnime(demoSources, requestedAnime) });
  try {
    const sources = philosophy ? await searchPhilosophyArticles(query, env.TAVILY_API_KEY) : await searchAnimeArticles(query, requestedAnime, env.TAVILY_API_KEY);
    return json({ mode: 'tavily', query, updatedAt: new Date().toISOString(), sources });
  } catch (error) {
    console.error('[search]', error?.message || error);
    return json({ mode: 'fallback', query, warning: 'Tavily indisponible.', sources: [] });
  }
}
