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
    const status = Number(error?.status) || Number(String(error?.message || '').match(/Tavily\s+(\d{3})/u)?.[1]) || 0;
    const warning = status === 401 || status === 403
      ? `Tavily a refusé la clé API (HTTP ${status}) ; vérifiez TAVILY_API_KEY.`
      : status === 429
        ? 'Limite ou quota Tavily atteint (HTTP 429) ; réessayez plus tard ou vérifiez le quota.'
        : status >= 500
          ? `Tavily rencontre une panne temporaire (HTTP ${status}) ; réessayez plus tard.`
          : status
            ? `Tavily indisponible (HTTP ${status}).`
            : 'Tavily indisponible ; vérifiez la connexion et la configuration de TAVILY_API_KEY.';
    return json({ mode: 'fallback', query, warning, sources: [] });
  }
}
