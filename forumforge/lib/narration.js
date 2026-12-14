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

/** Split a long spoken segment at a safe word limit, preferring clause breaks. */
export function splitNarrationGroup(text, maxWords = MAX_NARRATION_GROUP_WORDS) {
  const value = String(text || '').trim();
  const words = value.match(/\S+/gu) || [];
  const limit = Math.max(1, Math.floor(Number(maxWords) || MAX_NARRATION_GROUP_WORDS));
  if (words.length <= limit) return value ? [value] : [];

  const chunks = [];
  let start = 0;
  while (start < words.length) {
    let end = Math.min(start + limit, words.length);
    if (end < words.length) {
      const earliestClause = Math.max(start + 1, end - Math.floor(limit * 0.35));
      for (let index = end - 1; index >= earliestClause; index--) {
        if (/[,;:—–]$/u.test(words[index])) {
          end = index + 1;
          break;
        }
      }
    }
    let chunk = words.slice(start, end).join(' ');
    if (end < words.length && !/[.!?,;:…—–]["'’”»\)\]\}]?$/u.test(chunk)) chunk += ',';
    chunks.push(chunk);
    start = end;
  }
  return chunks;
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

/**
 * Return image narration groups as string[]. Normally one sentence per group;
 * every sentence of at most three words attaches to the following sentence.
 * A trailing short sentence (or chain) attaches to the preceding group instead.
 */
export function narrationGroups(script) {
  const groups = [];
  const pending = [];
  for (const sentence of cleanNarration(script)) {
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
  return groups.flatMap((group) => splitNarrationGroup(group));
}
