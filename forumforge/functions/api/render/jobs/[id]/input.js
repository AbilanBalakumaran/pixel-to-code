import { readJob, audioKey, constantTimeEqual, safeId } from '../../../render-job-lib.js';
function token(request) { return new URL(request.url).searchParams.get('token') || request.headers.get('Authorization')?.replace(/^Bearer\s+/i, '') || request.headers.get('X-Render-Callback') || ''; }
export async function onRequestGet({ request, env, params }) {
  if (!safeId(params.id)) return new Response('Identifiant invalide.', { status: 400 });
  const job = await readJob(env, params.id); const supplied = token(request);
  if (!job || !(constantTimeEqual(job.token, supplied) || (env.RENDER_CALLBACK_SECRET && constantTimeEqual(env.RENDER_CALLBACK_SECRET, supplied)))) return new Response('Introuvable.', { status: 404 });
  const contentType = job.manifest?.audioContentType || 'audio/wav';
  const object = await env.RENDER_BUCKET.get(audioKey(params.id, contentType));
  return object ? new Response(object.body, { headers: { 'Content-Type': contentType, 'Cache-Control': 'no-store' } }) : new Response('Audio introuvable.', { status: 404 });
}
