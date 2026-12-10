const PREVIEW_PATH = /^\/data\/preview\/[a-f0-9]{32}\.(?:jpe?g|png|webp)$/i;
const MAX_PREVIEW_BYTES = 4 * 1024 * 1024;
const ALLOWED_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);

function error(status, message) {
  return new Response(message, { status, headers: { 'Cache-Control': 'no-store', 'Content-Type': 'text/plain; charset=utf-8' } });
}

export async function onRequestGet({ request }) {
  const requestUrl = new URL(request.url);
  let target;
  try { target = new URL(requestUrl.searchParams.get('url') || ''); }
  catch { return error(400, 'URL d’aperçu invalide.'); }

  if (target.protocol !== 'https:' || target.hostname !== 'www.sakugabooru.com' || target.port || target.username || target.password || target.search || target.hash || !PREVIEW_PATH.test(target.pathname)) {
    return error(403, 'Seules les images d’aperçu Sakugabooru sont autorisées.');
  }

  let upstream;
  try {
    upstream = await fetch(target.href, {
      headers: {
        Accept: 'image/avif,image/webp,image/apng,image/jpeg,image/png,*/*;q=0.8',
        Referer: 'https://www.sakugabooru.com/',
        'User-Agent': 'Mozilla/5.0 ForumForge/0.2 (+https://forumforge.pages.dev)',
      },
      redirect: 'manual',
    });
  } catch {
    return error(502, 'L’image d’aperçu Sakugabooru est temporairement indisponible.');
  }
  if (upstream.status !== 200 || !upstream.body) return error(502, 'L’image d’aperçu Sakugabooru est indisponible.');

  const contentType = String(upstream.headers.get('content-type') || '').split(';')[0].toLowerCase();
  if (!ALLOWED_TYPES.has(contentType)) return error(415, 'Le type de l’image d’aperçu n’est pas pris en charge.');
  const extension = target.pathname.split('.').at(-1).toLowerCase();
  const expectedType = ['jpg', 'jpeg'].includes(extension) ? 'image/jpeg' : `image/${extension}`;
  if (contentType !== expectedType) return error(415, 'Le type de l’image ne correspond pas à son extension.');

  const reader = upstream.body.getReader();
  const chunks = [];
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > MAX_PREVIEW_BYTES) {
        await reader.cancel();
        return error(413, 'Image d’aperçu trop volumineuse.');
      }
      chunks.push(value);
    }
  } catch {
    return error(502, 'Le téléchargement de l’image d’aperçu a échoué.');
  }
  if (!size) return error(502, 'L’image d’aperçu est vide.');

  const body = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    body.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return new Response(body, {
    headers: {
      'Content-Type': contentType,
      'Content-Length': String(size),
      'Cache-Control': 'public, max-age=86400, s-maxage=604800',
      'Content-Disposition': 'inline',
      'Access-Control-Allow-Origin': '*',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}
