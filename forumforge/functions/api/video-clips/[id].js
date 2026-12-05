import { callbackSecret, constantTimeEqual, readJob, resultKey, safeClipId } from '../video-clip-job-lib.js';

const json = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' } });
const tokenFrom = (request) => new URL(request.url).searchParams.get('token') || request.headers.get('Authorization')?.replace(/^Bearer\s+/i, '') || '';
const authorized = (job, request, env) => Boolean(job && (constantTimeEqual(job.token, tokenFrom(request)) || callbackSecret(request, env)));

export async function onRequestGet({ request, env, params }) {
  if (!safeClipId(params.id)) return json({ error: 'Identifiant de clip invalide.' }, 400);
  const job = await readJob(env, params.id);
  if (!authorized(job, request, env)) return json({ error: 'Job introuvable.' }, 404);
  const object = await env.RENDER_BUCKET.head(resultKey(params.id));
  return json({ id: job.id, sceneId: job.sceneId, status: job.status, progress: Number(job.progress || 0), error: job.error || '', createdAt: job.createdAt, updatedAt: job.updatedAt, resultReady: Boolean(object), mediaUrl: object ? new URL(`/api/video-clips/${encodeURIComponent(job.id)}/media?token=${encodeURIComponent(job.token)}`, request.url).href : '' });
}
