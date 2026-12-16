export const SEARCH_SNAPSHOT_PREFIX = 'forumforge-sakugabooru-search-v1:';
export const SEARCH_COUNT_PREFIX = 'forumforge-sakugabooru-search-count:';
export const SAKUGABOORU_MEDIA_CACHE_VERSION_KEY = 'forumforge-sakugabooru-media-cache-version';
export const MAX_SAVED_CLIPS = 300;
const MAX_SNAPSHOT_LENGTH = 1_500_000;

export function clearSakugabooruSearchCache(storage = globalThis.localStorage) {
  const keys = [];
  try {
    for (let index = 0; index < Number(storage?.length || 0); index += 1) {
      const key = storage.key(index);
      if (key && (key.startsWith(SEARCH_SNAPSHOT_PREFIX) || key.startsWith(SEARCH_COUNT_PREFIX))) keys.push(key);
    }
  } catch { /* storage may be blocked by browser privacy settings */ }
  let snapshotsRemoved = 0;
  let countersRemoved = 0;
  for (const key of keys) {
    try {
      storage.removeItem(key);
      if (key.startsWith(SEARCH_SNAPSHOT_PREFIX)) snapshotsRemoved += 1;
      else countersRemoved += 1;
    } catch { /* a failed local purge must not stop the application */ }
  }
  const mediaCacheVersion = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  try { storage?.setItem(SAKUGABOORU_MEDIA_CACHE_VERSION_KEY, mediaCacheVersion); } catch { /* best effort */ }
  return { snapshotsRemoved, countersRemoved, mediaCacheVersion };
}

export function sakugabooruSnapshotKey(generationId, mode, anime) {
  const context = `${generationId || 'active'}:${mode}:${String(anime || '').trim().toLowerCase()}`;
  return `${SEARCH_SNAPSHOT_PREFIX}${encodeURIComponent(context)}`;
}

export function readSakugabooruSnapshot(key, storage = globalThis.localStorage) {
  const empty = { clips: [], suggestionsByScene: {}, rotatedClipIdsByScene: {}, suggestionCycleByScene: {}, globalSearchCount: 0 };
  try {
    const saved = JSON.parse(storage?.getItem(key) || 'null');
    if (!saved || typeof saved !== 'object') return empty;
    return {
      clips: Array.isArray(saved.clips) ? saved.clips.filter((clip) => clip && clip.id != null && clip.videoUrl).slice(-MAX_SAVED_CLIPS) : [],
      suggestionsByScene: saved.suggestionsByScene && typeof saved.suggestionsByScene === 'object' ? saved.suggestionsByScene : {},
      rotatedClipIdsByScene: saved.rotatedClipIdsByScene && typeof saved.rotatedClipIdsByScene === 'object' ? saved.rotatedClipIdsByScene : {},
      suggestionCycleByScene: saved.suggestionCycleByScene && typeof saved.suggestionCycleByScene === 'object' ? saved.suggestionCycleByScene : {},
      globalSearchCount: Math.min(3, Math.max(0, Number(saved.globalSearchCount) || 0)),
    };
  } catch { return empty; }
}

export function saveSakugabooruSnapshot(key, snapshot, storage = globalThis.localStorage) {
  try {
    const saved = { ...snapshot, clips: (snapshot.clips || []).slice(-MAX_SAVED_CLIPS) };
    let serialized = JSON.stringify(saved);
    while (serialized.length > MAX_SNAPSHOT_LENGTH && saved.clips.length > 36) {
      saved.clips = saved.clips.slice(-Math.max(36, Math.floor(saved.clips.length / 2)));
      serialized = JSON.stringify(saved);
    }
    storage?.setItem(key, serialized);
  } catch { /* storage may be unavailable or full; search results remain usable in memory */ }
}
