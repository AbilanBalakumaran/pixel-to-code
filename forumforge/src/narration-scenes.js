import { restoreSceneImage, preserveSceneImages, sceneImageCandidates, selectSceneImage } from './scene-images.js';
import { motionForShot } from './image-motion.js';

export function buildNarrationScenes(timeline, previousScenes, anime, options = {}) {
  const excluded = new Set(options.excludeImageUrls || []);
  const previous = previousScenes.map((scene) => restoreSceneImage(scene, anime)).map((scene) => {
    if (!scene.imageUrl || !excluded.has(scene.imageUrl)) return scene;
    return { ...scene, imageUrl: '', suggestions: (scene.suggestions || []).filter((url) => !excluded.has(url)) };
  });
  const images = previous.filter((scene) => scene.imageUrl && !excluded.has(scene.imageUrl));
  let previousImage = '';
  const scenes = timeline.map((entry, index) => {
    const matching = previous.find((scene) => scene.narration === entry.text && scene.imageUrl !== previousImage);
    const alternatives = images.filter((scene) => scene.imageUrl !== previousImage);
    const reusable = matching || alternatives[index % Math.max(1, alternatives.length)] || images[index % Math.max(1, images.length)];
    previousImage = reusable?.imageUrl || '';
    return {
      ...reusable,
      id: index + 1,
      title: `Phrase ${index + 1}`,
      tag: `PHRASE ${index + 1}`,
      narration: entry.text,
      description: entry.text,
      start: entry.start,
      end: entry.end,
      seconds: entry.seconds,
      duration: `${entry.start.toFixed(2)} s — ${entry.end.toFixed(2)} s`,
      motion: motionForShot(index),
      imageUrl: reusable?.imageUrl || '',
    };
  });
  // The narration is now the exact subject of each shot. Never refill an
  // unmatched phrase with a generic anime image while rebuilding the timeline.
  return avoidAdjacentDuplicates(preserveSceneImages(scenes, anime, {
    excludeUrls: [...excluded],
    seed: options.seed,
    requireTagMatch: true,
  }), anime);
}

export function avoidAdjacentDuplicates(scenes, anime) {
  let previousUrl = '';
  return scenes.map((scene) => {
    let updated = scene;
    if (scene.imageUrl && scene.imageUrl === previousUrl) {
      const alternate = sceneImageCandidates(scene).find((url) => url !== previousUrl);
      if (alternate) updated = selectSceneImage(scene, alternate, anime);
    }
    previousUrl = updated.imageUrl;
    return updated;
  });
}
