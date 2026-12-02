import { demoSources, json, tavilySearch } from './_lib.js';

export async function onRequestPost({ request, env }) {
  const body = await request.json().catch(() => ({}));
  const query = String(body.query || '').trim();
  if (!query) return json({ error: 'Une recherche est requise.' }, 400);
  if (!env.TAVILY_API_KEY) return json({ mode: 'demo', query, sources: demoSources });
  try {
    const sources = await tavilySearch(query, env.TAVILY_API_KEY);
    return json({ mode: 'tavily', query, sources: sources.length ? sources : demoSources });
  } catch {
    return json({ mode: 'fallback', query, warning: 'Tavily indisponible, jeu de démonstration affiché.', sources: demoSources });
  }
}
