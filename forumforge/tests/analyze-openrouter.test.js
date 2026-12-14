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
    headers: {
      'Content-Type': 'application/json',
      Origin: 'https://forumforge.test',
    },
    body: JSON.stringify(body),
  });
}

test('free fallback uses OpenRouter Responses API before Requesty', async () => {
  const sequence = [];
  const response = await withFetch(async (url, options) => {
    sequence.push('openrouter');
    assert.equal(String(url), 'https://openrouter.ai/api/v1/responses');
    assert.equal(options.method, 'POST');
    assert.equal(options.headers.Authorization, 'Bearer test-openrouter-key');
    const payload = JSON.parse(options.body);
    assert.equal(payload.model, 'openrouter/free');
    assert.equal(typeof payload.instructions, 'string');
    assert.match(payload.input, /Write about resilience/);
    assert.equal(payload.max_output_tokens, 8192);
    assert.equal(payload.response_format, undefined);
    return Response.json({
      model: 'google/gemma-4-31b-it:free',
      output: [{ content: [{ type: 'output_text', text: JSON.stringify(generatedAnalysis) }] }],
    });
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

  assert.deepEqual(sequence, ['cloudflare-ai', 'openrouter']);
  assert.equal(response.status, 200);
  const result = await response.json();
  assert.equal(result.provider, 'openrouter');
  assert.equal(result.model, 'google/gemma-4-31b-it:free');
  assert.equal(result.modelFallback, true);
  assert.equal(result.analysis.script.replace(/\s+/g, ' ').trim(), generatedScript);
});

test('Groq free fallback uses gpt-oss-20b and structured JSON', async () => {
  const response = await withFetch(async (url, options) => {
    assert.equal(String(url), 'https://api.groq.com/openai/v1/chat/completions');
    assert.equal(options.headers.Authorization, 'Bearer test-groq-key');
    const payload = JSON.parse(options.body);
    assert.equal(payload.model, 'openai/gpt-oss-20b');
    assert.equal(payload.max_tokens, 4096);
    assert.deepEqual(payload.response_format, { type: 'json_object' });
    return Response.json({
      model: 'openai/gpt-oss-20b',
      choices: [{ message: { content: JSON.stringify(generatedAnalysis) } }],
    });
  }, () => onRequestPost({
    request: makeRequest({ fallbackMode: 'free', contentMode: 'general', prompt: 'Write about resilience.', durationSeconds: 20 }),
    env: {
      GEMINI_API_KEY: '',
      GROQ_API_KEY: 'test-groq-key',
      OPENAI_API_KEY: 'must-not-be-used-in-free-mode',
      OPENROUTER_API_KEY: '',
      REQUESTY_API_KEY: '',
      AI: null,
    },
  }));

  assert.equal(response.status, 200);
  const result = await response.json();
  assert.equal(result.provider, 'groq');
  assert.equal(result.model, 'openai/gpt-oss-20b');
  assert.equal(result.analysis.script.replace(/\s+/g, ' ').trim(), generatedScript);
});

test('free mode never uses a configured OpenAI key as a paid fallback', async () => {
  let calls = 0;
  const response = await withFetch(async () => {
    calls++;
    throw new Error('Unexpected provider call.');
  }, () => onRequestPost({
    request: makeRequest({ fallbackMode: 'free', contentMode: 'general', prompt: 'Write about resilience.', durationSeconds: 20 }),
    env: { OPENAI_API_KEY: 'must-not-be-used', GEMINI_API_KEY: '', GROQ_API_KEY: '', OPENROUTER_API_KEY: '', REQUESTY_API_KEY: '', AI: null },
  }));

  assert.equal(calls, 0);
  assert.equal(response.status, 503);
  const result = await response.json();
  assert.match(result.error, /Aucun fournisseur IA gratuit compatible/);
});

test('free fallback does not call OpenRouter when its key is not configured', async () => {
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
