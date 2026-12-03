import { findStoryboardImages, json } from './_lib.js';

export async function onRequestPost({ request, env }) {
  let body;
  try {
    body = await request.json();
  } catch {
    return json({ error: 'Corps de requête JSON invalide.' }, 400);
  }
  try {
    const result = await findStoryboardImages(body, env);
    return json(result.body, result.status);
  } catch (error) {
    const requestId = crypto.randomUUID();
    console.error('[images]', requestId, String(error?.message || error).slice(0, 240));
    return json({ error: 'La recherche d’images a rencontré une erreur côté serveur.', requestId }, 500);
  }
}
