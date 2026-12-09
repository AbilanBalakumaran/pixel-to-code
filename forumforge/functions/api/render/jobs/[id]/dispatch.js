import { dispatchRenderWorkflow } from '../../../github-app.js';
import { constantTimeEqual, readJob, safeId, writeJob, sceneMediaKey } from '../../../render-job-lib.js';
import { notifyRender, renderProjectTitle } from '../../render-notifications.js';

function responseJson(data, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' } });
}
function tokenFrom(request) {
  return new URL(request.url).searchParams.get('token') || request.headers.get('Authorization')?.replace(/^Bearer\s+/i, '') || '';
}

export async function onRequestPost({ request, env, params }) {
  const id = params.id;
  if (!safeId(id)) return responseJson({ error: 'Identifiant invalide.' }, 400);
  const job = await readJob(env, id);
  if (!job || !constantTimeEqual(job.token, tokenFrom(request))) return responseJson({ error: 'Job introuvable.' }, 404);
  if (job.status !== 'uploading') return responseJson({ status: job.status, pollAfterMs: 3000 });
  for (const upload of job.mediaUploads || []) {
    const object = await env.RENDER_BUCKET.head(sceneMediaKey(id, upload.mediaId));
    if (!object) return responseJson({ error: `Le média de la scène ${Number(upload.sceneIndex) + 1} n’a pas été téléversé.` }, 409);
  }
  try {
    job.dispatch = await dispatchRenderWorkflow(env, id);
    job.status = 'dispatched';
    job.updatedAt = new Date().toISOString();
    await writeJob(env, job);
    await notifyRender(env, job, 'progress', `Le rendu de « ${renderProjectTitle(job)} » a démarré.`, 'started');
    return responseJson({ status: job.status, pollAfterMs: 3000 });
  } catch (error) {
    job.status = 'failed';
    job.error = String(error?.message || error).slice(0, 300);
    job.updatedAt = new Date().toISOString();
    await writeJob(env, job);
    await notifyRender(env, job, 'failed', `Le rendu de « ${renderProjectTitle(job)} » n’a pas pu démarrer.`, 'failed');
    return responseJson({ error: 'GitHub Actions n’a pas pu être déclenché.', detail: job.error }, 502);
  }
}
