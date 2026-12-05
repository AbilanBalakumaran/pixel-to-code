import test from 'node:test';
import assert from 'node:assert/strict';
import { analyzeYoutubeVideo, isPublicYoutubeUrl, normalizeVideoMatches } from '../lib/video-clip-analyzer.js';
import { onRequestPost as analyzeRoute } from '../functions/api/video-clips/analyze.js';

test('dedicated video analysis route is independent from extraction jobs', async () => {
  const response = await analyzeRoute({
    request: new Request('https://forumforge.pages.dev/api/video-clips/analyze', { method: 'POST', body: JSON.stringify({ videoUrl: 'https://www.youtube.com/watch?v=video123', sentence: 'A rescue operation.' }) }),
    env: {},
  });
  assert.equal(response.status, 200);
  const result = await response.json();
  assert.equal(result.status, 'unavailable');
  assert.deepEqual(result.matches, []);
});

test('accepts public YouTube watch and short URLs only', () => {
  assert.equal(isPublicYoutubeUrl('https://www.youtube.com/watch?v=abc123'), true);
  assert.equal(isPublicYoutubeUrl('https://youtu.be/abc123'), true);
  assert.equal(isPublicYoutubeUrl('https://youtube.com/shorts/abc123'), false);
  assert.equal(isPublicYoutubeUrl('https://example.com/watch?v=abc123'), false);
});

test('normalizes, clamps and ranks valid video matches', () => {
  const result = normalizeVideoMatches({ matches: [
    { start: -4, end: 4, score: 0.7, description: 'valid', reason: 'direct', visualQuality: 'HIGH' },
    { start: 80, end: 95, score: 0.99, description: 'too long', reason: 'reject', visualQuality: 'high' },
    { start: 12, end: 16, score: 0.92, description: 'best', reason: 'direct', visualQuality: 'high' },
  ] }, 90);

  assert.deepEqual(result, [{
    start: 0,
    end: 4,
    score: 0.7,
    description: 'valid',
    reason: 'direct',
    visualQuality: 'high',
  }, {
    start: 12,
    end: 16,
    score: 0.92,
    description: 'best',
    reason: 'direct',
    visualQuality: 'high',
  }].sort((left, right) => right.score - left.score));
});

test('tries the configured fallback Gemini model after a failed primary call', async () => {
  const calls = [];
  const fetchImpl = async (url, options) => {
    calls.push({ url, options });
    if (url.includes('primary-model')) return new Response('unavailable', { status: 503 });
    return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify({ matches: [{ start: 5, end: 9, score: 0.88, description: 'glacier', reason: 'shows the subject', visualQuality: 'high' }] }) }] } }] }), { status: 200, headers: { 'Content-Type': 'application/json' } });
  };

  const result = await analyzeYoutubeVideo({
    videoUrl: 'https://www.youtube.com/watch?v=abc123',
    sentence: 'The glacier is melting.',
    durationSeconds: 20,
    env: { GEMINI_API_KEY: 'test', GEMINI_VIDEO_MODEL: 'primary-model', GEMINI_FALLBACK_MODEL: 'fallback-model' },
    fetchImpl,
  });

  assert.equal(result.status, 'success');
  assert.equal(result.model, 'fallback-model');
  assert.equal(result.matches[0].start, 5);
  assert.equal(calls.length, 2);
});
