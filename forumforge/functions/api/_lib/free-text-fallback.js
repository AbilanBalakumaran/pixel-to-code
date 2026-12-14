import { geminiGenerate } from '../_lib.js';

const GEMINI_MODELS = ['gemini-3.5-flash-lite', 'gemini-3.6-flash', 'gemini-3.8-flash'];
const GROQ_MODEL = 'openai/gpt-oss-20b';
const CLOUDFLARE_MODEL = '@cf/meta/llama-3.3-70b-instruct-fp8-fast';
const OPENROUTER_FREE_MODEL = 'openrouter/free';
const REQUESTY_FREE_MODEL_PREFERENCE = [
  'google/gemma-4-31b-it',
  'nvidia/nemotron-3.5-lightning-30b-a3b',
  'nvidia/nemotron-3-nano-30b-a3b',
  'nvidia/nemotron-3-ultra-550b-a55b',
  'nvidia/nemotron-3-nano-omni-30b-a3b-reasoning',
  'poolside/laguna-m.1',
  'poolside/laguna-xs.2',
  'mistral/leanstral-1-5',
  'nvidia/muse-glimmer-30b',
  'novita/ling-3.1-flash',
  'novita/inclusionai/ling-3.0-tiny',
];

function responseText(value) {
  if (typeof value === 'string') return value;
  if (Array.isArray(value)) return value.map((part) => typeof part === 'string' ? part : part?.text || '').join('');
  return '';
}

function openRouterResponseText(data) {
  if (typeof data?.output_text === 'string') return data.output_text;
  return (data?.output || []).flatMap((item) => item?.content || [])
    .filter((part) => part?.type === 'output_text' && typeof part.text === 'string')
    .map((part) => part.text)
    .join('\n') || responseText(data?.choices?.[0]?.message?.content);
}

async function requestJson(url, provider, apiKey, payload, { method = 'POST' } = {}) {
  let response;
  try {
    const options = {
      method,
      signal: AbortSignal.timeout(25_000),
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
    };
    if (payload !== null && payload !== undefined) options.body = JSON.stringify(payload);
    response = await fetch(url, options);
  } catch (cause) {
    const timedOut = cause?.name === 'TimeoutError' || cause?.name === 'AbortError';
    const detail = String(cause?.message || cause).split(apiKey).join('[clé masquée]');
    const error = new Error(`${provider} ${timedOut ? 'a dépassé le délai de 25 secondes' : `est injoignable : ${detail}`}`, { cause });
    error.name = timedOut ? 'TimeoutError' : 'Error';
    throw error;
  }
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    let detail = String(data?.error?.message || data?.message || '').replace(/[\r\n]+/g, ' ').slice(0, 200);
    detail = detail.split(apiKey).join('[clé masquée]');
    const error = new Error(`${provider} ${response.status}${detail ? ` : ${detail}` : ''}`);
    error.status = response.status;
    throw error;
  }
  return data;
}

function isFreeRequestyChatModel(model) {
  if (!model?.id || model.api !== 'chat') return false;
  const tiers = Array.isArray(model.pricing) && model.pricing.length ? model.pricing : [model];
  return tiers.every((tier) => tier?.input_price != null
    && tier?.output_price != null
    && Number(tier.input_price) === 0
    && Number(tier.output_price) === 0);
}

function unavailableError(env, errors) {
  const configured = Boolean(env.GEMINI_API_KEY || env.GROQ_API_KEY || env.AI?.run || env.OPENROUTER_API_KEY || env.REQUESTY_API_KEY);
  const error = new Error(errors.length
    ? `Les fournisseurs IA gratuits configurés n’ont pas répondu : ${errors.map((item) => item?.message || String(item)).join(' | ')}`
    : configured
      ? 'Aucun autre fournisseur IA gratuit configuré ne reste disponible pour cette tentative.'
      : 'Aucun fournisseur IA gratuit compatible n’est configuré.');
  error.status = 503;
  error.code = configured ? 'FREE_TEXT_PROVIDERS_UNAVAILABLE' : 'NO_FREE_TEXT_PROVIDER';
  return error;
}

/** Generate one text response using only configured free-tier providers and explicitly zero-priced Requesty models. */
export async function generateFreeText(prompt, env = {}, {
  system = 'You are a precise writing assistant. Follow the user request exactly and return only the requested JSON.',
  maxTokens = 1200,
  temperature = 0.35,
  excludedProviders = new Set(),
} = {}) {
  const errors = [];
  if (env.GEMINI_API_KEY && !excludedProviders.has('gemini')) {
    const configured = String(env.GEMINI_MODEL || '').trim();
    const preferred = GEMINI_MODELS.includes(configured) ? configured : GEMINI_MODELS[0];
    const candidates = [preferred, ...GEMINI_MODELS.filter((model) => model !== preferred)];
    for (const model of candidates) {
      try {
        const text = await geminiGenerate(prompt, env.GEMINI_API_KEY, model, 20_000);
        if (typeof text !== 'string' || !text.trim()) throw new Error(`Gemini ${model} a renvoyé une réponse vide.`);
        return { text, provider: 'gemini', model };
      } catch (error) {
        errors.push(error);
        if ([401, 403].includes(Number(error?.status))) break;
      }
    }
  }

  if (env.GROQ_API_KEY && !excludedProviders.has('groq')) {
    try {
      const data = await requestJson('https://api.groq.com/openai/v1/chat/completions', 'Groq', env.GROQ_API_KEY, {
        model: GROQ_MODEL,
        messages: [{ role: 'system', content: system }, { role: 'user', content: prompt }],
        max_tokens: maxTokens,
        temperature,
        response_format: { type: 'json_object' },
      });
      const text = responseText(data?.choices?.[0]?.message?.content);
      if (!text.trim()) throw new Error('Groq a renvoyé une réponse vide.');
      return { text, provider: 'groq', model: data?.model || GROQ_MODEL };
    } catch (error) { errors.push(error); }
  }

  if (env.AI?.run && !excludedProviders.has('cloudflare-workers-ai')) {
    try {
      const data = await env.AI.run(CLOUDFLARE_MODEL, {
        messages: [{ role: 'system', content: system }, { role: 'user', content: prompt }],
        max_tokens: maxTokens,
        temperature,
      });
      const text = typeof data?.response === 'string' ? data.response : typeof data?.result === 'string' ? data.result : '';
      if (!text.trim()) throw new Error('Cloudflare Workers AI a renvoyé une réponse vide.');
      return { text, provider: 'cloudflare-workers-ai', model: CLOUDFLARE_MODEL };
    } catch (error) { errors.push(error); }
  }

  if (env.OPENROUTER_API_KEY && !excludedProviders.has('openrouter')) {
    try {
      const data = await requestJson('https://openrouter.ai/api/v1/responses', 'OpenRouter', env.OPENROUTER_API_KEY, {
        model: OPENROUTER_FREE_MODEL,
        instructions: system,
        input: prompt,
        max_output_tokens: maxTokens,
      });
      const text = openRouterResponseText(data);
      if (!text.trim()) throw new Error('OpenRouter a renvoyé une réponse vide.');
      return { text, provider: 'openrouter', model: data?.model || OPENROUTER_FREE_MODEL };
    } catch (error) { errors.push(error); }
  }

  if (env.REQUESTY_API_KEY && !excludedProviders.has('requesty')) {
    try {
      const catalog = await requestJson('https://router.requesty.ai/v1/models', 'Requesty', env.REQUESTY_API_KEY, null, { method: 'GET' });
      const models = Array.isArray(catalog?.data) ? catalog.data.filter(isFreeRequestyChatModel) : [];
      const available = new Set(models.map((item) => item.id));
      const ordered = [
        ...REQUESTY_FREE_MODEL_PREFERENCE.filter((id) => available.has(id)),
        ...models.map((item) => item.id).filter((id) => !REQUESTY_FREE_MODEL_PREFERENCE.includes(id)),
      ].slice(0, 4);
      if (!ordered.length) throw new Error('Requesty ne présente aucun modèle de chat explicitement gratuit dans son catalogue.');
      const failures = [];
      for (const model of ordered) {
        try {
          const data = await requestJson('https://router.requesty.ai/v1/chat/completions', 'Requesty', env.REQUESTY_API_KEY, {
            model,
            messages: [{ role: 'system', content: system }, { role: 'user', content: prompt }],
            max_tokens: maxTokens,
            temperature,
          });
          const text = responseText(data?.choices?.[0]?.message?.content);
          if (!text.trim()) throw new Error('Requesty a renvoyé une réponse vide.');
          return { text, provider: 'requesty', model: data?.model || model };
        } catch (error) {
          failures.push(error);
          if (![400, 404, 429, 502, 503].includes(Number(error?.status)) && !/réponse vide/i.test(error?.message || '')) break;
        }
      }
      errors.push(...failures);
    } catch (error) { errors.push(error); }
  }

  throw unavailableError(env, errors);
}
