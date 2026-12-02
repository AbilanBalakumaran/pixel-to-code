const ALLOWED_HOSTS = new Set([
  's4.anilist.co',
  'static.wikia.nocookie.net',
  'cdn.myanimelist.net',
  'img1.ak.crunchyroll.com',
  'imgsrv.crunchyroll.com',
  'images.alphacoders.com',
  'images2.alphacoders.com',
  'images3.alphacoders.com',
  'cdn.animecorner.me',
  'static.crunchyroll.com',
]);

export async function onRequestGet({ request }) {
  const requestUrl = new URL(request.url);
  const raw = requestUrl.searchParams.get('url') || '';
  let target;
  try { target = new URL(raw); } catch { return new Response('Invalid image URL', { status: 400 }); }
  if (target.protocol !== 'https:' || !ALLOWED_HOSTS.has(target.hostname)) return new Response('Image host not allowed', { status: 403 });
  const upstream = await fetch(target.href, { cf: { cacheTtl: 86400, cacheEverything: true } });
  if (!upstream.ok) return new Response('Image unavailable', { status: 502 });
  const contentType = upstream.headers.get('content-type') || '';
  if (!contentType.startsWith('image/')) return new Response('Not an image', { status: 415 });
  return new Response(upstream.body, { status: 200, headers: { 'Content-Type': contentType, 'Cache-Control': 'public, max-age=86400', 'Access-Control-Allow-Origin': '*' } });
}
