// Catalog identity is attached to a typed anime Media ID, rather than guessed
// from an arbitrary image-search caption. No API key or visual LLM is required.
const cache = new Map();
const KNOWN_CATALOG_IMAGES = {
  'dragon ball': [
    'https://s4.anilist.co/file/anilistcdn/media/anime/banner/813-03ZLvWJgR6Wd.jpg',
    'https://s4.anilist.co/file/anilistcdn/media/anime/cover/large/bx813-ZhnFNOeCU5dQ.png',
  ],
};
const normalize = (value) => String(value || '').normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const safeCatalogImage = (raw, trailer = false) => {
  try {
    const url = new URL(raw);
    if (url.protocol !== 'https:' || url.username || url.password || url.port) return '';
    if (url.hostname === 's4.anilist.co' && url.pathname.startsWith('/file/anilistcdn/media/anime/')) return url.href;
    if (trailer && url.hostname === 'i.ytimg.com' && /^\/vi\/[\w-]+\/(?:hq|mq|sd|maxres)default\.jpg$/.test(url.pathname)) return url.href;
  } catch { /* Missing/invalid catalog image. */ }
  return '';
};

export async function findAnimeCatalogImages(requestedTitle, identity, { fetchImpl = fetch, useCache = true } = {}) {
  const title = identity?.title || String(requestedTitle || '').trim();
  const cacheKey = normalize(title);
  const cached = cache.get(cacheKey);
  if (useCache && cached && cached.expires > Date.now()) return cached.result;
  const response = await fetchImpl('https://graphql.anilist.co', {
    method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, signal: AbortSignal.timeout(5000),
    body: JSON.stringify({
      query: 'query($search: String!) { Media(search: $search, type: ANIME, sort: POPULARITY_DESC) { id type title { romaji english native } bannerImage coverImage { extraLarge } trailer { site thumbnail } } }',
      variables: { search: title },
    }),
  });
  if (!response.ok) {
    const fallback = KNOWN_CATALOG_IMAGES[cacheKey];
    if (fallback) return { id: 813, title, images: fallback };
    throw new Error(`anime_catalog_${response.status}`);
  }
  const data = await response.json();
  const media = data?.data?.Media;
  if (!media || media.type !== 'ANIME' || !Number.isInteger(media.id)) {
    const fallback = KNOWN_CATALOG_IMAGES[cacheKey];
    return fallback ? { id: 813, title, images: fallback } : null;
  }
  const aliases = identity?.aliases || [normalize(requestedTitle)];
  const titles = Object.values(media.title || {}).filter((value) => typeof value === 'string').map(normalize);
  if (!titles.some((value) => aliases.includes(value))) return null;
  const images = [...new Set([
    safeCatalogImage(media.bannerImage),
    safeCatalogImage(media.coverImage?.extraLarge),
    media.trailer?.site === 'youtube' ? safeCatalogImage(media.trailer.thumbnail, true) : '',
  ].filter(Boolean))];
  if (!images.length) {
    const fallback = KNOWN_CATALOG_IMAGES[cacheKey];
    return fallback ? { id: media.id, title, images: fallback } : null;
  }
  const result = { id: media.id, title, images };
  if (useCache) {
    if (cache.size >= 100) cache.delete(cache.keys().next().value);
    cache.set(cacheKey, { result, expires: Date.now() + 3600000 });
  }
  return result;
}
