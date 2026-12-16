const MAX_FILE_BYTES = 100 * 1024 * 1024;
const MEDIA_PATH = /^\/data\/[a-f0-9]{32}\.(?:mp4|webm)$/i;
const wait = (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds));

function error(status, message, headers = {}) {
  return new Response(message, { status, headers: { 'Cache-Control': 'no-store', ...headers } });
}

export async function onRequestGet({ request }) {
  const requestUrl = new URL(request.url);
  let target;
  try { target = new URL(requestUrl.searchParams.get('url') || ''); } catch { return error(400, 'URL de média invalide.'); }
  if (target.protocol !== 'https:' || target.hostname !== 'www.sakugabooru.com' || target.port || target.username || target.password || target.search || target.hash || !MEDIA_PATH.test(target.pathname)) {
    return error(403, 'Seuls les extraits Sakugabooru MP4/WebM sont autorisés.');
  }

  const range = request.headers.get('range') || '';
  if (range && !/^bytes=(?:\d+-\d*|-\d+)$/i.test(range)) return error(416, 'Plage vidéo invalide.', { 'Accept-Ranges': 'bytes' });
  const headers = {
    Accept: 'video/mp4, video/webm, */*;q=0.8',
    Referer: 'https://www.sakugabooru.com/',
    'User-Agent': 'Mozilla/5.0 ForumForge/0.2 (+https://forumforge.pages.dev)',
  };
  if (range) headers.Range = range;

  let upstream = null;
  for (let attempt = 0; attempt < 2; attempt += 1) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 15_000);
    try {
      upstream = await fetch(target.href, { headers, redirect: 'manual', signal: controller.signal });
    } catch {
      if (attempt === 0) { await wait(200); continue; }
      return error(502, 'Le média Sakugabooru est temporairement indisponible.');
    } finally {
      clearTimeout(timeout);
    }
    if (attempt === 0 && (upstream.status === 429 || upstream.status >= 500)) {
      try { await upstream.body?.cancel(); } catch {}
      await wait(200);
      continue;
    }
    break;
  }
  if (!upstream) return error(502, 'Le média Sakugabooru est temporairement indisponible.');
  if (range ? upstream.status !== 206 : upstream.status !== 200) return error(502, 'Le média Sakugabooru n’a pas pu être lu avec la plage demandée.');

  const contentType = String(upstream.headers.get('content-type') || '').split(';')[0].toLowerCase();
  const expectedType = target.pathname.toLowerCase().endsWith('.webm') ? 'video/webm' : 'video/mp4';
  if (contentType !== expectedType) return error(415, 'Le type du fichier vidéo ne correspond pas à son extension.');
  const lengthHeader = upstream.headers.get('content-length') || '';
  const length = /^\d+$/.test(lengthHeader) ? Number(lengthHeader) : NaN;
  const contentRange = upstream.headers.get('content-range') || '';
  const rangeMatch = range ? contentRange.match(/^bytes (\d+)-(\d+)\/(\d+)$/i) : null;
  if (range && !rangeMatch) return error(502, 'Sakugabooru n’a pas précisé la taille totale de la plage vidéo.');
  const total = rangeMatch ? Number(rangeMatch[3]) : length;
  if (!Number.isFinite(length) || length <= 0 || !Number.isFinite(total) || total <= 0) {
    return error(502, 'La taille du média Sakugabooru n’a pas pu être vérifiée.');
  }
  if (length > MAX_FILE_BYTES || total > MAX_FILE_BYTES) {
    return error(413, 'Clip trop volumineux (maximum 100 Mo).');
  }

  const responseHeaders = new Headers({
    'Content-Type': contentType,
    'Cache-Control': 'private, no-store',
    'Content-Disposition': 'inline',
    'Accept-Ranges': 'bytes',
    'Vary': 'Range',
    'Access-Control-Allow-Origin': '*',
    'X-Content-Type-Options': 'nosniff',
  });
  for (const name of ['content-length', 'content-range', 'etag', 'last-modified']) {
    const value = upstream.headers.get(name);
    if (value) responseHeaders.set(name, value);
  }
  return new Response(upstream.body, { status: upstream.status, headers: responseHeaders });
}
