import assert from 'node:assert/strict';
import test from 'node:test';
import { onRequestPost as analyze } from '../functions/api/analyze.js';
import { onRequestPost as voice } from '../functions/api/voice.js';
import { countScriptWords, hasRepeatedNarrationSentences, minimumNarrationWords } from '../lib/script-duration.js';

const request = (path, body) => new Request(`https://forumforge.test${path}`, {
  method: 'POST',
  headers: { 'content-type': 'application/json', Origin: 'https://forumforge.test' },
  body: JSON.stringify(body),
});

async function withFetch(fetchImpl, operation) {
  const original = globalThis.fetch;
  globalThis.fetch = fetchImpl;
  try { return await operation(); } finally { globalThis.fetch = original; }
}

const uniqueScript = (wordCount) => Array.from({ length: wordCount }, (_, index) => `idea${index + 1}`).join(' ') + '.';

test('analysis uses one current default text model without first fetching the full model catalog', async () => {
  let callCount = 0;
  let lastPrompt = '';
  const response = await withFetch(async (url, options) => {
    callCount += 1;
    assert.match(String(url), /models\/gemini-3\.5-flash-lite:generateContent/);
    assert.ok(options.signal);
    const payload = JSON.parse(options.body);
    assert.equal(payload.generationConfig.responseMimeType, 'application/json');
    lastPrompt = payload.contents[0].parts[0].text;
    return Response.json({ candidates: [{ content: { parts: [{ text: JSON.stringify({ anime: 'Naruto', angle: 'A debate', ideas: [], tensions: [], script: uniqueScript(minimumNarrationWords(45)), suggestedTitle: 'Why Naruto Fans Still Debate This Ending' }) }] } }] });
  }, () => analyze({ request: request('/api/analyze', { anime: 'Naruto', durationSeconds: 45, sources: [{ title: 'Naruto debate', excerpt: 'A source excerpt' }] }), env: { GEMINI_API_KEY: 'test-key', GEMINI_MODEL: 'gemini-2.5-flash' } }));
  const body = await response.json();
  assert.equal(response.status, 200);
  assert.equal(body.model, 'gemini-3.5-flash-lite');
  assert.equal(body.analysis.anime, 'Naruto');
  assert.ok(countScriptWords(body.analysis.script) >= minimumNarrationWords(45));
  assert.equal(hasRepeatedNarrationSentences(body.analysis.script), false);
  assert.equal(body.analysis.suggestedTitle, 'Why Naruto Fans Still Debate This Ending');
  assert.match(lastPrompt, /45 seconds/);
  assert.match(lastPrompt, /about 105 spoken words/);
  assert.match(lastPrompt, /at least 82 spoken words/);
  assert.match(lastPrompt, /at least 35 seconds/);
  assert.equal(callCount, 1);
});

test('script analysis returns five alternative openings and keeps the generated ending intact', async () => {
  const openingVariants = [
    'You know the moment when a small setback starts to feel like a verdict.',
    'Picture putting in real effort and still watching one plan fall apart.',
    'A setback can reveal a gap in your plan without defining your ability.',
    'What if failure gave you information instead of a label?',
    'Before you call yourself a failure, look closely at what actually went wrong.',
  ];
  const ending = 'Today, choose one small lesson from a setback and use it to adjust your next step.';
  const script = `${openingVariants[0]} ${uniqueScript(minimumNarrationWords(45))} ${ending}`;
  let prompt = '';
  const response = await withFetch(async (_url, options) => {
    prompt = JSON.parse(options.body).contents[0].parts[0].text;
    return Response.json({ candidates: [{ content: { parts: [{ text: JSON.stringify({ anime: 'Naruto', angle: 'Learn from setbacks', ideas: [], tensions: [], openingVariants, script, suggestedTitle: 'Learn From Setbacks' }) }] } }] });
  }, () => analyze({ request: request('/api/analyze', { anime: 'Naruto', durationSeconds: 45, sources: [{ title: 'Naruto and resilience', excerpt: 'A grounded discussion.' }] }), env: { GEMINI_API_KEY: 'test-key' } }));
  const body = await response.json();
  assert.equal(response.status, 200);
  assert.deepEqual(body.analysis.openingVariants, openingVariants);
  assert.ok(body.analysis.script.startsWith(openingVariants[0]));
  assert.ok(body.analysis.script.endsWith(ending));
  assert.match(prompt, /exactly five distinct alternative openingVariants/);
  assert.match(prompt, /Keep the rest of the script, especially its ending and final action, separate/);
});

test('analysis repairs one malformed Gemini JSON response before parsing the script', async () => {
  let callCount = 0;
  const validResponse = JSON.stringify({ anime: 'Demon Slayer', angle: 'A debate', ideas: [], tensions: [], script: uniqueScript(minimumNarrationWords(45)), suggestedTitle: 'A Demon Slayer Debate' });
  const malformedResponse = validResponse.replace('"angle":"A debate",', '"angle":"A debate" ');
  const response = await withFetch(async (_url, options) => {
    callCount++;
    if (callCount === 1) return Response.json({ candidates: [{ content: { parts: [{ text: malformedResponse }] } }] });
    assert.match(JSON.parse(options.body).contents[0].parts[0].text, /Repair its JSON syntax only/);
    return Response.json({ candidates: [{ content: { parts: [{ text: validResponse }] } }] });
  }, () => analyze({ request: request('/api/analyze', { anime: 'Demon Slayer', durationSeconds: 45, sources: [{ title: 'Demon Slayer debate', excerpt: 'A source excerpt' }] }), env: { GEMINI_API_KEY: 'test-key' } }));
  const body = await response.json();
  assert.equal(response.status, 200);
  assert.equal(callCount, 2);
  assert.equal(body.analysis.anime, 'Demon Slayer');
  assert.ok(countScriptWords(body.analysis.script) >= minimumNarrationWords(45));
});

test('analysis reports a clear error when Gemini JSON repair also fails', async () => {
  let callCount = 0;
  const malformedResponse = '{"anime":"Demon Slayer","ideas":[{"label":"one"} {"label":"two"}]}';
  const response = await withFetch(async () => {
    callCount++;
    return Response.json({ candidates: [{ content: { parts: [{ text: callCount === 1 ? malformedResponse : '{' }] } }] });
  }, () => analyze({ request: request('/api/analyze', { anime: 'Demon Slayer', sources: [{ title: 'Demon Slayer debate', excerpt: 'A source excerpt' }] }), env: { GEMINI_API_KEY: 'test-key' } }));
  const body = await response.json();
  assert.equal(response.status, 502);
  assert.equal(callCount, 2);
  assert.match(body.error, /format de réponse invalide/i);
  assert.equal(body.analysis.script, '');
});

test('analysis honors the documented Gemini 3.6 model and requests enough output for a four-minute script', async () => {
  let generationConfig;
  const response = await withFetch(async (url, options) => {
    assert.match(String(url), /models\/gemini-3\.6-flash:generateContent/);
    generationConfig = JSON.parse(options.body).generationConfig;
    return Response.json({ candidates: [{ content: { parts: [{ text: JSON.stringify({ anime: 'One Piece', angle: 'A debate', ideas: [], tensions: [], script: uniqueScript(minimumNarrationWords(240)), suggestedTitle: 'A One Piece Debate' }) }] } }] });
  }, () => analyze({ request: request('/api/analyze', { anime: 'One Piece', durationSeconds: 240, sources: [{ title: 'One Piece anime discussion', excerpt: 'A source excerpt' }] }), env: { GEMINI_API_KEY: 'test-key', GEMINI_MODEL: 'gemini-3.6-flash' } }));
  const body = await response.json();
  assert.equal(response.status, 200);
  assert.equal(body.model, 'gemini-3.6-flash');
  assert.ok(countScriptWords(body.analysis.script) >= 537);
  assert.equal(generationConfig.maxOutputTokens, 8192);
});

test('analysis honors the new 20-second and five-minute target durations', async () => {
  for (const [durationSeconds, expectedWords] of [[20, 47], [300, 700]]) {
    let lastPrompt = '';
    const response = await withFetch(async (_url, options) => {
      lastPrompt = JSON.parse(options.body).contents[0].parts[0].text;
      return Response.json({ candidates: [{ content: { parts: [{ text: JSON.stringify({ anime: 'Naruto', angle: 'A debate', ideas: [], tensions: [], script: uniqueScript(minimumNarrationWords(durationSeconds)), suggestedTitle: 'A Naruto Debate' }) }] } }] });
    }, () => analyze({ request: request('/api/analyze', { anime: 'Naruto', durationSeconds, sources: [{ title: 'Naruto debate', excerpt: 'A source excerpt' }] }), env: { GEMINI_API_KEY: 'test-key' } }));
    assert.equal(response.status, 200);
    assert.match(lastPrompt, new RegExp(`${durationSeconds} seconds`));
    assert.match(lastPrompt, new RegExp(`about ${expectedWords} spoken words`));
    const body = await response.json();
    assert.ok(countScriptWords(body.analysis.script) >= minimumNarrationWords(durationSeconds));
  }
});

test('analysis keeps revising a four-minute script until it reaches the required word count', async () => {
  let callCount = 0;
  const revisionPrompts = [];
  const response = await withFetch(async (_url, options) => {
    callCount++;
    if (callCount > 1) revisionPrompts.push(JSON.parse(options.body).contents[0].parts[0].text);
    const wordCount = [60, 250, 480, 560][callCount - 1];
    const payload = callCount === 1
      ? { anime: 'Naruto', angle: 'A debate', ideas: [], tensions: [], script: uniqueScript(wordCount), suggestedTitle: 'A Naruto Debate' }
      : { script: uniqueScript(wordCount) };
    return Response.json({ candidates: [{ content: { parts: [{ text: JSON.stringify(payload) }] } }] });
  }, () => analyze({ request: request('/api/analyze', { anime: 'Naruto', durationSeconds: 240, sources: [{ title: 'Naruto debate', excerpt: 'A source excerpt' }] }), env: { GEMINI_API_KEY: 'test-key' } }));
  const body = await response.json();
  assert.equal(response.status, 200);
  assert.equal(callCount, 4);
  assert.ok(revisionPrompts[0].includes('at least 537 distinct spoken words'));
  assert.match(revisionPrompts[1], /revision 2 of 3/);
  assert.match(revisionPrompts[1], /Aim for 580 words/);
  assert.ok(countScriptWords(body.analysis.script) >= 537);
});

test('analysis switches to the alternate Gemini text model after a temporary 503', async () => {
  const modelCalls = [];
  const response = await withFetch(async (url) => {
    const match = String(url).match(/models\/([^:]+):generateContent/);
    const model = match?.[1] || '';
    modelCalls.push(model);
    if (model === 'gemini-3.5-flash-lite') {
      return Response.json({ error: { message: 'This model is currently experiencing high demand.' } }, { status: 503 });
    }
    return Response.json({ candidates: [{ content: { parts: [{ text: JSON.stringify({ anime: 'Naruto', angle: 'A debate', ideas: [], tensions: [], script: uniqueScript(minimumNarrationWords(45)), suggestedTitle: 'A Naruto Debate' }) }] } }] });
  }, () => analyze({ request: request('/api/analyze', { anime: 'Naruto', durationSeconds: 45, sources: [{ title: 'Naruto debate', excerpt: 'A source excerpt' }] }), env: { GEMINI_API_KEY: 'test-key' } }));
  const body = await response.json();
  assert.equal(response.status, 200);
  assert.deepEqual(modelCalls, ['gemini-3.5-flash-lite', 'gemini-3.5-flash-lite', 'gemini-3.8-flash']);
  assert.equal(body.model, 'gemini-3.8-flash');
  assert.equal(body.modelFallback, true);
  assert.ok(countScriptWords(body.analysis.script) >= minimumNarrationWords(45));
});

test('analysis switches to the next Gemini model immediately when the primary model times out', async () => {
  const modelCalls = [];
  const response = await withFetch(async (url) => {
    const model = String(url).match(/models\/([^:]+):generateContent/)?.[1] || '';
    modelCalls.push(model);
    if (model === 'gemini-3.5-flash-lite') {
      const error = new Error('request timed out');
      error.name = 'TimeoutError';
      throw error;
    }
    return Response.json({ candidates: [{ content: { parts: [{ text: JSON.stringify({ anime: 'One Piece', angle: 'A debate', ideas: [], tensions: [], script: uniqueScript(minimumNarrationWords(45)), suggestedTitle: 'A One Piece Debate' }) }] } }] });
  }, () => analyze({ request: request('/api/analyze', { anime: 'One Piece', durationSeconds: 45, sources: [{ title: 'One Piece debate', excerpt: 'A source excerpt' }] }), env: { GEMINI_API_KEY: 'test-key' } }));
  const body = await response.json();
  assert.equal(response.status, 200);
  assert.deepEqual(modelCalls, ['gemini-3.5-flash-lite', 'gemini-3.8-flash']);
  assert.equal(body.model, 'gemini-3.8-flash');
  assert.equal(body.modelFallback, true);
  assert.ok(countScriptWords(body.analysis.script) >= minimumNarrationWords(45));
});

test('analysis retries one temporary Gemini 503 before changing models', async () => {
  const modelCalls = [];
  const response = await withFetch(async (url) => {
    const model = String(url).match(/models\/([^:]+):generateContent/)?.[1] || '';
    modelCalls.push(model);
    if (modelCalls.length === 1) return Response.json({ error: { message: 'Temporary capacity issue.' } }, { status: 503 });
    return Response.json({ candidates: [{ content: { parts: [{ text: JSON.stringify({ anime: 'Naruto', angle: 'A debate', ideas: [], tensions: [], script: uniqueScript(minimumNarrationWords(45)), suggestedTitle: 'A Naruto Debate' }) }] } }] });
  }, () => analyze({ request: request('/api/analyze', { anime: 'Naruto', durationSeconds: 45, sources: [{ title: 'Naruto debate', excerpt: 'A source excerpt' }] }), env: { GEMINI_API_KEY: 'test-key' } }));
  const body = await response.json();
  assert.equal(response.status, 200);
  assert.deepEqual(modelCalls, ['gemini-3.5-flash-lite', 'gemini-3.5-flash-lite']);
  assert.equal(body.model, 'gemini-3.5-flash-lite');
  assert.equal(body.modelFallback, false);
});

test('analysis uses the third Gemini model when both preferred models return 503', async () => {
  const modelCalls = [];
  const response = await withFetch(async (url) => {
    const model = String(url).match(/models\/([^:]+):generateContent/)?.[1] || '';
    modelCalls.push(model);
    if (model !== 'gemini-3.6-flash') return Response.json({ error: { message: 'This model is currently experiencing high demand.' } }, { status: 503 });
    return Response.json({ candidates: [{ content: { parts: [{ text: JSON.stringify({ anime: 'One Piece', angle: 'A debate', ideas: [], tensions: [], script: uniqueScript(minimumNarrationWords(60)), suggestedTitle: 'A One Piece Debate' }) }] } }] });
  }, () => analyze({ request: request('/api/analyze', { anime: 'One Piece', sources: [{ title: 'One Piece debate', excerpt: 'Source excerpt' }] }), env: { GEMINI_API_KEY: 'test-key' } }));
  const body = await response.json();
  assert.equal(response.status, 200);
  assert.deepEqual(modelCalls, ['gemini-3.5-flash-lite', 'gemini-3.5-flash-lite', 'gemini-3.8-flash', 'gemini-3.8-flash', 'gemini-3.6-flash']);
  assert.equal(body.model, 'gemini-3.6-flash');
  assert.equal(body.modelFallback, true);
  assert.ok(countScriptWords(body.analysis.script) >= minimumNarrationWords(60));
});

test('analysis returns a temporary-unavailable response without a fallback script if all Gemini models return 503', async () => {
  const modelCalls = [];
  const response = await withFetch(async (url) => {
    modelCalls.push(String(url).match(/models\/([^:]+):generateContent/)?.[1] || '');
    return Response.json({ error: { message: 'This model is currently experiencing high demand.' } }, { status: 503 });
  }, () => analyze({ request: request('/api/analyze', { anime: 'One Piece', sources: [{ title: 'One Piece debate', excerpt: 'Source excerpt' }] }), env: { GEMINI_API_KEY: 'test-key' } }));
  const body = await response.json();
  assert.equal(response.status, 503);
  assert.deepEqual(modelCalls, ['gemini-3.5-flash-lite', 'gemini-3.5-flash-lite', 'gemini-3.8-flash', 'gemini-3.8-flash', 'gemini-3.6-flash', 'gemini-3.6-flash']);
  assert.equal(body.analysis.script, '');
  assert.match(body.error, /temporairement saturés ou indisponibles/i);
  assert.match(body.detail, /high demand/i);
});

test('analysis uses Cloudflare Workers AI when every Gemini model returns 503', async () => {
  const geminiCalls = [];
  const cloudflareCalls = [];
  const response = await withFetch(async (url) => {
    geminiCalls.push(String(url).match(/models\/([^:]+):generateContent/)?.[1] || '');
    return Response.json({ error: { message: 'This model is currently experiencing high demand.' } }, { status: 503 });
  }, () => analyze({
    request: request('/api/analyze', { anime: 'One Piece', durationSeconds: 45, sources: [{ title: 'One Piece debate', excerpt: 'A source excerpt' }] }),
    env: {
      GEMINI_API_KEY: 'test-key',
      AI: { async run(model, input) {
        cloudflareCalls.push({ model, input });
        return { response: JSON.stringify({ anime: 'One Piece', angle: 'A source-grounded debate', ideas: [], tensions: [], script: uniqueScript(minimumNarrationWords(45)), suggestedTitle: 'A One Piece Debate' }) };
      } },
    },
  }));
  const body = await response.json();
  assert.equal(response.status, 200);
  assert.deepEqual(geminiCalls, ['gemini-3.5-flash-lite', 'gemini-3.5-flash-lite', 'gemini-3.8-flash', 'gemini-3.8-flash', 'gemini-3.6-flash', 'gemini-3.6-flash']);
  assert.equal(cloudflareCalls.length, 1);
  assert.equal(cloudflareCalls[0].model, '@cf/meta/llama-3.3-70b-instruct-fp8-fast');
  assert.match(cloudflareCalls[0].input.messages[1].content, /One Piece/);
  assert.equal(body.mode, 'cloudflare-ai');
  assert.equal(body.model, '@cf/meta/llama-3.3-70b-instruct-fp8-fast');
  assert.equal(body.providerFallback, 'cloudflare-workers-ai');
  assert.equal(body.modelFallback, true);
  assert.ok(countScriptWords(body.analysis.script) >= minimumNarrationWords(45));
});

test('analysis falls back to Groq after Gemini model failures and returns the actual provider', async () => {
  const calls = [];
  const response = await withFetch(async (url, options) => {
    const target = String(url);
    calls.push(target);
    if (target.includes('generativelanguage.googleapis.com')) {
      return Response.json({ error: { message: 'Gemini temporarily overloaded.' } }, { status: 503 });
    }
    assert.match(target, /api\.groq\.com\/openai\/v1\/chat\/completions/);
    const payload = JSON.parse(options.body);
    assert.equal(payload.model, 'openai/gpt-oss-20b');
    assert.equal(payload.response_format.type, 'json_object');
    return Response.json({ model: 'openai/gpt-oss-20b', choices: [{ message: { content: JSON.stringify({ anime: 'One Piece', angle: 'A source-grounded debate', ideas: [], tensions: [], script: uniqueScript(minimumNarrationWords(45)), suggestedTitle: 'A One Piece Debate' }) } }] });
  }, () => analyze({ request: request('/api/analyze', { anime: 'One Piece', durationSeconds: 45, sources: [{ title: 'One Piece debate', excerpt: 'A source excerpt' }] }), env: { GEMINI_API_KEY: 'test-key', GROQ_API_KEY: 'groq-test-secret', OPENAI_API_KEY: 'openai-test-secret' } }));
  const body = await response.json();
  assert.equal(response.status, 200);
  assert.equal(body.mode, 'fallback-ai');
  assert.equal(body.provider, 'groq');
  assert.equal(body.model, 'openai/gpt-oss-20b');
  assert.equal(body.providerFallback, 'groq');
  assert.equal(calls.filter((url) => url.includes('api.groq.com')).length, 1);
  assert.equal(calls.some((url) => url.includes('api.openai.com')), false);
  assert.ok(countScriptWords(body.analysis.script) >= minimumNarrationWords(45));
});

test('analysis switches to Groq when Gemini returns an empty HTTP 200 response', async () => {
  const geminiModels = [];
  const response = await withFetch(async (url, options) => {
    const target = String(url);
    if (target.includes('generativelanguage.googleapis.com')) {
      geminiModels.push(target.match(/models\/([^:]+)/)?.[1]);
      return Response.json({ candidates: [{ content: { parts: [{ text: '  ' }] } }] });
    }
    assert.match(target, /api\.groq\.com\/openai\/v1\/chat\/completions/);
    const parsed = JSON.stringify({ anime: 'One Piece', angle: 'A source-grounded debate', ideas: [], tensions: [], script: uniqueScript(minimumNarrationWords(45)), suggestedTitle: 'A One Piece Debate' });
    return Response.json({ model: 'openai/gpt-oss-20b', choices: [{ message: { content: parsed } }] });
  }, () => analyze({ request: request('/api/analyze', { anime: 'One Piece', durationSeconds: 45, sources: [{ title: 'One Piece debate', excerpt: 'A source excerpt' }] }), env: { GEMINI_API_KEY: 'test-key', GROQ_API_KEY: 'groq-test-secret' } }));
  const body = await response.json();
  assert.equal(response.status, 200);
  assert.equal(body.provider, 'groq');
  assert.equal(geminiModels.length, 3);
  assert.equal(new Set(geminiModels).size, 3);
});

test('analysis switches to Groq after Gemini and its JSON repair both return malformed JSON', async () => {
  let geminiCalls = 0;
  const response = await withFetch(async (url) => {
    const target = String(url);
    if (target.includes('generativelanguage.googleapis.com')) {
      geminiCalls++;
      return Response.json({ candidates: [{ content: { parts: [{ text: '{ malformed' }] } }] });
    }
    assert.match(target, /api\.groq\.com\/openai\/v1\/chat\/completions/);
    const parsed = JSON.stringify({ anime: 'Demon Slayer', angle: 'A debate', ideas: [], tensions: [], script: uniqueScript(minimumNarrationWords(45)), suggestedTitle: 'A Demon Slayer Debate' });
    return Response.json({ model: 'openai/gpt-oss-20b', choices: [{ message: { content: parsed } }] });
  }, () => analyze({ request: request('/api/analyze', { anime: 'Demon Slayer', durationSeconds: 45, sources: [{ title: 'Demon Slayer debate', excerpt: 'A source excerpt' }] }), env: { GEMINI_API_KEY: 'test-key', GROQ_API_KEY: 'groq-test-secret' } }));
  const body = await response.json();
  assert.equal(response.status, 200);
  assert.equal(geminiCalls, 2);
  assert.equal(body.provider, 'groq');
  assert.ok(countScriptWords(body.analysis.script) >= minimumNarrationWords(45));
});

test('analysis does not retry an unavailable Gemini provider during Groq script revisions', async () => {
  let geminiCalls = 0;
  let groqCalls = 0;
  const response = await withFetch(async (url) => {
    const target = String(url);
    if (target.includes('generativelanguage.googleapis.com')) {
      geminiCalls++;
      return Response.json({ error: { message: 'Gemini temporarily overloaded.' } }, { status: 503 });
    }
    groqCalls++;
    const script = groqCalls === 1 ? 'A short opening.' : uniqueScript(minimumNarrationWords(45));
    const content = JSON.stringify(groqCalls === 1
      ? { anime: 'Naruto', angle: 'A debate', ideas: [], tensions: [], script, suggestedTitle: 'A Naruto Debate' }
      : { script });
    return Response.json({ choices: [{ message: { content } }] });
  }, () => analyze({ request: request('/api/analyze', { anime: 'Naruto', durationSeconds: 45, sources: [{ title: 'Naruto debate', excerpt: 'A source excerpt' }] }), env: { GEMINI_API_KEY: 'test-key', GROQ_API_KEY: 'groq-test-secret' } }));
  const body = await response.json();
  assert.equal(response.status, 200);
  assert.equal(geminiCalls, 6);
  assert.equal(groqCalls, 2);
  assert.equal(body.provider, 'groq');
  assert.ok(countScriptWords(body.analysis.script) >= minimumNarrationWords(45));
});

test('analysis proceeds from failed Groq to free Cloudflare AI and never calls OpenAI', async () => {
  const providerCalls = [];
  const cloudflareCalls = [];
  const response = await withFetch(async (url, options) => {
    const target = String(url);
    providerCalls.push(target);
    assert.equal(target, 'https://api.groq.com/openai/v1/chat/completions');
    assert.equal(JSON.parse(options.body).model, 'openai/gpt-oss-20b');
    return Response.json({ error: { message: 'Groq temporarily unavailable.' } }, { status: 503 });
  }, () => analyze({
    request: request('/api/analyze', { anime: 'One Piece', durationSeconds: 45, sources: [{ title: 'One Piece debate', excerpt: 'A source excerpt' }] }),
    env: {
      GEMINI_API_KEY: '',
      GROQ_API_KEY: 'groq-test-secret',
      OPENAI_API_KEY: 'openai-test-secret',
      AI: { async run(model, input) {
        cloudflareCalls.push({ model, input });
        return { response: JSON.stringify({ anime: 'One Piece', angle: 'A source-grounded debate', ideas: [], tensions: [], script: uniqueScript(minimumNarrationWords(45)), suggestedTitle: 'A One Piece Debate' }) };
      } },
    },
  }));
  const body = await response.json();
  assert.equal(response.status, 200);
  assert.deepEqual(providerCalls, ['https://api.groq.com/openai/v1/chat/completions']);
  assert.equal(cloudflareCalls.length, 1);
  assert.equal(cloudflareCalls[0].model, '@cf/meta/llama-3.3-70b-instruct-fp8-fast');
  assert.equal(body.provider, 'cloudflare-workers-ai');
  assert.equal(body.model, '@cf/meta/llama-3.3-70b-instruct-fp8-fast');
  assert.equal(body.providerFallback, 'cloudflare-workers-ai');
  assert.ok(countScriptWords(body.analysis.script) >= minimumNarrationWords(45));
});

test('provider failures never expose Groq or OpenAI API keys in the error response', async () => {
  const response = await withFetch(async (url) => {
    const target = String(url);
    if (target.includes('generativelanguage.googleapis.com')) {
      return Response.json({ error: { message: 'Gemini temporarily overloaded.' } }, { status: 503 });
    }
    if (target.includes('api.groq.com')) {
      return Response.json({ error: { message: 'Rejected groq-test-secret.' } }, { status: 401 });
    }
    return Response.json({ error: { message: 'Rejected openai-test-secret.' } }, { status: 401 });
  }, () => analyze({
    request: request('/api/analyze', { anime: 'One Piece', durationSeconds: 45, sources: [{ title: 'One Piece debate', excerpt: 'A source excerpt' }] }),
    env: {
      GEMINI_API_KEY: 'test-key',
      GROQ_API_KEY: 'groq-test-secret',
      OPENAI_API_KEY: 'openai-test-secret',
      AI: { async run() { throw new Error('Workers AI overloaded.'); } },
    },
  }));
  const body = await response.json();
  assert.equal(response.status, 503);
  assert.equal(body.analysis.script, '');
  assert.match(body.detail, /\[clé masquée\]/);
  assert.doesNotMatch(JSON.stringify(body), /groq-test-secret|openai-test-secret/);
});

test('analysis returns a clear temporary error if Gemini and Cloudflare Workers AI are both unavailable', async () => {
  const response = await withFetch(async () => Response.json({ error: { message: 'Gemini is busy.' } }, { status: 503 }), () => analyze({
    request: request('/api/analyze', { anime: 'One Piece', sources: [{ title: 'One Piece debate', excerpt: 'A source excerpt' }] }),
    env: { GEMINI_API_KEY: 'test-key', AI: { async run() { throw new Error('Workers AI overloaded.'); } } },
  }));
  const body = await response.json();
  assert.equal(response.status, 503);
  assert.equal(body.analysis.script, '');
  assert.match(body.error, /Gemini et le secours Cloudflare AI sont indisponibles/i);
  assert.match(body.detail, /Workers AI overloaded/);
});

test('analysis asks Gemini to develop a short draft with genuinely distinct content', async () => {
  let callCount = 0;
  let revisionPrompt = '';
  const response = await withFetch(async (_url, options) => {
    callCount++;
    const prompt = JSON.parse(options.body).contents[0].parts[0].text;
    if (callCount === 1) return Response.json({ candidates: [{ content: { parts: [{ text: JSON.stringify({ anime: 'Naruto', angle: 'A debate', ideas: [], tensions: [], script: 'A short opening.', suggestedTitle: 'A Naruto Debate' }) }] } }] });
    revisionPrompt = prompt;
    return Response.json({ candidates: [{ content: { parts: [{ text: JSON.stringify({ script: uniqueScript(minimumNarrationWords(45)) }) }] } }] });
  }, () => analyze({ request: request('/api/analyze', { anime: 'Naruto', durationSeconds: 45, sources: [{ title: 'Naruto debate', excerpt: 'A source excerpt' }] }), env: { GEMINI_API_KEY: 'test-key' } }));
  const body = await response.json();
  assert.equal(response.status, 200);
  assert.equal(callCount, 2);
  assert.match(revisionPrompt, /genuinely new material/i);
  assert.match(revisionPrompt, /at least 82 distinct spoken words/i);
  assert.match(revisionPrompt, /A short opening/);
  assert.ok(countScriptWords(body.analysis.script) >= minimumNarrationWords(45));
  assert.equal(hasRepeatedNarrationSentences(body.analysis.script), false);
});

test('analysis rejects an inadequate revision rather than padding it by repeating sentences', async () => {
  let callCount = 0;
  const response = await withFetch(async () => {
    callCount++;
    const script = callCount === 1 ? 'A short opening.' : 'The same point matters for every fan. The same point matters for every fan.';
    return Response.json({ candidates: [{ content: { parts: [{ text: JSON.stringify({ anime: 'Naruto', angle: 'A debate', ideas: [], tensions: [], script, suggestedTitle: 'A Naruto Debate' }) }] } }] });
  }, () => analyze({ request: request('/api/analyze', { anime: 'Naruto', durationSeconds: 45, sources: [{ title: 'Naruto debate', excerpt: 'A source excerpt' }] }), env: { GEMINI_API_KEY: 'test-key' } }));
  const body = await response.json();
  assert.equal(response.status, 422);
  assert.equal(callCount, 4);
  assert.match(body.detail, /répétitions/);
  assert.match(body.error, /après plusieurs révisions/i);
  assert.equal(body.analysis.script, '');
});

test('personal-growth analysis accepts no article and keeps scene references illustrative rather than factual', async () => {
  let callCount = 0;
  const prompts = [];
  const response = await withFetch(async (_url, options) => {
    callCount++;
    const prompt = JSON.parse(options.body).contents[0].parts[0].text;
    prompts.push(prompt);
    const payload = callCount === 1
      ? { anime: 'Naruto', angle: 'Grow through setbacks', ideas: [], tensions: [], script: 'A short opening.', suggestedTitle: 'Naruto and the Practice of Resilience' }
      : { script: uniqueScript(minimumNarrationWords(45)) };
    return Response.json({ candidates: [{ content: { parts: [{ text: JSON.stringify(payload) }] } }] });
  }, () => analyze({ request: request('/api/analyze', { anime: 'Naruto', durationSeconds: 45, sources: [], editorialTheme: 'resilience' }), env: { GEMINI_API_KEY: 'test-key' } }));
  const body = await response.json();
  assert.equal(response.status, 200);
  assert.equal(body.analysis.anime, 'Naruto');
  assert.ok(countScriptWords(body.analysis.script) >= minimumNarrationWords(45));
  assert.equal(callCount, 2);
  assert.match(prompts[0], /EDITORIAL TOPIC: This Pain Has a Purpose/);
  assert.match(prompts[0], /Do not invent or require exact episode, chapter, quote, timecode, or scene references/);
  assert.match(prompts[0], /Anime clips in the finished video are illustrative mood and theme only/);
  assert.doesNotMatch(prompts[0], /SOURCE EXCERPTS:/);
  assert.match(prompts[1], /EDITORIAL TOPIC AND GUARDRAILS/);
  assert.match(prompts[1], /Do not invent or require exact episode, chapter, quote, timecode, or scene references/);
});

test('general personal-growth mode needs no anime and keeps teaching independent from varied anime illustrations', async () => {
  let callCount = 0;
  const prompts = [];
  const response = await withFetch(async (_url, options) => {
    callCount++;
    prompts.push(JSON.parse(options.body).contents[0].parts[0].text);
    const payload = callCount === 1
      ? { anime: 'Naruto', angle: 'A practical lesson about courage', ideas: [], tensions: [], script: 'A short opening.', suggestedTitle: 'How to Act While Fear Is Still There' }
      : { script: uniqueScript(minimumNarrationWords(45)) };
    return Response.json({ candidates: [{ content: { parts: [{ text: JSON.stringify(payload) }] } }] });
  }, () => analyze({ request: request('/api/analyze', { anime: '', contentMode: 'general', durationSeconds: 45, sources: [], editorialTheme: 'courage' }), env: { GEMINI_API_KEY: 'test-key' } }));
  const body = await response.json();
  assert.equal(response.status, 200);
  assert.equal(body.analysis.anime, 'Anime mixte');
  assert.equal(callCount, 2);
  assert.match(prompts[0], /not an analysis of one anime/i);
  assert.match(prompts[0], /quality of its teaching at the center/i);
  assert.match(prompts[0], /multiple unrelated series/i);
  assert.match(prompts[0], /educational value must stand on its own/i);
  assert.match(prompts[0], /EDITORIAL TOPIC: Transform Your Fears into Power/);
  assert.match(prompts[1], /Keep the teaching central and self-contained/);
  assert.match(prompts[1], /multiple unrelated series/);
});

test('thematic generation rejects an unknown theme, a missing anime, and mixed article sources', async () => {
  const cases = [
    [{ anime: 'Naruto', sources: [], editorialTheme: 'not-a-theme' }, /n’est pas reconnu/i],
    [{ anime: '', sources: [], editorialTheme: 'courage' }, /Choisissez un anime/i],
    [{ anime: 'Naruto', sources: [{ title: 'A Naruto article', excerpt: 'Text' }], editorialTheme: 'courage' }, /soit un article, soit/i],
    [{ anime: 'Naruto', sources: [] }, /écrivez un prompt ou sélectionnez une source/i],
  ];
  for (const [payload, errorPattern] of cases) {
    const response = await analyze({ request: request('/api/analyze', payload), env: { GEMINI_API_KEY: 'test-key' } });
    assert.equal(response.status, 400);
    assert.match((await response.json()).error, errorPattern);
  }
});

test('thematic generation does not use an unrelated demo script without a configured AI provider', async () => {
  const response = await analyze({ request: request('/api/analyze', { anime: 'One Piece', sources: [], editorialTheme: 'purpose' }), env: {} });
  const body = await response.json();
  assert.equal(response.status, 503);
  assert.match(body.error, /nécessite un fournisseur IA configuré/i);
  assert.equal(body.analysis, undefined);
});

test('demo mode reports when it lacks enough distinct narration for a long duration', async () => {
  const response = await analyze({ request: request('/api/analyze', { anime: 'Naruto', durationSeconds: 300, sources: [{ title: 'Naruto debate', excerpt: 'A source excerpt' }] }), env: {} });
  const body = await response.json();
  assert.equal(response.status, 422);
  assert.match(body.error, /ne sera pas répété/i);
});

test('analysis returns a bounded timeout message and does not invent a fallback script', async () => {
  const modelCalls = [];
  const response = await withFetch(async (url) => {
    modelCalls.push(String(url).match(/models\/([^:]+):generateContent/)?.[1] || '');
    const error = new Error('deadline');
    error.name = 'TimeoutError';
    throw error;
  }, () => analyze({ request: request('/api/analyze', { anime: 'One Piece', sources: [{ title: 'One Piece story', excerpt: 'Source excerpt' }] }), env: { GEMINI_API_KEY: 'test-key' } }));
  const body = await response.json();
  assert.equal(response.status, 504);
  assert.equal(body.analysis.anime, 'One Piece');
  assert.equal(body.analysis.script, '');
  assert.deepEqual(modelCalls, ['gemini-3.5-flash-lite', 'gemini-3.8-flash', 'gemini-3.6-flash']);
  assert.match(body.error, /trop de temps/i);
  assert.match(body.detail, /25 secondes/);
});

test('voice uses Gemini Interactions and returns its WAV audio', async () => {
  const audioBytes = Uint8Array.from([82, 73, 70, 70, 0, 0, 0, 0]);
  const encoded = Buffer.from(audioBytes).toString('base64');
  const response = await withFetch(async (url, options) => {
    assert.match(String(url), /\/v1beta\/interactions\?key=test-key$/);
    assert.ok(options.signal);
    const payload = JSON.parse(options.body);
    assert.equal(payload.model, 'gemini-3.8-flash-tts');
    assert.equal(payload.response_format.type, 'audio');
    assert.equal(payload.generation_config.speech_config[0].voice, 'Puck');
    assert.equal(payload.input[0].content[0].text, 'Hello listeners.');
    return Response.json({ steps: [{ type: 'model_output', content: [{ type: 'audio', mime_type: 'audio/wav', data: encoded }] }] });
  }, () => voice({ request: request('/api/voice', { text: 'Hello listeners.' }), env: { GEMINI_API_KEY: 'test-key' } }));
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('content-type'), 'audio/wav');
  assert.equal(response.headers.get('x-voice-provider'), 'gemini');
  assert.deepEqual(new Uint8Array(await response.arrayBuffer()), audioBytes);
});

test('voice exposes provider status/detail but never echoes the API key', async () => {
  const response = await withFetch(async (url) => String(url).includes('translate.google.com')
    ? new Response('free fallback unavailable', { status: 503 })
    : Response.json({ error: { message: 'Quota exceeded for this model.' } }, { status: 403 }), () => voice({ request: request('/api/voice', { text: 'Short narration.' }), env: { GEMINI_API_KEY: 'super-secret-test-key' } }));
  const body = await response.json();
  assert.equal(response.status, 502);
  assert.match(body.detail, /Gemini TTS 403/);
  assert.match(body.detail, /Quota exceeded/);
  assert.doesNotMatch(JSON.stringify(body), /super-secret-test-key/);
});

test('voice uses the free Google fallback after Gemini reaches its quota', async () => {
  const audioBytes = Uint8Array.from([73, 68, 51, 4, 0, 0]);
  const response = await withFetch(async (url) => String(url).includes('translate.google.com')
    ? new Response(audioBytes, { status: 200, headers: { 'content-type': 'audio/mpeg' } })
    : Response.json({ error: { message: 'Rate limit exceeded (10 requests per day on Free Tier).' } }, { status: 429 }), () => voice({ request: request('/api/voice', { text: 'Short narration.' }), env: { GEMINI_API_KEY: 'test-key' } }));
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('x-voice-provider'), 'google-translate-free');
  assert.deepEqual(new Uint8Array(await response.arrayBuffer()), audioBytes);
});

test('voice falls back to Cloudflare Aura-2 after Gemini fails and labels the audio provider', async () => {
  let fallbackCalls = 0;
  const audioBytes = Uint8Array.from([73, 68, 51, 4, 0, 0]);
  const response = await withFetch(async () => Response.json({ error: { message: 'Rate limit exceeded.' } }, { status: 429 }), () => voice({
    request: request('/api/voice', { text: 'Short narration.' }),
    env: {
      GEMINI_API_KEY: 'test-key',
      AI: { async run(model, input) {
        fallbackCalls++;
        assert.equal(model, '@cf/deepgram/aura-2-en');
        assert.equal(input.text, 'Short narration.');
        assert.equal(input.speaker, 'orion');
        return new ReadableStream({ start(controller) { controller.enqueue(audioBytes); controller.close(); } });
      } },
    },
  }));
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('content-type'), 'audio/mpeg');
  assert.equal(response.headers.get('x-voice-provider'), 'cloudflare-aura-2');
  assert.equal(fallbackCalls, 1);
  assert.deepEqual(new Uint8Array(await response.arrayBuffer()), audioBytes);
});

test('voice uses Cloudflare Aura-2 when Gemini is not configured', async () => {
  let callCount = 0;
  const response = await voice({
    request: request('/api/voice', { text: 'Short narration.' }),
    env: { AI: { async run() { callCount++; return new ReadableStream({ start(controller) { controller.enqueue(new Uint8Array([1, 2, 3])); controller.close(); } }); } } },
  });
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('x-voice-provider'), 'cloudflare-aura-2');
  assert.equal(callCount, 1);
});

test('voice strips legacy headings even when a client submits them, but keeps a spoken transition', async () => {
  await withFetch(async (url, options) => {
    const payload = JSON.parse(options.body);
    assert.equal(payload.input[0].content[0].text, 'This story speaks to anime fans.\n\nIn conclusion, what would you choose?');
    return Response.json({ steps: [{ type: 'model_output', content: [{ type: 'audio', mime_type: 'audio/wav', data: Buffer.from('RIFFtest').toString('base64') }] }] });
  }, () => voice({ request: request('/api/voice', { text: '**HOOK**\nThis story speaks to anime fans.\n\n## CONCLUSION\nIn conclusion, what would you choose?' }), env: { GEMINI_API_KEY: 'test-key' } }));
});


test('free fallback mode skips OpenAI and proceeds to Cloudflare Workers AI', async () => {
  const providerCalls = [];
  let workersAiCalls = 0;
  const response = await withFetch(async (url) => {
    const target = String(url);
    providerCalls.push(target);
    if (target.includes('generativelanguage.googleapis.com')) {
      return Response.json({ error: { message: 'Gemini temporarily overloaded.' } }, { status: 503 });
    }
    if (target.includes('api.groq.com')) {
      return Response.json({ error: { message: 'Groq temporarily unavailable.' } }, { status: 503 });
    }
    assert.fail(`Unexpected provider request: ${target}`);
  }, () => analyze({
    request: request('/api/analyze', {
      anime: 'One Piece',
      durationSeconds: 45,
      sources: [{ title: 'One Piece debate', excerpt: 'A source excerpt' }],
      fallbackMode: 'free',
    }),
    env: {
      GEMINI_API_KEY: 'test-key',
      GROQ_API_KEY: 'groq-test-secret',
      OPENAI_API_KEY: 'openai-test-secret',
      AI: { async run() {
        workersAiCalls++;
        return { response: JSON.stringify({ anime: 'One Piece', angle: 'A source-grounded debate', ideas: [], tensions: [], script: uniqueScript(minimumNarrationWords(45)), suggestedTitle: 'A One Piece Debate' }) };
      } },
    },
  }));
  const body = await response.json();
  assert.equal(response.status, 200);
  assert.equal(body.provider, 'cloudflare-workers-ai');
  assert.equal(workersAiCalls, 1);
  assert.equal(providerCalls.some((url) => url.includes('api.openai.com')), false);
});

test('free fallback mode refuses to use OpenAI when no free provider is configured', async () => {
  const response = await analyze({
    request: request('/api/analyze', {
      anime: 'One Piece',
      durationSeconds: 45,
      sources: [{ title: 'One Piece debate', excerpt: 'A source excerpt' }],
      fallbackMode: 'free',
    }),
    env: { OPENAI_API_KEY: 'openai-test-secret' },
  });
  const body = await response.json();
  assert.equal(response.status, 503);
  assert.match(body.error, /Aucun fournisseur IA gratuit compatible/i);
});


test('free fallback mode rejects requests without the application origin', async () => {
  const response = await analyze({
    request: new Request('https://forumforge.test/api/analyze', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        anime: 'One Piece',
        durationSeconds: 45,
        sources: [{ title: 'One Piece debate', excerpt: 'A source excerpt' }],
        fallbackMode: 'free',
      }),
    }),
    env: {},
  });
  assert.equal(response.status, 403);
  assert.match((await response.json()).error, /Origine non autorisée/i);
});
