import assert from 'node:assert/strict';
import test from 'node:test';
import {
  attachSceneVideo, attachSakugabooruClip, attachYoutubeClip, autoAttachSakugabooruClips, buildSequentialSceneVideoPlaylist, calculateSequentialVideoPlaybackRate, clearDuplicateSakugabooruClips, clearSceneVideo, configureOneShotSceneVideo, duplicateSakugabooruSceneIds, getSequentialPlaylistVisualIndex, hasSceneVisual, isSceneVideoTimeStalled, MAX_SCENE_VIDEO_BYTES, MAX_SCENE_VIDEO_SHOT_SECONDS, MIN_SCENE_VIDEO_PLAYBACK_RATE, SCENE_CUT_LEAD_FRAMES, SCENE_VIDEO_FPS, serverRenderVideoUrl, shouldUseStoryboardSceneVideos,
  shouldDrawSceneVideoFrame,
  preloadSceneVisuals, safeSceneVideo, validateSceneVideoFile,
} from '../src/scene-videos.js';

const baseScene = { id: 1, title: 'Phrase 1', imageUrl: 'https://cdn.example.test/frame.jpg', suggestions: [] };

test('AI-selected YouTube scene keeps its source, interval, relevance and verified license', () => {
  const scene = attachYoutubeClip(baseScene, 'https://clips.example.test/clip.webm', { jobId: 'job-123', youtubeUrl: 'https://www.youtube.com/watch?v=video123', startSeconds: 12.5, endSeconds: 18.5, score: 0.91, reason: 'Shows the event.', license: 'creativeCommon' });
  assert.equal(scene.videoSource, 'youtube-cloud');
  assert.equal(scene.videoSourceUrl, 'https://www.youtube.com/watch?v=video123');
  assert.equal(scene.videoStartSeconds, 12.5);
  assert.equal(scene.videoEndSeconds, 18.5);
  assert.equal(scene.videoMatchScore, 0.91);
  assert.equal(scene.videoLicense, 'creativeCommon');
  assert.equal(scene.videoRightsStatus, 'Licence Creative Commons vérifiée via YouTube Data API');
});

test('the fixed video playback rate is 1.5x and cuts lead by five frames', () => {
  assert.equal(MIN_SCENE_VIDEO_PLAYBACK_RATE, 1.5);
  assert.equal(SCENE_CUT_LEAD_FRAMES / SCENE_VIDEO_FPS, 5 / 30);
  assert.equal(calculateSequentialVideoPlaybackRate(1, 20), 1.5);
});

test('automatically selected Sakugabooru clips become absolute HTTPS URLs for GitHub rendering', () => {
  const sourceUrl = 'https://www.sakugabooru.com/data/0123456789abcdef0123456789abcdef.webm';
  const proxyUrl = `/api/anime-clip-media?url=${encodeURIComponent(sourceUrl)}`;
  const scene = attachSakugabooruClip({ ...baseScene, imageUrl: '' }, { id: 'default-clip', videoUrl: sourceUrl, fileExt: 'webm', durationSeconds: 4.6 }, proxyUrl);

  assert.equal(serverRenderVideoUrl(scene, 'https://forumforge.pages.dev'), `https://forumforge.pages.dev${proxyUrl}`);
  assert.equal(scene.videoSourceDurationSeconds, 4.6);
  assert.equal(serverRenderVideoUrl({ ...scene, videoUrl: 'blob:https://forumforge.pages.dev/local' }, 'https://forumforge.pages.dev'), '');
  assert.equal(serverRenderVideoUrl({ ...scene, videoUrl: '/api/anime-clip-media?url=https%3A%2F%2Fevil.example%2Fx.mp4' }, 'https://forumforge.pages.dev'), '');
});

test('removing a scene clip clears its measured source duration', () => {
  const attached = attachSakugabooruClip(baseScene, { id: 'duration-clip', durationSeconds: 7 }, '/api/anime-clip-media?url=proxy');
  assert.equal(clearSceneVideo(attached).videoSourceDurationSeconds, 0);
});

test('scene clips play once and the final frame is not redrawn after playback ends', () => {
  const media = { loop: true, ended: false };
  assert.equal(configureOneShotSceneVideo(media).loop, false);
  assert.equal(shouldDrawSceneVideoFrame(media, false), true);
  assert.equal(shouldDrawSceneVideoFrame(media, true), true);
  media.readyState = 1;
  assert.equal(shouldDrawSceneVideoFrame(media, true), false);
  media.readyState = 2;
  media.seeking = true;
  assert.equal(shouldDrawSceneVideoFrame(media, true), false);
  media.seeking = false;
  assert.equal(shouldDrawSceneVideoFrame(media, true), true);
  media.ended = true;
  assert.equal(shouldDrawSceneVideoFrame(media, true), false);
});

test('complete storyboard keeps the exact scene-to-clip mapping instead of recycling a playlist', () => {
  assert.equal(shouldUseStoryboardSceneVideos([
    { kind: 'video', media: { duration: 4 } },
    { kind: 'video', media: { duration: 5 } },
  ]), true);
  assert.equal(shouldUseStoryboardSceneVideos([
    { kind: 'video', media: { duration: 4 } },
    { kind: 'image', media: { naturalWidth: 640, naturalHeight: 360 } },
  ]), false);
});

test('sequential playlist keeps playable videos in order and assigns each a bounded shot duration', () => {
  const visuals = [
    { kind: 'video', media: { duration: 3 } },
    { kind: 'image', media: { naturalWidth: 640, naturalHeight: 360 } },
    { kind: 'video', media: { duration: 5 } },
    { kind: 'video', media: { duration: Number.NaN } },
  ];
  const playlist = buildSequentialSceneVideoPlaylist(visuals, 16);
  assert.deepEqual(playlist.clips.map(({ index }) => index), [0, 2]);
  assert.equal(playlist.sourceDuration, 8);
  assert.equal(playlist.playbackRate, MIN_SCENE_VIDEO_PLAYBACK_RATE);
  assert.equal(playlist.clips[0].shotDuration, 8);
  assert.equal(playlist.clips[0].playbackRate, MIN_SCENE_VIDEO_PLAYBACK_RATE);
  assert.equal(playlist.clips[1].playbackRate, MIN_SCENE_VIDEO_PLAYBACK_RATE);
  assert.equal(playlist.coveragePossible, true);
  assert.equal(buildSequentialSceneVideoPlaylist(visuals, 64).playbackRate, MIN_SCENE_VIDEO_PLAYBACK_RATE);
});

test('a four-minute render is rejected in preflight when too few distinct clips exist', () => {
  const playlist = buildSequentialSceneVideoPlaylist([
    { kind: 'video', media: { duration: 20 } },
    { kind: 'video', media: { duration: 29.75 } },
  ], 240);
  assert.equal(playlist.sourceDuration, 49.75);
  assert.equal(playlist.requiredClipCount, 13);
  assert.equal(playlist.coveragePossible, false);
  assert.equal(playlist.clips.length, 2);
});

test('the same source clip is counted only once toward the required distinct shots', () => {
  const playlist = buildSequentialSceneVideoPlaylist([
    { kind: 'video', media: { duration: 20 }, clipKey: 'sakugabooru:123' },
    { kind: 'video', media: { duration: 20 }, clipKey: 'sakugabooru:123' },
    { kind: 'video', media: { duration: 20 }, clipKey: 'sakugabooru:456' },
  ], 30);
  assert.deepEqual(playlist.clips.map(({ index }) => index), [0, 2]);
  assert.equal(playlist.coveragePossible, true);
});

test('each visible video shot stays below 19 seconds when there are enough distinct clips', () => {
  const playlist = buildSequentialSceneVideoPlaylist(
    Array.from({ length: 13 }, () => ({ kind: 'video', media: { duration: 10 } })),
    240,
  );
  assert.equal(playlist.coveragePossible, true);
  assert.equal(playlist.clips.length, 13);
  assert.ok(playlist.clips.every((clip) => clip.shotDuration <= MAX_SCENE_VIDEO_SHOT_SECONDS));
  assert.ok(playlist.clips.every((clip) => clip.shotDuration < 19));
  assert.ok(playlist.clips.every((clip) => clip.playbackRate >= MIN_SCENE_VIDEO_PLAYBACK_RATE));
});

test('long source clips are trimmed at an accelerated speed rather than rendered naturally', () => {
  const playlist = buildSequentialSceneVideoPlaylist(
    Array.from({ length: 13 }, () => ({ kind: 'video', media: { duration: 45 } })),
    240,
  );
  assert.equal(playlist.coveragePossible, true);
  assert.ok(playlist.clips.every((clip) => clip.playbackRate === MIN_SCENE_VIDEO_PLAYBACK_RATE));
  assert.ok(playlist.clips.every((clip) => clip.shotDuration < 19));
});

test('sequential playlist uses the accelerated default when no video clips are available', () => {
  const playlist = buildSequentialSceneVideoPlaylist([{ kind: 'image', media: {} }], 20);
  assert.deepEqual(playlist.clips, []);
  assert.equal(playlist.sourceDuration, 0);
  assert.equal(playlist.playbackRate, 1);
});

test('playback-rate calculations never accelerate a clip beyond the fixed minimum', () => {
  assert.equal(calculateSequentialVideoPlaybackRate(2.9, 14), MIN_SCENE_VIDEO_PLAYBACK_RATE);
  assert.equal(calculateSequentialVideoPlaybackRate(0, 14), MIN_SCENE_VIDEO_PLAYBACK_RATE);
  assert.equal(calculateSequentialVideoPlaybackRate(30, 14), MIN_SCENE_VIDEO_PLAYBACK_RATE);
  const remainingTarget = 230;
  const remainingClipCount = 13;
  assert.ok(remainingTarget / remainingClipCount < MAX_SCENE_VIDEO_SHOT_SECONDS);
});

test('a video is marked stalled by its media clock, not by an intentionally static frame', () => {
  assert.equal(isSceneVideoTimeStalled(Number.NaN, 0.1), false);
  assert.equal(isSceneVideoTimeStalled(1, 1.005), true);
  assert.equal(isSceneVideoTimeStalled(1, 1.02), false);
  assert.equal(isSceneVideoTimeStalled(1, 1.005, 0.001), false);
});

test('an exhausted sequential video playlist never falls back to a static scene image', () => {
  const playlist = { clips: [{ index: 0 }, { index: 2 }] };
  assert.equal(getSequentialPlaylistVisualIndex(playlist, -1, false), 0);
  assert.equal(getSequentialPlaylistVisualIndex(playlist, 2, true), 2);
  assert.equal(getSequentialPlaylistVisualIndex(playlist, -1, true), null);
  assert.equal(getSequentialPlaylistVisualIndex({ clips: [] }, -1, true), null);
});

test('video uploads accept common video MIME types and extension fallback', () => {
  assert.deepEqual(validateSceneVideoFile({ name: 'clip.mp4', type: 'video/mp4', size: 100 }), { ok: true });
  assert.deepEqual(validateSceneVideoFile({ name: 'clip.webm', type: '', size: 100 }), { ok: true });
});

test('video uploads reject empty, unsupported and oversized files', () => {
  assert.equal(validateSceneVideoFile({ name: 'empty.mp4', type: 'video/mp4', size: 0 }).reason, 'empty_file');
  assert.equal(validateSceneVideoFile({ name: 'poster.png', type: 'image/png', size: 100 }).reason, 'unsupported_type');
  assert.equal(validateSceneVideoFile({ name: 'huge.mp4', type: 'video/mp4', size: MAX_SCENE_VIDEO_BYTES + 1 }).reason, 'file_too_large');
  assert.equal(validateSceneVideoFile(null).ok, false);
});

test('attaching a scene clip retains its filename and removing it reveals the fallback still', () => {
  const attached = attachSceneVideo(baseScene, 'blob:scene-clip', { name: 'episode-cut.mp4' });
  assert.equal(attached.videoUrl, 'blob:scene-clip');
  assert.equal(attached.videoFilename, 'episode-cut.mp4');
  assert.equal(hasSceneVisual(attached), true);
  const cleared = clearSceneVideo(attached);
  assert.equal(cleared.videoUrl, '');
  assert.equal(cleared.videoFilename, '');
  assert.equal(hasSceneVisual(cleared), true);
});

test('snapshot sanitization drops session-scoped video blob URLs', () => {
  const safe = safeSceneVideo(attachSceneVideo(baseScene, 'blob:session-only', { name: 'clip.mp4' }));
  assert.equal(safe.videoUrl, '');
  assert.equal(safe.videoFilename, 'clip.mp4');
});

test('a selected Sakugabooru clip retains its proxied source and explicit rights confirmation', () => {
  const selected = attachSakugabooruClip(baseScene, {
    id: 123,
    fileExt: 'mp4',
    videoUrl: 'https://www.sakugabooru.com/data/0123456789abcdef0123456789abcdef.mp4',
    pageUrl: 'https://www.sakugabooru.com/post/show/123',
    tags: ['one_piece', 'fighting'],
  }, '/api/anime-clip-media?url=proxy');
  const safe = safeSceneVideo(selected);
  assert.equal(safe.videoUrl, '/api/anime-clip-media?url=proxy');
  assert.equal(safe.videoSource, 'sakugabooru');
  assert.equal(safe.videoClipId, '123');
  assert.equal(safe.videoPageUrl, 'https://www.sakugabooru.com/post/show/123');
  assert.equal(safe.videoRightsConfirmed, true);
  assert.deepEqual(safe.videoTags, ['one_piece', 'fighting']);
});

test('automatic Sakugabooru assignment fills only empty scenes with unique clips and never confirms rights', () => {
  const existingUpload = attachSceneVideo({ ...baseScene, id: 1 }, 'blob:existing', { name: 'existing.mp4' });
  const existingSakuga = attachSakugabooruClip({ ...baseScene, id: 4 }, { id: 789, fileExt: 'mp4' }, '/api/existing');
  const scenes = [existingUpload, { ...baseScene, id: 2 }, { ...baseScene, id: 3 }, existingSakuga, { ...baseScene, id: 5 }];
  const makeClip = (id) => ({
    id,
    fileExt: 'mp4',
    videoUrl: `https://www.sakugabooru.com/data/${String(id).padStart(32, '0')}.mp4`,
    pageUrl: `https://www.sakugabooru.com/post/show/${id}`,
    tags: ['character_acting'],
  });
  const result = autoAttachSakugabooruClips(scenes, [
    { sceneId: 2, clip: makeClip(123) },
    { sceneId: 3, clip: makeClip(123) },
    { sceneId: 4, clip: makeClip(999) },
    { sceneId: 5, clip: makeClip(456) },
  ], (clip) => `/api/anime-clip-media?clip=${clip.id}`);
  assert.deepEqual(result.assignedSceneIds, [2, 5]);
  assert.equal(result.scenes[0].videoUrl, 'blob:existing');
  assert.equal(result.scenes[1].videoClipId, '123');
  assert.equal(result.scenes[2].videoClipId || '', '');
  assert.equal(result.scenes[1].imageUrl, baseScene.imageUrl);
  assert.equal(result.scenes[1].videoRightsConfirmed, false);
  assert.match(result.scenes[1].videoRightsStatus, /présélection automatique/);
  assert.equal(safeSceneVideo(result.scenes[1]).videoRightsConfirmed, false);
  assert.equal(result.scenes[3].videoClipId, '789');
  assert.equal(result.scenes[4].videoClipId, '456');
});

test('repeated Sakugabooru selection replaces only an automatic clip and preserves manual or locked clips', () => {
  const makeClip = (id) => ({
    id,
    fileExt: 'mp4',
    videoUrl: `https://www.sakugabooru.com/data/${String(id).padStart(32, '0')}.mp4`,
    pageUrl: `https://www.sakugabooru.com/post/show/${id}`,
    tags: ['character_acting'],
  });
  const automatic = attachSakugabooruClip({ ...baseScene, id: 1 }, makeClip(123), '/api/old', { rightsConfirmed: false });
  const manual = attachSakugabooruClip({ ...baseScene, id: 2 }, makeClip(456), '/api/manual');
  const locked = { ...attachSakugabooruClip({ ...baseScene, id: 3 }, makeClip(789), '/api/locked', { rightsConfirmed: false }), videoLocked: true };
  const result = autoAttachSakugabooruClips([automatic, manual, locked], [
    { sceneId: 1, clip: makeClip(999) },
    { sceneId: 2, clip: makeClip(998) },
    { sceneId: 3, clip: makeClip(997) },
  ], (clip) => `/api/clip=${clip.id}`, { replaceAutoAssigned: true });

  assert.deepEqual(result.assignedSceneIds, [1]);
  assert.equal(result.scenes[0].videoClipId, '999');
  assert.equal(result.scenes[0].videoRightsConfirmed, false);
  assert.equal(result.scenes[1].videoClipId, '456');
  assert.equal(result.scenes[2].videoClipId, '789');
});

test('an explicit bulk selection can replace an unlocked manually selected Sakugabooru clip', () => {
  const makeClip = (id) => ({
    id,
    fileExt: 'mp4',
    videoUrl: `https://www.sakugabooru.com/data/${String(id).padStart(32, '0')}.mp4`,
    pageUrl: `https://www.sakugabooru.com/post/show/${id}`,
    tags: ['character_acting'],
  });
  const manual = attachSakugabooruClip({ ...baseScene, id: 1 }, makeClip(456), '/api/manual');
  const upload = attachSceneVideo({ ...baseScene, id: 2 }, 'blob:upload', { name: 'video.mp4' });
  const result = autoAttachSakugabooruClips([manual, upload], [
    { sceneId: 1, clip: makeClip(999) },
    { sceneId: 2, clip: makeClip(998) },
  ], (clip) => `/api/clip=${clip.id}`, { replaceSakugabooru: true });

  assert.deepEqual(result.assignedSceneIds, [1]);
  assert.equal(result.scenes[0].videoClipId, '999');
  assert.equal(result.scenes[1].videoUrl, 'blob:upload');
});

test('removing a clip clears Sakugabooru provenance and rights-confirmation state', () => {
  const selected = attachSakugabooruClip(baseScene, { id: 123, fileExt: 'webm', tags: ['fighting'] }, '/api/anime-clip-media?url=proxy');
  const cleared = clearSceneVideo(selected);
  assert.equal(cleared.videoSource, '');
  assert.equal(cleared.videoClipId, '');
  assert.equal(cleared.videoRightsConfirmed, false);
  assert.deepEqual(cleared.videoTags, []);
});

test('duplicate Sakugabooru assignments are detectable and can be cleared without touching the first use or other scenes', () => {
  const makeClip = (sceneId, clipId) => attachSakugabooruClip({ ...baseScene, id: sceneId }, {
    id: clipId,
    fileExt: 'mp4',
    videoUrl: `https://www.sakugabooru.com/data/${String(clipId).padStart(32, '0')}.mp4`,
    tags: ['one_piece', 'character_acting'],
  }, `/api/anime-clip-media?clip=${clipId}`);
  const scenes = [makeClip(1, 123), makeClip(2, 123), makeClip(3, 456), attachSceneVideo({ ...baseScene, id: 4 }, 'blob:upload', { name: 'upload.mp4' })];
  assert.deepEqual(duplicateSakugabooruSceneIds(scenes), [2]);
  const result = clearDuplicateSakugabooruClips(scenes);
  assert.deepEqual(result.removedSceneIds, [2]);
  assert.equal(result.scenes[0].videoClipId, '123');
  assert.equal(result.scenes[1].videoClipId, '');
  assert.equal(result.scenes[1].videoUrl, '');
  assert.equal(result.scenes[1].imageUrl, baseScene.imageUrl);
  assert.equal(result.scenes[2].videoClipId, '456');
  assert.equal(result.scenes[3].videoUrl, 'blob:upload');
});

test('bulk duplicate cleanup preserves a locked duplicate scene', () => {
  const makeClip = (sceneId, locked = false) => attachSakugabooruClip({ ...baseScene, id: sceneId, videoLocked: locked }, {
    id: 123,
    fileExt: 'mp4',
    videoUrl: `https://www.sakugabooru.com/data/${String(sceneId).padStart(32, '0')}.mp4`,
  }, `/api/anime-clip-media?clip=${sceneId}`);
  const result = clearDuplicateSakugabooruClips([makeClip(1), makeClip(2, true)]);
  assert.deepEqual(result.removedSceneIds, []);
  assert.equal(result.scenes[1].videoLocked, true);
  assert.equal(result.scenes[1].videoUrl, '/api/anime-clip-media?clip=2');
});

test('preloading prefers a valid uploaded video and falls back to the confirmed still on video failure', async () => {
  const scenes = [
    attachSceneVideo(baseScene, 'blob:valid', { name: 'valid.mp4' }),
    attachSceneVideo({ ...baseScene, id: 2 }, 'blob:broken', { name: 'broken.mp4' }),
  ];
  const videos = new Map([
    ['blob:valid', { videoWidth: 1280, videoHeight: 720 }],
    ['blob:broken', null],
  ]);
  const visuals = await preloadSceneVisuals(
    scenes,
    async (url) => ({ naturalWidth: 640, naturalHeight: 360, url }),
    async (url) => videos.get(url),
    2,
  );
  assert.deepEqual(visuals.map((visual) => visual.kind), ['video', 'image']);
  assert.equal(visuals[0].media.videoWidth, 1280);
  assert.match(visuals[1].media.url, /frame\.jpg/);
});

test('preloading fails clearly when neither video nor a fallback visual is available', async () => {
  await assert.rejects(
    preloadSceneVisuals([{ id: 9, title: 'Missing shot', videoUrl: '', imageUrl: '' }], async () => null, async () => null),
    /Extrait vidéo ou image introuvable.*Missing shot/,
  );
});

test('preloading releases ready clips when another scene has no usable visual', async () => {
  const calls = [];
  const video = {
    videoWidth: 640,
    videoHeight: 360,
    pause: () => calls.push('pause'),
    removeAttribute: (name) => calls.push(`remove:${name}`),
    load: () => calls.push('load'),
  };
  await assert.rejects(
    preloadSceneVisuals(
      [attachSceneVideo(baseScene, 'blob:valid'), { id: 2, title: 'Empty scene', imageUrl: '', videoUrl: '' }],
      async () => null,
      async () => video,
      2,
    ),
    /Empty scene/,
  );
  assert.deepEqual(calls, ['pause', 'remove:src', 'load']);
});
