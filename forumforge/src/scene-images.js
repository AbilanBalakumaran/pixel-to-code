export function animeIdentity(title) {
  return String(title || '').normalize('NFKC').trim().toLocaleLowerCase().replace(/[\s_-]+/g, ' ');
}

export function resetSceneImage(scene) {
  return { ...scene, imageUrl: '', imageSource: '', animeContext: '', suggestions: [], imageHistory: [] };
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
  return (scene.suggestions || []).find((url) => /^https:\/\//i.test(url) && !seen.has(url)) || '';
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
      ? [...new Set(result.images.filter((url) => typeof url === 'string' && /^https:\/\//i.test(url)))]
      : [];
    const previous = restoreSceneImage(scene, anime);
    if (!replace && previous.imageSource === 'upload') return previous;
    const suggestions = [...new Set([...(previous.suggestions || []), ...images])];
    const updated = { ...previous, suggestions, animeContext: anime };
    const nextUrl = replace ? nextSceneImage(updated, anime) : previous.imageUrl || images[0];
    return nextUrl ? selectSceneImage(updated, nextUrl, anime) : updated;
  });
}
