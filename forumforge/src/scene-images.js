import { libraryImagesForScene } from '../lib/anime-library.js';

export function animeIdentity(title) {
  return String(title || '').normalize('NFKC').trim().toLocaleLowerCase().replace(/[\s_-]+/g, ' ');
}

export function isSceneImageUrl(url, anime) {
  if (typeof url !== 'string') return false;
  if (/^https:\/\//i.test(url)) return true;
  const title = animeIdentity(anime);
  const slug = ['jujutsu kaisen', 'jjk', '呪術廻戦'].includes(title) ? 'jujutsu-kaisen'
    : ['one piece', 'ワンピース'].includes(title) ? 'one-piece'
      : ['dragon ball', 'dragon ball z', 'dragon ball super', 'dbz', 'ドラゴンボール'].includes(title) ? 'dragon-ball' : '';
  const maxImage = 8;
  return Boolean(slug && new RegExp(`^/anime-images/${slug}/0[1-${maxImage}]\\.jpg$`).test(url));
}

export function resetSceneImage(scene) {
  return { ...scene, imageUrl: '', imageSource: '', animeContext: '', suggestions: [], imageHistory: [], rejectedImages: [] };
}

export function restoreSceneImage(scene, anime) {
  if (scene.imageSource === 'upload' && String(scene.imageUrl).startsWith('data:image/')) return scene;
  if (scene.imageSource !== 'search' || animeIdentity(scene.animeContext) !== animeIdentity(anime)) {
    return resetSceneImage(scene);
  }
  return scene;
}

export function nextSceneImage(scene, anime) {
  if (animeIdentity(scene.animeContext) !== animeIdentity(anime)) return '';
  const seen = new Set([scene.imageUrl, ...(scene.imageHistory || [])]);
  const rejected = new Set(scene.rejectedImages || []);
  const candidates = (scene.suggestions || []).filter((url) => isSceneImageUrl(url, anime) && !rejected.has(url));
  const unseen = candidates.find((url) => !seen.has(url));
  if (unseen) return unseen;
  // Reuse a confirmed image only after all alternatives were viewed, never the
  // currently displayed image or one which previously failed to load.
  const currentIndex = candidates.indexOf(scene.imageUrl);
  for (let step = 1; step <= candidates.length; step++) {
    const candidate = candidates[(currentIndex + step) % candidates.length];
    if (candidate !== scene.imageUrl) return candidate;
  }
  return '';
}

export function sceneImageCandidates(scene) {
  const rejected = new Set(scene?.rejectedImages || []);
  return [...new Set([scene?.imageUrl, ...(scene?.suggestions || [])]
    .filter((url) => typeof url === 'string' && url && !rejected.has(url)))];
}

export function selectSceneImage(scene, imageUrl, anime) {
  return {
    ...scene,
    imageUrl,
    imageSource: 'search',
    animeContext: anime,
    imageHistory: [...new Set([...(scene.imageHistory || []), scene.imageUrl, imageUrl].filter(Boolean))].slice(-40),
  };
}

export function discardSceneImage(scene, failedUrl, anime) {
  if (scene.imageUrl !== failedUrl) return scene;
  const clean = {
    ...scene,
    suggestions: (scene.suggestions || []).filter((url) => url !== failedUrl),
    imageHistory: [...new Set([...(scene.imageHistory || []), failedUrl].filter(Boolean))].slice(-40),
    rejectedImages: [...new Set([...(scene.rejectedImages || []), failedUrl].filter(Boolean))],
  };
  const next = nextSceneImage(clean, anime);
  return next ? selectSceneImage(clean, next, anime) : { ...clean, imageUrl: '' };
}

export function applySceneImageResults(scenes, results, anime, targetIds, replace = false) {
  const targets = new Set(targetIds.map(String));
  return scenes.map((scene) => {
    if (!targets.has(String(scene.id))) return scene;
    const result = results.find((item) => String(item.id) === String(scene.id));
    const matchesAnime = result && animeIdentity(result.anime) === animeIdentity(anime);
    const images = matchesAnime && Array.isArray(result.images)
      ? [...new Set(result.images.filter((url) => isSceneImageUrl(url, anime) && !(scene.rejectedImages || []).includes(url)))]
      : [];
    const previous = restoreSceneImage(scene, anime);
    if (!replace && previous.imageSource === 'upload') return previous;
    const suggestions = [...new Set(replace
      ? [...images, ...(previous.suggestions || [])]
      : [...(previous.suggestions || []), ...images])];
    const updated = { ...previous, suggestions, animeContext: anime };
    const nextUrl = replace ? nextSceneImage(updated, anime) : previous.imageUrl || images[0];
    return nextUrl ? selectSceneImage(updated, nextUrl, anime) : updated;
  });
}

export function withLibraryImages(scenes, anime, options = {}) {
  const hasBundledLibrary = libraryImagesForScene(anime, {}, 0).length > 0;
  const preparedScenes = hasBundledLibrary
    ? scenes.map((scene) => scene.imageSource === 'upload' ? scene : resetSceneImage(scene))
    : scenes;
  const missing = preparedScenes.filter((scene) => !scene.imageUrl);
  const globallyExcluded = [...new Set(options.excludeUrls || [])];
  const usedInThisVideo = new Set();
  let previousUrl = '';
  const results = missing.map((scene, index) => {
    const offset = (Number(scene.id) > 0 ? Number(scene.id) - 1 : index) + Number(options.seed || 0);
    const fresh = libraryImagesForScene(anime, scene, offset, {
      seed: options.seed,
      excludeUrls: globallyExcluded,
      usedUrls: [...usedInThisVideo],
      requireTagMatch: options.requireTagMatch === true,
    });
    const fallback = fresh.length || options.requireTagMatch === true ? fresh : libraryImagesForScene(anime, scene, offset, {
      seed: options.seed,
      usedUrls: [...usedInThisVideo],
    });
    let selected = fallback.find((image) => !usedInThisVideo.has(image.url) && image.url !== previousUrl);
    if (!selected) {
      const recycle = libraryImagesForScene(anime, scene, offset, { seed: options.seed, requireTagMatch: options.requireTagMatch === true });
      selected = recycle.find((image) => image.url !== previousUrl);
    }
    if (selected) usedInThisVideo.add(selected.url);
    previousUrl = selected?.url || '';
    const alternatives = selected ? [selected, ...fallback.filter((image) => image.url !== selected.url)] : [];
    return { id: scene.id, anime, images: alternatives.map((image) => image.url) };
  });
  return applySceneImageResults(preparedScenes, results, anime, missing.map((scene) => scene.id));
}
