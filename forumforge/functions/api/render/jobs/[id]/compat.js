import { compatibleResultKey, constantTimeEqual, readJob, safeId } from '../../../render-job-lib.js';

function suppliedToken(request) {
  return new URL(request.url).searchParams.get('token')
    || request.headers.get('Authorization')?.replace(/^Bearer\s+/i, '')
    || request.headers.get('X-Render-Callback')
    || '';
}

function authorized(job, request, env) {
  const token = suppliedToken(request);
  return Boolean(job && (
    constantTimeEqual(job.token, token)
    || (env.RENDER_CALLBACK_SECRET && constantTimeEqual(env.RENDER_CALLBACK_SECRET, token))
  ));
}

function parseRange(value, size) {
  if (!value) return null;
  const match = String(value).match(/^bytes=(\d*)-(\d*)$/i);
  if (!match || (!match[1] && !match[2]) || !Number.isSafeInteger(size) || size <= 0) return false;
  let start;
  let end;
  if (!match[1]) {
    const suffixLength = Number(match[2]);
    if (!Number.isSafeInteger(suffixLength) || suffixLength <= 0) return false;
    start = Math.max(0, size - suffixLength);
    end = size - 1;
  } else {
    start = Number(match[1]);
    end = match[2] ? Number(match[2]) : size - 1;
    if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end) || start >= size || end < start) return false;
    end = Math.min(end, size - 1);
  }
  return { start, end, length: end - start + 1 };
}

function responseHeaders(size, preview, range, id) {
  const headers = new Headers({
    'Content-Type': 'video/mp4',
    'Content-Disposition': `${preview ? 'inline' : 'attachment'}; filename="forumforge-${id}-compatible.mp4"`,
    'Cache-Control': 'private, no-store',
    'Accept-Ranges': 'bytes',
    'X-Content-Type-Options': 'nosniff',
  });
  if (range) {
    headers.set('Content-Range', `bytes ${range.start}-${range.end}/${size}`);
    headers.set('Content-Length', String(range.length));
  } else {
    headers.set('Content-Length', String(size));
  }
  return headers;
}

async function serveCompatible({ request, env, params }, headOnly = false) {
  if (!safeId(params.id)) return new Response('Identifiant invalide.', { status: 400 });
  const job = await readJob(env, params.id);
  if (!authorized(job, request, env)) return new Response('Introuvable.', { status: 404 });
  const preview = new URL(request.url).searchParams.get('preview') === '1';
  const key = compatibleResultKey(params.id);
  const requestedRange = request.headers.get('Range');
  if (headOnly) {
    const metadata = await env.RENDER_BUCKET.head(key);
    if (!metadata) return new Response('Le MP4 compatible n’est pas disponible.', { status: 404 });
    const range = parseRange(requestedRange, metadata.size);
    if (range === false) return new Response('Plage vidéo invalide.', { status: 416, headers: { 'Accept-Ranges': 'bytes', 'Content-Range': `bytes */${metadata.size}` } });
    return new Response(null, { status: range ? 206 : 200, headers: responseHeaders(metadata.size, preview, range, params.id) });
  }

  const metadata = await env.RENDER_BUCKET.head(key);
  if (!metadata) return new Response('Le MP4 compatible n’est pas disponible.', { status: 404 });
  const size = metadata.size;
  const range = parseRange(requestedRange, size);
  if (range === false) return new Response('Plage vidéo invalide.', { status: 416, headers: { 'Accept-Ranges': 'bytes', 'Content-Range': `bytes */${size}` } });
  if (!range) {
    const object = await env.RENDER_BUCKET.get(key);
    if (!object) return new Response('Le MP4 compatible n’est pas disponible.', { status: 404 });
    return new Response(object.body, { status: 200, headers: responseHeaders(size, preview, null, params.id) });
  }

  const rangedObject = await env.RENDER_BUCKET.get(key, { range: { offset: range.start, length: range.length } });
  if (!rangedObject) return new Response('Le MP4 compatible n’est pas disponible.', { status: 404 });
  return new Response(rangedObject.body, { status: 206, headers: responseHeaders(size, preview, range, params.id) });
}

export async function onRequestGet(context) {
  return serveCompatible(context);
}

export async function onRequestHead(context) {
  return serveCompatible(context, true);
}

export async function onRequestPost({ request, env, params }) {
  if (!safeId(params.id)) return new Response('Identifiant invalide.', { status: 400 });
  const job = await readJob(env, params.id);
  const callbackToken = request.headers.get('X-Render-Callback') || '';
  if (!job || !env.RENDER_CALLBACK_SECRET || !constantTimeEqual(env.RENDER_CALLBACK_SECRET, callbackToken)) return new Response('Introuvable.', { status: 404 });
  const contentType = (request.headers.get('content-type') || '').split(';')[0].toLowerCase();
  if (contentType !== 'video/mp4') return new Response('Le fichier de compatibilité doit être un MP4.', { status: 415 });
  const bytes = await request.arrayBuffer();
  if (!bytes.byteLength || bytes.byteLength > 500 * 1024 * 1024) return new Response('Fichier vide ou trop volumineux.', { status: 413 });
  await env.RENDER_BUCKET.put(compatibleResultKey(params.id), bytes, { httpMetadata: { contentType } });
  return new Response(JSON.stringify({ ok: true, bytes: bytes.byteLength }), { headers: { 'Content-Type': 'application/json' } });
}
