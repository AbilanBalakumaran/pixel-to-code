import { json } from './_lib.js';

const MAX_CANDIDATES = 12;
const MAX_IMAGE_BYTES = 1024 * 1024;
const MAX_CONCURRENT = 3;
const PREVIEW_PATH = /^\/data\/preview\/[a-f0-9]{32}\.jpg$/i;
const MIME_TYPE = 'image/jpeg';
const PROMPT = `Inspect only the actual pixels in this anime preview image; ignore the filename and metadata. Decide whether the frame shows either (A) a clearly recognizable close-up of an anime character's face, or (B) at least two distinguishable characters in a wide/distant composition who are visibly oriented toward or acting on each other. Apparent face-to-face conversation, fighting, embracing, and handing something to each other count as interaction; characters merely sharing a background without attending to each other do not. A landscape, scenery, effects-only frame, object-only image, tiny indistinguishable figures, or a single full-body character without interaction does NOT qualify. Judge at the displayed preview size; do not reject a clear interaction only because the characters are small in the frame. Return JSON only with this exact shape: {"characterVisible":false,"closeUpFace":false,"distantInteraction":false,"sceneryOnly":false,"confidence":0.0}. Set confidence from 0 to 1. Only mark a composition true when the pixels support it.`;

function safePreviewUrl(value) {
  try {
    const url = new URL(String(value || ''));
    if (url.protocol !== 'https:' || url.hostname !== 'www.sakugabooru.com' || url.username || url.password || url.port || url.search || url.hash || !PREVIEW_PATH.test(url.pathname)) return null;
    return url;
  } catch { return null; }
}

function base64(bytes) {
  let binary = '';
  for (let offset = 0; offset < bytes.length; offset += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(offset, Math.min(offset + 0x8000, bytes.length)));
  }
  return btoa(binary);
}

async function readLimitedImage(response) {
  const reader = response.body?.getReader();
  if (!reader) return null;
  const chunks = [];
  let length = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    length += value.byteLength;
    if (length > MAX_IMAGE_BYTES) {
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }
  const bytes = new Uint8Array(length);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return bytes;
}

async function analyzePreview(previewUrl, env, fetchImpl, diagnostics) {
  const url = safePreviewUrl(previewUrl);
  if (!url) return null;
  const imageResponse = await fetchImpl(url.href, {
    redirect: 'manual',
    headers: { Accept: 'image/jpeg,image/png,image/webp', 'User-Agent': 'ForumForge thumbnail verifier' },
    signal: AbortSignal.timeout(7000),
  });
  if (!imageResponse.ok || (imageResponse.status >= 300 && imageResponse.status < 400)) {
    diagnostics.previewHttpRejected++;
    return null;
  }
  const mimeType = (imageResponse.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
  if (mimeType !== MIME_TYPE) {
    diagnostics.previewMimeRejected++;
    return null;
  }
  const declaredLength = Number(imageResponse.headers.get('content-length'));
  if (Number.isFinite(declaredLength) && declaredLength > MAX_IMAGE_BYTES) {
    diagnostics.invalidImage++;
    return null;
  }
  const bytes = await readLimitedImage(imageResponse);
  if (!bytes || bytes.length < 3 || bytes[0] !== 0xff || bytes[1] !== 0xd8 || bytes[2] !== 0xff) {
    diagnostics.invalidImage++;
    return null;
  }
  diagnostics.imagesReady++;

  const supportedModels = ['gemini-3.8-flash', 'gemini-3.6-flash', 'gemini-3.5-flash-lite'];
  const configuredModel = String(env.GEMINI_MODEL || '').trim().replace(/^models\//, '');
  const preferredModel = supportedModels.includes(configuredModel) ? configuredModel : 'gemini-3.6-flash';
  const models = [preferredModel, ...supportedModels.filter((model) => model !== preferredModel)];
  const payloadBody = JSON.stringify({
    contents: [{ parts: [{ text: PROMPT }, { inlineData: { mimeType, data: base64(bytes) } }] }],
    generationConfig: { temperature: 0, maxOutputTokens: 120, responseMimeType: 'application/json' },
  });
  let response;
  let responseModel;
  for (const model of models) {
    response = await fetchImpl(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': env.GEMINI_API_KEY },
      body: payloadBody,
      signal: AbortSignal.timeout(12000),
    });
    diagnostics.geminiAttempts.push({ model, status: response.status });
    if (response.ok) diagnostics.geminiResponses++;
    else diagnostics.geminiHttpFailures++;
    if (response.ok) responseModel = model;
    if (response.ok || ![400, 404, 429, 500, 502, 503, 504].includes(response.status)) break;
  }
  if (!response?.ok) {
    throw new Error(`Gemini Vision ${response?.status || 503}`);
  }
  const payload = await response.json();
  const text = payload.candidates?.[0]?.content?.parts?.map((part) => part.text || '').join('') || '';
  diagnostics.modelResults.push({
    model: responseModel,
    candidateCount: Array.isArray(payload.candidates) ? payload.candidates.length : 0,
    finishReason: String(payload.candidates?.[0]?.finishReason || ''),
    promptBlockReason: String(payload.promptFeedback?.blockReason || ''),
    textLength: text.length,
    textLooksJson: /^\s*(?:```(?:json)?\s*)?\{/.test(text),
  });
  let verdict;
  try { verdict = JSON.parse(text.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '').trim()); }
  catch {
    diagnostics.invalidModelJson++;
    return null;
  }
  const confidence = Number(verdict.confidence ?? verdict.visualConfidence);
  const characterVisible = verdict.characterVisible === true || verdict.character_visible === true;
  const closeUpFace = verdict.closeUpFace === true || verdict.close_up_face === true;
  const distantInteraction = verdict.distantInteraction === true || verdict.distant_interaction === true;
  if (!characterVisible || verdict.sceneryOnly === true || verdict.scenery_only === true || !Number.isFinite(confidence) || confidence < 0.8 || confidence > 1) {
    diagnostics.visualRejected++;
    return null;
  }
  if (closeUpFace) return 'Gros plan visage';
  if (distantInteraction) return 'Interaction en plan éloigné';
  diagnostics.visualRejected++;
  return null;
}

export async function onRequestPost({ request, env = {} }) {
  let body;
  try { body = await request.json(); }
  catch { return json({ error: 'Corps de requête JSON invalide.' }, 400); }
  if (!env.GEMINI_API_KEY) return json({ error: 'La validation visuelle est indisponible : Gemini n’est pas configuré.' }, 503);
  if (!Array.isArray(body?.candidates) || body.candidates.length > MAX_CANDIDATES) {
    return json({ error: `Envoyez au maximum ${MAX_CANDIDATES} aperçus à valider.` }, 400);
  }

  const candidates = [];
  const seen = new Set();
  for (const candidate of body.candidates) {
    const id = String(candidate?.id || '').slice(0, 64);
    if (!/^\d+$/.test(id) || !safePreviewUrl(candidate?.previewUrl) || seen.has(id)) continue;
    seen.add(id);
    candidates.push({ id, previewUrl: candidate.previewUrl });
  }
  const fetchImpl = env.fetch || fetch;
  const eligible = [];
  const diagnostics = { previewHttpRejected: 0, previewMimeRejected: 0, invalidImage: 0, imagesReady: 0, geminiResponses: 0, geminiHttpFailures: 0, geminiAttempts: [], modelResults: [], invalidModelJson: 0, visualRejected: 0, errors: 0 };
  let cursor = 0;
  const worker = async () => {
    while (cursor < candidates.length) {
      const candidate = candidates[cursor++];
      try {
        const visualCue = await analyzePreview(candidate.previewUrl, env, fetchImpl, diagnostics);
        if (visualCue) {
          diagnostics.approved = (diagnostics.approved || 0) + 1;
          eligible.push({ id: candidate.id, visualCue });
        }
      } catch (error) {
        diagnostics.errors++;
        console.warn('[thumbnail-visuals]', String(error?.message || error).slice(0, 180));
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(MAX_CONCURRENT, candidates.length) }, worker));
  const originalOrder = new Map(candidates.map((candidate, index) => [candidate.id, index]));
  eligible.sort((left, right) => originalOrder.get(left.id) - originalOrder.get(right.id));
  return json({ eligible, checked: candidates.length, ...(body.diagnostics === true ? { diagnostics } : {}) }, 200);
}
