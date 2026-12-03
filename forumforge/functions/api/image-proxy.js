const ALLOWED_HOSTS = new Set([
  's4.anilist.co',
  'static.wikia.nocookie.net',
  'fandom-ae-assets.s3.us-east-1.amazonaws.com',
  'cdn.myanimelist.net',
  'img1.ak.crunchyroll.com',
  'imgsrv.crunchyroll.com',
  'images.alphacoders.com',
  'images2.alphacoders.com',
  'images3.alphacoders.com',
  'images4.alphacoders.com',
  'images5.alphacoders.com',
  'images6.alphacoders.com',
  'images7.alphacoders.com',
  'images8.alphacoders.com',
  'cdn.animecorner.me',
  'static.crunchyroll.com',
  'static0.cbrimages.com',
]);

export async function onRequestGet({ request }) {
  const requestUrl = new URL(request.url);
  const raw = requestUrl.searchParams.get('url') || '';
  let target;
  try { target = new URL(raw); } catch { return new Response('Invalid image URL', { status: 400 }); }
  if (target.protocol !== 'https:' || !ALLOWED_HOSTS.has(target.hostname)) return new Response('Image host not allowed', { status: 403 });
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
