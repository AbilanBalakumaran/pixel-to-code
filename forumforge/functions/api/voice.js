import { spokenNarration as cleanNarration } from '../../lib/narration-text.js';
import { json } from './_lib.js';

async function providerError(response, label) {
  const payload = await response.json().catch(() => ({}));
  const message = String(payload?.error?.message || '').replace(/[\r\n]+/g, ' ').slice(0, 300);
  const error = new Error(`${label} ${response.status}${message ? ` : ${message}` : ''}`);
  error.status = response.status;
  return error;
}

function audioResponse(bytes, contentType, provider) {
  return new Response(bytes, {
    headers: {
      'Content-Type': contentType,
      'Cache-Control': 'no-store',
      'X-Voice-Language': 'en-US',
      'X-Voice-Provider': provider,
    },
  });
}

async function generateGemini(text, env) {
  const requestedModel = String(env.GEMINI_TTS_MODEL || 'gemini-3.8-flash-tts');
  const model = /^gemini-3\.8-flash(?:-lite)?-tts$/.test(requestedModel) ? requestedModel : 'gemini-3.8-flash-tts';
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/interactions?key=${encodeURIComponent(env.GEMINI_API_KEY)}`;
  const response = await fetch(endpoint, {
    method: 'POST',
    signal: AbortSignal.timeout(55_000),
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model,
      input: [{ type: 'user_input', content: [{ type: 'text', text, annotations: [{ type: 'speech_metadata', style: 'Conversational English addressed directly to anime fans, engaging and clear, as if speaking to an audience rather than reading a script. Consistent warm tone and lively but unhurried pace. Speak only the supplied transcript verbatim; never add stage labels or section titles.' }] }] }],
      response_format: { type: 'audio' },
      generation_config: { speech_config: [{ voice: 'Charon' }] },
    }),
  });
  if (!response.ok) throw await providerError(response, 'Gemini TTS');
  const data = await response.json();
  const audio = data.steps?.flatMap((step) => Array.isArray(step.content) ? step.content : []).find((item) => item.type === 'audio' && item.data);
  if (!audio?.data) throw new Error('Gemini TTS a répondu sans piste audio.');
  const bytes = Uint8Array.from(atob(audio.data), (char) => char.charCodeAt(0));
  return audioResponse(bytes, audio.mime_type || audio.mimeType || 'audio/wav', 'gemini');
}

async function generateCloudflare(text, env) {
  if (!env.AI?.run) throw new Error('Le binding Cloudflare Workers AI (AI) n’est pas configuré.');
  const audio = await env.AI.run('@cf/deepgram/aura-2-en', { text, speaker: 'luna' });
  if (!audio) throw new Error('Cloudflare Aura-2 n’a renvoyé aucune piste audio.');
  return audioResponse(audio, 'audio/mpeg', 'cloudflare-aura-2');
}

function splitFreeTtsText(text, maxLength = 180) {
  const words = text.split(/\s+/u).filter(Boolean);
  const chunks = [];
  let current = '';
  for (const word of words) {
    const next = current ? `${current} ${word}` : word;
    if (current && next.length > maxLength) {
      chunks.push(current);
      current = word;
    } else {
      current = next;
    }
  }
  if (current) chunks.push(current);
  return chunks.length ? chunks : [text];
}

async function generateFreeGoogle(text) {
  const chunks = splitFreeTtsText(text);
  const audioParts = await Promise.all(chunks.map(async (chunk) => {
    const endpoint = new URL('https://translate.google.com/translate_tts');
    endpoint.searchParams.set('ie', 'UTF-8');
    endpoint.searchParams.set('client', 'tw-ob');
    endpoint.searchParams.set('tl', 'en');
    endpoint.searchParams.set('q', chunk);
    const response = await fetch(endpoint, {
      signal: AbortSignal.timeout(20_000),
      headers: { 'User-Agent': 'Mozilla/5.0' },
    });
    if (!response.ok) throw new Error(`Google TTS ${response.status}`);
    const contentType = response.headers.get('content-type') || '';
    if (!contentType.startsWith('audio/')) throw new Error('Google TTS n’a pas renvoyé de piste audio.');
    return new Uint8Array(await response.arrayBuffer());
  }));
  const totalLength = audioParts.reduce((total, part) => total + part.length, 0);
  const bytes = new Uint8Array(totalLength);
  let offset = 0;
  for (const part of audioParts) {
    bytes.set(part, offset);
    offset += part.length;
  }
  return audioResponse(bytes, 'audio/mpeg', 'google-translate-free');
}

export async function onRequestPost({ request, env }) {
  const body = await request.json().catch(() => ({}));
  const text = cleanNarration(body.text);
  const requestedProvider = String(body.provider || '').trim();
  if (!text) return json({ error: 'Le script est vide.' }, 400);
  if (text.length > 12000) return json({ error: 'Le script est trop long pour une seule génération vocale. Réduisez-le à 12 000 caractères maximum.' }, 413);

  if (requestedProvider && !['gemini', 'cloudflare-aura-2', 'google-translate-free'].includes(requestedProvider)) {
    return json({ error: 'Fournisseur vocal invalide.' }, 400);
  }

  if (requestedProvider === 'gemini') {
    if (!env.GEMINI_API_KEY) return json({ error: 'Gemini n’est pas configuré pour cette génération.' }, 503);
    try { return await generateGemini(text, env); } catch (error) { return json({ error: 'Le fournisseur vocal sélectionné est indisponible.', detail: String(error?.message || 'Gemini indisponible').slice(0, 400) }, Number(error?.status) || 502); }
  }
  if (requestedProvider === 'cloudflare-aura-2') {
    try { return await generateCloudflare(text, env); } catch (error) { return json({ error: 'Le fournisseur vocal sélectionné est indisponible.', detail: String(error?.message || 'Cloudflare Aura-2 indisponible').slice(0, 400) }, 502); }
  }
  if (requestedProvider === 'google-translate-free') {
    try { return await generateFreeGoogle(text); } catch (error) { return json({ error: 'Le fournisseur vocal gratuit est indisponible.', detail: String(error?.message || 'Google TTS indisponible').slice(0, 400) }, 502); }
  }
  let geminiError = null;
  if (env.GEMINI_API_KEY) {
    try {
      return await generateGemini(text, env);
    } catch (error) {
      geminiError = error;
    }
  }

  let cloudflareError = null;
  if (env.AI?.run) {
    try {
      // Gemini is retried first on every request, so Aura-2 is only a fallback.
      // The next narration automatically returns to Gemini as soon as it recovers.
      return await generateCloudflare(text, env);
    } catch (fallbackError) {
      cloudflareError = fallbackError;
    }
  }

  try {
    return await generateFreeGoogle(text);
  } catch (freeError) {
    const detail = [
      geminiError?.message,
      cloudflareError && `Cloudflare Aura-2 : ${String(cloudflareError.message || 'erreur inconnue').slice(0, 300)}`,
      `Google TTS gratuit : ${String(freeError?.message || 'erreur inconnue').slice(0, 300)}`,
    ].filter(Boolean).join(' — ');
    return json({ error: 'Les trois moteurs de voix sont indisponibles.', detail }, 502);
  }
}
