import { json } from './_lib.js';

export async function onRequestPost({ request, env }) {
  const body = await request.json().catch(() => ({}));
  const text = String(body.text || '').trim();
  if (!text) return json({ error: 'Le script est vide.' }, 400);
  return json({ mode: env.VOICE_PROVIDER_API_KEY ? 'provider-ready' : 'browser-preview', durationEstimate: Math.max(10, Math.round(text.split(/\s+/).length / 2.3)), text });
}
