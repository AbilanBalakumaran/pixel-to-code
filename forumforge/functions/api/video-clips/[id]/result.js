import { callbackSecret, MAX_RESULT_BYTES, readJob, resultKey, safeClipId, writeJob } from '../../video-clip-job-lib.js';

const json = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' } });

export async function onRequestPost({ request, env, params }) {
  if (!safeClipId(params.id) || !callbackSecret(request, env)) return json({ error: 'Callback non autorisé.' }, 404);
  const job = await readJob(env, params.id);
  if (!job) return json({ error: 'Job introuvable.' }, 404);
  const type = (request.headers.get('content-type') || '').split(';')[0].toLowerCase();
  if (type !== 'video/webm') return json({ error: 'Le callback doit fournir un fichier video/webm.' }, 415);
  const length = Number(request.headers.get('content-length') || 0);
  if (length > MAX_RESULT_BYTES) return json({ error: 'Clip trop volumineux.' }, 413);
  const bytes = await request.arrayBuffer();
  if (!bytes.byteLength || bytes.byteLength > MAX_RESULT_BYTES) return json({ error: 'Clip vide ou trop volumineux.' }, 413);
  await env.RENDER_BUCKET.put(resultKey(params.id), bytes, { httpMetadata: { contentType: 'video/webm', contentDisposition: `inline; filename="forumforge-clip-${params.id}.webm"` } });
  job.status = 'completed'; job.progress = 100; job.resultBytes = bytes.byteLength; job.updatedAt = new Date().toISOString();
  await writeJob(env, job);
  return json({ ok: true, status: job.status, bytes: bytes.byteLength });
}

export async function onRequestPatch({ request, env, params }) {
  if (!safeClipId(params.id) || !callbackSecret(request, env)) return json({ error: 'Callback non autorisé.' }, 404);
  const job = await readJob(env, params.id);
  if (!job) return json({ error: 'Job introuvable.' }, 404);
  const body = await request.json().catch(() => ({}));
  if (body.status === 'failed') job.status = 'failed';
  if (Number.isFinite(Number(body.progress))) job.progress = Math.min(99, Math.max(0, Number(body.progress)));
  if (body.error) job.error = String(body.error).slice(0, 500);
  job.updatedAt = new Date().toISOString();
  await writeJob(env, job);
  return json({ ok: true, status: job.status, progress: job.progress });
}
