import { isPhilosophyMode, PHILOSOPHY_VOICE_PROFILE } from './philosophy-mode.js';
export { PHILOSOPHY_VOICE_PROFILE } from './philosophy-mode.js';

export const isPhilosophyProject = isPhilosophyMode;

export function effectiveMusicVolume(project = {}, requestedVolume = 0.08) {
  if (isPhilosophyProject(project)) return 0;
  const volume = Number(requestedVolume);
  return Number.isFinite(volume) ? Math.min(0.2, Math.max(0, volume)) : 0.08;
}

export function effectiveVoiceProvider(project = {}, requestedProvider = 'google-translate-free') {
  if (isPhilosophyProject(project) && requestedProvider === 'google-translate-free') return 'auto';
  return requestedProvider || 'auto';
}

export function requiresPhilosophyMediaRefresh(snapshot = {}) {
  return isPhilosophyProject(snapshot) && snapshot.voiceProfile !== PHILOSOPHY_VOICE_PROFILE;
}
