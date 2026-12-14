import {
  backgroundInputKey,
  isCallback,
  json,
  MAX_BACKGROUND_PAYLOAD_BYTES,
  randomToken,
  writeBackgroundJob,
} from './background-job-lib.js';

const DAILY_JOB_LIMIT = 20;
const JOB_RETENTION_MS = 7 * 24 * 60 * 60 * 1000;
const ALLOWED_SEARCH_KEYS = new Set(['mode', 'anime', 'all', 'refresh', 'scene']);

function validatePayload(kind, payload) {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) throw new Error('Les données de la tâche sont invalides.');
  if (kind === 'script') {
    const request = payload.request;
    if (!request || typeof request !== 'object' || Array.isArray(request) || !Array.isArray(request.sources)) throw new Error('La demande de génération du script est invalide.');
    if (request.sources.length > 20 || String(request.prompt || '').length > 6000) throw new Error('La demande de génération est trop volumineuse.');
    let excerptBudget = 18_000;
    const sources = request.sources.slice(0, 20).map((source) => {
      const excerpt = String(source?.excerpt || '').slice(0, excerptBudget);
      excerptBudget -= excerpt.length;
      return {
        title: String(source?.title || '').slice(0, 300),
        url: String(source?.url || '').slice(0, 1200),
        excerpt,
      };
    });
    return { request: {
      sources,
      anime: String(request.anime || '').slice(0, 200),
      prompt: String(request.prompt || '').slice(0, 6000),
      contentMode: request.contentMode === 'general' ? 'general' : 'series',
      editorialTheme: String(request.editorialTheme || '').slice(0, 80),
      durationSeconds: Number(request.durationSeconds) || 60,
    } };
  }
  if (kind === 'rush-search') {
    const query = payload.query;
    if (!query || typeof query !== 'object' || Array.isArray(query)) throw new Error('La demande de recherche de rushs est invalide.');
    const cleanQuery = {};
    for (const [key, value] of Object.entries(query)) {
      if (!ALLOWED_SEARCH_KEYS.has(key) || !['string', 'number'].includes(typeof value)) throw new Error('Les paramètres de recherche sont invalides.');
      cleanQuery[key] = String(value).slice(0, key === 'scene' ? 2000 : 200);
    }
    if (cleanQuery.mode === 'scene') {
      let scene;
      try { scene = JSON.parse(cleanQuery.scene || '{}'); } catch { throw new Error('Le texte de la phase est invalide.'); }
      if (!scene || typeof scene !== 'object' || Array.isArray(scene)) throw new Error('Le texte de la phase est invalide.');
    } else if (cleanQuery.mode !== 'mixed' && !cleanQuery.anime) {
      throw new Error('Un anime ou le mode multi-anime est requis.');
    }
    return { query: cleanQuery };
  }
  throw new Error('Type de tâche en arrière-plan non reconnu.');
}

async function enforceDailyLimit(env) {
  const dayStart = new Date();
  dayStart.setUTCHours(0, 0, 0, 0);
  const listing = await env.RENDER_BUCKET.list({ prefix: 'background-jobs/', limit: 1000 });
  const count = listing.objects.filter((object) => object.key.endsWith('/job.json') && object.uploaded.getTime() >= dayStart.getTime()).length;
  if (count >= Number(env.BACKGROUND_JOB_DAILY_LIMIT || DAILY_JOB_LIMIT)) {
    throw new Error('Le quota gratuit de tâches quotidiennes est atteint. Réessayez demain.');
  }
}

async function deleteExpiredJobs(env) {
  const cutoff = Date.now() - JOB_RETENTION_MS;
  let cursor;
  do {
    const page = await env.RENDER_BUCKET.list({ prefix: 'background-jobs/', limit: 1000, ...(cursor ? { cursor } : {}) });
    const expiredIds = page.objects
      .filter((object) => object.key.endsWith('/job.json') && object.uploaded.getTime() < cutoff)
      .map((object) => object.key.slice('background-jobs/'.length).replace(/\/job\.json$/, ''));
    if (expiredIds.length) {
      await env.RENDER_BUCKET.delete(expiredIds.flatMap((id) => [
        `background-jobs/${id}/job.json`,
        `background-jobs/${id}/input.json`,
        `background-jobs/${id}/result.json`,
      ]));
    }
    cursor = page.truncated ? page.cursor : undefined;
  } while (cursor);
}

export async function onRequestPost({ request, env }) {
  if (!env.RENDER_BUCKET) return json({ error: 'Le stockage gratuit des tâches n’est pas configuré.' }, 503);
  if (!isCallback(request, env) && request.headers.get('Origin') !== new URL(request.url).origin) {
    return json({ error: 'Origine de la demande non autorisée.' }, 403);
  }
  const body = await request.json().catch(() => null);
  let payload;
  try {
    payload = validatePayload(String(body?.kind || ''), body?.payload);
    if (new TextEncoder().encode(JSON.stringify(payload)).byteLength > MAX_BACKGROUND_PAYLOAD_BYTES) throw new Error('La tâche dépasse la taille autorisée.');
    await deleteExpiredJobs(env);
    await enforceDailyLimit(env);
  } catch (error) {
    return json({ error: String(error?.message || 'Demande invalide.') }, /quota/i.test(String(error?.message)) ? 429 : 400);
  }

  const id = `bg-${Date.now().toString(36)}-${randomToken().slice(0, 20)}`;
  const token = randomToken();
  const job = {
    id,
    token,
    kind: body.kind,
    status: 'queued',
    progress: 0,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
  try {
    await env.RENDER_BUCKET.put(backgroundInputKey(id), JSON.stringify({ kind: job.kind, payload }), {
      httpMetadata: { contentType: 'application/json', cacheControl: 'private, no-store' },
    });
    await writeBackgroundJob(env, job);
    return json({ jobId: id, token, kind: job.kind, status: job.status, pollAfterMs: 1500 }, 201);
  } catch (error) {
    job.status = 'failed';
    job.error = String(error?.message || 'Impossible de démarrer la tâche.').slice(0, 300);
    job.updatedAt = new Date().toISOString();
    try { await writeBackgroundJob(env, job); } catch { /* preserve the dispatch error for the caller */ }
    return json({ error: 'Impossible de démarrer la tâche gratuite en arrière-plan.', detail: job.error }, 502);
  }
}
