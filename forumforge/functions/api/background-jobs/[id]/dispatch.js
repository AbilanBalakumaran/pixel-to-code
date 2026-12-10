import { dispatchWorkflow } from '../../github-app.js';
import { constantTimeEqual, json, readBackgroundJob, safeId, tokenFrom, writeBackgroundJob } from '../../background-job-lib.js';

const DISPATCH_STALE_MS = 2 * 60 * 1000;

export async function onRequestPost({ request, env, params }) {
  const id = String(params.id || '');
  if (!safeId(id)) return json({ error: 'Identifiant de tâche invalide.' }, 400);
  if (!env.RENDER_BUCKET) return json({ error: 'Stockage des tâches non configuré.' }, 503);
  const job = await readBackgroundJob(env, id);
  if (!job || !constantTimeEqual(job.token, tokenFrom(request))) return json({ error: 'Tâche introuvable.' }, 404);
  if (request.headers.get('Origin') !== new URL(request.url).origin) return json({ error: 'Origine de la demande non autorisée.' }, 403);
  if (job.status === 'dispatched' || job.status === 'processing' || job.status === 'completed' || job.status === 'failed') {
    return json({ jobId: id, status: job.status, pollAfterMs: 5000 });
  }
  if (job.status === 'dispatching' && Date.now() - Date.parse(job.dispatchStartedAt || job.updatedAt) < DISPATCH_STALE_MS) {
    return json({ jobId: id, status: 'dispatching', pollAfterMs: 5000 }, 202);
  }

  job.status = 'dispatching';
  job.progress = Math.max(Number(job.progress) || 0, 5);
  job.dispatchStartedAt = new Date().toISOString();
  job.updatedAt = job.dispatchStartedAt;
  await writeBackgroundJob(env, job);
  try {
    job.dispatch = await dispatchWorkflow(env, 'forumforge-background-task.yml', { job_id: id });
    job.status = 'dispatched';
    job.updatedAt = new Date().toISOString();
    await writeBackgroundJob(env, job);
    return json({ jobId: id, status: job.status, progress: job.progress, pollAfterMs: 5000 }, 202);
  } catch (error) {
    job.status = 'failed';
    job.error = String(error?.message || 'Impossible de démarrer la tâche.').slice(0, 300);
    job.updatedAt = new Date().toISOString();
    await writeBackgroundJob(env, job);
    return json({ error: 'Impossible de démarrer la tâche gratuite en arrière-plan.', detail: job.error }, 502);
  }
}
