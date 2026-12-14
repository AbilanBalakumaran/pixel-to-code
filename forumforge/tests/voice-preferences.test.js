import assert from 'node:assert/strict';
import test from 'node:test';
import { isKnownVoiceProvider, migrateDefaultVoiceProvider, normalizeVoiceProviderPreference, resolveVoiceProviderForProject } from '../lib/voice-preferences.js';

const philosophyProject = { contentMode: 'general', editorialTheme: '' };
const seriesProject = { contentMode: 'series', editorialTheme: '' };

test('known preset and account voice ids are accepted while invalid defaults fall back to auto', () => {
  assert.equal(isKnownVoiceProvider('mistral-voxtral'), false);
  assert.equal(isKnownVoiceProvider('elevenlabs:voice_123'), true);
  assert.equal(isKnownVoiceProvider('elevenlabs:bad id'), false);
  assert.equal(isKnownVoiceProvider('groq-orpheus-troy'), true);
  for (const provider of ['groq-orpheus-autumn', 'groq-orpheus-diana', 'groq-orpheus-hannah']) {
    assert.equal(isKnownVoiceProvider(provider), false);
    assert.equal(normalizeVoiceProviderPreference(provider), 'auto');
    assert.equal(resolveVoiceProviderForProject(provider, seriesProject), 'auto');
  }
  for (const provider of ['groq-orpheus-austin', 'groq-orpheus-daniel']) {
    assert.equal(isKnownVoiceProvider(provider), false);
    assert.equal(normalizeVoiceProviderPreference(provider), 'groq-orpheus-troy');
    assert.equal(resolveVoiceProviderForProject(provider, seriesProject), 'auto');
  }
  assert.equal(normalizeVoiceProviderPreference('mistral-voxtral', 'gemini'), 'auto');
  assert.equal(normalizeVoiceProviderPreference(undefined, 'gemini'), 'gemini');
  assert.equal(normalizeVoiceProviderPreference('unknown', 'also-unknown'), 'auto');
  assert.equal(normalizeVoiceProviderPreference(undefined, 'google-translate-free'), 'auto');
  assert.equal(normalizeVoiceProviderPreference('google-translate-free', 'gemini'), 'google-translate-free');
});

test('imported voice remains a valid default method for every project type', () => {
  assert.equal(isKnownVoiceProvider('imported-file'), true);
  assert.equal(normalizeVoiceProviderPreference('imported-file'), 'imported-file');
  assert.equal(resolveVoiceProviderForProject('imported-file', philosophyProject), 'imported-file');
  assert.equal(resolveVoiceProviderForProject('imported-file', seriesProject), 'imported-file');
});

test('one-time default migration replaces Google TTS but preserves later explicit choices', () => {
  assert.equal(migrateDefaultVoiceProvider('google-translate-free', 'google-translate-free'), 'imported-file');
  assert.equal(migrateDefaultVoiceProvider(undefined, 'google-translate-free'), 'imported-file');
  assert.equal(migrateDefaultVoiceProvider('gemini', 'gemini'), 'gemini');
  assert.equal(migrateDefaultVoiceProvider('google-translate-free', 'google-translate-free', true), 'google-translate-free');
});

test('philosophy projects fall back from incompatible voices and only Groq Troy remains available', () => {
  assert.equal(resolveVoiceProviderForProject('google-translate-free', philosophyProject), 'auto');
  assert.equal(resolveVoiceProviderForProject('groq-orpheus-diana', philosophyProject), 'auto');
  assert.equal(resolveVoiceProviderForProject('google-translate-free', seriesProject), 'google-translate-free');
  assert.equal(resolveVoiceProviderForProject('groq-orpheus-diana', seriesProject), 'auto');
  assert.equal(resolveVoiceProviderForProject('groq-orpheus-troy', philosophyProject), 'groq-orpheus-troy');
  assert.equal(resolveVoiceProviderForProject('groq-orpheus-troy', seriesProject), 'groq-orpheus-troy');
  assert.equal(resolveVoiceProviderForProject('mistral-voxtral', philosophyProject), 'auto');
});

test('philosophy projects require a known masculine ElevenLabs voice', () => {
  const voices = [
    { voice_id: 'male-1', gender: 'male' },
    { voice_id: 'female-1', gender: 'female' },
  ];
  assert.equal(resolveVoiceProviderForProject('elevenlabs:male-1', philosophyProject, voices), 'elevenlabs:male-1');
  assert.equal(resolveVoiceProviderForProject('elevenlabs:female-1', philosophyProject, voices), 'auto');
  assert.equal(resolveVoiceProviderForProject('elevenlabs:missing', philosophyProject, voices), 'auto');
});
