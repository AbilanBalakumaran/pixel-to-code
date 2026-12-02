import { json } from './_lib.js';

export async function onRequestPost({ request }) {
  const body = await request.json().catch(() => ({}));
  const scenes = Array.isArray(body.scenes) ? body.scenes : [];
  return json({ mode: 'storyboard-ready', scenes: scenes.length, message: 'Storyboard prêt pour un export vidéo FFmpeg ou un fournisseur de rendu.' });
}
