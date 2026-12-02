import { json } from './_lib.js';

export async function onRequestPost({ request }) {
  const body = await request.json().catch(() => ({}));
  const scenes = Array.isArray(body.scenes) ? body.scenes : [];
  const sceneManifest = scenes.map((scene) => ({ id: scene.id, duration: scene.duration, narration: scene.narration || '', imageUrl: scene.imageUrl || '' }));
  return json({ mode: 'storyboard-ready', scenes: scenes.length, sceneManifest, message: 'Storyboard prêt pour un export vidéo FFmpeg ou un fournisseur de rendu.' });
}
