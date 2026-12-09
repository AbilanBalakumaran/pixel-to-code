export const MAX_SCENE_VIDEO_BYTES = 100 * 1024 * 1024;
// Leave half a second below the hard 19-second limit for frame-capture jitter.
export const MAX_SCENE_VIDEO_SHOT_SECONDS = 18.5;
export const SCENE_CUT_LEAD_FRAMES = 5;
export const SCENE_VIDEO_FPS = 30;
// Keep the scene order and timing intact, but never render an uploaded clip
// below the requested accelerated speed.
export const MIN_SCENE_VIDEO_PLAYBACK_RATE = 1.5;
const VIDEO_EXTENSIONS = new Set(['mp4', 'webm', 'mov', 'm4v', 'ogv']);

export function configureOneShotSceneVideo(media) {
  if (media) media.loop = false;
  return media;
}

export function shouldDrawSceneVideoFrame(media, playbackStarted) {
  if (!playbackStarted) return true;
  const frameReady = !Number.isFinite(Number(media?.readyState)) || Number(media.readyState) >= 2;
  return !media?.ended && !media?.seeking && frameReady;
}

export function isSceneVideoTimeStalled(previousTime, nextTime, thresholdSeconds = 0.01) {
  return Number.isFinite(previousTime) && Number.isFinite(nextTime)
    && nextTime <= previousTime + Math.max(0, Number(thresholdSeconds) || 0);
}

export function calculateSequentialVideoPlaybackRate(sourceDuration, targetDuration) {
  // Do not accelerate a long source clip just to make it fill a shot.
  return MIN_SCENE_VIDEO_PLAYBACK_RATE;
}

export function getSequentialPlaylistVisualIndex(videoPlaylist, activeClipIndex, playClips) {
  const clips = Array.isArray(videoPlaylist?.clips) ? videoPlaylist.clips : [];
  if (!clips.length) return null;
  if (!playClips && activeClipIndex < 0) return clips[0].index;
  return activeClipIndex >= 0 && clips.some((clip) => clip.index === activeClipIndex)
    ? activeClipIndex
    : null;
}

export function shouldUseStoryboardSceneVideos(visuals = []) {
  return Array.isArray(visuals) && visuals.length > 0 && visuals.every((visual) => visual?.kind === 'video');
}

export function buildSequentialSceneVideoPlaylist(visuals = [], targetDurationSeconds = 0) {
  const seenClipKeys = new Set();
  const sourceClips = visuals.flatMap((visual, index) => {
    if (visual?.kind !== 'video' || !visual.media) return [];
    const duration = Number(visual.media.duration);
    if (!Number.isFinite(duration) || duration <= 0) return [];
    const clipKey = String(visual.clipKey || '');
    if (clipKey && seenClipKeys.has(clipKey)) return [];
    if (clipKey) seenClipKeys.add(clipKey);
    return [{ index, media: visual.media, duration, clipKey }];
  });
  const sourceDuration = sourceClips.reduce((total, clip) => total + clip.duration, 0);
  const targetDuration = Number(targetDurationSeconds);
  const requiredClipCount = Number.isFinite(targetDuration) && targetDuration > 0
    ? Math.ceil(targetDuration / MAX_SCENE_VIDEO_SHOT_SECONDS)
    : 0;
  const shotDuration = sourceClips.length && Number.isFinite(targetDuration) && targetDuration > 0
    ? Math.min(MAX_SCENE_VIDEO_SHOT_SECONDS, targetDuration / sourceClips.length)
    : 0;
  const clips = sourceClips.map((clip) => ({
    ...clip,
    shotDuration,
    playbackRate: calculateSequentialVideoPlaybackRate(clip.duration, shotDuration),
  }));
  const playbackRate = clips.length ? MIN_SCENE_VIDEO_PLAYBACK_RATE : 1;
  return {
    clips,
    sourceDuration,
    targetDuration,
    playbackRate: Number.isFinite(playbackRate) && playbackRate > 0 ? playbackRate : 1,
    requiredClipCount,
    coveragePossible: clips.length ? clips.length >= requiredClipCount : true,
    maxShotDuration: MAX_SCENE_VIDEO_SHOT_SECONDS,
  };
}

export function validateSceneVideoFile(file) {
  if (!file || typeof file !== 'object') return { ok: false, reason: 'missing_file' };
  if (!Number.isFinite(Number(file.size)) || Number(file.size) <= 0) return { ok: false, reason: 'empty_file' };
  if (Number(file.size) > MAX_SCENE_VIDEO_BYTES) return { ok: false, reason: 'file_too_large' };
  const extension = String(file.name || '').split('.').pop().toLowerCase();
  const mime = String(file.type || '').toLowerCase();
  if (!mime.startsWith('video/') && !VIDEO_EXTENSIONS.has(extension)) return { ok: false, reason: 'unsupported_type' };
  return { ok: true };
}

export function attachSceneVideo(scene, videoUrl, file = {}) {
  return {
    ...scene,
    videoUrl,
    videoFilename: String(file.name || '').slice(0, 180),
    videoMimeType: String(file.type || '').slice(0, 100),
    videoSource: 'upload',
    videoClipId: '',
    videoSourceUrl: '',
    videoPreviewUrl: '',
    videoPageUrl: '',
    videoRightsConfirmed: false,
    videoRightsStatus: '',
  };
}

export function attachYoutubeClip(scene, videoUrl, options = {}) {
  const jobId = String(options.jobId || '');
  const sourceUrl = String(options.youtubeUrl || options.sourceUrl || '');
  const start = Number(options.startSeconds ?? options.start ?? 0);
  const end = Number(options.endSeconds ?? options.end ?? 0);
  return {
    ...scene,
    videoUrl: String(videoUrl || ''),
    videoFilename: `YouTube-${jobId || 'clip'}.webm`.slice(0, 180),
    videoMimeType: 'video/webm',
    videoSource: jobId ? 'youtube-cloud' : 'youtube-gemini',
    videoClipId: jobId,
    videoPreviewUrl: '',
    videoSourceUrl: sourceUrl,
    videoPageUrl: sourceUrl,
    videoStartSeconds: start,
    videoEndSeconds: end,
    videoStart: start,
    videoEnd: end,
    videoMatchScore: Number(options.score || 0),
    videoMatchReason: String(options.reason || '').slice(0, 500),
    videoLicense: String(options.license || ''),
    videoRightsConfirmed: options.license === 'creativeCommon' || options.rightsConfirmed === true,
    videoRightsStatus: options.license === 'creativeCommon' ? 'Licence Creative Commons vérifiée via YouTube Data API' : 'droits confirmés par l’utilisateur',
  };
}
export function attachSakugabooruClip(scene, clip, mediaUrl, { rightsConfirmed = true } = {}) {
  return {
    ...scene,
    videoUrl: mediaUrl,
    videoFilename: `Sakugabooru-${String(clip.id)}.${clip.fileExt || 'mp4'}`.slice(0, 180),
    videoSource: 'sakugabooru',
    videoClipId: String(clip.id),
    videoSourceUrl: String(clip.videoUrl || ''),
    videoPreviewUrl: String(clip.previewUrl || ''),
    videoPageUrl: String(clip.pageUrl || ''),
    videoTags: Array.isArray(clip.tags) ? clip.tags.slice(0, 40) : [],
    videoSourceDurationSeconds: Number.isFinite(Number(clip.durationSeconds)) && Number(clip.durationSeconds) > 0 ? Number(clip.durationSeconds) : 0,
    videoRightsConfirmed: Boolean(rightsConfirmed),
    videoRightsStatus: rightsConfirmed ? 'non-vérifiés par ForumForge — confirmation utilisateur' : 'non-vérifiés par ForumForge — présélection automatique',
  };
}

export function serverRenderVideoUrl(scene, appOrigin) {
  const value = String(scene?.videoUrl || '');
  try {
    const direct = new URL(value);
    if (direct.protocol === 'https:' && !direct.username && !direct.password && !direct.hash) return direct.href;
  } catch { /* resolve only the known same-origin proxy below */ }
  if (scene?.videoSource !== 'sakugabooru') return '';
  try {
    const app = new URL(appOrigin);
    const proxy = new URL(value, app);
    if (app.protocol !== 'https:' || proxy.origin !== app.origin || proxy.pathname !== '/api/anime-clip-media' || proxy.hash) return '';
    const source = new URL(proxy.searchParams.get('url') || '');
    if (source.protocol !== 'https:' || source.hostname !== 'www.sakugabooru.com' || source.port || source.username || source.password || source.search || source.hash || !/^\/data\/[a-f0-9]{32}\.(?:mp4|webm)$/i.test(source.pathname)) return '';
    return proxy.href;
  } catch { return ''; }
}

export function autoAttachSakugabooruClips(scenes = [], assignments = [], mediaUrlForClip = () => '', { replaceAutoAssigned = false, replaceSakugabooru = false } = {}) {
  const bySceneId = new Map(assignments.map((assignment) => [String(assignment.sceneId), assignment.clip]));
  const usedClipIds = new Set(scenes.filter((scene) => scene?.videoSource === 'sakugabooru' && scene.videoClipId).map((scene) => String(scene.videoClipId)));
  const assignedSceneIds = [];
  const nextScenes = scenes.map((scene) => {
    const clip = bySceneId.get(String(scene.id));
    const empty = !scene.videoUrl && !scene.videoSource && !scene.videoClipId && !scene.videoFilename;
    const automatic = replaceAutoAssigned && scene.videoSource === 'sakugabooru' && scene.videoRightsConfirmed === false && Boolean(scene.videoClipId);
    const selectedSakugabooru = replaceSakugabooru && scene.videoSource === 'sakugabooru' && Boolean(scene.videoClipId);
    if (!clip || scene.videoLocked || (!empty && !automatic && !selectedSakugabooru)) return scene;
    const clipId = String(clip.id || '');
    if (!clipId || usedClipIds.has(clipId)) return scene;
    let mediaUrl = '';
    try { mediaUrl = mediaUrlForClip(clip); } catch { return scene; }
    if (!mediaUrl) return scene;
    usedClipIds.add(clipId);
    assignedSceneIds.push(scene.id);
    return attachSakugabooruClip(scene, clip, mediaUrl, { rightsConfirmed: false });
  });
  return { scenes: nextScenes, assignedSceneIds };
}

export function clearSceneVideo(scene) {
  return {
    ...scene,
    videoUrl: '',
    videoFilename: '',
    videoMimeType: '',
    videoSource: '',
    videoClipId: '',
    videoSourceUrl: '',
    videoPreviewUrl: '',
    videoPageUrl: '',
    videoTags: [],
    videoSourceDurationSeconds: 0,
    videoRightsConfirmed: false,
    videoRightsStatus: '',
    videoStart: 0,
    videoEnd: 0,
    videoStartSeconds: 0,
    videoEndSeconds: 0,
    videoMatchScore: 0,
  };
}

export function duplicateSakugabooruSceneIds(scenes = []) {
  const seenClipIds = new Set();
  const duplicateSceneIds = [];
  for (const scene of scenes) {
    if (scene?.videoSource !== 'sakugabooru' || !scene.videoClipId) continue;
    const clipId = String(scene.videoClipId);
    if (seenClipIds.has(clipId)) duplicateSceneIds.push(scene.id);
    else seenClipIds.add(clipId);
  }
  return duplicateSceneIds;
}

export function clearDuplicateSakugabooruClips(scenes = [], options = {}) {
  const respectLocks = options.respectLocks !== false;
  const removedSceneIds = duplicateSakugabooruSceneIds(scenes)
    .filter((sceneId) => !respectLocks || !scenes.find((scene) => scene.id === sceneId)?.videoLocked);
  const duplicateIds = new Set(removedSceneIds);
  return {
    removedSceneIds,
    scenes: duplicateIds.size ? scenes.map((scene) => duplicateIds.has(scene.id) ? clearSceneVideo(scene) : scene) : scenes,
  };
}

export function safeSceneVideo(scene) {
  const videoUrl = String(scene?.videoUrl || '');
  return { ...scene, videoUrl: videoUrl.startsWith('blob:') || videoUrl.startsWith('data:') ? '' : videoUrl };
}

export function hasSceneVideo(scene) {
  return Boolean(scene?.videoUrl);
}

export function hasSceneVisual(scene) {
  return Boolean(scene?.videoUrl || scene?.imageUrl);
}

export async function preloadSceneVideos(scenes, loadVideo, concurrency = 4) {
  const visuals = new Array(scenes.length).fill(null);
  let cursor = 0;
  const worker = async () => {
    while (cursor < scenes.length) {
      const index = cursor++;
      const scene = scenes[index];
      if (!scene?.videoUrl) continue;
      try {
        const video = await loadVideo(scene.videoUrl);
        if (video && video.videoWidth > 0 && video.videoHeight > 0) {
          const clipKey = scene.videoSource === 'sakugabooru' && scene.videoClipId
            ? `sakugabooru:${scene.videoClipId}`
            : `url:${scene.videoUrl}`;
          visuals[index] = { kind: 'video', media: video, clipKey };
        }
      } catch { /* collect all missing clips below */ }
    }
  };
  await Promise.all(Array.from({ length: Math.min(Math.max(1, concurrency), scenes.length) }, worker));
  const missing = scenes.filter((_, index) => !visuals[index]);
  if (missing.length) throw new Error(`Extrait vidéo introuvable pour ${missing.map((scene) => scene.title || `plan ${scene.id}`).join(', ')}. Réimportez chaque clip ou choisissez un autre extrait.`);
  return visuals;
}

export async function preloadSceneVisuals(scenes, loadImage, loadVideo, concurrency = 4) {
  const visuals = new Array(scenes.length).fill(null);
  let cursor = 0;
  const worker = async () => {
    while (cursor < scenes.length) {
      const index = cursor++;
      const scene = scenes[index];
      if (scene.videoUrl) {
        try {
          const video = await loadVideo(scene.videoUrl);
          if (video && video.videoWidth > 0 && video.videoHeight > 0) {
            const clipKey = scene.videoSource === 'sakugabooru' && scene.videoClipId
              ? `sakugabooru:${scene.videoClipId}`
              : `url:${scene.videoUrl}`;
            visuals[index] = { kind: 'video', media: video, clipKey };
            continue;
          }
        } catch {
          // A still-image fallback may still be available for this scene.
        }
      }
      for (const url of [scene.imageUrl, ...(scene.suggestions || [])].filter(Boolean)) {
        try {
          const image = await loadImage(url);
          if (image) {
            visuals[index] = { kind: 'image', media: image };
            break;
          }
        } catch {
          // An unavailable suggestion must not stop other images or scenes.
        }
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(Math.max(1, concurrency), scenes.length) }, worker));
  const missing = scenes.filter((_, index) => !visuals[index]);
  if (missing.length) {
    for (const visual of visuals) {
      if (visual?.kind !== 'video') continue;
      visual.media.pause();
      visual.media.removeAttribute('src');
      visual.media.load();
    }
    throw new Error(`Extrait vidéo ou image introuvable pour ${missing.map((scene) => scene.title || `plan ${scene.id}`).join(', ')}. Réimportez le clip ou choisissez un visuel de secours.`);
  }
  return visuals;
}
