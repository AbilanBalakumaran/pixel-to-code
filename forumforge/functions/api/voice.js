import { spokenNarration as cleanNarration } from '../../lib/narration-text.js';
import { PHILOSOPHY_CLOUDFLARE_SPEAKER, PHILOSOPHY_VOICE_PROFILE, PHILOSOPHY_VOICE_STYLE, resolveVoiceProfile } from '../../lib/philosophy-mode.js';
import { json } from './_lib.js';

const DEFAULT_VOICE_STYLE = 'Conversational English addressed directly to anime fans, engaging and clear, as if speaking to an audience rather than reading a script. Consistent warm tone and lively but unhurried pace. Speak only the supplied transcript verbatim; never add stage labels or section titles.';

async function providerError(response, label) {
  const payload = await response.json().catch(() => ({}));
  const message = String(payload?.error?.message || '').replace(/[\r\n]+/g, ' ').slice(0, 300);
  const error = new Error(`${label} ${response.status}${message ? ` : ${message}` : ''}`);
  error.status = response.status;
  return error;
}

function voiceHeaders(profile, speaker = '') {
  return {
    'X-Voice-Language': 'en-US',
    'X-Voice-Profile': profile,
    ...(speaker ? { 'X-Voice-Speaker': speaker } : {}),
    ...(profile === PHILOSOPHY_VOICE_PROFILE ? { 'X-Voice-Gender': 'masculine' } : {}),
  };
}

function audioResponse(bytes, contentType, provider, profile, speaker) {
  return new Response(bytes, {
    headers: {
      'Content-Type': contentType,
      'Cache-Control': 'no-store',
      'X-Voice-Provider': provider,
      ...voiceHeaders(profile, speaker),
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
  if (env.GEMINI_API_KEY) {
    for (const secret of new Set([String(env.GEMINI_API_KEY), encodeURIComponent(env.GEMINI_API_KEY)])) {
      detail = detail.split(secret).join('[clé masquée]');
    }
  }
  return detail.replace(/[\r\n]+/g, ' ').slice(0, 400);
}

async function generateGemini(text, env, profile) {
  const requestedModel = String(env.GEMINI_TTS_MODEL || 'gemini-3.8-flash-tts');
  const model = /^gemini-3\.8-flash(?:-lite)?-tts$/.test(requestedModel) ? requestedModel : 'gemini-3.8-flash-tts';
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/interactions?key=${encodeURIComponent(env.GEMINI_API_KEY)}`;
  const response = await fetch(endpoint, {
    method: 'POST',
    signal: AbortSignal.timeout(55_000),
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model,
      input: [{ type: 'user_input', content: [{ type: 'text', text, annotations: [{ type: 'speech_metadata', style: profile === PHILOSOPHY_VOICE_PROFILE ? PHILOSOPHY_VOICE_STYLE : DEFAULT_VOICE_STYLE }] }] }],
      response_format: { type: 'audio' },
      generation_config: { speech_config: [{ voice: 'Charon' }] },
    }),
  });
  if (!response.ok) throw await providerError(response, 'Gemini TTS');
  const data = await response.json();
  const audio = data.steps?.flatMap((step) => Array.isArray(step.content) ? step.content : []).find((item) => item.type === 'audio' && item.data);
  if (!audio?.data) throw new Error('Gemini TTS a répondu sans piste audio.');
  const bytes = Uint8Array.from(atob(audio.data), (char) => char.charCodeAt(0));
  return audioResponse(bytes, audio.mime_type || audio.mimeType || 'audio/wav', 'gemini', profile, 'Charon');
}

async function generateCloudflare(text, env, profile) {
  if (!env.AI?.run) throw new Error('Le binding Cloudflare Workers AI (AI) n’est pas configuré.');
  const speaker = profile === PHILOSOPHY_VOICE_PROFILE ? PHILOSOPHY_CLOUDFLARE_SPEAKER : 'luna';
  const audio = await env.AI.run('@cf/deepgram/aura-2-en', { text, speaker, encoding: 'mp3' });
  if (!audio) throw new Error('Cloudflare Aura-2 n’a renvoyé aucune piste audio.');
  return audioResponse(audio, 'audio/mpeg', 'cloudflare-aura-2', profile, speaker);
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
  const deepVoice = profile === PHILOSOPHY_VOICE_PROFILE;
  if (!text) return voiceError({ error: 'Le script est vide.' }, 400, profile);
  if (text.length > 12000) return voiceError({ error: 'Le script est trop long pour une seule génération vocale. Réduisez-le à 12 000 caractères maximum.' }, 413, profile);
  if (body.voiceProfile != null && !['', 'standard', 'default', PHILOSOPHY_VOICE_PROFILE].includes(body.voiceProfile)) {
    return voiceError({ error: 'Profil vocal invalide. Utilisez philosophy-deep ou standard.' }, 400, profile);
  }
  if (requestedProvider && !['auto', 'gemini', 'cloudflare-aura-2', 'google-translate-free'].includes(requestedProvider)) {
    return voiceError({ error: 'Fournisseur vocal invalide.' }, 400, profile);
  }

  // An explicit selection is never silently rerouted. Google Translate has no
  // voice/pitch selector, so philosophy must choose auto, Gemini, or Aura-2.
  if (deepVoice && requestedProvider === 'google-translate-free') {
    return voiceError({
      error: 'Google TTS gratuit ne peut pas garantir une voix masculine grave. Choisissez Automatique, Gemini (Charon) ou Cloudflare Aura-2 (Zeus) pour le profil philosophie.',
      code: 'VOICE_PROFILE_UNSUPPORTED_PROVIDER',
      voiceProfile: profile,
      compatibleProviders: ['gemini', 'cloudflare-aura-2'],
    }, 400, profile);
  }
  if (requestedProvider === 'gemini') {
    if (!env.GEMINI_API_KEY) return voiceError({ error: 'Gemini n’est pas configuré pour cette génération.' }, 503, profile);
    try { return await generateGemini(text, env, profile); } catch (error) { return voiceError({ error: 'Le fournisseur vocal sélectionné est indisponible.', detail: safeErrorDetail(error, env) }, Number(error?.status) || 502, profile); }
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

  // Fail closed: never label an uncontrolled Google voice as philosophy-deep.
  if (deepVoice) {
    const configured = Boolean(env.GEMINI_API_KEY || env.AI?.run);
    const detail = [geminiError, cloudflareError].filter(Boolean).map((error) => safeErrorDetail(error, env)).join(' — ');
    return voiceError({
      error: configured
        ? 'Les fournisseurs compatibles avec la voix masculine grave sont indisponibles. Réessayez avec Gemini (Charon) ou Cloudflare Aura-2 (Zeus) ; aucun repli Google générique n’a été utilisé.'
        : 'La voix masculine grave nécessite GEMINI_API_KEY pour Charon ou le binding Cloudflare Workers AI (AI) pour Zeus. Google TTS gratuit ne garantit pas ce profil.',
      code: configured ? 'DEEP_VOICE_UNAVAILABLE' : 'DEEP_VOICE_NOT_CONFIGURED',
      voiceProfile: profile,
      ...(detail ? { detail } : {}),
      compatibleProviders: ['gemini', 'cloudflare-aura-2'],
    }, configured ? 502 : 503, profile);
  }

  try {
    return await generateFreeGoogle(text, profile);
  } catch (freeError) {
    const detail = [
      geminiError && safeErrorDetail(geminiError, env),
      cloudflareError && `Cloudflare Aura-2 : ${safeErrorDetail(cloudflareError, env)}`,
      `Google TTS gratuit : ${safeErrorDetail(freeError, env)}`,
    ].filter(Boolean).join(' — ');
    return voiceError({ error: 'Les trois moteurs de voix sont indisponibles.', detail }, 502, profile);
  }
}
