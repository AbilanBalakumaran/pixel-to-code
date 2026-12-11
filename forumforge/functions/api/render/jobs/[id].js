import { constantTimeEqual, readJob, writeJob, audioKey, resultKey, legacyResultKey, safeId } from '../../render-job-lib.js';
import { notifyRender, renderProjectTitle } from '../render-notifications.js';

function responseJson(data, status = 200) { return new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' } }); }
function tokenFrom(request) { return new URL(request.url).searchParams.get('token') || request.headers.get('Authorization')?.replace(/^Bearer\s+/i, '') || request.headers.get('X-Render-Callback') || ''; }
function authorized(job, request, env) { const token = tokenFrom(request); return Boolean(job && (constantTimeEqual(job.token, token) || (env.RENDER_CALLBACK_SECRET && constantTimeEqual(env.RENDER_CALLBACK_SECRET, token)))); }

export async function onRequestGet({ request, env, params }) {
  const id = params.id;
  if (!safeId(id)) return responseJson({ error: 'Identifiant invalide.' }, 400);
  const job = await readJob(env, id);
  if (!authorized(job, request, env)) return responseJson({ error: 'Job introuvable.' }, 404);
  const object = await env.RENDER_BUCKET.get(resultKey(id));
  if (new URL(request.url).pathname.endsWith('/result')) {
    if (object) return new Response(object.body, { headers: { 'Content-Type': 'video/webm', 'Content-Disposition': `attachment; filename="forumforge-${id}.webm"`, 'Cache-Control': 'private, no-store' } });
    const legacyObject = await env.RENDER_BUCKET.get(legacyResultKey(id));
    return legacyObject ? new Response(legacyObject.body, { headers: { 'Content-Type': 'video/mp4', 'Content-Disposition': `attachment; filename="forumforge-${id}.mp4"`, 'Cache-Control': 'private, no-store' } }) : responseJson({ error: 'Résultat indisponible.' }, 404);
  }
  if (new URL(request.url).pathname.endsWith('/input')) {
    const audio = await env.RENDER_BUCKET.get(audioKey(id));
    return audio ? new Response(audio.body, { headers: { 'Content-Type': 'audio/wav', 'Cache-Control': 'no-store' } }) : responseJson({ error: 'Audio introuvable.' }, 404);
  }
  if (env.RENDER_CALLBACK_SECRET && constantTimeEqual(env.RENDER_CALLBACK_SECRET, tokenFrom(request))) {
    const { token: _privateJobToken, ...callbackJob } = job;
    return responseJson(callbackJob);
  }
  return responseJson({ id: job.id, status: job.status, progress: Number(job.progress || 0), error: job.error || '', createdAt: job.createdAt, updatedAt: job.updatedAt, resultReady: job.status === 'completed' });
}

export async function onRequestPost({ request, env, params }) {
  const job = await readJob(env, params.id);
  if (!authorized(job, request, env)) return responseJson({ error: 'Job introuvable.' }, 404);
  const contentType = (request.headers.get('content-type') || '').split(';')[0].toLowerCase();
  if (contentType !== 'video/webm') return responseJson({ error: 'Le résultat doit être un WebM VP9.' }, 415);
  const bytes = await request.arrayBuffer();
  if (bytes.byteLength > 500 * 1024 * 1024) return responseJson({ error: 'Résultat trop volumineux (500 Mo maximum).' }, 413);
  await env.RENDER_BUCKET.put(resultKey(params.id), bytes, { httpMetadata: { contentType } });
  job.status = 'completed'; job.progress = 100; job.updatedAt = new Date().toISOString(); job.resultBytes = bytes.byteLength;
  await writeJob(env, job);
  await notifyRender(env, job, 'completed', `La vidéo de « ${renderProjectTitle(job)} » est prête dans ForumForge.`, 'completed');
  return responseJson({ ok: true, status: 'completed' });
}

export async function onRequestPatch({ request, env, params }) {
  const job = await readJob(env, params.id);
  if (!authorized(job, request, env)) return responseJson({ error: 'Job introuvable.' }, 404);
  const body = await request.json().catch(() => ({}));
  const previousStatus = job.status;
  job.status = ['queued', 'dispatched', 'running', 'completed', 'failed'].includes(body.status) ? body.status : job.status;
  job.progress = Math.min(99, Math.max(0, Number(body.progress || 0)));
  if (body.error) job.error = String(body.error).slice(0, 500);
  job.updatedAt = new Date().toISOString();
  let progressMilestone = 0;
  if (job.status === 'running') {
    progressMilestone = Math.floor(job.progress / 25) * 25;
    if (progressMilestone < 25 || progressMilestone <= Number(job.lastNotifiedProgress || 0)) progressMilestone = 0;
    else job.lastNotifiedProgress = progressMilestone;
  }
  await writeJob(env, job);
  if (job.status === 'failed' && previousStatus !== 'failed') {
    await notifyRender(env, job, 'failed', `Le rendu de « ${renderProjectTitle(job)} » a échoué. Ouvrez ForumForge pour consulter son état.`, 'failed');
  } else if (progressMilestone) {
    await notifyRender(env, job, 'progress', `Le rendu de « ${renderProjectTitle(job)} » a atteint ${progressMilestone} %.`, `progress-${progressMilestone}`);
  } else if (job.status === 'completed' && previousStatus !== 'completed') {
    await notifyRender(env, job, 'completed', `La vidéo de « ${renderProjectTitle(job)} » est prête dans ForumForge.`, 'completed');
  }
  return responseJson({ ok: true, status: job.status, progress: job.progress });
}
