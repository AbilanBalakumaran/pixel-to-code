import { restoreSceneImage, preserveSceneImages, sceneImageCandidates, selectSceneImage } from './scene-images.js';
import { motionForShot } from './image-motion.js';

export const FALLBACK_SCENE_COUNT = 5;

export function ensureFallbackScenes(scenes = [], anime = '') {
  const primaryScenes = scenes.filter((scene) => !scene?.isFallbackScene);
  const previousFallbacks = scenes.filter((scene) => scene?.isFallbackScene);
  const end = primaryScenes.at(-1)?.end || 0;
  const extras = Array.from({ length: FALLBACK_SCENE_COUNT }, (_, index) => ({
    ...(previousFallbacks[index] || {}),
    id: primaryScenes.length + index + 1,
    title: `Phase extra ${index + 1}`,
    tag: `PHASE EXTRA ${index + 1}`,
    narration: '',
    description: `Clip vidéo de secours ${index + 1}`,
    start: end,
    end,
    seconds: 0,
    duration: 'SECours',
    motion: motionForShot(primaryScenes.length + index),
    animeContext: anime || previousFallbacks[index]?.animeContext || primaryScenes.at(-1)?.animeContext || '',
    isFallbackScene: true,
    imageUrl: '',
    suggestions: [],
  }));
  return [...primaryScenes, ...extras];
}

export function buildNarrationScenes(timeline, previousScenes, anime, options = {}) {
  const excluded = new Set(options.excludeImageUrls || []);
  const previous = previousScenes.filter((scene) => !scene?.isFallbackScene).map((scene) => restoreSceneImage(scene, anime)).map((scene) => {
    if (!scene.imageUrl || !excluded.has(scene.imageUrl)) return scene;
    return { ...scene, imageUrl: '', suggestions: (scene.suggestions || []).filter((url) => !excluded.has(url)) };
  });
  const images = previous.filter((scene) => scene.imageUrl && !excluded.has(scene.imageUrl));
  let previousImage = '';
  const scenes = timeline.map((entry, index) => {
    const matching = previous.find((scene) => scene.narration === entry.text && (scene.videoUrl || (scene.imageUrl && scene.imageUrl !== previousImage)));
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
      suggestions: reusable?.suggestions || [],
    };
  });
  // The narration is now the exact subject of each shot. Never refill an
  // unmatched phrase with a generic anime image while rebuilding the timeline.
  const narratedScenes = avoidAdjacentDuplicates(preserveSceneImages(scenes, anime, {
    excludeUrls: [...excluded],
    seed: options.seed,
    requireTagMatch: true,
  }), anime);
  const previousFallbacks = previousScenes.filter((scene) => scene?.isFallbackScene);
  return ensureFallbackScenes([...narratedScenes, ...previousFallbacks], anime);
}

export function avoidAdjacentDuplicates(scenes, anime) {
  const usedUrls = new Set();
  return scenes.map((scene) => {
    let updated = scene;
    if (scene.imageUrl && usedUrls.has(scene.imageUrl)) {
      const alternate = sceneImageCandidates(scene).find((url) => !usedUrls.has(url));
      if (alternate) updated = selectSceneImage(scene, alternate, anime);
      else updated = { ...scene, imageUrl: '' };
    }
    if (updated.imageUrl) usedUrls.add(updated.imageUrl);
    return updated;
  });
}
