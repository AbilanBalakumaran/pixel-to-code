import { classifyArticlesForAnime, demoSources, json, tavilySearch } from './_lib.js';

export async function onRequestPost({ request, env }) {
  const body = await request.json().catch(() => ({}));
  const query = String(body.query || '').trim();
  const requestedAnime = String(body.anime || '').trim().slice(0, 200);
  if (!query) return json({ error: 'Une recherche est requise.' }, 400);
  if (!env.TAVILY_API_KEY) return json({ mode: 'demo', query, warning: 'TAVILY_API_KEY manquante dans les secrets Cloudflare.', sources: classifyArticlesForAnime(demoSources, requestedAnime) });
  try {
    const sources = await tavilySearch(query, env.TAVILY_API_KEY);
    return json({ mode: 'tavily', query, sources: classifyArticlesForAnime(sources.slice(0, 12), requestedAnime) });
  } catch (error) {
    console.error('[search]', error?.message || error);
    return json({ mode: 'fallback', query, warning: 'Tavily indisponible.', sources: [] });
  }
}
