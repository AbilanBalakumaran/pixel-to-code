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

export async function onRequestGet({ request, env, params }) {
  if (!safeId(params.id)) return new Response('Identifiant invalide.', { status: 400 });
  const job = await readJob(env, params.id);
  if (!authorized(job, request, env)) return new Response('Introuvable.', { status: 404 });
  const object = await env.RENDER_BUCKET.get(compatibleResultKey(params.id));
  if (!object) return new Response('Le MP4 compatible n’est pas disponible.', { status: 404 });
  const preview = new URL(request.url).searchParams.get('preview') === '1';
  return new Response(object.body, { headers: {
    'Content-Type': 'video/mp4',
    'Content-Disposition': `${preview ? 'inline' : 'attachment'}; filename="forumforge-${params.id}-compatible.mp4"`,
    'Cache-Control': 'private, no-store',
    'X-Content-Type-Options': 'nosniff',
  } });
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
