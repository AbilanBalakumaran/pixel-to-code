// Shared by the generation APIs and the client so a themed series and general
// philosophy use the same narration/voice policy. Ordinary article series do not.
export const PHILOSOPHY_VOICE_PROFILE = 'philosophy-deep';
export const PHILOSOPHY_GEMINI_VOICE = 'Puck';
export const WARM_ENGLISH_VOICE_STYLE = 'Speak in natural English with a warm, clear, lightly upbeat and conversational delivery, as if speaking directly to one listener. Use a comfortable medium pitch, natural pauses, and a steady but lively pace; avoid bass-heavy resonance, growling, vocal fry, exaggerated low notes, shouting, or theatrical delivery. Keep the same vocal identity throughout. Do not imitate or clone any real person or named voice. Speak only the supplied transcript verbatim; never add words, stage labels, section titles, or production directions.';

export function isPhilosophyMode({ contentMode, editorialTheme } = {}) {
  return contentMode === 'general' || (typeof editorialTheme === 'string' && Boolean(editorialTheme.trim()));
}

export function resolveVoiceProfile(options = {}) {
  return options.voiceProfile === PHILOSOPHY_VOICE_PROFILE || isPhilosophyMode(options)
    ? PHILOSOPHY_VOICE_PROFILE
    : 'default';
}

// Only this high-level progression is adapted from the user-verified structure of
// YouTube WO5l2Siz8uU. No transcript, distinctive wording, anecdotes or voice are used.
export const PHILOSOPHY_NARRATION_INSTRUCTIONS = `Write an ORIGINAL philosophical teaching script in English, with an oral, direct, firm but humane delivery suitable for a warm, confident masculine narrator with a clear mid-range voice. Use the high-level progression of reference WO5l2Siz8uU only as an abstract structure, never as source evidence. Do not copy, translate, closely paraphrase, or reuse its wording, signature phrases, metaphors, anecdotes, or personal experiences. Do not imitate or clone the reference creator's voice or identity. Do not invent autobiographical experiences for the narrator.
Follow this six-beat progression IN THIS ORDER, connecting the beats naturally without spoken titles or labels:
1. Open with a personal, direct observation about a recognizable difficulty in the viewer's life, addressing the viewer as "you" rather than using a generic rhetorical question or claiming an invented personal story.
2. Uncover a plausible underlying cause or mechanism, not merely its surface symptom. Explain the reasoning without diagnosing the viewer, asserting universal psychological facts, or pretending that one explanation fits everyone.
3. Explain one clear philosophical principle through a specific, ordinary everyday example. Make the connection explicit rather than substituting a motivational slogan for an explanation.
4. Turn the principle into a usable method with concrete, realistic actions: explain what to do, when to do it, and how to begin at a manageable scale.
5. Acknowledge the effort, limits, trade-offs, and a meaningful nuance or counterexample. Distinguish steady effort from burnout; rest, boundaries, recovery, and asking for help can be necessary. Never glorify suffering, exhaustion, overwork, self-neglect, or shame the viewer. Do not promise a cure or offer professional medical advice.
6. Finish with one specific, safe challenge or action the viewer can try today, tied to the principle and small enough to start, not a vague summary or promotional call to action.
Use conversational second-person English, natural contractions, concrete verbs, and varied sentence lengths. Mix short emphatic sentences with longer reasoning, leaving natural breathing room in punctuation without written pause cues. Be steady and firm, never a shouting drill sergeant or a monotonous list of slogans. Every sentence must advance the lesson. Write continuous narration ready to speak verbatim: no Markdown headings, numbered steps, speaker names, stage directions, or spoken section titles, and never announce the six beats.`;

export const PHILOSOPHY_VOICE_STYLE = 'Speak in English with a warm, clear, energetic masculine mid-range voice, lightly upbeat and natural, not a deep baritone. Keep the pitch comfortably mid-range; avoid bass-heavy resonance, growling, vocal fry, and exaggerated low notes. Address the listener directly with firm but humane conviction. Use a natural, steady pace, varied sentence rhythm, and subtle emphasis; never shout or sound theatrical. Keep the same vocal identity throughout. Use the configured stock Gemini TTS voice; never imitate or clone a real person or the reference video narrator. Speak only the supplied transcript verbatim; never add words, stage labels, section titles, or production directions.';

// Both the Cloudflare model enum and Deepgram voice characteristics were checked:
// https://developers.cloudflare.com/workers-ai/models/aura-2-en/
// https://developers.deepgram.com/docs/tts-models
// orion: English US, masculine, "Approachable, Comfortable, Calm, Polite".
export const PHILOSOPHY_CLOUDFLARE_SPEAKER = 'orion';
