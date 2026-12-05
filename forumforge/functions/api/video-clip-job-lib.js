const JOB_PREFIX = 'video-clip-jobs/';
export const MAX_CLIP_SECONDS = 30;
export const MAX_RESULT_BYTES = 150 * 1024 * 1024;

export function jobKey(id) { return `${JOB_PREFIX}${id}/job.json`; }
export function resultKey(id) { return `${JOB_PREFIX}${id}/clip.webm`; }
export function safeClipId(value) { return /^[a-z0-9-]{16,80}$/i.test(String(value || '')); }
export function randomToken() {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return [...bytes].map((value) => value.toString(16).padStart(2, '0')).join('');
}
export function constantTimeEqual(left, right) {
  const a = String(left || ''); const b = String(right || '');
  if (a.length !== b.length) return false;
  let result = 0;
  for (let index = 0; index < a.length; index += 1) result |= a.charCodeAt(index) ^ b.charCodeAt(index);
  return result === 0;
}
export function callbackSecret(request, env) {
  return Boolean(env.RENDER_CALLBACK_SECRET && constantTimeEqual(env.RENDER_CALLBACK_SECRET, request.headers.get('X-Render-Callback')));
}
export function youtubeUrl(value) {
  try {
    const url = new URL(String(value || '').trim());
    if (url.protocol !== 'https:' || url.username || url.password || url.hash) return '';
    const host = url.hostname.toLowerCase();
    if (host === 'youtu.be' || host === 'www.youtube.com' || host === 'youtube.com' || host === 'm.youtube.com') {
      if (host === 'youtu.be' && !url.pathname.slice(1)) return '';
      if (host !== 'youtu.be' && !url.pathname.startsWith('/watch') && !url.pathname.startsWith('/shorts/') && !url.pathname.startsWith('/embed/')) return '';
      return url.href;
    }
  } catch { /* invalid URL */ }
  return '';
}
export function clipWindow(body = {}) {
  const startSeconds = Number(body.startSeconds);
  const endSeconds = Number(body.endSeconds);
  if (!Number.isFinite(startSeconds) || !Number.isFinite(endSeconds) || startSeconds < 0 || endSeconds <= startSeconds || endSeconds - startSeconds > MAX_CLIP_SECONDS) throw new Error(`Le passage doit durer entre 0 et ${MAX_CLIP_SECONDS} secondes.`);
  return { startSeconds: Math.round(startSeconds * 1000) / 1000, endSeconds: Math.round(endSeconds * 1000) / 1000 };
}
export function playbackUrl(request, id, token) {
  const url = new URL(`/api/video-clips/${encodeURIComponent(id)}/media`, request.url);
  url.searchParams.set('token', token);
  return url.href;
}
export async function readJob(env, id) { return env.RENDER_BUCKET?.get(jobKey(id)).then((object) => object?.json() || null); }
export async function writeJob(env, job) { await env.RENDER_BUCKET.put(jobKey(job.id), JSON.stringify(job), { httpMetadata: { contentType: 'application/json' } }); }
export async function enforceClipQuota(env) {
  if (!env.RENDER_BUCKET) throw new Error('Le binding RENDER_BUCKET n’est pas configuré.');
  const listed = await env.RENDER_BUCKET.list({ prefix: JOB_PREFIX, limit: 1000 });
  const today = new Date().toISOString().slice(0, 10);
  const max = Number(env.RENDER_MAX_JOBS_PER_DAY || 20);
  const count = listed.objects.filter((object) => object.key.endsWith('/job.json') && object.uploaded.toISOString().slice(0, 10) === today).length;
  if (count >= max) throw new Error(`Quota de clips atteint : ${max} jobs maximum par jour.`);
}
