import { json } from './_lib.js';

export function onRequestGet({ env }) {
  return json({ ok: true, providers: { tavily: Boolean(env.TAVILY_API_KEY), gemini: Boolean(env.GEMINI_API_KEY), voice: Boolean(env.VOICE_PROVIDER_API_KEY || env.GEMINI_API_KEY || env.AI?.run), voiceFallback: Boolean(env.AI?.run) } });
}
