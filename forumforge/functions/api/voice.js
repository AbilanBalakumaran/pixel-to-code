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

export async function onRequestPost({ request, env }) {
  const body = await request.json().catch(() => ({}));
  const text = cleanNarration(body.text);
  if (!text) return json({ error: 'Le script est vide.' }, 400);
  if (text.length > 12000) return json({ error: 'Le script est trop long pour une seule génération vocale. Réduisez-le à 12 000 caractères maximum.' }, 413);
  if (!env.GEMINI_API_KEY && !env.AI?.run) return json({ error: 'Aucun moteur vocal n’est configuré. Configurez Gemini ou la liaison Workers AI de Cloudflare.' }, 503);

  let geminiError = null;
  if (env.GEMINI_API_KEY) {
    try {
      return await generateGemini(text, env);
    } catch (error) {
      geminiError = error;
    }
  }

  if (env.AI?.run) {
    try {
      // Gemini is retried first on every request, so Aura-2 is only a fallback.
      // The next narration automatically returns to Gemini as soon as it recovers.
      return await generateCloudflare(text, env);
    } catch (fallbackError) {
      const detail = [geminiError?.message, `Cloudflare Aura-2 : ${String(fallbackError?.message || 'erreur inconnue').slice(0, 300)}`].filter(Boolean).join(' — ');
      return json({ error: 'Gemini et la voix de secours Cloudflare sont indisponibles.', detail }, 502);
    }
  }

  const timedOut = geminiError?.name === 'TimeoutError' || geminiError?.name === 'AbortError';
  const rateLimited = Number(geminiError?.status) === 429;
  const detail = timedOut ? 'Délai maximal de 55 secondes dépassé.' : String(geminiError?.message || 'Erreur inconnue').slice(0, 400);
  const status = timedOut ? 504 : rateLimited ? 429 : 502;
  const message = timedOut
    ? 'La génération vocale a dépassé le délai autorisé.'
    : rateLimited
      ? 'La limite de requêtes Gemini pour la voix off est atteinte et aucune voix de secours Cloudflare n’est configurée.'
      : 'La génération vocale Gemini a échoué et aucune voix de secours Cloudflare n’est configurée.';
  return json({ error: message, detail }, status);
}
