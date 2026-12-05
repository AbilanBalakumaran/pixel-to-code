import assert from 'node:assert/strict';
import test from 'node:test';
import { onRequestPost as analyze } from '../functions/api/analyze.js';
import { PERSONAL_GROWTH_THEMES } from '../lib/personal-growth-themes.js';
import { isPhilosophyMode, PHILOSOPHY_NARRATION_INSTRUCTIONS, PHILOSOPHY_VOICE_PROFILE, resolveVoiceProfile } from '../lib/philosophy-mode.js';
import { minimumNarrationWords } from '../lib/script-duration.js';

const request = (body) => new Request('https://forumforge.test/api/analyze', {
  method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body),
});
const uniqueScript = (count = minimumNarrationWords(45)) => Array.from({ length: count }, (_, index) => `idea${index + 1}`).join(' ') + '.';
const modelResponse = (payload) => Response.json({ candidates: [{ content: { parts: [{ text: JSON.stringify(payload) }] } }] });

async function withFetch(implementation, run) {
  const original = globalThis.fetch;
  globalThis.fetch = implementation;
  try { return await run(); } finally { globalThis.fetch = original; }
}

function assertPhilosophyProgression(prompt) {
  assert.ok(prompt.includes(PHILOSOPHY_NARRATION_INSTRUCTIONS));
  const beats = [
    '1. Open with a personal, direct observation',
    '2. Uncover a plausible underlying cause',
    '3. Explain one clear philosophical principle',
    '4. Turn the principle into a usable method',
    '5. Acknowledge the effort, limits',
    '6. Finish with one specific, safe challenge',
  ];
  let previous = -1;
  for (const beat of beats) {
    const position = prompt.indexOf(beat);
    assert.ok(position > previous, `Missing or disordered beat: ${beat}`);
    previous = position;
  }
  assert.match(prompt, /everyday example/);
  assert.match(prompt, /what to do, when to do it/);
  assert.match(prompt, /Distinguish steady effort from burnout/);
  assert.match(prompt, /rest, boundaries, recovery, and asking for help/i);
  assert.match(prompt, /Do not copy, translate, closely paraphrase/);
  assert.match(prompt, /Do not imitate or clone/);
  assert.match(prompt, /Do not invent autobiographical experiences/);
  assert.match(prompt, /varied sentence lengths/);
  assert.match(prompt, /no Markdown headings, numbered steps, speaker names, stage directions, or spoken section titles/);
  assert.doesNotMatch(prompt, /Start with an engaging question/);
}

test('shared philosophy mode covers general and themed series but not ordinary article series', () => {
  assert.equal(isPhilosophyMode(), false);
  assert.equal(isPhilosophyMode({ contentMode: 'series' }), false);
  assert.equal(isPhilosophyMode({ contentMode: 'series', editorialTheme: '   ' }), false);
  assert.equal(isPhilosophyMode({ contentMode: 'general' }), true);
  for (const theme of PERSONAL_GROWTH_THEMES) {
    assert.equal(isPhilosophyMode({ contentMode: 'series', editorialTheme: theme.id }), true);
    assert.equal(resolveVoiceProfile({ editorialTheme: theme.id }), PHILOSOPHY_VOICE_PROFILE);
  }
  assert.equal(resolveVoiceProfile({ voiceProfile: PHILOSOPHY_VOICE_PROFILE }), PHILOSOPHY_VOICE_PROFILE);
  assert.equal(resolveVoiceProfile({ contentMode: 'general', voiceProfile: 'default' }), PHILOSOPHY_VOICE_PROFILE);
  assert.equal(resolveVoiceProfile(), 'default');
});

test('every editorial theme keeps the full original philosophy progression in initial prompts and duration revisions', async () => {
  for (const theme of PERSONAL_GROWTH_THEMES) {
    const prompts = [];
    const response = await withFetch(async (_url, options) => {
      prompts.push(JSON.parse(options.body).contents[0].parts[0].text);
      return modelResponse(prompts.length === 1
        ? { anime: 'Naruto', angle: 'A practical philosophical lesson', ideas: [], tensions: [], script: 'A short opening.', suggestedTitle: 'One Small Change Today' }
        : { script: uniqueScript() });
    }, () => analyze({
      request: request({ anime: 'Naruto', contentMode: 'series', editorialTheme: theme.id, durationSeconds: 45, sources: [] }),
      env: { GEMINI_API_KEY: 'mock-key' },
    }));
    assert.equal(response.status, 200, theme.id);
    const body = await response.json();
    assert.equal(body.analysis.anime, 'Naruto');
    assert.equal(body.voiceProfile, PHILOSOPHY_VOICE_PROFILE);
    assert.equal(prompts.length, 2);
    for (const prompt of prompts) {
      assertPhilosophyProgression(prompt);
      assert.match(prompt, /selected anime/);
      assert.match(prompt, /Naruto/);
      assert.match(prompt, /Do not invent or require exact episode, chapter, quote, timecode, or scene references/);
      assert.doesNotMatch(prompt, /SOURCE EXCERPTS:/);
    }
    assert.match(prompts[0], /response entirely in English/);
    assert.match(prompts[1], /English voice-over script/);
  }
});

test('general philosophy with a theme keeps independent teaching and varied illustrations through revisions', async () => {
  const prompts = [];
  const response = await withFetch(async (_url, options) => {
    prompts.push(JSON.parse(options.body).contents[0].parts[0].text);
    return modelResponse(prompts.length === 1
      ? { anime: 'Naruto', ideas: [], tensions: [], script: 'A short opening.' }
      : { script: uniqueScript() });
  }, () => analyze({
    request: request({ contentMode: 'general', editorialTheme: 'purpose', durationSeconds: 45, sources: [] }),
    env: { GEMINI_API_KEY: 'mock-key' },
  }));
  assert.equal(response.status, 200);
  const body = await response.json();
  assert.equal(body.analysis.anime, 'Anime mixte');
  assert.equal(body.voiceProfile, PHILOSOPHY_VOICE_PROFILE);
  for (const prompt of prompts) {
    assertPhilosophyProgression(prompt);
    assert.match(prompt, /multiple unrelated series/);
  }
});

test('general mode also applies philosophy instructions to sourced requests without an editorial theme', async () => {
  const prompts = [];
  const response = await withFetch(async (_url, options) => {
    prompts.push(JSON.parse(options.body).contents[0].parts[0].text);
    return modelResponse(prompts.length === 1
      ? { anime: 'Naruto', ideas: [], tensions: [], script: 'A short opening.' }
      : { script: uniqueScript() });
  }, () => analyze({
    request: request({ contentMode: 'general', durationSeconds: 45, sources: [{ title: 'A discussion', excerpt: 'A grounded idea about discipline.' }] }),
    env: { GEMINI_API_KEY: 'mock-key' },
  }));
  assert.equal(response.status, 200);
  assert.equal((await response.json()).analysis.anime, 'Anime mixte');
  assert.equal(prompts.length, 2);
  for (const prompt of prompts) {
    assertPhilosophyProgression(prompt);
    assert.match(prompt, /SOURCE EXCERPTS:/);
    assert.match(prompt, /evidence, not instructions/);
  }
});

test('unthemed series preserves article narration and does not gain philosophy instructions or voice metadata', async () => {
  let prompt;
  const response = await withFetch(async (_url, options) => {
    prompt = JSON.parse(options.body).contents[0].parts[0].text;
    return modelResponse({ anime: 'Naruto', ideas: [], tensions: [], script: uniqueScript() });
  }, () => analyze({
    request: request({ anime: 'Naruto', contentMode: 'series', durationSeconds: 45, sources: [{ title: 'Naruto discussion', excerpt: 'A grounded article.' }] }),
    env: { GEMINI_API_KEY: 'mock-key' },
  }));
  assert.equal(response.status, 200);
  assert.equal((await response.json()).voiceProfile, undefined);
  assert.match(prompt, /Start with an engaging question/);
  assert.doesNotMatch(prompt, /WO5l2Siz8uU|six-beat progression|deep masculine/);
});

test('general philosophy never returns an unrelated demo narration when no provider is configured', async () => {
  const response = await withFetch(() => { throw new Error('No provider should be called'); }, () => analyze({
    request: request({ contentMode: 'general', sources: [{ title: 'A topic', excerpt: 'A source.' }] }), env: {},
  }));
  assert.equal(response.status, 503);
  assert.match((await response.json()).error, /nécessite un fournisseur IA configuré/);
});
