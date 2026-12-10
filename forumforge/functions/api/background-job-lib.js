import { constantTimeEqual, randomToken, safeId } from './render-job-lib.js';

const PREFIX = 'background-jobs/';
export const MAX_BACKGROUND_PAYLOAD_BYTES = 48 * 1024;
export const MAX_BACKGROUND_RESULT_BYTES = 8 * 1024 * 1024;

export const backgroundJobKey = (id) => `${PREFIX}${id}/job.json`;
export const backgroundInputKey = (id) => `${PREFIX}${id}/input.json`;
export const backgroundResultKey = (id) => `${PREFIX}${id}/result.json`;
export { constantTimeEqual, randomToken, safeId };

export async function readBackgroundJob(env, id) {
  const object = await env.RENDER_BUCKET?.get(backgroundJobKey(id));
  return object ? object.json() : null;
}

export async function writeBackgroundJob(env, job) {
  await env.RENDER_BUCKET.put(backgroundJobKey(job.id), JSON.stringify(job), {
    httpMetadata: { contentType: 'application/json', cacheControl: 'private, no-store' },
  });
}

export function tokenFrom(request) {
  return new URL(request.url).searchParams.get('token') || request.headers.get('Authorization')?.replace(/^Bearer\s+/i, '') || '';
}

export function isCallback(request, env) {
  return Boolean(env.RENDER_CALLBACK_SECRET && constantTimeEqual(env.RENDER_CALLBACK_SECRET, request.headers.get('X-Render-Callback')));
}

export function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'private, no-store' },
  });
}
