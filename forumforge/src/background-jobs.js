const STORAGE_KEY = 'forumforge-background-jobs-v1';

export function readBackgroundJobs() {
  try {
    const value = JSON.parse(window.localStorage.getItem(STORAGE_KEY) || '[]');
    return Array.isArray(value) ? value.filter((job) => job?.id && job?.token && job?.kind) : [];
  } catch {
    return [];
  }
}

export function saveBackgroundJob(job) {
  const jobs = readBackgroundJobs().filter((current) => current.id !== job.id);
  jobs.push({ ...job, savedAt: job.savedAt || new Date().toISOString() });
  try { window.localStorage.setItem(STORAGE_KEY, JSON.stringify(jobs.slice(-10))); } catch {}
}

export function removeBackgroundJob(id) {
  try {
    const jobs = readBackgroundJobs().filter((job) => job.id !== id);
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(jobs));
  } catch {}
}

export async function dispatchBackgroundJob(job) {
  const response = await fetch(`/api/background-jobs/${encodeURIComponent(job.id)}/dispatch?token=${encodeURIComponent(job.token)}`, { method: 'POST' });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error([body.error, body.detail].filter(Boolean).join(' — ') || `Impossible de lancer le runner (${response.status}).`);
  const updated = { ...job, status: body.status || job.status, progress: Number(body.progress ?? job.progress) || 0 };
  saveBackgroundJob(updated);
  return updated;
}

export async function createBackgroundJob(kind, payload, metadata = {}) {
  const response = await fetch('/api/background-jobs', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ kind, payload }),
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error([body.error, body.detail].filter(Boolean).join(' — ') || `Impossible de démarrer la tâche (${response.status}).`);
    error.status = response.status;
    throw error;
  }
  const job = { id: body.jobId, token: body.token, kind, metadata, status: body.status, savedAt: new Date().toISOString() };
  saveBackgroundJob(job);
  return dispatchBackgroundJob(job);
}

const wait = (duration) => new Promise((resolve) => setTimeout(resolve, duration));

export async function pollBackgroundJob(job, { onUpdate } = {}) {
  let delayMs = 2500;
  let networkFailures = 0;
  while (true) {
    try {
      const response = await fetch(`/api/background-jobs/${encodeURIComponent(job.id)}?token=${encodeURIComponent(job.token)}`, {
        cache: 'no-store',
        headers: { Accept: 'application/json' },
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(body.error || `Lecture de la tâche impossible (${response.status}).`);
      networkFailures = 0;
      onUpdate?.(body);
      if (body.status === 'completed') return body.result;
      if (body.status === 'failed') {
        const error = new Error(body.error || 'La tâche en arrière-plan a échoué.');
        error.taskFailed = true;
        throw error;
      }
      delayMs = Math.max(1500, Math.min(10_000, Number(body.pollAfterMs) || 5000));
    } catch (error) {
      if (error?.taskFailed) throw error;
      networkFailures += 1;
      if (networkFailures >= 8) throw error;
      delayMs = Math.min(15_000, 2000 * networkFailures);
    }
    await wait(delayMs);
  }
}

const DAILY_BACKGROUND_QUOTA_MESSAGE = /quota gratuit de tâches quotidiennes est atteint/i;

async function readFallbackResponse(response, fallbackMessage) {
  const body = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error([body.error, body.detail].filter(Boolean).join(' — ') || `${fallbackMessage} (${response.status}).`);
    error.status = response.status;
    throw error;
  }
  return body;
}

export async function runBackgroundTaskWithQuotaFallback(kind, payload, metadata = {}, { onFallback } = {}) {
  try {
    const job = await createBackgroundJob(kind, payload, metadata);
    const result = await pollBackgroundJob(job);
    return { job, result, usedFreeFallback: false, usedDirectFallback: false };
  } catch (error) {
    if (error?.status !== 429 || !DAILY_BACKGROUND_QUOTA_MESSAGE.test(String(error?.message || ''))) throw error;
    onFallback?.(kind);

    if (kind === 'script') {
      const requestBody = payload?.request;
      if (!requestBody || typeof requestBody !== 'object') throw error;
      const body = await readFallbackResponse(await fetch('/api/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...requestBody, fallbackMode: 'free' }),
      }), 'La génération directe gratuite a échoué');
      return { job: null, result: body, usedFreeFallback: true, usedDirectFallback: true };
    }

    if (kind === 'rush-search') {
      const query = payload?.query;
      if (!query || typeof query !== 'object' || Array.isArray(query)) throw error;
      const params = new URLSearchParams(Object.entries(query).map(([key, value]) => [key, String(value)]));
      const body = await readFallbackResponse(await fetch(`/api/anime-clips?${params.toString()}`, {
        cache: params.has('refresh') ? 'no-store' : 'default',
      }), 'La recherche directe Sakugabooru a échoué');
      return { job: null, result: body, usedFreeFallback: false, usedDirectFallback: true };
    }

    throw error;
  }
}

export function runBackgroundScriptWithQuotaFallback(requestBody, metadata = {}, options = {}) {
  return runBackgroundTaskWithQuotaFallback('script', { request: requestBody }, metadata, options);
}

export function runBackgroundRushSearchWithQuotaFallback(query, metadata = {}, options = {}) {
  return runBackgroundTaskWithQuotaFallback('rush-search', { query }, metadata, options);
}
