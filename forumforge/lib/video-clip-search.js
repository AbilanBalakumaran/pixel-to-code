import { resolveVideoMatchPolicy } from './video-clip-selection.js';

const SEARCH_STOP_WORDS = new Set(`
  a about after all also an and are as at be because been before being between both but by can did do does during each for from had has have he her here hers him his how i if in into is it its itself just may might more most my near no nor not of off on once only or other our out over own same she should so some such than that the their theirs them then there these they this those through to too under until up very was we were what when where which while who why will with within without would you your
  le la les un une des du de d d' et ou mais est sont était était été être a au aux avec dans sur sous par pour en vers près proche cette ce ces son sa ses il elle ils elles leur leurs qui que quoi quand comme comment après avant pendant entre depuis
`.trim().split(/\s+/u));

export function buildYoutubeSearchQuery(sentence, anime = '', articleTitle = '', options = {}) {
  const narration = String(sentence || '').replace(/\s+/g, ' ').trim();
  const animeTitle = String(anime || '').replace(/\s+/g, ' ').trim();
  const title = String(articleTitle || '').replace(/\s+/g, ' ').trim();
  const policy = resolveVideoMatchPolicy(options);
  const keywords = [];
  const seen = new Set();
  const addKeywords = (text, limit) => {
    const words = text.match(/[\p{L}\p{N}][\p{L}\p{N}'’-]*/gu) || [];
    for (const word of words) {
      const key = word.normalize('NFKC').toLocaleLowerCase();
      if (key.length < 3 || SEARCH_STOP_WORDS.has(key) || seen.has(key)) continue;
      seen.add(key);
      keywords.push(word);
      if (keywords.length >= limit) break;
    }
  };
  if (policy.strictNarrationMatch) {
    // The exact scene narration is the only source of search terms. Global
    // themes/titles must not replace it; a source title is optional context.
    addKeywords(narration, 10);
    if (!keywords.length) return '';
    const localQuery = keywords.join(' ').slice(0, 100);
    const source = animeTitle.slice(0, Math.max(0, 119 - localQuery.length));
    return [localQuery, source].filter(Boolean).join(' ');
  }
  addKeywords(title, 4);
  addKeywords(narration, 10);
  /*
   * The title establishes the editorial subject; the narration then narrows
   * the search to the exact scene idea. Without a title, keep the historical
   * query shape unchanged for callers and tests.
   */
  if (!title) {
    keywords.length = 0;
    seen.clear();
    addKeywords(narration, 6);
  }
  // Short semantic queries are more effective than sending a full narration
  // sentence. Keep the anime title as context, but search content keywords
  // alone as a fallback when the title has no Creative Commons results.
  return [...(animeTitle ? [animeTitle] : []), ...keywords].join(' ').slice(0, 120);
}

export async function searchYoutubeVideos({ sentence, anime, articleTitle = '', contentMode, editorialTheme, matchMode, strictNarrationMatch, apiKey, creativeCommonsOnly = false, fetchImpl = fetch }) {
  const policy = resolveVideoMatchPolicy({ contentMode, editorialTheme, matchMode, strictNarrationMatch });
  const resultContext = { sentence: String(sentence || '').trim(), ...policy };
  if (!apiKey) return { status: 'unavailable', videos: [], ...resultContext, error: 'YOUTUBE_API_KEY non configurée.' };
  const query = buildYoutubeSearchQuery(sentence, anime, articleTitle, policy);
  if (!query) return { status: 'success', videos: [], query, ...resultContext, noMatchReason: 'insufficient_narration' };
  const params = new URLSearchParams({
    part: 'snippet',
    type: 'video',
    q: query,
    maxResults: '5',
    order: 'relevance',
    videoEmbeddable: 'true',
    videoSyndicated: 'true',
    videoDuration: 'short',
    key: apiKey,
  });
  if (creativeCommonsOnly) params.set('videoLicense', 'creativeCommon');
  const response = await fetchImpl(`https://www.googleapis.com/youtube/v3/search?${params}`);
  if (!response.ok) throw new Error(`YouTube API ${response.status}`);
  const data = await response.json();
  return {
    status: 'success',
    query,
    ...resultContext,
    videos: (data.items || []).map((item) => ({
      id: item.id?.videoId || '',
      title: String(item.snippet?.title || '').replace(/<[^>]+>/g, ''),
      channel: String(item.snippet?.channelTitle || ''),
      channelTitle: String(item.snippet?.channelTitle || ''),
      thumbnail: item.snippet?.thumbnails?.medium?.url || item.snippet?.thumbnails?.default?.url || '',
      url: item.id?.videoId ? `https://www.youtube.com/watch?v=${item.id.videoId}` : '',
      license: creativeCommonsOnly ? 'creativeCommon' : 'unknown',
      // A search hit is a candidate, not a verified passage or a rights check.
      verification: 'unverified',
      strictlyEligible: false,
    })).filter((item) => item.id && item.url),
  };
}

export async function verifyYoutubeCreativeCommons(videoUrl, apiKey, fetchImpl = fetch) {
  if (!apiKey) return false;
  let id = '';
  try {
    const url = new URL(String(videoUrl || ''));
    id = url.hostname === 'youtu.be' ? url.pathname.slice(1) : url.searchParams.get('v') || '';
  } catch { return false; }
  if (!/^[\w-]{6,20}$/.test(id)) return false;
  const params = new URLSearchParams({ part: 'status', id, key: apiKey });
  const response = await fetchImpl(`https://www.googleapis.com/youtube/v3/videos?${params}`);
  if (!response.ok) throw new Error(`YouTube licence check ${response.status}`);
  const body = await response.json();
  return body.items?.[0]?.status?.license === 'creativeCommon';
}
