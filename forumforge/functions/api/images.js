import { json, tavilyImages } from './_lib.js';

export async function onRequestPost({ request, env }) {
  const body = await request.json().catch(() => ({}));
  const anime = String(body.anime || '').trim();
  const scenes = Array.isArray(body.scenes) ? body.scenes : [];
  if (!anime || !scenes.length) return json({ error: 'Anime and scenes are required.' }, 400);
  if (!env.TAVILY_API_KEY) return json({ mode: 'demo', imagesByScene: scenes.map((scene) => ({ id: scene.id, images: [] })) });
  try {
    const imagesByScene = await Promise.all(scenes.map(async (scene) => ({ id: scene.id, images: await tavilyImages(`${anime} anime horizontal scene ${scene.title} ${scene.narration || ''}`, env.TAVILY_API_KEY) })));
    return json({ mode: 'tavily', imagesByScene });
  } catch {
    return json({ mode: 'fallback', imagesByScene: scenes.map((scene) => ({ id: scene.id, images: [] })) });
  }
}
