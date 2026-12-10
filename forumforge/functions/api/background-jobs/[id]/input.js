import { backgroundInputKey, isCallback, json, safeId } from '../../background-job-lib.js';

export async function onRequestGet({ request, env, params }) {
  const id = String(params.id || '');
  if (!safeId(id)) return json({ error: 'Identifiant de tâche invalide.' }, 400);
  if (!isCallback(request, env)) return json({ error: 'Non autorisé.' }, 404);
  const object = await env.RENDER_BUCKET?.get(backgroundInputKey(id));
  if (!object) return json({ error: 'Entrée de tâche introuvable.' }, 404);
  return new Response(object.body, {
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'private, no-store' },
  });
}
