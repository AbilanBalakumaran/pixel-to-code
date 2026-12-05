const DEFAULT_MIN_CLIP_SECONDS = 2;
const DEFAULT_MAX_CLIP_SECONDS = 8;

export const VIDEO_MATCH_SCHEMA = {
  type: 'object',
  properties: {
    matches: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          start: { type: 'number', description: 'Start time in seconds.' },
          end: { type: 'number', description: 'End time in seconds.' },
          score: { type: 'number', description: 'Visual relevance score from 0 to 1.' },
          description: { type: 'string', description: 'What is visibly happening in the clip.' },
          reason: { type: 'string', description: 'Why the clip illustrates the requested sentence.' },
          visualQuality: { type: 'string', description: 'high, medium, or low.' },
        },
        required: ['start', 'end', 'score', 'description', 'reason', 'visualQuality'],
      },
    },
  },
  required: ['matches'],
};

export function isPublicYoutubeUrl(value) {
  try {
    const url = new URL(String(value || '').trim());
    const hostname = url.hostname.toLowerCase().replace(/^www\./, '');
    return url.protocol === 'https:'
      && (hostname === 'youtube.com' || hostname === 'm.youtube.com' || hostname === 'youtu.be')
      && (hostname === 'youtu.be' ? url.pathname.length > 1 : url.pathname === '/watch' && url.searchParams.has('v'));
  } catch {
    return false;
  }
}

function numberOrNull(value) {
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

export function normalizeVideoMatches(value, durationSeconds, options = {}) {
  const minSeconds = Number(options.minSeconds || DEFAULT_MIN_CLIP_SECONDS);
  const maxSeconds = Number(options.maxSeconds || DEFAULT_MAX_CLIP_SECONDS);
  const duration = numberOrNull(durationSeconds);
  const rawMatches = Array.isArray(value?.matches) ? value.matches : [];

  return rawMatches
    .map((match) => {
      const start = numberOrNull(match?.start);
      const rawEnd = numberOrNull(match?.end);
      if (start === null || rawEnd === null) return null;
      const safeStart = Math.max(0, start);
      const safeEnd = duration === null ? rawEnd : Math.min(duration, rawEnd);
      const clipDuration = safeEnd - safeStart;
      const score = numberOrNull(match?.score);
      if (safeEnd <= safeStart || clipDuration < minSeconds || clipDuration > maxSeconds) return null;
      if (score === null || score < 0 || score > 1) return null;
      return {
        start: Number(safeStart.toFixed(3)),
        end: Number(safeEnd.toFixed(3)),
        score: Number(score.toFixed(3)),
        description: String(match?.description || '').trim().slice(0, 500),
        reason: String(match?.reason || '').trim().slice(0, 500),
        visualQuality: ['high', 'medium', 'low'].includes(String(match?.visualQuality || '').toLowerCase())
          ? String(match.visualQuality).toLowerCase()
          : 'unknown',
      };
    })
    .filter(Boolean)
    .filter((match) => match.description && match.reason)
    .sort((left, right) => right.score - left.score)
    .slice(0, 3);
}

function parseJson(value) {
  const cleaned = String(value || '').replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();
  const start = cleaned.indexOf('{');
  const end = cleaned.lastIndexOf('}');
  if (start < 0 || end <= start) throw new Error('Gemini video response is not JSON.');
  return JSON.parse(cleaned.slice(start, end + 1));
}

function buildPrompt(sentence, durationSeconds) {
  const durationHint = Number.isFinite(Number(durationSeconds)) ? `The video duration is ${Number(durationSeconds)} seconds.` : 'The video duration is unknown.';
  return `You are selecting B-roll for a video editor.\n\nTarget narration sentence:\n${JSON.stringify(String(sentence).trim())}\n\n${durationHint}\nFind up to 3 visually useful moments in the supplied public YouTube video that illustrate the sentence. Inspect both visuals and audio, but reject moments that only contain a matching spoken word with no useful image. Prefer self-contained clips between 2 and 8 seconds. Return start and end in seconds, not MM:SS. Return an empty matches array when the video is not relevant. Be conservative: never invent timestamps, and do not include logos, black frames, watermarks, or low-quality footage unless unavoidable. Return JSON only.`;
}

function modelCandidates(env = {}) {
  const configured = [env.GEMINI_VIDEO_MODEL, env.GEMINI_MODEL, env.GEMINI_FALLBACK_MODEL, 'gemini-2.5-flash', 'gemini-2.0-flash'];
  return [...new Set(configured.map((model) => String(model || '').trim()).filter(Boolean))];
}

async function requestGemini({ apiKey, model, videoUrl, sentence, durationSeconds, fetchImpl = fetch }) {
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
  const response = await fetchImpl(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [{
        role: 'user',
        parts: [
          { file_data: { file_uri: videoUrl, mime_type: 'video/mp4' } },
          { text: buildPrompt(sentence, durationSeconds) },
        ],
      }],
      generationConfig: {
        temperature: 0.15,
        responseMimeType: 'application/json',
        responseSchema: VIDEO_MATCH_SCHEMA,
      },
    }),
  });
  if (!response.ok) throw new Error(`Gemini ${model} returned ${response.status}`);
  const data = await response.json();
  const text = data.candidates?.[0]?.content?.parts?.map((part) => part.text || '').join('') || '';
  return normalizeVideoMatches(parseJson(text), durationSeconds);
}

export async function analyzeYoutubeVideo({ videoUrl, sentence, durationSeconds, env = {}, fetchImpl = fetch }) {
  if (!isPublicYoutubeUrl(videoUrl)) throw new Error('Une URL YouTube publique valide est requise.');
  if (!String(sentence || '').trim()) throw new Error('Une phrase du script est requise.');
  if (!env.GEMINI_API_KEY) return { status: 'unavailable', matches: [], attempts: [], error: 'GEMINI_API_KEY non configurée.' };

  const attempts = [];
  for (const model of modelCandidates(env)) {
    try {
      const matches = await requestGemini({ apiKey: env.GEMINI_API_KEY, model, videoUrl, sentence, durationSeconds, fetchImpl });
      attempts.push({ provider: 'gemini', model, status: 'success', matchCount: matches.length });
      return { status: 'success', provider: 'gemini', model, matches, attempts };
    } catch (error) {
      attempts.push({ provider: 'gemini', model, status: 'failed', error: String(error?.message || error).slice(0, 240) });
    }
  }
  return { status: 'failed', provider: 'gemini', matches: [], attempts, error: 'Aucun modèle Gemini vidéo disponible.' };
}

export { buildPrompt, modelCandidates };
