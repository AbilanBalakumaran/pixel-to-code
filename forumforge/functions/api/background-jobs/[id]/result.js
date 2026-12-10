import {
  backgroundResultKey,
  isCallback,
  json,
  MAX_BACKGROUND_RESULT_BYTES,
  readBackgroundJob,
  safeId,
  writeBackgroundJob,
} from '../../background-job-lib.js';

export async function onRequestPost({ request, env, params }) {
  const id = String(params.id || '');
  if (!safeId(id)) return json({ error: 'Identifiant de tâche invalide.' }, 400);
  if (!isCallback(request, env)) return json({ error: 'Non autorisé.' }, 404);
  const job = await readBackgroundJob(env, id);
  if (!job) return json({ error: 'Tâche introuvable.' }, 404);
  const length = Number(request.headers.get('Content-Length') || 0);
  if (length > MAX_BACKGROUND_RESULT_BYTES) return json({ error: 'Le résultat dépasse la taille autorisée.' }, 413);
  const raw = await request.text();
  if (new TextEncoder().encode(raw).byteLength > MAX_BACKGROUND_RESULT_BYTES) return json({ error: 'Le résultat dépasse la taille autorisée.' }, 413);
  let body;
  try { body = JSON.parse(raw); } catch { return json({ error: 'Résultat JSON invalide.' }, 400); }
  if (!['completed', 'failed'].includes(body?.status)) return json({ error: 'État final de tâche invalide.' }, 400);

  if (body.status === 'completed') {
    const resultText = JSON.stringify(body.result ?? null);
    if (new TextEncoder().encode(resultText).byteLength > MAX_BACKGROUND_RESULT_BYTES) return json({ error: 'Le résultat dépasse la taille autorisée.' }, 413);
    await env.RENDER_BUCKET.put(backgroundResultKey(id), resultText, {
      httpMetadata: { contentType: 'application/json', cacheControl: 'private, no-store' },
    });
    job.status = 'completed';
    job.progress = Math.max(Number(job.progress) || 0, 75);
  } else {
    job.status = 'failed';
    job.error = String(body.error || 'La tâche en arrière-plan a échoué.').slice(0, 500);
  }
  job.updatedAt = new Date().toISOString();
  await writeBackgroundJob(env, job);
  return json({ ok: true, status: job.status });
}
