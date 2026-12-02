import { spokenNarration as cleanNarration } from '../../lib/narration-text.js';
import { json } from './_lib.js';

async function providerError(response, label) {
  const payload = await response.json().catch(() => ({}));
  const message = String(payload?.error?.message || '').replace(/[\r\n]+/g, ' ').slice(0, 300);
  return new Error(`${label} ${response.status}${message ? ` : ${message}` : ''}`);
}

export async function onRequestPost({ request, env }) {
  const body = await request.json().catch(() => ({}));
  const text = cleanNarration(body.text);
  if (!text) return json({ error: 'Le script est vide.' }, 400);
  if (!env.GEMINI_API_KEY) return json({ error: 'La génération vocale n’est pas configurée sur le serveur.' }, 503);
  if (text.length > 12000) return json({ error: 'Le script est trop long pour une seule génération vocale. Réduisez-le à 12 000 caractères maximum.' }, 413);

  const requestedModel = String(env.GEMINI_TTS_MODEL || 'gemini-3.8-flash-tts');
  const model = /^gemini-3\.8-flash(?:-lite)?-tts$/.test(requestedModel) ? requestedModel : 'gemini-3.8-flash-tts';
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/interactions?key=${encodeURIComponent(env.GEMINI_API_KEY)}`;
  try {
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
    if (!audio?.data) throw new Error('Gemini TTS a répondu sans piste audio. Vérifiez l’accès au modèle TTS pour cette clé API.');
    const bytes = Uint8Array.from(atob(audio.data), (char) => char.charCodeAt(0));
    return new Response(bytes, { headers: { 'Content-Type': audio.mime_type || audio.mimeType || 'audio/wav', 'Cache-Control': 'no-store', 'X-Voice-Language': 'en-US' } });
  } catch (error) {
    const timedOut = error?.name === 'TimeoutError' || error?.name === 'AbortError';
    const detail = timedOut ? 'Délai maximal de 55 secondes dépassé.' : String(error?.message || 'Erreur inconnue').slice(0, 400);
    return json({ error: timedOut ? 'La génération vocale a dépassé le délai autorisé.' : 'La génération vocale Gemini a échoué.', detail }, timedOut ? 504 : 502);
  }
}
