import test from 'node:test';
import assert from 'node:assert/strict';
import { isRenderJobActive, isRenderJobStale, RENDER_JOB_STALE_AFTER_MS } from '../src/render-job-state.js';

test('only known in-flight render states keep the GitHub button disabled', () => {
  for (const status of ['uploading', 'queued', 'dispatched', 'running']) {
    assert.equal(isRenderJobActive(status), true, `${status} must remain active`);
  }
  for (const status of ['completed', 'failed', 'cancelled', 'missing', 'unknown']) {
    assert.equal(isRenderJobActive(status), false, `${status} must release the button`);
  }
});

test('a render with no heartbeat beyond the GitHub workflow timeout is stale', () => {
  const now = Date.parse('2026-12-12T12:00:00.000Z');
  assert.equal(RENDER_JOB_STALE_AFTER_MS, 45 * 60 * 1000);
  assert.equal(isRenderJobStale({ status: 'running', updatedAt: new Date(now - RENDER_JOB_STALE_AFTER_MS - 1).toISOString() }, now), true);
  assert.equal(isRenderJobStale({ status: 'running', createdAt: new Date(now - 2 * RENDER_JOB_STALE_AFTER_MS).toISOString(), updatedAt: new Date(now - 1000).toISOString() }, now), false);
  assert.equal(isRenderJobStale({ status: 'completed', updatedAt: new Date(now - 2 * RENDER_JOB_STALE_AFTER_MS).toISOString() }, now), false);
});

test('missing heartbeat timestamps fall back to the creation time', () => {
  const now = Date.parse('2026-12-12T12:00:00.000Z');
  assert.equal(isRenderJobStale({ status: 'dispatched', createdAt: new Date(now - RENDER_JOB_STALE_AFTER_MS - 1).toISOString() }, now), true);
  assert.equal(isRenderJobStale({ status: 'dispatched' }, now), false);
});
