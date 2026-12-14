import assert from 'node:assert/strict';
import test from 'node:test';
import { cleanYoutubeMetadata, onRequestPost } from '../functions/api/youtube-metadata.js';

const request = (body) => new Request('https://forumforge.test/api/youtube-metadata', {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify(body),
});

async function withFetch(fetchImpl, operation) {
  const original = globalThis.fetch;
  globalThis.fetch = fetchImpl;
  try { return await operation(); } finally { globalThis.fetch = original; }
}

const fullScript = 'This video explains how consistent practice can help you act even when motivation fades, with practical examples and a question for viewers.';

test('metadata API returns five title variants, an SEO description and safe tags', async () => {
  let prompt = '';
  const response = await withFetch(async (url, options) => {
    assert.match(String(url), /models\/gemini-3\.5-flash-lite:generateContent/);
    const payload = JSON.parse(options.body);
    prompt = payload.contents[0].parts[0].text;
    assert.equal(payload.generationConfig.responseMimeType, 'application/json');
    return Response.json({ candidates: [{ content: { parts: [{ text: JSON.stringify({
      titles: ['How to Build Discipline That Lasts', 'Act Before You Feel Ready', 'Discipline Is a Skill You Can Train', 'Stop Waiting for Motivation', 'A Practical Guide to Self-Discipline'],
      description: 'Learn practical ways to build self-discipline and take action even when motivation fades. This video explains how daily habits and small decisions can support long-term growth. Share your approach in the comments and subscribe for more reflections.',
      tags: ['self discipline', '#motivation', 'personal growth', 'anime motivation'],
    }) }] } }] });
  }, () => onRequestPost({ request: request({ script: fullScript, subject: 'discipline', suggestedTitle: 'Discipline and anime' }), env: { GEMINI_API_KEY: 'test-key' } }));
  const body = await response.json();
  assert.equal(response.status, 200);
  assert.equal(body.titles.length, 5);
  assert.ok(body.description.includes('self-discipline'));
  assert.deepEqual(body.tags, ['self discipline', 'motivation', 'personal growth', 'anime motivation']);
  assert.equal(body.provider, 'gemini');
  assert.match(prompt, /SEO-oriented/i);
  assert.match(prompt, /<SCRIPT>/);
});

test('metadata API falls back to Cloudflare Workers AI when Gemini is unavailable', async () => {
  let requestedModel = '';
  const kit = {
    titles: ['Build Better Habits', 'Small Habits, Lasting Change', 'Consistency Beats Motivation', 'A Simple Way to Keep Growing', 'Make Progress One Day at a Time'],
    description: 'Small habits can create meaningful progress over time. This video explains how consistent action can build momentum and invites you to share a habit that has helped you grow.',
    tags: ['personal growth', 'daily habits', 'motivation'],
  };
  const response = await withFetch(async () => Response.json({ error: { message: 'temporarily unavailable' } }, { status: 503 }), () => onRequestPost({
    request: request({ script: fullScript, subject: 'personal growth' }),
    env: {
      GEMINI_API_KEY: 'test-key',
      AI: { run: async (model) => { requestedModel = model; return { response: JSON.stringify(kit) }; } },
    },
  }));
  const body = await response.json();
  assert.equal(response.status, 200);
  assert.equal(requestedModel, '@cf/meta/llama-3.3-70b-instruct-fp8-fast');
  assert.equal(body.provider, 'cloudflare-workers-ai-fallback');
  assert.equal(body.titles.length, 5);
  assert.ok(body.description.length > 30);
});

test('metadata API switches to free Cloudflare AI when Gemini returns invalid JSON', async () => {
  let geminiCalls = 0;
  const kit = {
    titles: ['Build Better Habits', 'Small Habits, Lasting Change', 'Consistency Beats Motivation', 'A Simple Way to Keep Growing', 'Make Progress One Day at a Time'],
    description: 'Small habits can create meaningful progress over time. This video explains how consistent action can build momentum and invites you to share a habit that has helped you grow.',
    tags: ['personal growth', 'daily habits', 'motivation'],
  };
  const response = await withFetch(async (url) => {
    assert.match(String(url), /generativelanguage\.googleapis\.com/);
    geminiCalls++;
    return Response.json({ candidates: [{ content: { parts: [{ text: '{ invalid json' }] } }] });
  }, () => onRequestPost({
    request: request({ script: fullScript, subject: 'personal growth' }),
    env: { GEMINI_API_KEY: 'test-key', AI: { run: async () => ({ response: JSON.stringify(kit) }) } },
  }));
  const body = await response.json();
  assert.equal(response.status, 200);
  assert.equal(geminiCalls, 1);
  assert.equal(body.provider, 'cloudflare-workers-ai-fallback');
  assert.equal(body.titles.length, 5);
});

test('metadata API rejects scripts that are too short and works without an AI binding only with a clear error', async () => {
  const invalid = await onRequestPost({ request: request({ script: 'Too short.' }), env: { GEMINI_API_KEY: 'test-key' } });
  assert.equal(invalid.status, 400);
  const unavailable = await onRequestPost({ request: request({ script: fullScript }), env: {} });
  assert.equal(unavailable.status, 503);
  assert.match((await unavailable.json()).error, /fournisseur IA gratuit configuré/i);
});

test('metadata sanitizer deduplicates and caps YouTube tags at 500 characters', () => {
  const cleaned = cleanYoutubeMetadata({
    titles: ['One title', 'one title', 'Two title'],
    description: 'Description',
    tags: ['#discipline', 'discipline', ...Array.from({ length: 20 }, (_, index) => `search phrase ${index} ${'x'.repeat(40)}`)],
  });
  assert.deepEqual(cleaned.titles, ['One title', 'Two title']);
  assert.equal(cleaned.tags[0], 'discipline');
  assert.ok(cleaned.tags.join(', ').length <= 500);
  assert.ok(cleaned.tags.every((tag) => tag.length <= 100));
});

test('metadata API refuses an incomplete model answer and never includes the source key in the response', async () => {
  const response = await withFetch(async () => Response.json({ candidates: [{ content: { parts: [{ text: JSON.stringify({ titles: [], description: '', tags: [] }) }] } }] }), () => onRequestPost({
    request: request({ script: fullScript }),
    env: { GEMINI_API_KEY: 'metadata-test-key' },
  }));
  const body = await response.json();
  assert.equal(response.status, 502);
  assert.doesNotMatch(JSON.stringify(body), /metadata-test-key/);
});

test('metadata API masks a key echoed by the upstream provider', async () => {
  const response = await withFetch(async () => Response.json({ error: { message: 'Request rejected: metadata-test-key is invalid.' } }, { status: 403 }), () => onRequestPost({
    request: request({ script: fullScript }),
    env: { GEMINI_API_KEY: 'metadata-test-key' },
  }));
  const body = await response.json();
  assert.equal(response.status, 502);
  assert.match(body.detail, /\[clé masquée\]/);
  assert.doesNotMatch(JSON.stringify(body), /metadata-test-key/);
});
