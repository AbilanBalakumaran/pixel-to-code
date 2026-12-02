import { demoAnalysis, geminiGenerate, json, normalizeAnalysis, parseModelJson } from './_lib.js';

export async function onRequestPost({ request, env }) {
  const body = await request.json().catch(() => ({}));
  const sources = Array.isArray(body.sources) ? body.sources : [];
  if (!sources.length) return json({ error: 'Sélectionnez au moins une source.' }, 400);
  if (!env.GEMINI_API_KEY) return json({ mode: 'demo', analysis: demoAnalysis });
  const sourceText = sources.map((source) => `TITRE: ${source.title}\nEXTRAIT: ${String(source.excerpt || '').slice(0, 1800)}\nURL: ${source.url}`).join('\n\n').slice(0, 12000);
  const prompt = `Tu es un éditeur vidéo spécialisé en analyse de communautés anime. À partir des sources ci-dessous, écris en français une réponse JSON stricte avec les clés angle (string), ideas (tableau de 3 objets label/text), tensions (tableau de 2 objets side/text) et script (string). Le script doit contenir les sections ACCROCHE, CONTEXTE, DÉVELOPPEMENT, TRANSITION et CONCLUSION. N’invente pas de faits absents des extraits, attribue les idées à la communauté et distingue toujours une opinion d’un fait vérifié.\n\n${sourceText}`;
  try {
    const raw = await geminiGenerate(prompt, env.GEMINI_API_KEY, env.GEMINI_MODEL || 'gemini-2.0-flash');
    return json({ mode: 'gemini', analysis: normalizeAnalysis(parseModelJson(raw)) });
  } catch {
    return json({ mode: 'fallback', warning: 'Gemini indisponible, analyse de démonstration affichée.', analysis: demoAnalysis });
  }
}
