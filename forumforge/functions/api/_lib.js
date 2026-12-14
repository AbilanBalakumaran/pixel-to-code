export { findStoryboardImages, searchTavilyImages as tavilyImages } from '../../lib/image-search.js';

export const demoSources = [
  { id: 'article-01', title: 'One Piece : la vraie question derrière cette fin', domain: 'animecorner.me', url: 'https://animecorner.me/', excerpt: 'Un article analyse la cohérence émotionnelle de la conclusion et la logique des règles établies par le manga.', date: 'récemment', type: 'Article' },
  { id: 'article-02', title: 'Naruto : pourquoi cette décision divise les fans', domain: 'cbr.com', url: 'https://www.cbr.com/', excerpt: 'Un article revient sur le rythme, la mise en scène et les attentes construites pendant l’arc final.', date: 'récemment', type: 'Article' },
  { id: 'article-03', title: 'Demon Slayer : théories sur le dernier épisode', domain: 'screenrant.com', url: 'https://screenrant.com/', excerpt: 'Un article compare plusieurs lectures de la scène finale et les indices qui soutiennent chaque interprétation.', date: 'récemment', type: 'Article' },
];

export const demoAnalysis = {
  angle: 'Ce n’est pas seulement une querelle sur la fin : c’est un conflit entre deux façons de mesurer la cohérence d’une histoire.',
  ideas: [
    { label: 'Lecture émotionnelle', text: 'La fin fonctionne si elle respecte la trajectoire intime des personnages, même si elle laisse des questions ouvertes.' },
    { label: 'Lecture mécanique', text: 'La fin est jugée sur les règles posées par l’univers et sur la capacité de l’auteur à payer ses promesses narratives.' },
    { label: 'Point de friction', text: 'Les deux camps utilisent le mot « cohérence », mais ne parlent pas de la même cohérence.' },
  ],
  tensions: [
    { side: 'POUR', text: 'Une conclusion ouverte peut être le choix le plus honnête pour une histoire centrée sur la perte.' },
    { side: 'CONTRE', text: 'Une émotion forte ne compense pas une règle narrative abandonnée au dernier moment.' },
  ],
  script: `HOOK\nWhy can the same anime ending feel brilliant to one fan and completely broken to another?\n\nCONTEXT\nOnline articles around the final arc reveal a precise disagreement: should an ending be judged by the emotion it creates, or by the rules it established?\n\nDEVELOPMENT\nOne side argues for an emotional reading. A story is not an accounting contract. If the final choice respects the characters’ journey, unanswered questions can become part of the meaning.\n\nThe opposing view demands mechanical consistency. Clues, powers and narrative promises must lead somewhere. Otherwise, a surprise can feel less like a choice and more like an escape route.\n\nTRANSITION\nThe interesting detail is that both sides use the same word: consistency. They simply measure different things.\n\nCONCLUSION\nThe articles do not settle the ending once and for all. They reveal what each viewer expects from anime: an emotion that stays, or a mechanism that holds. Which side defines consistency for you?`,
};

export function json(data, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' } });
}

export function cleanSource(item, index) {
  const url = item.url || item.link || 'https://example.com';
  let domain = 'source web';
  try { domain = new URL(url).hostname.replace(/^www\./, ''); } catch {}
  const type = domain.includes('reddit') || domain.includes('forum') || domain.includes('myanimelist') ? 'Forum' : domain.includes('youtube') || domain.includes('tiktok') ? 'Commentaires' : 'Article';
  const dateValue = item.published_date ? new Date(item.published_date) : null;
  const date = dateValue && !Number.isNaN(dateValue.getTime()) ? dateValue.toLocaleDateString('fr-FR') : 'date inconnue';
  return { id: item.id || `source-${index + 1}`, title: item.title || 'Article sans titre', domain, url, excerpt: String(item.raw_content || item.content || item.snippet || 'Extrait indisponible.').slice(0, 4000), date, publishedAt: dateValue && !Number.isNaN(dateValue.getTime()) ? dateValue.toISOString() : '', type };
}

export async function tavilySearch(query, apiKey, fetchImpl = fetch, options = {}) {
  const response = await fetchImpl('https://api.tavily.com/search', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ api_key: apiKey, query, search_depth: 'basic', topic: options.topic || 'general', ...(options.timeRange ? { time_range: options.timeRange } : {}), include_answer: false, include_raw_content: false, max_results: 20 }) });
  if (!response.ok) {
    const error = new Error(`Tavily ${response.status}`);
    error.status = response.status;
    throw error;
  }
  const data = await response.json();
  return (data.results || []).map(cleanSource);
}

function normalizedArticleText(value) {
  return String(value || '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}

function articleTimestamp(source) {
  const parsed = Date.parse(source?.publishedAt || source?.published_date || '');
  return Number.isFinite(parsed) ? parsed : -Infinity;
}

function articleIdFromUrl(value) {
  let hash = 2166136261;
  for (const character of String(value || '')) {
    hash ^= character.codePointAt(0);
    hash = Math.imul(hash, 16777619);
  }
  return `article-${(hash >>> 0).toString(36)}`;
}

export function sortArticlesNewestFirst(sources = []) {
  return [...sources].sort((left, right) => articleTimestamp(right) - articleTimestamp(left));
}

export async function searchPhilosophyArticles(query, apiKey, fetchImpl = fetch) {
  const base = String(query || '').trim();
  const variants = [
    { query: base || 'philosophy personal development reflection ideas', topic: 'general' },
    { query: `${base || 'personal development'} psychology philosophy practical reflection`, topic: 'general' },
    { query: `${base || 'life lessons'} meaning resilience habits self knowledge essay`, topic: 'general' },
  ];
  const attempts = await Promise.allSettled(variants.map((variant) => tavilySearch(variant.query, apiKey, fetchImpl, variant)));
  const successful = attempts.filter((attempt) => attempt.status === 'fulfilled');
  if (!successful.length) throw attempts[0].reason || new Error('Recherche Tavily indisponible.');
  const unique = new Map();
  for (const attempt of successful) for (const source of attempt.value) {
    if (source.type !== 'Article' && source.type !== 'Blog') continue;
    let canonicalUrl = source.url;
    try { const parsed = new URL(source.url); parsed.hash = ''; parsed.search = ''; parsed.pathname = parsed.pathname.replace(/\/+$/, '') || '/'; canonicalUrl = parsed.href.toLocaleLowerCase(); } catch {}
    if (!unique.has(canonicalUrl)) unique.set(canonicalUrl, { ...source, anime: 'Anime mixte', type: 'Article' });
  }
  return sortArticlesNewestFirst([...unique.values()]).slice(0, 60).map((source) => ({ ...source, id: articleIdFromUrl(source.url) }));
}

export async function searchAnimeArticles(query, requestedAnime, apiKey, fetchImpl = fetch) {
  const anime = String(requestedAnime || '').trim();
  if (!anime) throw new Error('Choisissez un anime avant de rechercher des articles.');
  const variants = [
    { query: `${anime} anime news latest articles`, topic: 'news', timeRange: 'month' },
    { query: `${anime} ${String(query || '').trim()} anime article analysis`, topic: 'general' },
  ];
  const attempts = await Promise.allSettled(variants.map((variant) => tavilySearch(variant.query, apiKey, fetchImpl, variant)));
  const successful = attempts.filter((attempt) => attempt.status === 'fulfilled');
  if (!successful.length) throw attempts[0].reason || new Error('Recherche Tavily indisponible.');

  const unique = new Map();
  for (const attempt of successful) {
    for (const source of attempt.value) {
      let canonicalUrl = source.url;
      try {
        const parsed = new URL(source.url);
        parsed.hash = '';
        parsed.search = '';
        parsed.pathname = parsed.pathname.replace(/\/+$/, '') || '/';
        canonicalUrl = parsed.href.toLocaleLowerCase();
      } catch {}
      if (!unique.has(canonicalUrl)) unique.set(canonicalUrl, source);
    }
  }
  const relevant = [...unique.values()].filter((source) => {
    if (source.type !== 'Article' && source.type !== 'Blog') return false;
    const text = normalizedArticleText(`${source.title} ${source.excerpt}`);
    return text.includes(normalizedArticleText(anime));
  });
  return sortArticlesNewestFirst(relevant).slice(0, 30).map((source) => ({ ...source, id: articleIdFromUrl(source.url), anime }));
}

export async function geminiGenerate(prompt, apiKey, model = 'gemini-3.5-flash-lite', timeoutMs = 45_000) {
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`;
  let response;
  try {
    response = await fetch(endpoint, { method: 'POST', signal: AbortSignal.timeout(timeoutMs), headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }], generationConfig: { temperature: 0.35, responseMimeType: 'application/json', maxOutputTokens: 8192 } }) });
  } catch (error) {
    if (error?.name === 'TimeoutError' || error?.name === 'AbortError') {
      const timeoutError = new Error(`Délai maximal de ${Math.round(timeoutMs / 1000)} secondes dépassé.`, { cause: error });
      timeoutError.name = 'TimeoutError';
      timeoutError.model = model;
      throw timeoutError;
    }
    throw new Error('Connexion à Gemini impossible.', { cause: error });
  }
  if (!response.ok) {
    const payload = await response.json().catch(() => ({}));
    const detail = String(payload?.error?.message || '').replace(/[\r\n]+/g, ' ').slice(0, 300);
    const error = new Error(`Gemini ${response.status}${detail ? ` : ${detail}` : ''}`);
    error.status = response.status;
    error.model = model;
    const retryAfterSeconds = Number(response.headers.get('Retry-After'));
    if (Number.isFinite(retryAfterSeconds) && retryAfterSeconds > 0) error.retryAfterMs = Math.min(1500, retryAfterSeconds * 1000);
    throw error;
  }
  const data = await response.json();
  return data.candidates?.[0]?.content?.parts?.map((part) => part.text || '').join('') || '';
}

export async function geminiAvailableModels(apiKey) {
  const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(apiKey)}`);
  if (!response.ok) throw new Error(`Catalogue Gemini ${response.status}`);
  const data = await response.json();
  return (data.models || [])
    .filter((model) => Array.isArray(model.supportedGenerationMethods) && model.supportedGenerationMethods.includes('generateContent'))
    .map((model) => String(model.name || '').replace(/^models\//, ''))
    .filter(Boolean);
}

export function parseModelJson(raw) {
  const cleaned = String(raw || '').replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();
  const start = cleaned.indexOf('{');
  const end = cleaned.lastIndexOf('}');
  if (start < 0 || end <= start) throw new Error('Réponse JSON Gemini introuvable');
  return JSON.parse(cleaned.slice(start, end + 1));
}

export function inferAnimeFromSources(sources = []) {
  const text = sources.map((source) => String(source?.title || '')).join(' ').toLocaleLowerCase();
  const candidates = [
    ['One Piece', 'one piece'], ['Naruto', 'naruto'], ['Jujutsu Kaisen', 'jujutsu kaisen'], ['Attack on Titan', 'attack on titan'],
    ['Demon Slayer', 'demon slayer'], ['My Hero Academia', 'my hero academia'], ['Dragon Ball', 'dragon ball'], ['Bleach', 'bleach'],
    ['Chainsaw Man', 'chainsaw man'], ['Frieren: Beyond Journey’s End', 'frieren'],
  ];
  const matches = candidates.filter(([, phrase]) => text.includes(phrase));
  return matches.length === 1 ? matches[0][0] : '';
}

export function identifyArticleSources(sources = []) {
  return sources.filter((source) => source?.type === 'Article' || source?.type === 'Blog')
    .map((source) => ({ ...source, anime: inferAnimeFromSources([source]) }))
    .filter((source) => source.anime);
}

export function classifyArticlesForAnime(sources = [], requestedAnime = '') {
  const requested = String(requestedAnime || '').trim();
  if (!requested) return identifyArticleSources(sources);
  const phrase = normalizedArticleText(requested);
  return sources.filter((source) => (source?.type === 'Article' || source?.type === 'Blog') && normalizedArticleText(`${source.title || ''} ${source.excerpt || ''}`).includes(phrase))
    .map((source) => ({ ...source, anime: requested }));
}

import { normalizeOpeningVariants } from '../../lib/opening-variants.js';

export function normalizeAnalysis(value, requestedAnime = '') {
  return {
    anime: requestedAnime || String(value?.anime || ''),
    angle: String(value?.angle || demoAnalysis.angle),
    suggestedTitle: String(value?.suggestedTitle || `Why Fans Can't Agree About ${requestedAnime || 'This Anime'}`).slice(0, 120),
    ideas: Array.isArray(value?.ideas) ? value.ideas.slice(0, 4).map((idea, index) => ({ label: String(idea?.label || `Axe ${index + 1}`), text: String(idea?.text || '') })).filter((idea) => idea.text) : demoAnalysis.ideas,
    tensions: Array.isArray(value?.tensions) ? value.tensions.slice(0, 4).map((tension, index) => ({ side: String(tension?.side || (index ? 'CONTRE' : 'POUR')).toUpperCase(), text: String(tension?.text || '') })).filter((tension) => tension.text) : demoAnalysis.tensions,
    script: String(value?.script || demoAnalysis.script),
    openingVariants: normalizeOpeningVariants(value?.openingVariants),
  };
}
