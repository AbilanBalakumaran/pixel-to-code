import { jsonResponse, readJsonLimited, sendNotification, validSubscriptionId } from './_lib.js';

export async function onRequestPost({ request, env }) {
  if (!env.RENDER_BUCKET) return jsonResponse({ error: 'Le stockage des notifications n’est pas configuré.' }, 503);

  let body;
  try {
    body = await readJsonLimited(request);
  } catch (error) {
    return jsonResponse({ error: error?.message || 'Corps de requête invalide.' }, 400);
  }
  const id = body?.subscriptionId;
  if (!validSubscriptionId(id)) return jsonResponse({ error: 'Abonnement de notification invalide. Réactivez les notifications puis réessayez.' }, 400);

  const result = await sendNotification(env, id, 'test', {
    title: 'Test ForumForge',
    body: 'Les notifications push serveur fonctionnent sur cet appareil.',
    url: '/',
    tag: `forumforge-test-${Date.now()}`,
  });

  if (result.sent) return jsonResponse({ ok: true });
  if (result.removed) return jsonResponse({ error: 'Cet abonnement n’est plus valide. Réactivez les notifications puis réessayez.' }, 410);
  if (result.skipped) return jsonResponse({ error: 'Abonnement introuvable. Réactivez les notifications puis réessayez.' }, 404);
  return jsonResponse({ error: 'Le service push n’a pas accepté la notification. Vérifiez votre connexion puis réessayez.' }, 503);
}
