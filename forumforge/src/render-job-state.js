export const RENDER_JOB_STALE_AFTER_MS = 45 * 60 * 1000;

const ACTIVE_RENDER_STATUSES = new Set(['uploading', 'queued', 'dispatched', 'running']);

export function isRenderJobActive(jobOrStatus) {
  const status = typeof jobOrStatus === 'string' ? jobOrStatus : jobOrStatus?.status;
  return ACTIVE_RENDER_STATUSES.has(status);
}

export function isRenderJobStale(job, now = Date.now()) {
  if (!isRenderJobActive(job)) return false;
  const updatedAt = Date.parse(job?.updatedAt || '');
  const createdAt = Date.parse(job?.createdAt || '');
  const lastActivity = Number.isFinite(updatedAt) && updatedAt > 0 ? updatedAt : createdAt;
  return Number.isFinite(lastActivity) && lastActivity > 0 && now - lastActivity > RENDER_JOB_STALE_AFTER_MS;
}
