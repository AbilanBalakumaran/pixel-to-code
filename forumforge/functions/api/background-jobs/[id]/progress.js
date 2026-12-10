import { isCallback, json, readBackgroundJob, safeId, writeBackgroundJob } from '../../background-job-lib.js';

export async function onRequestPost({ request, env, params }) {
  const id = String(params.id || '');
  if (!safeId(id)) return json({ error: 'Identifiant de tâche invalide.' }, 400);
  if (!isCallback(request, env)) return json({ error: 'Non autorisé.' }, 404);
  const job = await readBackgroundJob(env, id);
  if (!job || ['completed', 'failed'].includes(job.status)) return json({ error: 'Tâche introuvable ou terminée.' }, 404);
  const body = await request.json().catch(() => null);
  const progress = Number(body?.progress);
  if (!Number.isFinite(progress) || progress < 0 || progress > 99) return json({ error: 'Pourcentage de progression invalide.' }, 400);

  job.progress = Math.max(Number(job.progress) || 0, Math.floor(progress));
  job.status = 'processing';
  job.updatedAt = new Date().toISOString();
  await writeBackgroundJob(env, job);
  return json({ ok: true, progress: job.progress });
}
