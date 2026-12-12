import { json } from './_lib.js';

export function onRequestGet({ env }) {
  return json({ ok: true, providers: { tavily: Boolean(env.TAVILY_API_KEY), gemini: Boolean(env.GEMINI_API_KEY), groq: Boolean(env.GROQ_API_KEY), openai: Boolean(env.OPENAI_API_KEY), xai: Boolean(env.XAI_API_KEY), elevenlabs: Boolean(env.ELEVENLABS_API_KEY), mistral: Boolean(env.MISTRAL_API_KEY), voice: true, voiceFallback: true } });
}
