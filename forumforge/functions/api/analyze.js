import { demoAnalysis, geminiGenerate, json, normalizeAnalysis, parseModelJson } from './_lib.js';

export async function onRequestPost({ request, env }) {
  const body = await request.json().catch(() => ({}));
  const sources = Array.isArray(body.sources) ? body.sources : [];
  if (!sources.length) return json({ error: 'Sélectionnez au moins une source.' }, 400);
  if (!env.GEMINI_API_KEY) return json({ mode: 'demo', analysis: demoAnalysis });
  const sourceText = sources.map((source) => `TITRE: ${source.title}\nEXTRAIT: ${String(source.excerpt || '').slice(0, 1800)}\nURL: ${source.url}`).join('\n\n').slice(0, 12000);
  const prompt = `You are a video editor specialized in anime community discussions. Using the sources below, write a strict JSON response entirely in English with the keys anime (string), angle (string), ideas (array of 3 label/text objects), tensions (array of 2 side/text objects) and script (string). The script must contain the sections HOOK, CONTEXT, DEVELOPMENT, TRANSITION and CONCLUSION. Do not invent facts absent from the excerpts, attribute ideas to the community, and distinguish opinions from verified facts.\n\n${sourceText}`;
  try {
    const raw = await geminiGenerate(prompt, env.GEMINI_API_KEY, env.GEMINI_MODEL || 'gemini-2.0-flash');
    return json({ mode: 'gemini', analysis: normalizeAnalysis(parseModelJson(raw)) });
  } catch {
    return json({ mode: 'fallback', warning: 'Gemini indisponible, analyse de démonstration affichée.', analysis: demoAnalysis });
  }
}
