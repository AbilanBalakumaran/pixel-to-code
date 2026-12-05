import { callbackSecret, constantTimeEqual, readJob, resultKey, safeClipId } from '../../video-clip-job-lib.js';

const json = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' } });
const tokenFrom = (request) => new URL(request.url).searchParams.get('token') || request.headers.get('Authorization')?.replace(/^Bearer\s+/i, '') || '';

export async function onRequestGet({ request, env, params }) {
  if (!safeClipId(params.id)) return json({ error: 'Identifiant de clip invalide.' }, 400);
  const job = await readJob(env, params.id);
  const token = tokenFrom(request);
  if (!job || !(constantTimeEqual(job.token, token) || callbackSecret(request, env))) return json({ error: 'Clip introuvable.' }, 404);
  const object = await env.RENDER_BUCKET.get(resultKey(params.id));
  if (!object) return json({ error: 'Clip indisponible.' }, 404);
  return new Response(object.body, { headers: { 'Content-Type': 'video/webm', 'Content-Disposition': `inline; filename="forumforge-clip-${params.id}.webm"`, 'Cache-Control': 'private, no-store', 'Accept-Ranges': 'bytes' } });
}
