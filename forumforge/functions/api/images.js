import { findStoryboardImages, json } from './_lib.js';

export async function onRequestPost({ request, env }) {
  let body;
  try {
    body = await request.json();
  } catch {
    return json({ error: 'Corps de requête JSON invalide.' }, 400);
  }
  if (Array.isArray(body?.scenes) && body.scenes.length > 1) {
    return json({ error: 'Envoyez une seule scène par requête image pour respecter les limites Cloudflare.' }, 400);
  }
  try {
    // Keep verification tightly bounded per scene, but allow a second candidate
    // when the first is visually rejected so a single bad result does not blank the scene.
    const result = await findStoryboardImages({ ...body, articleImages: [] }, env, { maxVisionCalls: 2 });
    return json(result.body, result.status);
  } catch (error) {
    const requestId = crypto.randomUUID();
    console.error('[images]', requestId, String(error?.message || error).slice(0, 240));
    return json({ error: 'La recherche d’images a rencontré une erreur côté serveur.', requestId }, 500);
  }
}
