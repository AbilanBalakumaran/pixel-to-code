import { effectiveMusicVolume, effectiveVoiceProvider, isPhilosophyProject } from '../lib/production-policy.js';

const SNAPSHOT_VERSION = 2;

function safeScene(scene) {
  if (!scene || typeof scene !== 'object') return scene;
  const imageUrl = String(scene.imageUrl || '');
  const videoUrl = String(scene.videoUrl || '');
  return {
    ...scene,
    // Object URLs and inline uploads are session-scoped or too large for localStorage.
    imageUrl: imageUrl.startsWith('blob:') || imageUrl.startsWith('data:') ? '' : imageUrl,
    videoUrl: videoUrl.startsWith('blob:') || videoUrl.startsWith('data:') ? '' : videoUrl,
  };
}

export function createProjectSnapshot(state) {
  return {
    version: SNAPSHOT_VERSION,
    query: state.query || '',
    sources: Array.isArray(state.sources) ? state.sources : [],
    articleImages: Array.isArray(state.articleImages) ? state.articleImages.slice(0, 24) : [],
    articleContext: String(state.articleContext || '').slice(0, 900),
    selectedIds: Array.isArray(state.selectedIds) ? state.selectedIds : [],
    analysis: state.analysis || {},
    script: state.script || '',
    scriptReady: Boolean(state.scriptReady),
    scriptValidated: Boolean(state.scriptValidated),
    editorialTheme: String(state.editorialTheme || ''),
    contentMode: state.contentMode === 'general' ? 'general' : 'series',
    anime: state.anime || { title: '' },
    targetDurationSeconds: Number(state.targetDurationSeconds) || 60,
    stage: state.stage || 'collect',
    wizardStep: state.wizardStep || 'script',
    voiceReady: Boolean(state.voiceReady),
    voiceValidated: Boolean(state.voiceValidated),
    voiceTimeline: Array.isArray(state.voiceTimeline) ? state.voiceTimeline : [],
    voicedScript: state.voicedScript || '',
    voiceProvider: effectiveVoiceProvider(state, state.voiceProvider),
    voiceProfile: state.voiceProfile || '',
    voiceArchiveSaved: Boolean(state.voiceArchiveSaved),
    imagesValidated: Boolean(state.imagesValidated),
    imageSearchDone: Boolean(state.imageSearchDone),
    scenes: Array.isArray(state.scenes) ? state.scenes.map(safeScene) : [],
    videoTitle: state.videoTitle || '',
    youtubeKit: state.youtubeKit && typeof state.youtubeKit === 'object' ? {
      status: state.youtubeKit.status || 'idle',
      titles: Array.isArray(state.youtubeKit.titles) ? state.youtubeKit.titles : [],
      description: String(state.youtubeKit.description || ''),
      tags: Array.isArray(state.youtubeKit.tags) ? state.youtubeKit.tags : [],
      error: String(state.youtubeKit.error || ''),
    } : { status: 'idle', titles: [], description: '', tags: [], error: '' },
    thumbnailSources: Array.isArray(state.thumbnailSources) ? state.thumbnailSources : [],
    thumbnailFrameIndex: Number(state.thumbnailFrameIndex) || 0,
    renderedMusicVolume: state.renderedMusicVolume ?? null,
    musicVolume: effectiveMusicVolume(state, state.musicVolume),
  };
}

export function readProjectSnapshot(entry) {
  const snapshot = entry?.snapshot;
  if (snapshot && [1, SNAPSHOT_VERSION].includes(snapshot.version)) {
    const legacyMusicVolume = snapshot.version === 1 && isPhilosophyProject(snapshot) && Number(snapshot.musicVolume) === 0
      ? 0.08
      : snapshot.musicVolume;
    return {
      ...snapshot,
      version: SNAPSHOT_VERSION,
      sources: Array.isArray(snapshot.sources) ? snapshot.sources : [],
      articleImages: Array.isArray(snapshot.articleImages) ? snapshot.articleImages : [],
      articleContext: String(snapshot.articleContext || '').slice(0, 900),
      selectedIds: Array.isArray(snapshot.selectedIds) ? snapshot.selectedIds : [],
      scenes: Array.isArray(snapshot.scenes) ? snapshot.scenes : [],
      youtubeKit: snapshot.youtubeKit && typeof snapshot.youtubeKit === 'object' ? {
        status: snapshot.youtubeKit.status || 'idle',
        titles: Array.isArray(snapshot.youtubeKit.titles) ? snapshot.youtubeKit.titles : [],
        description: String(snapshot.youtubeKit.description || ''),
        tags: Array.isArray(snapshot.youtubeKit.tags) ? snapshot.youtubeKit.tags : [],
        error: String(snapshot.youtubeKit.error || ''),
      } : { status: 'idle', titles: [], description: '', tags: [], error: '' },
      thumbnailSources: Array.isArray(snapshot.thumbnailSources) ? snapshot.thumbnailSources : [],
      thumbnailFrameIndex: Number(snapshot.thumbnailFrameIndex) || 0,
      voiceTimeline: Array.isArray(snapshot.voiceTimeline) ? snapshot.voiceTimeline : [],
      editorialTheme: String(snapshot.editorialTheme || ''),
      contentMode: snapshot.contentMode === 'general' ? 'general' : 'series',
      voiceProvider: effectiveVoiceProvider(snapshot, snapshot.voiceProvider),
      voiceProfile: snapshot.voiceProfile || '',
      musicVolume: effectiveMusicVolume(snapshot, legacyMusicVolume),
      anime: snapshot.anime || { title: entry.anime || '' },
      analysis: snapshot.analysis || { angle: entry.angle || '', script: entry.script || '', suggestedTitle: entry.suggestedTitle || '' },
      script: snapshot.script ?? entry.script ?? '',
      query: snapshot.query ?? entry.query ?? '',
      targetDurationSeconds: Number(snapshot.targetDurationSeconds || entry.durationSeconds) || 60,
    };
  }

  // Legacy history entries only stored the generated script and its source metadata.
  return {
    version: 0,
    query: entry?.query || '',
    sources: entry?.sourceTitle || entry?.sourceUrl ? [{ id: entry.id, title: entry.sourceTitle || '', url: entry.sourceUrl || '', anime: entry.anime || '' }] : [],
    articleImages: [],
    articleContext: '',
    selectedIds: [],
    analysis: { angle: entry?.angle || '', ideas: [], tensions: [], script: entry?.script || '', suggestedTitle: entry?.suggestedTitle || '' },
    script: entry?.script || '',
    scriptReady: Boolean(entry?.script),
    scriptValidated: false,
    editorialTheme: String(entry?.editorialTheme || ''),
    contentMode: entry?.contentMode === 'general' ? 'general' : 'series',
    anime: { title: entry?.anime || '', synopsis: '', source: '', confidence: '', coverUrl: '' },
    targetDurationSeconds: Number(entry?.durationSeconds) || 60,
    stage: 'collect',
    wizardStep: 'script',
    voiceReady: false,
    voiceValidated: false,
    voiceTimeline: [],
    voiceProvider: effectiveVoiceProvider(entry),
    voiceProfile: '',
    voicedScript: '',
    voiceArchiveSaved: false,
    imagesValidated: false,
    imageSearchDone: false,
    scenes: [],
    videoTitle: entry?.videoTitle || entry?.suggestedTitle || '',
    youtubeKit: { status: 'idle', titles: [], description: '', tags: [], error: '' },
    thumbnailSources: [],
    thumbnailFrameIndex: 0,
    renderedMusicVolume: null,
    musicVolume: effectiveMusicVolume(entry),
  };
}
