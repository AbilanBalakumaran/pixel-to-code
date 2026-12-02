import { demoSources, inferAnimeFromSources, json, tavilySearch } from './_lib.js';

export async function onRequestPost({ request, env }) {
  const body = await request.json().catch(() => ({}));
  const query = String(body.query || '').trim();
  if (!query) return json({ error: 'Une recherche est requise.' }, 400);
  const identifySources = (sources) => sources.map((source) => ({ ...source, anime: inferAnimeFromSources([source]) })).filter((source) => source.anime);
  if (!env.TAVILY_API_KEY) return json({ mode: 'demo', query, sources: identifySources(demoSources) });
  try {
    const sources = await tavilySearch(query, env.TAVILY_API_KEY);
    return json({ mode: 'tavily', query, sources: identifySources(sources.slice(0, 12)) });
  } catch {
    return json({ mode: 'fallback', query, warning: 'Tavily indisponible, jeu de démonstration affiché.', sources: demoSources });
  }
}
