import { sceneImageCandidates } from './scene-images.js';

export async function preloadSceneImages(scenes, loadImage, concurrency = 4) {
  const images = new Array(scenes.length).fill(null);
  let cursor = 0;
  const worker = async () => {
    while (cursor < scenes.length) {
      const index = cursor++;
      const scene = scenes[index];
      for (const url of sceneImageCandidates(scene)) {
        try {
          const image = await loadImage(url);
          if (image) {
            images[index] = image;
            break;
          }
        } catch {
          // Un échec de source ne doit pas arrêter les autres possibilités ni les autres plans.
        }
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(Math.max(1, concurrency), scenes.length) }, worker));
  const missing = scenes.filter((_, index) => !images[index]);
  if (missing.length) throw new Error(`Image introuvable pour ${missing.map((scene) => scene.title || `plan ${scene.id}`).join(', ')}. Relancez la recherche d’images.`);
  return images;
}
