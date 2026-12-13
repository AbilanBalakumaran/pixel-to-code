import { isPhilosophyMode } from './philosophy-mode.js';

const VOICE_PROVIDER_IDS = new Set([
  'auto',
  'google-translate-free',
  'gemini',
  'mistral-voxtral',
  'cloudflare-aura-2',
  'groq-orpheus-autumn',
  'groq-orpheus-diana',
  'groq-orpheus-hannah',
  'groq-orpheus-austin',
  'groq-orpheus-daniel',
  'groq-orpheus-troy',
]);

export function isKnownVoiceProvider(value) {
  return VOICE_PROVIDER_IDS.has(value) || /^elevenlabs:[A-Za-z0-9_-]{1,128}$/u.test(String(value || ''));
}

export function normalizeVoiceProviderPreference(savedDefault, legacyVoiceProvider) {
  const candidate = savedDefault ?? legacyVoiceProvider;
  if (savedDefault == null && candidate === 'google-translate-free') return 'auto';
  return isKnownVoiceProvider(candidate) ? candidate : 'auto';
}

export function resolveVoiceProviderForProject(provider, project = {}, elevenLabsVoices = []) {
  if (!isKnownVoiceProvider(provider)) return 'auto';
  if (!isPhilosophyMode(project)) return provider;

  const groqVoice = provider.startsWith('groq-orpheus-') ? provider.split('-').at(-1) : '';
  const elevenLabsVoice = provider.startsWith('elevenlabs:')
    ? elevenLabsVoices.find((voice) => `elevenlabs:${voice.voice_id}` === provider)
    : null;
  const incompatibleGroq = ['autumn', 'diana', 'hannah'].includes(groqVoice);
  const incompatibleElevenLabs = provider.startsWith('elevenlabs:')
    && (!elevenLabsVoice || !['male', 'masculine'].includes(String(elevenLabsVoice.gender || '').toLowerCase()));

  return provider === 'google-translate-free' || incompatibleGroq || incompatibleElevenLabs ? 'auto' : provider;
}
