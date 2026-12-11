import { allocateCfrFrameCounts, RENDER_FPS } from './render-timing.js';

const JOB_PREFIX = 'render-jobs/';
const MAX_MANIFEST_BYTES = 700_000;
const MAX_AUDIO_BYTES = 25 * 1024 * 1024;
const MAX_SCENE_VIDEO_BYTES = 100 * 1024 * 1024;
const DEFAULT_MAX_JOBS_PER_DAY = 20;
const DEFAULT_MAX_STORAGE_BYTES = 8 * 1024 * 1024 * 1024;
const ALLOWED_SCENE_MOTIONS = new Set(['zoom-in', 'zoom-out', 'pan-left', 'pan-right', 'drift-up', 'drift-down']);
const AUDIO_EXTENSIONS = Object.freeze({
  'audio/wav': 'wav', 'audio/x-wav': 'wav', 'audio/wave': 'wav',
  'audio/mpeg': 'mp3', 'audio/mp3': 'mp3', 'audio/ogg': 'ogg',
  'audio/webm': 'webm', 'audio/mp4': 'm4a', 'audio/aac': 'aac',
});

export function jobKey(id) { return `${JOB_PREFIX}${id}/job.json`; }
export function audioKey(id, contentType = 'audio/wav') {
  const type = String(contentType || 'audio/wav').toLowerCase().split(';')[0];
  const extension = AUDIO_EXTENSIONS[type] || 'wav';
  return `${JOB_PREFIX}${id}/input.${extension}`;
}
export function resultKey(id) { return `${JOB_PREFIX}${id}/result.webm`; }
export function compatibleResultKey(id) { return `${JOB_PREFIX}${id}/result-compatible.mp4`; }
export function legacyResultKey(id) { return `${JOB_PREFIX}${id}/result.mp4`; }
export function sceneMediaKey(id, mediaId) { return `${JOB_PREFIX}${id}/media/${mediaId}`; }
export function inputUrl(request, id, token) {
  const url = new URL(`/api/render/jobs/${encodeURIComponent(id)}/input`, request.url);
  url.searchParams.set('token', token);
  return url.href;
}
export function sceneMediaUrl(request, id, mediaId, token) {
  const url = new URL(`/api/render/jobs/${encodeURIComponent(id)}/media/${encodeURIComponent(mediaId)}`, request.url);
  url.searchParams.set('token', token);
  return url.href;
}

export function randomToken() {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return [...bytes].map((value) => value.toString(16).padStart(2, '0')).join('');
}

export function safeId(value) { return /^[a-z0-9-]{16,80}$/i.test(String(value || '')); }
export function safeMediaId(value) { return /^\d{1,3}\.(?:mp4|webm|mov|m4v|ogv)$/i.test(String(value || '')); }
export function constantTimeEqual(left, right) {
  const a = String(left || ''); const b = String(right || '');
  if (a.length !== b.length) return false;
  let result = 0;
  for (let index = 0; index < a.length; index += 1) result |= a.charCodeAt(index) ^ b.charCodeAt(index);
  return result === 0;
}

function dataUrlAudio(value) {
  const match = String(value || '').match(/^data:(audio\/[a-z0-9.+-]+)(?:;[^,]*)?;base64,([A-Za-z0-9+/=]+)$/i);
  if (!match) return null;
  const contentType = match[1].toLowerCase();
  if (!AUDIO_EXTENSIONS[contentType]) throw new Error(`Type audio non pris en charge pour le rendu : ${contentType}.`);
  const raw = atob(match[2]);
  if (raw.length > MAX_AUDIO_BYTES) throw new Error('La piste audio dépasse 25 Mo.');
  return { bytes: Uint8Array.from(raw, (character) => character.charCodeAt(0)), contentType };
}

function publicUrl(value) {
  try {
    const url = new URL(String(value || ''));
    if (url.protocol !== 'https:' || url.username || url.password || url.hash) return '';
    return url.href;
  } catch { return ''; }
}

function mediaExtension(kind, contentType) {
  const type = String(contentType || '').toLowerCase().split(';')[0];
  if (kind !== 'video') return '';
  const extensions = { 'video/mp4': 'mp4', 'video/webm': 'webm', 'video/quicktime': 'mov', 'video/x-m4v': 'm4v', 'video/ogg': 'ogv' };
  return extensions[type] || '';
}

export function normalizeManifest(body, request, id, token) {
  const audio = dataUrlAudio(body?.audioDataUrl);
  const scenes = Array.isArray(body?.scenes) ? body.scenes.slice(0, 300) : [];
  if (!scenes.length) throw new Error('Au moins une scène est requise.');
  const requestedMusicVolume = Number(body?.musicVolume ?? 0.08);
  const musicVolume = Number.isFinite(requestedMusicVolume) ? Math.min(0.2, Math.max(0, requestedMusicVolume)) : 0.08;
  const uploads = [];
  const normalizedScenes = scenes.map((scene, index) => {
    let videoUrl = publicUrl(scene?.videoUrl);
    const kind = scene?.uploadKind === 'video' ? 'video' : '';
    if (kind) {
      const contentType = String(scene?.uploadContentType || '').toLowerCase().split(';')[0];
      const extension = mediaExtension(kind, contentType);
      if (!extension) throw new Error(`Type de média importé invalide pour la scène ${index + 1}.`);
      const mediaId = `${index}.${extension}`;
      const key = sceneMediaKey(id, mediaId);
      const maxBytes = MAX_SCENE_VIDEO_BYTES;
      uploads.push({ sceneIndex: index, mediaId, key, kind, contentType, maxBytes, uploaded: false });
      const url = sceneMediaUrl(request, id, mediaId, token);
      videoUrl = url;
    }
    if (!videoUrl) throw new Error(`La scène ${index + 1} ne contient aucun média HTTPS : un clip vidéo est requis.`);
    const seconds = Math.min(60, Math.max(0.2, Number(scene?.seconds || scene?.duration || 4)));
    const requestedMotion = String(scene?.motion || 'zoom-in');
    const motion = ALLOWED_SCENE_MOTIONS.has(requestedMotion) ? requestedMotion : 'zoom-in';
    return { id: String(scene?.id ?? index + 1).slice(0, 80), seconds, motion, videoUrl, narration: String(scene?.narration || '').slice(0, 2000) };
  });
  const frameCounts = allocateCfrFrameCounts(normalizedScenes.map((scene) => scene.seconds));
  const renderedScenes = normalizedScenes.map((scene, index) => ({ ...scene, frameCount: frameCounts[index] }));
  const frameCount = frameCounts.reduce((sum, count) => sum + count, 0);
  const manifest = {
    version: 1,
    project: 'ForumForge',
    id,
    inputUrl: inputUrl(request, id, token),
    audioContentType: audio?.contentType || 'audio/wav',
    audioKey: audioKey(id, audio?.contentType),
    frameRate: RENDER_FPS,
    frameCount,
    scenes: renderedScenes,
    durationSeconds: frameCount / RENDER_FPS,
    musicVolume,
    title: String(body?.title || 'ForumForge render').slice(0, 160),
    createdAt: new Date().toISOString(),
  };
  const bytes = new TextEncoder().encode(JSON.stringify(manifest));
  if (bytes.byteLength > MAX_MANIFEST_BYTES) throw new Error('Le manifeste de rendu est trop volumineux.');
  return { manifest, audio: audio?.bytes || null, uploads };
}

export async function readJob(env, id) {
  const object = await env.RENDER_BUCKET?.get(jobKey(id));
  if (!object) return null;
  return object.json();
}

export async function writeJob(env, job) {
  await env.RENDER_BUCKET.put(jobKey(job.id), JSON.stringify(job), { httpMetadata: { contentType: 'application/json' } });
}

export async function enforceQuota(env) {
  if (!env.RENDER_BUCKET) throw new Error('Le binding RENDER_BUCKET n’est pas configuré.');
  const maxJobs = Number(env.RENDER_MAX_JOBS_PER_DAY || DEFAULT_MAX_JOBS_PER_DAY);
  const listed = await env.RENDER_BUCKET.list({ prefix: JOB_PREFIX, limit: 1000 });
  const today = new Date().toISOString().slice(0, 10);
  const jobs = listed.objects.filter((object) => object.key.endsWith('/job.json') && object.uploaded.toISOString().slice(0, 10) === today);
  if (jobs.length >= maxJobs) throw new Error(`Quota de rendu atteint : ${maxJobs} jobs maximum par jour.`);
  const maxStorage = Number(env.RENDER_MAX_STORAGE_BYTES || DEFAULT_MAX_STORAGE_BYTES);
  const storage = listed.objects.reduce((sum, object) => sum + Number(object.size || 0), 0);
  if (storage >= maxStorage) throw new Error('Le quota de stockage temporaire R2 est atteint.');
}

export { MAX_AUDIO_BYTES, MAX_SCENE_VIDEO_BYTES };
