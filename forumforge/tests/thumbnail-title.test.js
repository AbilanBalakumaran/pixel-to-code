import assert from 'node:assert/strict';
import test from 'node:test';
import { onRequestPost } from '../functions/api/thumbnail-title.js';

const request = (body) => new Request('https://forumforge.pages.dev/api/thumbnail-title', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(body),
});

const aiBinding = (run) => ({ AI: { run } });

async function withFetch(fetchImpl, operation) {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = fetchImpl;
  try { return await operation(); } finally { globalThis.fetch = originalFetch; }
}

test('thumbnail title API rewrites the idea as a semantic hook of no more than four words', async () => {
  let sentPrompt = '';
  const response = await onRequestPost({
    request: request({
      title: 'How to stop letting fear decide your life',
      angle: 'Choose courage before you feel ready',
      script: 'The script explains that waiting for fear to disappear prevents meaningful action.',
    }),
    env: aiBinding(async (model, payload) => {
      assert.equal(model, '@cf/meta/llama-3.3-70b-instruct-fp8-fast');
      sentPrompt = payload.messages.find((message) => message.role === 'user').content;
      return { response: JSON.stringify({ hook: 'Choose Courage Today' }) };
    }),
  });
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { hook: 'Choose Courage Today', words: 3 });
  assert.match(sentPrompt, /do NOT merely truncate the title/i);
  assert.match(sentPrompt, /How to stop letting fear decide your life/);
  assert.match(sentPrompt, /Choose courage before you feel ready/);
});

test('thumbnail title API asks for a meaning-preserving rewrite when the first answer exceeds four words', async () => {
  const prompts = [];
  const response = await onRequestPost({
    request: request({ title: 'A long idea about fighting against yourself' }),
    env: aiBinding(async (_model, payload) => {
      prompts.push(payload.messages.find((message) => message.role === 'user').content);
      return { response: JSON.stringify({ hook: prompts.length === 1 ? 'A War Against Your Own Self' : 'A War Within' }) };
    }),
  });
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { hook: 'A War Within', words: 3 });
  assert.equal(prompts.length, 2);
  assert.match(prompts[1], /previous response was invalid or exceeded the four-word limit/i);
});

test('thumbnail title uses free Groq after Gemini fails and never calls configured OpenAI', async () => {
  const geminiModels = [];
  const response = await withFetch(async (url, options) => {
    const target = String(url);
    if (target.includes('generativelanguage.googleapis.com')) {
      geminiModels.push(target);
      return Response.json({ error: { message: 'Model unavailable.' } }, { status: 404 });
    }
    assert.equal(target, 'https://api.groq.com/openai/v1/chat/completions');
    const payload = JSON.parse(options.body);
    assert.equal(payload.model, 'openai/gpt-oss-20b');
    return Response.json({ choices: [{ message: { content: JSON.stringify({ hook: 'Choose Courage Today' }) } }] });
  }, () => onRequestPost({
    request: request({ title: 'How to act even while you are afraid' }),
    env: { GEMINI_API_KEY: 'gemini-test-key', GROQ_API_KEY: 'groq-test-key', OPENAI_API_KEY: 'must-not-be-used' },
  }));
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { hook: 'Choose Courage Today', words: 3 });
  assert.ok(geminiModels.length > 0);
});

test('thumbnail title uses only zero-priced Requesty chat models', async () => {
  const calls = [];
  const response = await withFetch(async (url, options) => {
    const target = String(url);
    calls.push(target);
    if (target === 'https://router.requesty.ai/v1/models') {
      return Response.json({ data: [
        { id: 'nvidia/nemotron-3.5-lightning-30b-a3b', api: 'chat', pricing: [{ input_price: '0', output_price: '0' }] },
        { id: 'paid/expensive-model', api: 'chat', pricing: [{ input_price: 0.01, output_price: 0.02 }] },
      ] });
    }
    assert.equal(target, 'https://router.requesty.ai/v1/chat/completions');
    const payload = JSON.parse(options.body);
    assert.equal(payload.model, 'nvidia/nemotron-3.5-lightning-30b-a3b');
    return Response.json({ model: payload.model, choices: [{ message: { content: JSON.stringify({ hook: 'Choose Courage Today' }) } }] });
  }, () => onRequestPost({
    request: request({ title: 'How to act even while you are afraid' }),
    env: { REQUESTY_API_KEY: 'requesty-test-key' },
  }));
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { hook: 'Choose Courage Today', words: 3 });
  assert.deepEqual(calls, ['https://router.requesty.ai/v1/models', 'https://router.requesty.ai/v1/chat/completions']);
});

test('thumbnail title API rejects an invalid long hook rather than truncating it', async () => {
  let calls = 0;
  const response = await onRequestPost({
    request: request({ title: 'A title to reformulate' }),
    env: aiBinding(async () => {
      calls += 1;
      return { response: JSON.stringify({ hook: 'A War Against Your Own Self' }) };
    }),
  });
  assert.equal(response.status, 502);
  assert.match((await response.json()).error, /quatre mots maximum/i);
  assert.equal(calls, 2);
});

test('thumbnail title API validates the required source title and reports missing providers', async () => {
  assert.equal((await onRequestPost({ request: request({ title: ' ' }), env: {} })).status, 400);
  const response = await onRequestPost({ request: request({ title: 'Take charge of your future' }), env: {} });
  assert.equal(response.status, 503);
  assert.match((await response.json()).error, /Aucun fournisseur IA gratuit compatible n’est configuré/i);
});
