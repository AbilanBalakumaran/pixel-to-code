// Keep narration independent of UI, speech providers, and image generation.
const SECTION = '(?:hook|context|development|transition|conclusion|accroche|contexte|d[ée]veloppement|introduction|intro|outro|body|ending|call\\s+to\\s+action|cta)';
const SECTION_ONLY = new RegExp(`^${SECTION}\\s*[:：]?$`, 'iu');
const SECTION_PREFIX = new RegExp(`^${SECTION}\\s*[:：]\\s*`, 'iu');
const STEP_PREFIX = /^(?:step|[ée]tape)\s+(?:\d+|[ivxlcdm]+)(?:\s*[:：.)–—-]\s*|\s*$)/iu;
const TITLES = new Set(['mr.', 'mrs.', 'ms.', 'dr.', 'prof.', 'sr.', 'jr.', 'st.', 'rev.', 'hon.', 'fr.', 'm.', 'mme.', 'mlle.']);
const ABBREVIATIONS = new Set(['e.g.', 'i.e.', 'etc.', 'vs.', 'cf.', 'approx.', 'fig.', 'figs.', 'vol.', 'no.', 'nos.', 'inc.', 'ltd.', 'co.', 'corp.', 'dept.', 'a.m.', 'p.m.']);
const SENTENCE_START = /^(?:I|He|She|It|We|You|They|This|That|These|Those|The|A|An|But|And|However|There|Why|What|How|In|On|After|Before|Meanwhile|Next|Il|Elle|Ils|Elles|Nous|Vous|Ce|Cette|Ces|Le|La|Les|Un|Une|Mais|Pourquoi|Comment)\b/u;
const CLOSER = /["'’”»\)\]\}]/u;
export const MAX_NARRATION_SEGMENT_SECONDS = 20;
export const MAX_NARRATION_GROUP_WORDS = 30;
export const MAX_NARRATION_REQUEST_CHARACTERS = 160;
const TARGET_NARRATION_GROUP_CHARACTERS = 150;
const MAX_NARRATION_GROUP_CHARACTERS = MAX_NARRATION_REQUEST_CHARACTERS;

function stripMarkdown(line) {
  return line
    .replace(/^\s*```.*$|^\s*~~~.*$/u, '')
    .replace(/^\s*(?:[-*_]\s*){3,}$|^\s*={3,}\s*$/u, '')
    .replace(/^\s*(?:>\s*)+/u, '')
    .replace(/^\s{0,3}#{1,6}\s+/u, '')
    .replace(/\s+#{1,6}\s*$/u, '')
    .replace(/^\s*[-+*]\s+/u, '')
    .replace(/^\s*(?:\d+[.)]|\(\d+\)|[ivxlcdm]+[.)])\s+/iu, '')
    .replace(/!?\[([^\]]+)\]\([^\n]*?\)/gu, '$1')
    .replace(/!?\[([^\]]+)\]\[[^\]]*\]/gu, '$1')
    .replace(/<((?:https?:\/\/|mailto:)[^>]+)>/gu, '$1')
    .replace(/(\*\*|__|~~)(?=\S)(.+?)\1/gu, '$2')
    .replace(/(^|[\s(])([*_])(?=\S)(.+?)\2(?=$|[\s.,!?;:)])/gu, '$1$3')
    .replace(/(`+)([^`]+)\1/gu, '$2')
    .replace(/\\([\\`*_{}\[\]()#+.!>~-])/gu, '$1')
    .trim();
}

function stripLabels(line) {
  let text = line.trim();
  // Alternate numbering styles are labels only when followed by a section or step.
  const numbered = text.match(/^(?:\d+\s*[:：–—-]|\[\d+\]|[a-z][.)])\s+(.+)$/iu);
  if (numbered && (SECTION_ONLY.test(numbered[1]) || SECTION_PREFIX.test(numbered[1]) || STEP_PREFIX.test(numbered[1]))) {
    text = numbered[1];
  }
  while (text) {
    if (SECTION_ONLY.test(text)) return '';
    const next = text.replace(STEP_PREFIX, '').replace(SECTION_PREFIX, '').trim();
    if (next === text) break;
    text = next;
  }
  return text;
}

function isAbbreviation(text, position, nextText) {
  if (/\d/u.test(text[position - 1] || '') && /\d/u.test(text[position + 1] || '')) return true;
  const word = text.slice(0, position + 1).match(/(?:\p{L}+\.)+$/u)?.[0];
  if (!word || !nextText) return false;
  const lower = word.toLowerCase();
  if (TITLES.has(lower)) return true;
  // Initials and dotted acronyms remain intact before names (J. R. R. Tolkien,
  // U.S. Congress). A clear sentence starter can still follow an acronym.
  if (/^(?:\p{L}\.)+$/u.test(word)) {
    if (lower === 'e.g.' || lower === 'i.e.') return true;
    return word.length === 2 || !SENTENCE_START.test(nextText);
  }
  if (!ABBREVIATIONS.has(lower)) return false;
  if (lower === 'a.m.' || lower === 'p.m.') return !SENTENCE_START.test(nextText);
  return !/^\p{Lu}/u.test(nextText);
}

function sentences(text) {
  const result = [];
  let start = 0;
  for (let index = 0; index < text.length; index++) {
    if (!/[.!?]/u.test(text[index])) continue;
    let end = index + 1;
    while (/[.!?]/u.test(text[end] || '')) end++;
    // Quotes/brackets belong to the sentence they close, including French
    // typography with a space before the closing guillemet.
    while (end < text.length) {
      if (CLOSER.test(text[end])) {
        end++;
        continue;
      }
      const gap = text.slice(end).match(/^\s+(?=[’”»\)\]\}])/u);
      if (!gap) break;
      end += gap[0].length;
    }
    const nextText = text.slice(end).trimStart().replace(/^["'‘“«(\[]+/u, '');
    if (text[index] === '.' && end === index + 1 && isAbbreviation(text, index, nextText)) continue;
    // Do not split decimal numbers, domains, or the internal dots in U.S.
    if (end < text.length && !/\s/u.test(text[end]) && text[index] === '.') continue;
    const sentence = stripLabels(text.slice(start, end));
    if (sentence) result.push(sentence);
    start = end;
    index = end - 1;
  }
  const remainder = stripLabels(text.slice(start));
  if (remainder) result.push(remainder);
  return result;
}

/**
 * Return clean, spoken sentences as string[]. Section labels are removed only
 * when they occupy a whole line/sentence or have an explicit colon. Real prose
 * such as "In conclusion, ..." and "Conclusion is not always simple." survives.
 * Join the returned array with a space for a single voice-over string.
 */
export function cleanNarration(script) {
  if (script == null) return [];
  const text = String(script)
    .replace(/\r\n?/gu, '\n')
    .split('\n')
    .map((line) => stripLabels(stripMarkdown(line)))
    .filter(Boolean)
    .join(' ')
    .replace(/\s+/gu, ' ')
    .trim();
  return text ? sentences(text) : [];
}

function wordCount(sentence) {
  // Apostrophes, hyphens, decimals and dotted acronyms do not inflate the count.
  return (sentence.match(/[\p{L}\p{N}]+(?:[’'.-][\p{L}\p{N}]+)*/gu) || []).length;
}

/** Split a long spoken segment into similarly sized chunks under a safe word limit. */
export function splitNarrationGroup(text, maxWords = MAX_NARRATION_GROUP_WORDS) {
  const value = String(text || '').trim();
  const words = value.match(/\S+/gu) || [];
  const limit = Math.max(1, Math.floor(Number(maxWords) || MAX_NARRATION_GROUP_WORDS));
  if (words.length <= limit && value.length <= MAX_NARRATION_GROUP_CHARACTERS) return value ? [value] : [];
  const targetGroupCount = Math.max(Math.ceil(words.length / limit), Math.ceil(value.length / MAX_NARRATION_GROUP_CHARACTERS));
  const chunks = balanceNarrationGroups(words, limit, targetGroupCount, MAX_NARRATION_GROUP_CHARACTERS - 1);
  return chunks.map((chunk, index) => index < chunks.length - 1 && !/[.!?,;:…—–]["'’”»\)\]\}]?$/u.test(chunk)
    ? `${chunk},`
    : chunk);
}

/** Split narration at word boundaries while respecting a provider character limit. */
export function splitNarrationByCharacterLimit(text, maxCharacters = MAX_NARRATION_REQUEST_CHARACTERS, { preferNaturalBoundaries = false } = {}) {
  const value = String(text || '').trim();
  const limit = Math.max(1, Math.floor(Number(maxCharacters) || MAX_NARRATION_REQUEST_CHARACTERS));
  if (!value) return [];
  const words = value.match(/\S+/gu) || [];
  const chunks = [];
  if (!preferNaturalBoundaries) {
    let current = '';
    for (const word of words) {
      if (word.length > limit) {
        if (current) chunks.push(current);
        current = '';
        for (let offset = 0; offset < word.length; offset += limit) chunks.push(word.slice(offset, offset + limit));
        continue;
      }
      const next = current ? `${current} ${word}` : word;
      if (current && next.length > limit) {
        chunks.push(current);
        current = word;
      } else current = next;
    }
    if (current) chunks.push(current);
    return chunks;
  }
  let start = 0;
  while (start < words.length) {
    let end = start;
    let length = 0;
    while (end < words.length) {
      const nextLength = length + (end > start ? 1 : 0) + words[end].length;
      if (nextLength > limit) break;
      length = nextLength;
      end++;
    }
    if (end === words.length) {
      chunks.push(words.slice(start).join(' '));
      break;
    }
    if (end === start) {
      const oversized = words[start];
      for (let offset = 0; offset < oversized.length; offset += limit) chunks.push(oversized.slice(offset, offset + limit));
      start++;
      continue;
    }

    const sentenceBreaks = [];
    const clauseBreaks = [];
    for (let index = start; index < end; index++) {
      const token = words[index].replace(/["'’”»)}\]]+$/u, '');
      const nextWord = words[index + 1] || '';
      if (/[!?…]+$/u.test(token) || (/\.$/u.test(token) && !isAbbreviation(`${token} ${nextWord}`, token.length - 1, nextWord))) {
        sentenceBreaks.push(index + 1);
      } else if (/[,;:—–]$/u.test(token)) {
        clauseBreaks.push(index + 1);
      }
    }
    const minimumNaturalChunkLength = Math.ceil(limit * 0.55);
    const naturalBreak = [...sentenceBreaks.reverse(), ...clauseBreaks.reverse()].find((candidate) => words.slice(start, candidate).join(' ').length >= minimumNaturalChunkLength);
    const boundary = naturalBreak || end;
    chunks.push(words.slice(start, boundary).join(' '));
    start = boundary;
  }
  return chunks;
}

function balanceNarrationGroups(groups, maxWords = MAX_NARRATION_GROUP_WORDS, requestedGroupCount, maxCharacters = MAX_NARRATION_GROUP_CHARACTERS) {
  if (groups.length < 2) return groups;

  const wordLimit = Math.max(1, Math.floor(Number(maxWords) || MAX_NARRATION_GROUP_WORDS));
  const characterLimit = Math.max(1, Math.floor(Number(maxCharacters) || MAX_NARRATION_GROUP_CHARACTERS));
  const words = groups.map(wordCount);
  const characters = groups.map((group) => group.length);
  let minimumGroupCount = 0;
  let currentWords = 0;
  let currentCharacters = 0;
  for (let index = 0; index < groups.length; index++) {
    const count = words[index];
    const nextCharacters = currentCharacters + characters[index] + (currentWords ? 1 : 0);
    if (currentWords && (currentWords + count > wordLimit || nextCharacters > characterLimit)) {
      minimumGroupCount++;
      currentWords = 0;
      currentCharacters = 0;
    }
    currentWords += count;
    currentCharacters += characters[index] + (currentWords > count ? 1 : 0);
  }
  if (currentWords) minimumGroupCount++;
  const groupLimit = Math.min(groups.length, Math.max(minimumGroupCount, requestedGroupCount || minimumGroupCount));
  if (groupLimit === groups.length) return groups;

  const totalCharacters = characters.reduce((sum, count) => sum + count, 0) + groups.length - groupLimit;
  const targetCharacters = totalCharacters / groupLimit;
  const wordPrefix = [0];
  const characterPrefix = [0];
  for (let index = 0; index < groups.length; index++) {
    wordPrefix.push(wordPrefix[index] + words[index]);
    characterPrefix.push(characterPrefix[index] + characters[index]);
  }

  const costs = Array.from({ length: groupLimit + 1 }, () => Array(groups.length + 1).fill(Infinity));
  const previous = Array.from({ length: groupLimit + 1 }, () => Array(groups.length + 1).fill(-1));
  costs[0][0] = 0;
  for (let groupCount = 1; groupCount <= groupLimit; groupCount++) {
    const firstEnd = groupCount;
    const lastEnd = groups.length - (groupLimit - groupCount);
    for (let end = firstEnd; end <= lastEnd; end++) {
      for (let start = end - 1; start >= groupCount - 1; start--) {
        const groupWords = wordPrefix[end] - wordPrefix[start];
        if (groupWords > wordLimit) break;
        if (!Number.isFinite(costs[groupCount - 1][start])) continue;
        const groupCharacters = characterPrefix[end] - characterPrefix[start] + end - start - 1;
        if (groupCharacters > characterLimit) break;
        const deviation = groupCharacters - targetCharacters;
        const cost = costs[groupCount - 1][start] + deviation * deviation;
        if (cost < costs[groupCount][end]) {
          costs[groupCount][end] = cost;
          previous[groupCount][end] = start;
        }
      }
    }
  }

  const balanced = [];
  let end = groups.length;
  for (let groupCount = groupLimit; groupCount > 0; groupCount--) {
    const start = previous[groupCount][end];
    if (start < 0) return groups;
    balanced.push(groups.slice(start, end).join(' '));
    end = start;
  }
  return balanced.reverse();
}

/**
 * Return narration groups as string[]. Short sentences attach to their
 * neighbours, then adjacent groups are balanced by character count without
 * exceeding the safe word or character limits for one phase.
 */
export function narrationGroups(script) {
  const groups = [];
  const pending = [];
  const source = Array.isArray(script) ? script.join(' ') : script;
  for (const sentence of cleanNarration(source)) {
    pending.push(sentence);
    if (wordCount(sentence) > 3) {
      groups.push(pending.join(' '));
      pending.length = 0;
    }
  }
  if (pending.length) {
    const trailing = pending.join(' ');
    if (groups.length) groups[groups.length - 1] += ` ${trailing}`;
    else groups.push(trailing);
  }
  const chunks = groups.flatMap((group) => splitNarrationGroup(group));
  const totalCharacters = chunks.reduce((total, group) => total + group.length, 0);
  const targetGroupCount = Math.ceil(totalCharacters / TARGET_NARRATION_GROUP_CHARACTERS);
  return balanceNarrationGroups(chunks, MAX_NARRATION_GROUP_WORDS, targetGroupCount, MAX_NARRATION_GROUP_CHARACTERS);
}
