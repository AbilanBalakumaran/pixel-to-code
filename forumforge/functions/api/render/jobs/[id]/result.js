import { readJob, writeJob, resultKey, legacyResultKey, constantTimeEqual, safeId } from '../../../render-job-lib.js';
import { notifyRender, renderProjectTitle } from '../../render-notifications.js';
function token(request) { return new URL(request.url).searchParams.get('token') || request.headers.get('Authorization')?.replace(/^Bearer\s+/i, '') || request.headers.get('X-Render-Callback') || ''; }
export async function onRequestGet({ request, env, params }) {
  if (!safeId(params.id)) return new Response('Identifiant invalide.', { status: 400 });
  const job = await readJob(env, params.id); const supplied = token(request);
  if (!job || !(constantTimeEqual(job.token, supplied) || (env.RENDER_CALLBACK_SECRET && constantTimeEqual(env.RENDER_CALLBACK_SECRET, supplied)))) return new Response('Introuvable.', { status: 404 });
  const object = await env.RENDER_BUCKET.get(resultKey(params.id));
  if (object) return new Response(object.body, { headers: { 'Content-Type': 'video/webm', 'Content-Disposition': `attachment; filename="forumforge-${params.id}.webm"`, 'Cache-Control': 'private, no-store' } });
  const legacyObject = await env.RENDER_BUCKET.get(legacyResultKey(params.id));
  return legacyObject ? new Response(legacyObject.body, { headers: { 'Content-Type': 'video/mp4', 'Content-Disposition': `attachment; filename="forumforge-${params.id}.mp4"`, 'Cache-Control': 'private, no-store' } }) : new Response('Résultat indisponible.', { status: 404 });
}

export async function onRequestPost({ request, env, params }) {
  if (!safeId(params.id)) return new Response('Identifiant invalide.', { status: 400 });
  const job = await readJob(env, params.id); const supplied = token(request);
  if (!job || !(constantTimeEqual(job.token, supplied) || (env.RENDER_CALLBACK_SECRET && constantTimeEqual(env.RENDER_CALLBACK_SECRET, supplied)))) return new Response('Introuvable.', { status: 404 });
  const contentType = (request.headers.get('content-type') || '').split(';')[0].toLowerCase();
  if (contentType !== 'video/webm') return new Response('Le résultat doit être un WebM VP9.', { status: 415 });
  const bytes = await request.arrayBuffer();
  if (bytes.byteLength > 500 * 1024 * 1024) return new Response('Résultat trop volumineux.', { status: 413 });
  await env.RENDER_BUCKET.put(resultKey(params.id), bytes, { httpMetadata: { contentType } });
  job.status = 'completed'; job.progress = 100; job.resultBytes = bytes.byteLength; job.updatedAt = new Date().toISOString();
  await writeJob(env, job);
  await notifyRender(env, job, 'completed', `La vidéo de « ${renderProjectTitle(job)} » est prête dans ForumForge.`, 'completed');
  return new Response(JSON.stringify({ ok: true, status: 'completed' }), { headers: { 'Content-Type': 'application/json' } });
}
