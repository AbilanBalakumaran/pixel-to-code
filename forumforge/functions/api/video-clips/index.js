import { dispatchWorkflow } from '../github-app.js';
import { clipWindow, enforceClipQuota, playbackUrl, randomToken, readJob, safeClipId, youtubeUrl, writeJob } from '../video-clip-job-lib.js';
import { verifyYoutubeCreativeCommons } from '../../../lib/video-clip-search.js';

const json = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' } });

export async function onRequestPost({ request, env }) {
  if (!env.RENDER_BUCKET) return json({ error: 'Le stockage R2 des clips n’est pas configuré.' }, 503);
  const body = await request.json().catch(() => ({}));
  const sourceUrl = youtubeUrl(body.youtubeUrl);
  if (!sourceUrl) return json({ error: 'Seules les URL YouTube HTTPS valides sont acceptées.' }, 400);
  if (body.license === 'creativeCommon') {
    if (!env.YOUTUBE_API_KEY) return json({ error: 'YOUTUBE_API_KEY est nécessaire pour vérifier la licence.' }, 503);
    try {
      if (!await verifyYoutubeCreativeCommons(sourceUrl, env.YOUTUBE_API_KEY)) return json({ error: 'La vidéo n’est pas vérifiée Creative Commons ; aucune extraction automatique ne sera lancée.' }, 403);
    } catch (error) { return json({ error: String(error?.message || 'Vérification de licence YouTube impossible.').slice(0, 240) }, 502); }
  } else if (body.rightsConfirmed !== true) return json({ error: 'Confirmez que vous disposez des droits nécessaires pour télécharger ce passage.' }, 400);
  let window;
  try { window = clipWindow(body); } catch (error) { return json({ error: error.message }, 400); }
  const sceneId = String(body.sceneId || '').trim().slice(0, 80);
  if (!sceneId) return json({ error: 'sceneId est requis.' }, 400);
  const id = `${Date.now().toString(36)}-${randomToken().slice(0, 20)}`;
  const token = randomToken();
  try {
    await enforceClipQuota(env);
    const createdAt = new Date().toISOString();
    const job = { id, token, sceneId, youtubeUrl: sourceUrl, ...window, status: 'queued', progress: 0, rightsConfirmed: true, createdAt, updatedAt: createdAt };
    await writeJob(env, job);
    const callbackUrl = new URL(`/api/video-clips/${encodeURIComponent(id)}/result`, request.url).href;
    try {
      job.dispatch = await dispatchWorkflow(env, String(env.GITHUB_VIDEO_CLIP_WORKFLOW_FILE || 'forumforge-video-clip.yml'), {
        jobId: id, sceneId, youtubeUrl: sourceUrl, startSeconds: String(window.startSeconds), endSeconds: String(window.endSeconds), callbackUrl,
      });
      job.status = 'dispatched'; job.updatedAt = new Date().toISOString();
      await writeJob(env, job);
    } catch (error) {
      job.status = 'failed'; job.error = String(error?.message || error).slice(0, 300); job.updatedAt = new Date().toISOString(); await writeJob(env, job);
      return json({ error: 'Le job a été créé mais GitHub Actions n’a pas pu être déclenché.', jobId: id, detail: job.error }, 502);
    }
    return json({ jobId: id, token, sceneId, status: job.status, progress: 0, pollAfterMs: 2500, mediaUrl: playbackUrl(request, id, token) }, 201);
  } catch (error) {
    return json({ error: String(error?.message || 'Création du clip impossible.') }, /quota|stockage/i.test(String(error?.message)) ? 429 : 400);
  }
}

export { json, safeClipId, readJob };
