import { json } from './_lib.js';

export function onRequestGet({ env }) {
  return json({ ok: true, providers: { tavily: Boolean(env.TAVILY_API_KEY), gemini: Boolean(env.GEMINI_API_KEY), voice: true, voiceFallback: true } });
}
