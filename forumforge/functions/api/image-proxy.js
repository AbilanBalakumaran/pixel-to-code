function isPublicHostname(hostname) {
  return Boolean(hostname) && hostname.includes('.')
    && !/^(?:localhost|.*\.local|127\.|10\.|192\.168\.|169\.254\.|172\.(?:1[6-9]|2\d|3[01])\.|0\.)/i.test(hostname)
    && !/^\d+(?:\.\d+){3}$/.test(hostname)
    && !hostname.includes(':');
}

export async function onRequestGet({ request }) {
  const requestUrl = new URL(request.url);
  const raw = requestUrl.searchParams.get('url') || '';
  let target;
  try { target = new URL(raw); } catch { return new Response('Invalid image URL', { status: 400 }); }
  // Search providers use many rotating image CDNs. Do not maintain a brittle
  // copyright/domain allowlist: only permit HTTPS public hostnames here. The
  // image-search route separately restricts which URLs can enter the app and
  // validates MIME, bytes, redirects and Gemini pixels before selection.
  if (target.protocol !== 'https:' || target.username || target.password || !isPublicHostname(target.hostname)) return new Response('Image host not allowed', { status: 403 });
  let upstream;
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      upstream = await fetch(target.href, {
        headers: { Accept: 'image/avif,image/webp,image/*,*/*;q=0.8', 'User-Agent': 'Mozilla/5.0 ForumForge image proxy', Referer: 'https://onepiece.fandom.com/' },
        cf: { cacheTtl: 86400, cacheEverything: true, cacheTtlByStatus: { '200-299': 86400, '400-499': 0, '500-599': 0 } },
      });
    } catch {
      if (attempt === 1) return new Response('Image source temporarily unavailable', { status: 502 });
      continue;
    }
    if (upstream.ok || upstream.status < 500 || attempt === 1) break;
  }
  if (!upstream?.ok) return new Response('Image unavailable', { status: 502 });
  const contentType = upstream.headers.get('content-type') || '';
  if (!contentType.startsWith('image/')) return new Response('Not an image', { status: 415 });
  return new Response(upstream.body, { status: 200, headers: { 'Content-Type': contentType, 'Cache-Control': 'public, max-age=86400', 'Access-Control-Allow-Origin': '*' } });
}
