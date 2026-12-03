import { json } from './_lib.js';

const MAX_HTML_BYTES = 1_500_000;
const MAX_IMAGES = 24;

function safeArticleUrl(raw) {
  try {
    const url = new URL(String(raw || ''));
    if (url.protocol !== 'https:' || url.username || url.password || (url.port && url.port !== '443')) return null;
    if (['localhost', '127.0.0.1', '0.0.0.0', '::1'].includes(url.hostname)) return null;
    if (/^(?:10|127)\.|^192\.168\.|^172\.(?:1[6-9]|2\d|3[0-1])\.|^169\.254\./u.test(url.hostname)) return null;
    return url;
  } catch {
    return null;
  }
}

function decodeHtml(value) {
  return String(value || '')
    .replace(/&amp;/gu, '&').replace(/&quot;/gu, '"').replace(/&#x27;|&#39;/giu, "'")
    .replace(/&lt;/gu, '<').replace(/&gt;/gu, '>').replace(/&#x2F;|&#47;/giu, '/');
}

function addCandidate(candidates, raw, baseUrl, description = '') {
  try {
    const url = new URL(decodeHtml(raw), baseUrl);
    if (url.protocol !== 'https:' || url.username || url.password || (url.port && url.port !== '443')) return;
    url.hash = '';
    const value = url.href;
    if (!candidates.some((candidate) => candidate.url === value)) candidates.push({ url: value, description, sourceUrl: baseUrl.href });
  } catch {}
}

function extractArticleImages(html, baseUrl) {
  const candidates = [];
  const metaPattern = /<meta\b[^>]+(?:property|name)\s*=\s*["'](?:og:image|og:image:url|twitter:image|twitter:image:src)["'][^>]+content\s*=\s*["']([^"']+)["'][^>]*>/giu;
  const reversedMetaPattern = /<meta\b[^>]+content\s*=\s*["']([^"']+)["'][^>]+(?:property|name)\s*=\s*["'](?:og:image|og:image:url|twitter:image|twitter:image:src)["'][^>]*>/giu;
  for (const match of html.matchAll(metaPattern)) addCandidate(candidates, match[1], baseUrl, 'Image principale de l’article');
  for (const match of html.matchAll(reversedMetaPattern)) addCandidate(candidates, match[1], baseUrl, 'Image principale de l’article');
  for (const match of html.matchAll(/<link\b[^>]+rel\s*=\s*["']image_src["'][^>]+href\s*=\s*["']([^"']+)["'][^>]*>/giu)) addCandidate(candidates, match[1], baseUrl, 'Image de l’article');
  for (const match of html.matchAll(/"image"\s*:\s*(?:\[\s*)?["']([^"']+)["']/giu)) addCandidate(candidates, match[1], baseUrl, 'Image issue des données de l’article');
  for (const match of html.matchAll(/<img\b([^>]+)>/giu)) {
    const attributes = match[1];
    const source = attributes.match(/(?:src|data-src|data-lazy-src|data-original|data-image)\s*=\s*["']([^"']+)["']/iu)?.[1]
      || attributes.match(/(?:srcset|data-srcset)\s*=\s*["']([^"']+)["']/iu)?.[1]?.split(',')[0]?.trim()?.split(/\s+/u)[0];
    const alt = attributes.match(/alt\s*=\s*["']([^"']*)["']/iu)?.[1] || '';
    if (source) addCandidate(candidates, source, baseUrl, `Image intégrée dans l’article${alt ? ` · ${decodeHtml(alt).slice(0, 240)}` : ''}`);
    if (candidates.length >= MAX_IMAGES) break;
  }
  for (const match of html.matchAll(/<(?:source|video)\b([^>]+)>/giu)) {
    const source = match[1].match(/(?:src|srcset)\s*=\s*["']([^"']+)["']/iu)?.[1]?.split(',')[0]?.trim()?.split(/\s+/u)[0];
    if (source) addCandidate(candidates, source, baseUrl, 'Image responsive de l’article');
    if (candidates.length >= MAX_IMAGES) break;
  }
  return candidates.slice(0, MAX_IMAGES);
}

export async function onRequestPost({ request }) {
  const body = await request.json().catch(() => ({}));
  const articleUrl = safeArticleUrl(body.url);
  if (!articleUrl) return json({ error: 'URL d’article invalide.' }, 400);
  try {
    const response = await fetch(articleUrl, {
      signal: AbortSignal.timeout(12_000),
      headers: { Accept: 'text/html,application/xhtml+xml', 'User-Agent': 'ForumForge/1.0 article image reader' },
    });
    if (!response.ok) return json({ images: [], warning: `Article inaccessible (${response.status}).` });
    const length = Number(response.headers.get('content-length') || 0);
    if (length > MAX_HTML_BYTES) return json({ images: [], warning: 'Article trop volumineux pour extraire ses images.' });
    const html = (await response.text()).slice(0, MAX_HTML_BYTES);
    return json({ images: extractArticleImages(html, articleUrl) });
  } catch (error) {
    return json({ images: [], warning: error?.name === 'TimeoutError' ? 'Extraction des images trop longue.' : 'Images de l’article indisponibles.' });
  }
}
