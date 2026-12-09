import { sendNotification, validSubscriptionId } from '../notifications/_lib.js';

function projectTitle(job) {
  return String(job?.manifest?.title || 'votre projet').trim().slice(0, 80) || 'votre projet';
}

/** Sends one render notification without letting push-provider errors fail the render API. */
export async function notifyRender(env, job, type, message, tagSuffix) {
  const id = job?.notificationSubscriptionId;
  if (!validSubscriptionId(id)) return { skipped: 1 };

  const title = type === 'completed'
    ? 'Rendu terminé'
    : type === 'failed'
      ? 'Échec du rendu'
      : 'Rendu en cours';
  try {
    return await sendNotification(env, id, type, {
      title,
      body: String(message || '').slice(0, 450),
      url: '/',
      tag: `forumforge-${job.id}-${String(tagSuffix || type).slice(0, 32)}`,
    });
  } catch (error) {
    console.warn('[render-notifications] Envoi push impossible:', String(error?.message || error).slice(0, 160));
    return { failed: 1 };
  }
}

export function renderProjectTitle(job) {
  return projectTitle(job);
}
