import {
  backgroundResultKey,
  json,
  readBackgroundJob,
  safeId,
  tokenFrom,
  constantTimeEqual,
} from '../background-job-lib.js';

export async function onRequestGet({ request, env, params }) {
  const id = String(params.id || '');
  if (!safeId(id)) return json({ error: 'Identifiant de tâche invalide.' }, 400);
  const job = await readBackgroundJob(env, id);
  if (!job || !constantTimeEqual(job.token, tokenFrom(request))) return json({ error: 'Tâche introuvable.' }, 404);

  const response = {
    jobId: job.id,
    kind: job.kind,
    status: job.status,
    createdAt: job.createdAt,
    updatedAt: job.updatedAt,
    progress: Math.min(100, Math.max(0, Number(job.progress) || 0)),
    pollAfterMs: job.status === 'dispatched' ? 5000 : 1500,
    ...(job.error ? { error: job.error } : {}),
  };
  if (job.status === 'completed') {
    const result = await env.RENDER_BUCKET.get(backgroundResultKey(id));
    response.result = result ? await result.json() : null;
  }
  return json(response);
}
