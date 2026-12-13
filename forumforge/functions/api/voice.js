import { spokenNarration as cleanNarration } from '../../lib/narration-text.js';
import { PHILOSOPHY_CLOUDFLARE_SPEAKER, PHILOSOPHY_GEMINI_VOICE, PHILOSOPHY_VOICE_PROFILE, PHILOSOPHY_VOICE_STYLE, WARM_ENGLISH_VOICE_STYLE, resolveVoiceProfile } from '../../lib/philosophy-mode.js';
import { findOrbitLikeVoice } from './elevenlabs-voices.js';
import { json } from './_lib.js';

const DEFAULT_VOICE_STYLE = WARM_ENGLISH_VOICE_STYLE;
const MISTRAL_VOXTRAL_MODEL = 'voxtral-mini-tts-3-0';
const MISTRAL_VOXTRAL_VOICE = 'voice_485';
const GROQ_ORPHEUS_VOICES = Object.freeze({ troy: 'masculine' });
const GROQ_MAX_INPUT_CHARACTERS = 200;

async function providerError(response, label) {
  const payload = await response.json().catch(() => ({}));
  const message = String(payload?.error?.message || (typeof payload?.detail === 'object' ? payload.detail?.message : payload?.detail) || payload?.message || '').replace(/[\r\n]+/g, ' ').slice(0, 300);
  const groqTermsRequired = label === 'Groq Orpheus TTS' && /requires terms acceptance|accept the terms/i.test(message);
  const detail = groqTermsRequired
    ? 'Un administrateur de l’organisation doit d’abord accepter les conditions de Groq Orpheus : https://console.groq.com/playground?model=canopylabs%2Forpheus-v1-english'
    : `${label} ${response.status}${message ? ` : ${message}` : ''}`;
  const error = new Error(detail);
  error.status = response.status;
  return error;
}

function voiceHeaders(profile, speaker = '', gender = '') {
  return {
    'X-Voice-Language': 'en-US',
    'X-Voice-Profile': profile,
    ...(speaker ? { 'X-Voice-Speaker': speaker } : {}),
    ...(gender ? { 'X-Voice-Gender': gender } : {}),
  };
}

function audioResponse(bytes, contentType, provider, profile, speaker) {
  return new Response(bytes, {
    headers: {
      'Content-Type': contentType,
      'Cache-Control': 'no-store',
      'X-Voice-Provider': provider,
      ...voiceHeaders(profile, speaker, profile === PHILOSOPHY_VOICE_PROFILE && provider !== 'google-translate-free' ? 'masculine' : ''),
    },
  });
}

function voiceError(payload, status, profile) {
  const response = json(payload, status);
  for (const [key, value] of Object.entries(voiceHeaders(profile))) response.headers.set(key, value);
  return response;
}

function safeErrorDetail(error, env) {
  let detail = String(error?.message || 'Erreur vocale inconnue');
  for (const value of [env.GEMINI_API_KEY, env.GROQ_API_KEY, env.OPENAI_API_KEY, env.ELEVENLABS_API_KEY, env.MISTRAL_API_KEY]) {
    if (!value) continue;
    for (const secret of new Set([String(value), encodeURIComponent(value)])) {
      detail = detail.split(secret).join('[clé masquée]');
    }
  }
  return detail.replace(/[\r\n]+/g, ' ').slice(0, 400);
}

async function generateGemini(text, env, profile) {
  const requestedModel = String(env.GEMINI_TTS_MODEL || 'gemini-3.8-flash-tts');
  const model = /^gemini-3\.8-flash(?:-lite)?-tts$/.test(requestedModel) ? requestedModel : 'gemini-3.8-flash-tts';
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/interactions?key=${encodeURIComponent(env.GEMINI_API_KEY)}`;
  const speaker = profile === PHILOSOPHY_VOICE_PROFILE ? PHILOSOPHY_GEMINI_VOICE : 'Puck';
  const response = await fetch(endpoint, {
    method: 'POST',
    signal: AbortSignal.timeout(55_000),
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model,
      input: [{ type: 'user_input', content: [{ type: 'text', text, annotations: [{ type: 'speech_metadata', style: profile === PHILOSOPHY_VOICE_PROFILE ? PHILOSOPHY_VOICE_STYLE : DEFAULT_VOICE_STYLE }] }] }],
      response_format: { type: 'audio' },
      generation_config: { speech_config: [{ voice: speaker }] },
    }),
  });
  if (!response.ok) throw await providerError(response, 'Gemini TTS');
  const data = await response.json();
  const audio = data.steps?.flatMap((step) => Array.isArray(step.content) ? step.content : []).find((item) => item.type === 'audio' && item.data);
  if (!audio?.data) throw new Error('Gemini TTS a répondu sans piste audio.');
  const bytes = Uint8Array.from(atob(audio.data), (char) => char.charCodeAt(0));
  return audioResponse(bytes, audio.mime_type || audio.mimeType || 'audio/wav', 'gemini', profile, speaker);
}

async function generateCloudflare(text, env, profile) {
  if (!env.AI?.run) throw new Error('Le binding Cloudflare Workers AI (AI) n’est pas configuré.');
  const speaker = PHILOSOPHY_CLOUDFLARE_SPEAKER;
  const audio = await env.AI.run('@cf/deepgram/aura-2-en', { text, speaker, encoding: 'mp3' });
  if (!audio) throw new Error('Cloudflare Aura-2 n’a renvoyé aucune piste audio.');
  return audioResponse(audio, 'audio/mpeg', 'cloudflare-aura-2', profile, speaker);
}

async function generateMistralVoxtral(text, env, profile) {
  const response = await fetch('https://api.mistral.ai/v1/audio/speech', {
    method: 'POST',
    signal: AbortSignal.timeout(55_000),
    headers: { Authorization: `Bearer ${env.MISTRAL_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: MISTRAL_VOXTRAL_MODEL,
      input: `[emotion=warm][pace=moderate] ${text}`,
      voice_id: MISTRAL_VOXTRAL_VOICE,
      response_format: 'wav',
    }),
  });
  if (!response.ok) throw await providerError(response, 'Mistral Voxtral TTS');
  const data = await response.json().catch(() => ({}));
  if (typeof data.audio_data !== 'string' || !data.audio_data) throw new Error('Mistral Voxtral n’a renvoyé aucune piste audio encodée.');
  let bytes;
  try { bytes = Uint8Array.from(atob(data.audio_data), (char) => char.charCodeAt(0)); }
  catch { throw new Error('Mistral Voxtral a renvoyé un audio base64 invalide.'); }
  return audioResponse(bytes, 'audio/wav', 'mistral-voxtral', profile, MISTRAL_VOXTRAL_VOICE);
}

async function generateGroqOrpheus(text, env, profile, voice) {
  const provider = `groq-orpheus-${voice}`;
  const input = `[warm confidently] ${text}`;
  if (input.length > GROQ_MAX_INPUT_CHARACTERS) {
    const error = new Error(`Groq Orpheus accepte au maximum ${GROQ_MAX_INPUT_CHARACTERS} caractères par requête, direction vocale incluse.`);
    error.status = 413;
    throw error;
  }
  const response = await fetch('https://api.groq.com/openai/v1/audio/speech', {
    method: 'POST',
    signal: AbortSignal.timeout(55_000),
    headers: { Authorization: `Bearer ${env.GROQ_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ model: 'canopylabs/orpheus-v1-english', voice, input, response_format: 'wav' }),
  });
  if (!response.ok) throw await providerError(response, 'Groq Orpheus TTS');
  const contentType = response.headers.get('content-type') || 'audio/wav';
  if (!contentType.startsWith('audio/')) throw new Error('Groq Orpheus n’a pas renvoyé de piste audio.');
  return audioResponse(new Uint8Array(await response.arrayBuffer()), contentType, provider, profile, voice);
}

async function generateElevenLabs(text, env, profile, voiceId) {
  const provider = `elevenlabs:${voiceId}`;
  const response = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(voiceId)}?output_format=mp3_44100_128`, {
    method: 'POST',
    signal: AbortSignal.timeout(55_000),
    headers: { 'xi-api-key': env.ELEVENLABS_API_KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      text,
      model_id: 'eleven_multilingual_v2',
      voice_settings: { stability: 0.55, similarity_boost: 0.75, style: 0.2, use_speaker_boost: true },
      apply_text_normalization: 'auto',
    }),
  });
  if (!response.ok) throw await providerError(response, 'ElevenLabs TTS');
  const contentType = response.headers.get('content-type') || 'audio/mpeg';
  if (!contentType.startsWith('audio/')) throw new Error('ElevenLabs n’a pas renvoyé de piste audio.');
  return audioResponse(new Uint8Array(await response.arrayBuffer()), contentType, provider, profile, voiceId);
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

async function generateFreeGoogle(text, profile) {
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
  return audioResponse(bytes, 'audio/mpeg', 'google-translate-free', profile, 'default');
}

export async function onRequestPost({ request, env }) {
  const body = await request.json().catch(() => ({}));
  const profile = resolveVoiceProfile(body);
  const text = cleanNarration(body.text);
  const requestedProvider = String(body.provider || '').trim();
  const groqVoiceMatch = requestedProvider.match(/^groq-orpheus-(troy)$/u);
  const elevenLabsVoiceId = String(body.voiceId || '').trim();
  const elevenLabsVoiceSelected = requestedProvider === 'elevenlabs';
  const elevenLabsGender = String(body.voiceGender || '').trim().toLowerCase();
  const philosophyVoice = profile === PHILOSOPHY_VOICE_PROFILE;
  if (!text) return voiceError({ error: 'Le script est vide.' }, 400, profile);
  if (text.length > 12000) return voiceError({ error: 'Le script est trop long pour une seule génération vocale. Réduisez-le à 12 000 caractères maximum.' }, 413, profile);
  if (body.voiceProfile != null && !['', 'standard', 'default', PHILOSOPHY_VOICE_PROFILE].includes(body.voiceProfile)) {
    return voiceError({ error: 'Profil vocal invalide. Utilisez philosophy-deep ou standard.' }, 400, profile);
  }
  if (requestedProvider && !['auto', 'gemini', 'cloudflare-aura-2', 'google-translate-free', 'elevenlabs', 'mistral-voxtral'].includes(requestedProvider) && !groqVoiceMatch) {
    return voiceError({ error: 'Fournisseur vocal invalide.' }, 400, profile);
  }
  if (elevenLabsVoiceSelected && !/^[A-Za-z0-9_-]{1,128}$/u.test(elevenLabsVoiceId)) {
    return voiceError({ error: 'Choisissez une voix ElevenLabs valide dans la liste du compte.' }, 400, profile);
  }
  if (!elevenLabsVoiceSelected && body.voiceId != null) {
    return voiceError({ error: 'Identifiant de voix ElevenLabs inattendu.' }, 400, profile);
  }
  if (groqVoiceMatch && philosophyVoice && GROQ_ORPHEUS_VOICES[groqVoiceMatch[1]] !== 'masculine') {
    return voiceError({ error: 'Le profil philosophie exige la voix masculine Troy pour Groq Orpheus.' }, 400, profile);
  }
  if (elevenLabsVoiceSelected && philosophyVoice && !['male', 'masculine'].includes(elevenLabsGender)) {
    return voiceError({ error: 'Le profil philosophie exige une voix masculine ; choisissez une voix ElevenLabs masculine.' }, 400, profile);
  }

  // Explicit provider choices are honored. Google TTS has no speaker or pitch
  // selector, so it is available on request without a specific timbre guarantee.
  if (requestedProvider === 'gemini') {
    if (!env.GEMINI_API_KEY) return voiceError({ error: 'Gemini n’est pas configuré pour cette génération.' }, 503, profile);
    try { return await generateGemini(text, env, profile); } catch (error) { return voiceError({ error: 'Le fournisseur vocal sélectionné est indisponible.', detail: safeErrorDetail(error, env) }, Number(error?.status) || 502, profile); }
  }
  if (requestedProvider === 'mistral-voxtral') {
    if (!env.MISTRAL_API_KEY) return voiceError({ error: 'Mistral Voxtral n’est pas configuré pour cette génération. Ajoutez MISTRAL_API_KEY aux secrets de production Cloudflare Pages.' }, 503, profile);
    try { return await generateMistralVoxtral(text, env, profile); } catch (error) { return voiceError({ error: 'Mistral Voxtral TTS est indisponible.', detail: safeErrorDetail(error, env) }, Number(error?.status) || 502, profile); }
  }
  if (groqVoiceMatch) {
    if (!env.GROQ_API_KEY) return voiceError({ error: 'Groq Orpheus n’est pas configuré pour cette génération. Ajoutez GROQ_API_KEY.' }, 503, profile);
    if (text.length > GROQ_MAX_INPUT_CHARACTERS) return voiceError({ error: `Groq Orpheus accepte au maximum ${GROQ_MAX_INPUT_CHARACTERS} caractères par requête. Le texte doit être découpé avant la synthèse.` }, 413, profile);
    try { return await generateGroqOrpheus(text, env, profile, groqVoiceMatch[1]); } catch (error) { return voiceError({ error: 'Le fournisseur vocal sélectionné est indisponible.', detail: safeErrorDetail(error, env) }, Number(error?.status) || 502, profile); }
  }
  if (elevenLabsVoiceSelected) {
    if (!env.ELEVENLABS_API_KEY) return voiceError({ error: 'ElevenLabs n’est pas configuré. Ajoutez ELEVENLABS_API_KEY dans les secrets Cloudflare Pages.' }, 503, profile);
    try { return await generateElevenLabs(text, env, profile, elevenLabsVoiceId); } catch (error) { return voiceError({ error: 'Le fournisseur ElevenLabs sélectionné est indisponible.', detail: safeErrorDetail(error, env) }, Number(error?.status) || 502, profile); }
  }
  if (requestedProvider === 'cloudflare-aura-2') {
    try { return await generateCloudflare(text, env, profile); } catch (error) { return voiceError({ error: 'Le fournisseur vocal sélectionné est indisponible.', detail: safeErrorDetail(error, env) }, 502, profile); }
  }
  if (requestedProvider === 'google-translate-free') {
    try { return await generateFreeGoogle(text, profile); } catch (error) { return voiceError({ error: 'Le fournisseur vocal gratuit est indisponible.', detail: safeErrorDetail(error, env) }, 502, profile); }
  }

  let geminiError = null;
  if (env.GEMINI_API_KEY) {
    try {
      return await generateGemini(text, env, profile);
    } catch (error) {
      geminiError = error;
    }
  }

  let mistralError = null;
  if (env.MISTRAL_API_KEY) {
    try {
      return await generateMistralVoxtral(text, env, profile);
    } catch (fallbackError) {
      mistralError = fallbackError;
    }
  }

  let cloudflareError = null;
  if (env.AI?.run) {
    try {
      // Only auto can switch providers. Each new auto request retries Gemini;
      // clients pin the returned provider for the remaining narration segments.
      return await generateCloudflare(text, env, profile);
    } catch (fallbackError) {
      cloudflareError = fallbackError;
    }
  }

  let groqError = null;
  if (env.GROQ_API_KEY) {
    try {
      // Auto uses a fixed masculine voice so philosophy projects stay compatible.
      return await generateGroqOrpheus(text, env, profile, 'troy');
    } catch (fallbackError) {
      groqError = fallbackError;
    }
  }

  let elevenLabsError = null;
  if (env.ELEVENLABS_API_KEY) {
    try {
      const voice = await findOrbitLikeVoice(env);
      if (!voice) throw new Error('Aucune voix masculine Orbit-like n’est disponible sur le compte ElevenLabs.');
      return await generateElevenLabs(text, env, profile, voice.voice_id);
    } catch (fallbackError) {
      elevenLabsError = fallbackError;
    }
  }

  // Fail closed: never label an uncontrolled Google voice as philosophy-deep.
  if (philosophyVoice) {
    const configured = Boolean(env.GEMINI_API_KEY || env.MISTRAL_API_KEY || env.AI?.run || env.GROQ_API_KEY || env.ELEVENLABS_API_KEY);
    const detail = [geminiError, mistralError, cloudflareError, groqError, elevenLabsError].filter(Boolean).map((error) => safeErrorDetail(error, env)).join(' — ');
    return voiceError({
      error: configured
        ? 'Les fournisseurs compatibles avec le profil voix philosophie sont indisponibles. Réessayez avec Gemini (Puck), Mistral Voxtral (Rob), Cloudflare Aura-2 (Orion), Groq Orpheus (Troy) ou ElevenLabs (voix masculine) ; aucun repli Google générique n’a été utilisé.'
        : 'Le profil voix philosophie nécessite GEMINI_API_KEY pour Puck, MISTRAL_API_KEY pour Voxtral (Rob), le binding Cloudflare Workers AI (AI) pour Orion, GROQ_API_KEY pour Orpheus Troy ou ELEVENLABS_API_KEY pour la voix masculine Orbit-like. Google TTS gratuit ne garantit pas ce profil.',
      code: configured ? 'DEEP_VOICE_UNAVAILABLE' : 'DEEP_VOICE_NOT_CONFIGURED',
      voiceProfile: profile,
      ...(detail ? { detail } : {}),
      compatibleProviders: ['gemini', 'mistral-voxtral', 'cloudflare-aura-2', 'groq-orpheus-troy'],
    }, configured ? 502 : 503, profile);
  }

  try {
    return await generateFreeGoogle(text, profile);
  } catch (freeError) {
    const detail = [
      geminiError && safeErrorDetail(geminiError, env),
      mistralError && `Mistral Voxtral : ${safeErrorDetail(mistralError, env)}`,
      cloudflareError && `Cloudflare Aura-2 : ${safeErrorDetail(cloudflareError, env)}`,
      groqError && `Groq Orpheus : ${safeErrorDetail(groqError, env)}`,
      elevenLabsError && `ElevenLabs : ${safeErrorDetail(elevenLabsError, env)}`,
      `Google TTS gratuit : ${safeErrorDetail(freeError, env)}`,
    ].filter(Boolean).join(' — ');
    return voiceError({ error: 'Les fournisseurs de voix configurés sont indisponibles.', detail }, 502, profile);
  }
}
