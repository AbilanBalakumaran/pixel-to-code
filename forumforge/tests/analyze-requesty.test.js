import test from 'node:test';
import assert from 'node:assert/strict';
import { onRequestPost } from '../functions/api/analyze.js';

const generatedScript = [
  'Why do small setbacks feel like proof that we should quit?',
  'Often they are feedback about one attempt, not a final verdict on our ability.',
  'Perseverance does not mean repeating the same mistake until luck changes.',
  'It means noticing what failed, adjusting one part, and giving the next try a fair chance.',
  'That approach cannot guarantee success, but it turns frustration into useful information.',
  'With each honest adjustment, progress becomes easier to recognize and the next step becomes clearer.',
].join(' ');

const generatedAnalysis = {
  anime: 'Anime mixte',
  angle: 'Small setbacks can become useful feedback.',
  ideas: [{ label: 'Reframe', text: 'Treat a failed attempt as information.' }],
  tensions: [{ side: 'POUR', text: 'Adjusting can support steady progress.' }],
  script: generatedScript,
  openingVariants: [
    'Why do small setbacks feel like proof that we should quit?',
    'A missed goal can feel bigger than it really is.',
    'One failed attempt is not the same as a failed person.',
    'What if the setback is information rather than a verdict?',
    'Before quitting, ask what this attempt taught you.',
  ],
  suggestedTitle: 'Turn Setbacks Into Useful Feedback',
};

async function withFetch(fetchImpl, operation) {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = fetchImpl;
  try {
    return await operation();
  } finally {
    globalThis.fetch = originalFetch;
  }
}

function makeRequest(body) {
  return new Request('https://forumforge.test/api/analyze', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: 'https://forumforge.test' },
    body: JSON.stringify(body),
  });
}

test('Requesty is the final free fallback after OpenRouter and uses only an explicitly free model ID', async () => {
  const sequence = [];
  const response = await withFetch(async (url, options) => {
    const endpoint = String(url);
    if (endpoint === 'https://openrouter.ai/api/v1/chat/completions') {
      sequence.push('openrouter');
      assert.equal(JSON.parse(options.body).model, 'openrouter/free');
      return Response.json({ error: { message: 'No free OpenRouter endpoint available.' } }, { status: 503 });
    }

    sequence.push('requesty');
    assert.equal(endpoint, 'https://router.requesty.ai/v1/chat/completions');
    assert.equal(options.headers.Authorization, 'Bearer test-requesty-key');
    const payload = JSON.parse(options.body);
    assert.equal(payload.model, 'nvidia/nemotron-3-super-120b-a12b');
    assert.equal(payload.max_tokens, 8192);
    return Response.json({ choices: [{ message: { content: JSON.stringify(generatedAnalysis) } }] });
  }, () => onRequestPost({
    request: makeRequest({ fallbackMode: 'free', contentMode: 'general', prompt: 'Write about resilience.', durationSeconds: 20 }),
    env: {
      GEMINI_API_KEY: '',
      GROQ_API_KEY: '',
      OPENAI_API_KEY: 'must-not-be-used-in-free-mode',
      OPENROUTER_API_KEY: 'test-openrouter-key',
      REQUESTY_API_KEY: 'test-requesty-key',
      AI: {
        async run() {
          sequence.push('cloudflare-ai');
          throw new Error('Cloudflare AI unavailable.');
        },
      },
    },
  }));

  assert.deepEqual(sequence, ['cloudflare-ai', 'openrouter', 'requesty']);
  assert.equal(response.status, 200);
  const result = await response.json();
  assert.equal(result.provider, 'requesty');
  assert.equal(result.model, 'nvidia/nemotron-3-super-120b-a12b');
  assert.equal(result.modelFallback, true);
  assert.equal(result.analysis.script.replace(/\s+/g, ' ').trim(), generatedScript);
});

test('free fallback does not call Requesty when its server key is absent', async () => {
  let calls = 0;
  const response = await withFetch(async () => {
    calls++;
    throw new Error('Unexpected provider call.');
  }, () => onRequestPost({
    request: makeRequest({ fallbackMode: 'free', contentMode: 'general', prompt: 'Write about resilience.', durationSeconds: 20 }),
    env: {},
  }));

  assert.equal(calls, 0);
  assert.equal(response.status, 503);
  const result = await response.json();
  assert.match(result.error, /Aucun fournisseur IA gratuit compatible/);
});
