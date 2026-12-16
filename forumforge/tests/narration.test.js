import test from 'node:test';
import assert from 'node:assert/strict';
import { cleanNarration, MAX_NARRATION_GROUP_WORDS, MAX_NARRATION_REQUEST_CHARACTERS, narrationGroups, splitNarrationByCharacterLimit, splitNarrationGroup } from '../lib/narration.js';

test('both APIs return arrays and accept empty input', () => {
  for (const value of ['', '   ', null, undefined, '\r\n']) {
    assert.deepEqual(cleanNarration(value), []);
    assert.deepEqual(narrationGroups(value), []);
  }
});

test('standalone English and French structural labels never become narration', () => {
  const script = `HOOK\nA community debate is growing.\nCONTEXT\nFans disagree about the ending.\nDEVELOPMENT\nEach side makes different arguments.\nTRANSITION\nBoth sides use the same word.\nCONCLUSION\nWhich interpretation works for you?\nACCROCHE\nCONTEXTE\nDÉVELOPPEMENT\nDEVELOPPEMENT\nINTRODUCTION\nÉTAPE 1: INTRODUCTION`;
  assert.deepEqual(cleanNarration(script), [
    'A community debate is growing.',
    'Fans disagree about the ending.',
    'Each side makes different arguments.',
    'Both sides use the same word.',
    'Which interpretation works for you?',
  ]);
});

test('Markdown headings, bold labels, step titles and numbered labels disappear', () => {
  const script = `# Conclusion\n**Conclusion:**\n## Step 1: Introduction\n**Étape 2 : Développement**\n1. HOOK\n2) CONTEXT\n(3) DEVELOPMENT\nIV. TRANSITION\n5 - CONCLUSION\n[6] CONCLUSION\nA) INTRODUCTION\nA real sentence remains here.`;
  assert.deepEqual(cleanNarration(script), ['A real sentence remains here.']);
});

test('inline labels keep their narration, including Markdown and nested step labels', () => {
  const script = `CONCLUSION: What do you think?\n**HOOK:** This debate matters to fans.\n### CONTEXT: Fans discuss the final chapter.\nStep 1: Introduction: Here is the actual narration.\n2. **DÉVELOPPEMENT :** Les avis divergent sur cette fin.\nÉtape 3 — Conclusion : Que pensez-vous de cette fin ?`;
  assert.deepEqual(cleanNarration(script), [
    'What do you think?',
    'This debate matters to fans.',
    'Fans discuss the final chapter.',
    'Here is the actual narration.',
    'Les avis divergent sur cette fin.',
    'Que pensez-vous de cette fin ?',
  ]);
});

test('real sentences starting with section words are never truncated', () => {
  const script = `In conclusion, this matters.\nConclusion is not always simple.\nContext matters more than ever.\nDevelopment takes time and patience.\nLa conclusion reste un vrai débat.\nStep 1 changes everything for us.\nWe discuss the conclusion: it is disputed.`;
  assert.deepEqual(cleanNarration(script), script.split('\n'));
});

test('multiple inline labels on one line are removed at sentence boundaries', () => {
  assert.deepEqual(cleanNarration('HOOK: Why does this ending divide fans? CONCLUSION: What do you think?'), [
    'Why does this ending divide fans?', 'What do you think?',
  ]);
});

test('Markdown is removed while visible factual text and numbers remain intact', () => {
  const script = '> **Dr. Smith** reported **3.14** dollars in [the U.S.](https://example.com)\n- The result is *important* and `verified`.\n---\nThe expression is 2 * 3 = 6.\nPrices rose by 12.5% in 2024.';
  assert.deepEqual(cleanNarration(script), [
    'Dr. Smith reported 3.14 dollars in the U.S.',
    'The result is important and verified.',
    'The expression is 2 * 3 = 6.',
    'Prices rose by 12.5% in 2024.',
  ]);
});

test('usual English abbreviations, initials, and decimals do not create false sentences', () => {
  assert.deepEqual(cleanNarration('Mr. Smith met Dr. Jones. They discussed the U.S. policy and 3.14 dollars. Prof. Green cited J. R. R. Tolkien. Use e.g. apples and i.e. common fruit. The meeting starts at 5 p.m. today.'), [
    'Mr. Smith met Dr. Jones.',
    'They discussed the U.S. policy and 3.14 dollars.',
    'Prof. Green cited J. R. R. Tolkien.',
    'Use e.g. apples and i.e. common fruit.',
    'The meeting starts at 5 p.m. today.',
  ]);
});

test('an acronym can end a sentence before a clear new sentence', () => {
  assert.deepEqual(cleanNarration('He lives in the U.S. It is a large country. U.S. Congress discussed the report.'), [
    'He lives in the U.S.', 'It is a large country.', 'U.S. Congress discussed the report.',
  ]);
});

test('sentence punctuation retains closing quotes and brackets', () => {
  assert.deepEqual(cleanNarration('She said, "This really matters!" (Does it matter?) « Est-ce vraiment important ? » The answer is still unknown.'), [
    'She said, "This really matters!"', '(Does it matter?)', '« Est-ce vraiment important ? »', 'The answer is still unknown.',
  ]);
  assert.deepEqual(cleanNarration('First sentence ends here. "The next sentence is quoted."'), [
    'First sentence ends here.', '"The next sentence is quoted."',
  ]);
});

test('sentence splitting supports question marks, exclamations, lowercase starts and unpunctuated tails', () => {
  assert.deepEqual(cleanNarration('A first sentence ends here. another sentence begins here! Is the final result ready? This is an unpunctuated ending'), [
    'A first sentence ends here.', 'another sentence begins here!', 'Is the final result ready?', 'This is an unpunctuated ending',
  ]);
});

test('short scripts combine adjacent sentences instead of creating tiny image groups', () => {
  const script = 'This sentence has four words. This second sentence is deliberately much longer and must remain a single image group. Are you really sure?';
  const groups = narrationGroups(script);
  assert.equal(groups.join(' '), cleanNarration(script).join(' '));
  assert.ok(groups.every((group) => (group.match(/\S+/gu) || []).length <= MAX_NARRATION_GROUP_WORDS));
});

test('an array of cleaned sentences is regrouped without adding commas between them', () => {
  const sentences = ['Why does this matter?', 'The answer changes the whole discussion.'];
  assert.deepEqual(narrationGroups(sentences), narrationGroups(sentences.join(' ')));
});

test('sentences of exactly three words or fewer merge with the following sentence', () => {
  assert.deepEqual(narrationGroups('Why? This ending divides the community. Not at all. Fans defend very different readings.'), [
    'Why? This ending divides the community. Not at all. Fans defend very different readings.',
  ]);
});

test('consecutive short sentences attach to the next long sentence', () => {
  assert.deepEqual(narrationGroups('Wait. Why not? Not at all. This is the full explanation.'), [
    'Wait. Why not? Not at all. This is the full explanation.',
  ]);
});

test('a trailing short sentence or chain attaches to the preceding group', () => {
  assert.deepEqual(narrationGroups('Fans disagree about the ending. The debate will continue tomorrow. Why? Not today.'), [
    'Fans disagree about the ending. The debate will continue tomorrow. Why? Not today.',
  ]);
});

test('a script containing only short sentences retains every word in one group', () => {
  assert.deepEqual(narrationGroups('Yes. Why not? Never again.'), ['Yes. Why not? Never again.']);
  assert.deepEqual(narrationGroups('Why?'), ['Why?']);
});

test('word counting handles contractions, French apostrophes, acronyms and decimals', () => {
  assert.deepEqual(narrationGroups("Don't stop now. This argument deserves more context. L'histoire continue encore. Les lecteurs en parlent souvent. U.S. policy matters. The full report explains this. Only 3.14 dollars. The actual amount stays unchanged."), [
    "Don't stop now. This argument deserves more context. L'histoire continue encore. Les lecteurs en parlent souvent.",
    'U.S. policy matters. The full report explains this. Only 3.14 dollars. The actual amount stays unchanged.',
  ]);
});

test('uneven sentence lengths produce phases with similar character counts', () => {
  const script = Array.from({ length: 16 }, (_, index) => index % 3 === 0
    ? 'Une idée change tout.'
    : 'Chaque nouvelle explication ajoute du contexte utile pour comprendre cette histoire vraiment complexe.').join(' ');
  const groups = narrationGroups(script);
  const lengths = groups.map((group) => group.length);
  assert.ok(groups.length > 1);
  assert.ok(groups.every((group) => group.length <= MAX_NARRATION_REQUEST_CHARACTERS));
  assert.ok(groups.every((group) => (group.match(/\S+/gu) || []).length <= MAX_NARRATION_GROUP_WORDS));
  assert.ok(Math.max(...lengths) - Math.min(...lengths) <= 25);
  assert.equal(groups.join(' '), cleanNarration(script).join(' '));
});

test('cleaning is idempotent and grouping preserves the complete cleaned narration', () => {
  const script = '**HOOK:** Why? Fans disagree about the ending.\n# CONCLUSION\nIn conclusion, this matters. Not always.';
  const clean = cleanNarration(script);
  assert.deepEqual(cleanNarration(clean.join(' ')), clean);
  assert.equal(narrationGroups(script).join(' '), clean.join(' '));
});

test('long narration groups are split below the safe word target without losing words', () => {
  const sentence = Array.from({ length: 75 }, (_, index) => `mot${index + 1}`).join(' ') + '.';
  const groups = narrationGroups(sentence);
  assert.ok(groups.length > 1);
  assert.ok(groups.every((group) => (group.match(/\S+/gu) || []).length <= MAX_NARRATION_GROUP_WORDS));
  assert.deepEqual(groups.join(' ').match(/mot\d+/gu), sentence.match(/mot\d+/gu));
});

test('explicit split balances a long narration segment and retains all words', () => {
  const words = Array.from({ length: 20 }, (_, index) => `mot${index + 1}`);
  words[7] += ',';
  const pieces = splitNarrationGroup(words.join(' '), 10);
  assert.ok(pieces.length >= 2);
  const pieceWordCounts = pieces.map((piece) => piece.split(/\s+/u).length);
  assert.ok(pieceWordCounts.every((count) => count <= 10));
  assert.ok(Math.max(...pieceWordCounts) - Math.min(...pieceWordCounts) <= 1);
  assert.equal(pieces.join(' ').match(/mot\d+/gu).length, 20);
});

test('character-limited narration splits at spaces and handles a single oversized token', () => {
  const source = `${'longword '.repeat(25)}${'z'.repeat(205)}`.trim();
  const pieces = splitNarrationByCharacterLimit(source, 180);
  assert.ok(pieces.length >= 3);
  assert.ok(pieces.every((piece) => piece.length <= 180));
  assert.equal(pieces.join('').replace(/\s/gu, ''), source.replace(/\s/gu, ''));
});

test('default TTS chunks stay within the safe provider request character limit', () => {
  const source = 'A long narration sentence. '.repeat(30);
  const pieces = splitNarrationByCharacterLimit(source);
  assert.ok(pieces.length > 1);
  assert.ok(pieces.every((piece) => piece.length <= MAX_NARRATION_REQUEST_CHARACTERS));
});

test('character-limited narration prefers a nearby sentence boundary without changing words', () => {
  const source = `${'A complete thought is spoken clearly. '.repeat(5)}${'A final explanation continues naturally. '.repeat(3)}`;
  const pieces = splitNarrationByCharacterLimit(source, 90, { preferNaturalBoundaries: true });
  assert.ok(pieces.length > 1);
  assert.ok(pieces.every((piece) => piece.length <= 90));
  assert.match(pieces[0], /[.!?]$/u);
  assert.deepEqual(pieces.join(' ').match(/[\p{L}\p{N}]+/gu), source.match(/[\p{L}\p{N}]+/gu));
});
