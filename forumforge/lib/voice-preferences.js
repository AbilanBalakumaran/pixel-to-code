import { isPhilosophyMode } from './philosophy-mode.js';

const VOICE_PROVIDER_IDS = new Set([
  'auto',
  'imported-file',
  'google-translate-free',
  'gemini',
  'cloudflare-aura-2',
  'groq-orpheus-troy',
]);
const LEGACY_GROQ_VOICE_REPLACEMENTS = new Map([
  ['groq-orpheus-austin', 'groq-orpheus-troy'],
  ['groq-orpheus-daniel', 'groq-orpheus-troy'],
]);

export function isKnownVoiceProvider(value) {
  return VOICE_PROVIDER_IDS.has(value) || /^elevenlabs:[A-Za-z0-9_-]{1,128}$/u.test(String(value || ''));
}

export function normalizeVoiceProviderPreference(savedDefault, legacyVoiceProvider) {
  const candidate = savedDefault ?? legacyVoiceProvider;
  if (LEGACY_GROQ_VOICE_REPLACEMENTS.has(candidate)) return LEGACY_GROQ_VOICE_REPLACEMENTS.get(candidate);
  if (savedDefault == null && candidate === 'google-translate-free') return 'auto';
  return isKnownVoiceProvider(candidate) ? candidate : 'auto';
}

export function migrateDefaultVoiceProvider(savedDefault, legacyVoiceProvider, migrationComplete = false) {
  if (!migrationComplete && (savedDefault == null || savedDefault === 'google-translate-free')) return 'imported-file';
  return normalizeVoiceProviderPreference(savedDefault, legacyVoiceProvider);
}

export function resolveVoiceProviderForProject(provider, project = {}, elevenLabsVoices = []) {
  if (!isKnownVoiceProvider(provider)) return 'auto';
  if (provider === 'imported-file') return provider;
  if (!isPhilosophyMode(project)) return provider;

  const elevenLabsVoice = provider.startsWith('elevenlabs:')
    ? elevenLabsVoices.find((voice) => `elevenlabs:${voice.voice_id}` === provider)
    : null;
  const incompatibleElevenLabs = provider.startsWith('elevenlabs:')
    && (!elevenLabsVoice || !['male', 'masculine'].includes(String(elevenLabsVoice.gender || '').toLowerCase()));

  return provider === 'google-translate-free' || incompatibleElevenLabs ? 'auto' : provider;
}
