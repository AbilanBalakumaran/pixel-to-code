import { dispatchRenderWorkflow } from '../github-app.js';
import { enforceQuota, randomToken, normalizeManifest, writeJob, audioKey } from '../render-job-lib.js';
import { validSubscriptionId } from '../notifications/_lib.js';
import { notifyRender, renderProjectTitle } from './render-notifications.js';
import { json } from '../_lib.js';

export async function onRequestPost({ request, env }) {
  if (!env.RENDER_BUCKET) return json({ error: 'Le stockage R2 du rendu n’est pas configuré.' }, 503);
  const body = await request.json().catch(() => ({}));
  const requestedNotificationId = body?.notificationSubscriptionId;
  if (requestedNotificationId && !validSubscriptionId(requestedNotificationId)) return json({ error: 'Identifiant d’abonnement aux notifications invalide.' }, 400);
  const notificationSubscriptionId = validSubscriptionId(requestedNotificationId) ? requestedNotificationId : '';
  const id = `${Date.now().toString(36)}-${randomToken().slice(0, 20)}`;
  const token = randomToken();
  try {
    await enforceQuota(env);
    const { manifest, audio, uploads } = normalizeManifest(body, request, id, token);
    if (!audio) return json({ error: 'Une piste audio valide est requise pour un rendu serveur.' }, 400);
    await env.RENDER_BUCKET.put(audioKey(id, manifest.audioContentType), audio, { httpMetadata: { contentType: manifest.audioContentType } });
    const job = { id, token, status: uploads.length ? 'uploading' : 'queued', progress: 0, manifest, mediaUploads: uploads, notificationSubscriptionId, createdAt: manifest.createdAt, updatedAt: manifest.createdAt };
    await writeJob(env, job);
    if (uploads.length) {
      return json({ jobId: id, token, status: 'uploading', progress: 0, pollAfterMs: 3000, uploads: uploads.map(({ sceneIndex, mediaId, contentType, maxBytes }) => ({ sceneIndex, mediaId, contentType, maxBytes })) }, 201);
    }
    try {
      job.dispatch = await dispatchRenderWorkflow(env, id);
      job.status = 'dispatched';
      job.updatedAt = new Date().toISOString();
      await writeJob(env, job);
      await notifyRender(env, job, 'progress', `Le rendu de « ${renderProjectTitle(job)} » a démarré.`, 'started');
    } catch (error) {
      job.status = 'failed'; job.error = String(error?.message || error).slice(0, 300); job.updatedAt = new Date().toISOString();
      await writeJob(env, job);
      await notifyRender(env, job, 'failed', `Le rendu de « ${renderProjectTitle(job)} » n’a pas pu démarrer.`, 'failed');
      return json({ error: 'Le job a été créé mais GitHub Actions n’a pas pu être déclenché.', jobId: id, detail: job.error }, 502);
    }
    return json({ jobId: id, token, status: job.status, progress: 0, pollAfterMs: 3000 });
  } catch (error) {
    return json({ error: String(error?.message || 'Création du rendu impossible.') }, /quota|stockage/i.test(String(error?.message)) ? 429 : 400);
  }
}
