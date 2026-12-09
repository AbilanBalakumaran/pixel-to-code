import {
  jsonResponse,
  normalizeSubscription,
  readJsonLimited,
  subscriptionId,
  subscriptionObjectKey,
  validatePushEndpoint,
} from './_lib.js';

export async function onRequestPost({ request, env }) {
  if (!env.RENDER_BUCKET) return jsonResponse({ error: 'Le stockage des notifications n’est pas configuré.' }, 503);
  let subscription;
  try {
    const body = await readJsonLimited(request);
    subscription = await normalizeSubscription(body?.subscription, body?.preferences);
  } catch (error) {
    return jsonResponse({ error: error?.message === 'Corps JSON requis.' || error?.message === 'JSON invalide.' || error?.message === 'Corps de requête trop volumineux.'
      ? error.message
      : 'Abonnement push invalide.' }, 400);
  }
  try {
    const id = await subscriptionId(subscription.endpoint);
    const key = await subscriptionObjectKey(subscription.endpoint);
    await env.RENDER_BUCKET.put(key, JSON.stringify(subscription), {
      httpMetadata: { contentType: 'application/json', cacheControl: 'private, no-store' },
    });
    return jsonResponse({ id }, 201);
  } catch {
    return jsonResponse({ error: 'Enregistrement de l’abonnement indisponible.' }, 503);
  }
}

export async function onRequestDelete({ request, env }) {
  if (!env.RENDER_BUCKET) return jsonResponse({ error: 'Le stockage des notifications n’est pas configuré.' }, 503);
  let endpoint;
  try {
    const body = await readJsonLimited(request);
    endpoint = validatePushEndpoint(body?.subscription?.endpoint);
  } catch (error) {
    return jsonResponse({ error: error?.message === 'Corps JSON requis.' || error?.message === 'JSON invalide.' || error?.message === 'Corps de requête trop volumineux.'
      ? error.message
      : 'Abonnement push invalide.' }, 400);
  }
  try {
    await env.RENDER_BUCKET.delete(await subscriptionObjectKey(endpoint));
    return jsonResponse({ ok: true });
  } catch {
    return jsonResponse({ error: 'Suppression de l’abonnement indisponible.' }, 503);
  }
}
