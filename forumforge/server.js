import express from 'express';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createServer as createViteServer } from 'vite';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
const port = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

app.use(express.json({ limit: '4mb' }));

const demoSources = [
  {
    id: 'reddit-01',
    title: 'La vraie question derrière la fin de Jujutsu Kaisen',
    domain: 'reddit.com/r/anime',
    url: 'https://www.reddit.com/r/anime/',
    excerpt: 'Les lecteurs opposent la cohérence émotionnelle de la conclusion à la logique des règles établies par le manga.',
    date: 'il y a 2 jours',
    type: 'Forum',
  },
  {
    id: 'myanimelist-02',
    title: 'Pourquoi cette décision divise autant les fans ?',
    domain: 'myanimelist.net/forum',
    url: 'https://myanimelist.net/forum/',
    excerpt: 'Un échange très suivi confronte les arguments sur le rythme, la mise en scène et les attentes construites pendant l’arc final.',
    date: 'il y a 5 jours',
    type: 'Forum',
  },
  {
    id: 'anilist-03',
    title: 'Théories et contre-théories sur le dernier épisode',
    domain: 'anilist.co',
    url: 'https://anilist.co/forum/',
    excerpt: 'La communauté compare plusieurs lectures de la scène finale et repère les indices qui soutiennent chaque interprétation.',
    date: 'il y a 1 semaine',
    type: 'Discussion',
  },
  {
    id: 'youtube-04',
    title: 'Les détails que la discussion oublie peut-être',
    domain: 'youtube.com/comments',
    url: 'https://www.youtube.com/',
    excerpt: 'Dans les commentaires, une minorité rappelle le contexte de production et propose une lecture moins binaire du débat.',
    date: 'il y a 1 semaine',
    type: 'Commentaires',
  },
];

const demoAnalysis = {
  angle: 'Ce n’est pas seulement une querelle sur la fin : c’est un conflit entre deux façons de mesurer la cohérence d’une histoire.',
  ideas: [
    { label: 'Lecture émotionnelle', text: 'La fin fonctionne si elle respecte la trajectoire intime des personnages, même si elle laisse des questions ouvertes.' },
    { label: 'Lecture mécanique', text: 'La fin est jugée sur les règles posées par l’univers et sur la capacité de l’auteur à payer ses promesses narratives.' },
    { label: 'Point de friction', text: 'Les deux camps utilisent le mot « cohérence », mais ne parlent pas de la même cohérence.' },
  ],
  tensions: [
    { side: 'POUR', text: 'Une conclusion ouverte peut être le choix le plus honnête pour une histoire centrée sur la perte.' },
    { side: 'CONTRE', text: 'Une émotion forte ne compense pas une règle narrative abandonnée au dernier moment.' },
  ],
  script: `ACCROCHE\nPourquoi une même fin peut-elle être brillante pour certains… et complètement ratée pour d’autres ?\n\nCONTEXTE\nDepuis la conclusion de l’arc final, les forums anime tournent autour d’un désaccord très précis : faut-il juger une fin sur l’émotion qu’elle produit, ou sur les règles qu’elle a elle-même établies ?\n\nDÉVELOPPEMENT\nLe premier camp défend une lecture émotionnelle. Pour lui, une histoire n’est pas un contrat comptable. Si la dernière décision respecte la trajectoire des personnages, les zones d’ombre deviennent une partie du propos.\n\nEn face, une autre lecture réclame une logique plus mécanique. Les indices, les pouvoirs et les promesses narratives doivent aboutir. Sinon, la surprise ressemble moins à un choix qu’à une sortie de secours.\n\nTRANSITION\nLe détail intéressant, c’est que les deux camps emploient le même mot : cohérence. Mais ils ne mesurent pas la même chose.\n\nCONCLUSION\nLe débat ne permet donc pas de trancher définitivement la qualité de la fin. Il montre surtout ce que chacun attend d’un anime : une émotion qui reste, ou une mécanique qui tient. Et vous, de quel côté placez-vous la cohérence ?`,
};


demoAnalysis.script = `HOOK
Why can the same anime ending feel brilliant to one fan and completely broken to another?

CONTEXT
Online discussions around the final arc reveal a precise disagreement: should an ending be judged by the emotion it creates, or by the rules it established?

DEVELOPMENT
One side argues for an emotional reading. A story is not an accounting contract. If the final choice respects the characters’ journey, unanswered questions can become part of the meaning.

The opposing view demands mechanical consistency. Clues, powers and narrative promises must lead somewhere. Otherwise, a surprise can feel less like a choice and more like an escape route.

TRANSITION
The interesting detail is that both sides use the same word: consistency. They simply measure different things.

CONCLUSION
The debate cannot settle the ending once and for all. It reveals what each viewer expects from anime: an emotion that stays, or a mechanism that holds. Which side defines consistency for you?`;

function cleanSource(item, index) {
  const url = item.url || item.link || 'https://example.com';
  let domain = 'source web';
  try { domain = new URL(url).hostname.replace(/^www\\./, ''); } catch {}
  const type = domain.includes('reddit') || domain.includes('forum') || domain.includes('myanimelist') ? 'Forum' : domain.includes('youtube') || domain.includes('tiktok') ? 'Commentaires' : 'Article';
  const dateValue = item.published_date ? new Date(item.published_date) : null;
  const date = dateValue && !Number.isNaN(dateValue.getTime()) ? dateValue.toLocaleDateString('fr-FR') : 'source récente';
  return {
    id: item.id || `source-${index + 1}`,
    title: item.title || 'Discussion sans titre',
    domain,
    url,
    excerpt: item.content || item.snippet || 'Extrait indisponible.',
    date,
    type,
  };
}

async function tavilyImageSearch(query) {
  const response = await fetch('https://api.tavily.com/search', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ api_key: process.env.TAVILY_API_KEY, query, search_depth: 'advanced', include_images: true, include_image_descriptions: true, include_answer: false, max_results: 5 }),
  });
  if (!response.ok) throw new Error(`Tavily images ${response.status}`);
  const data = await response.json();
  const values = [...(data.images || []), ...(data.results || []).flatMap((result) => result.images || [])];
  return [...new Set(values.map((image) => typeof image === 'string' ? image : image?.url).filter((url) => /^https?:\/\//i.test(String(url))))].slice(0, 8);
}

async function tavilySearch(query) {
  const response = await fetch('https://api.tavily.com/search', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      api_key: process.env.TAVILY_API_KEY,
      query: `${query} anime forum discussion arguments`,
      search_depth: 'advanced',
      include_answer: false,
      include_raw_content: false,
      max_results: 8,
    }),
  });
  if (!response.ok) throw new Error(`Tavily ${response.status}`);
  const data = await response.json();
  return (data.results || []).map(cleanSource);
}

async function geminiGenerate(prompt) {
  const model = process.env.GEMINI_MODEL || 'gemini-2.0-flash';
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(process.env.GEMINI_API_KEY)}`;
  const response = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }], generationConfig: { temperature: 0.35, responseMimeType: 'application/json' } }),
  });
  if (!response.ok) throw new Error(`Gemini ${response.status}`);
  const data = await response.json();
  return data.candidates?.[0]?.content?.parts?.map((part) => part.text || '').join('') || '';
}

function parseModelJson(raw) {
  const cleaned = String(raw || '').replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();
  const start = cleaned.indexOf('{');
  const end = cleaned.lastIndexOf('}');
  if (start < 0 || end <= start) throw new Error('Réponse JSON Gemini introuvable');
  return JSON.parse(cleaned.slice(start, end + 1));
}

function normalizeAnalysis(value) {
  return {
    angle: String(value?.angle || demoAnalysis.angle),
    ideas: Array.isArray(value?.ideas) ? value.ideas.slice(0, 4).map((idea, index) => ({ label: String(idea?.label || `Axe ${index + 1}`), text: String(idea?.text || '') })).filter((idea) => idea.text) : demoAnalysis.ideas,
    tensions: Array.isArray(value?.tensions) ? value.tensions.slice(0, 4).map((tension, index) => ({ side: String(tension?.side || (index ? 'CONTRE' : 'POUR')).toUpperCase(), text: String(tension?.text || '') })).filter((tension) => tension.text) : demoAnalysis.tensions,
    script: String(value?.script || demoAnalysis.script),
  };
}

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, providers: { tavily: Boolean(process.env.TAVILY_API_KEY), gemini: Boolean(process.env.GEMINI_API_KEY), voice: Boolean(process.env.VOICE_PROVIDER_API_KEY) } });
});

app.post('/api/search', async (req, res) => {
  const query = String(req.body?.query || '').trim();
  if (!query) return res.status(400).json({ error: 'A search query is required.' });
  if (!process.env.TAVILY_API_KEY) return res.json({ mode: 'demo', query, sources: demoSources });
  try {
    const sources = await tavilySearch(query);
    return res.json({ mode: 'tavily', query, sources: sources.length ? sources : demoSources });
  } catch (error) {
    console.error('[search]', error.message);
    return res.json({ mode: 'fallback', query, warning: 'Tavily indisponible, jeu de démonstration affiché.', sources: demoSources });
  }
});

app.post('/api/images', async (req, res) => {
  const anime = String(req.body?.anime || '').trim();
  const scenes = Array.isArray(req.body?.scenes) ? req.body.scenes : [];
  if (!anime || !scenes.length) return res.status(400).json({ error: 'Anime and scenes are required.' });
  if (!process.env.TAVILY_API_KEY) return res.json({ mode: 'demo', imagesByScene: scenes.map((scene) => ({ id: scene.id, images: [] })) });
  try {
    const imagesByScene = await Promise.all(scenes.map(async (scene) => ({ id: scene.id, images: await tavilyImageSearch(`${anime} anime horizontal scene ${scene.title} ${scene.narration || ''}`) })));
    return res.json({ mode: 'tavily', imagesByScene });
  } catch (error) {
    console.error('[images]', error.message);
    return res.json({ mode: 'fallback', imagesByScene: scenes.map((scene) => ({ id: scene.id, images: [] })) });
  }
});

app.post('/api/analyze', async (req, res) => {
  const sources = Array.isArray(req.body?.sources) ? req.body.sources : [];
  if (!sources.length) return res.status(400).json({ error: 'Select at least one source.' });
  if (!process.env.GEMINI_API_KEY) return res.json({ mode: 'demo', analysis: demoAnalysis });
  const sourceText = sources.map((source) => `TITRE: ${source.title}\nEXTRAIT: ${String(source.excerpt || '').slice(0, 1800)}\nURL: ${source.url}`).join('\n\n').slice(0, 12000);
  const prompt = `Tu es un éditeur vidéo spécialisé en analyse de communautés anime. À partir des sources ci-dessous, write a strict JSON response in English avec les clés angle (string), ideas (tableau de 3 objets label/text), tensions (tableau de 2 objets side/text) et script (string). The script must contain the sections HOOK, CONTEXT, DEVELOPMENT, TRANSITION and CONCLUSION. N’invente pas de faits absents des extraits, attribue les idées à la communauté et distingue toujours une opinion d’un fait vérifié.\n\n${sourceText}`;
  try {
    const raw = await geminiGenerate(prompt);
    return res.json({ mode: 'gemini', analysis: normalizeAnalysis(parseModelJson(raw)) });
  } catch (error) {
    console.error('[analyze]', error.message);
    return res.json({ mode: 'fallback', warning: 'Gemini indisponible, analyse de démonstration affichée.', analysis: demoAnalysis });
  }
});

app.post('/api/voice', (req, res) => {
  const text = String(req.body?.text || '').trim();
  if (!text) return res.status(400).json({ error: 'The script is empty.' });
  res.json({ mode: process.env.VOICE_PROVIDER_API_KEY ? 'provider-ready' : 'browser-preview', durationEstimate: Math.max(10, Math.round(text.split(/\\s+/).length / 2.3)), text });
});

app.post('/api/render', (req, res) => {
  const scenes = Array.isArray(req.body?.scenes) ? req.body.scenes : [];
  const sceneManifest = scenes.map((scene) => ({ id: scene.id, duration: scene.duration, seconds: scene.seconds, motion: scene.motion || 'zoom-in', focusX: scene.focusX ?? 50, focusY: scene.focusY ?? 50, narration: scene.narration || '', imageUrl: scene.imageUrl || '' }));
  res.json({ mode: 'storyboard-ready', scenes: scenes.length, sceneManifest, message: 'Storyboard prêt pour un export vidéo FFmpeg ou un fournisseur de rendu.' });
});

if (!isProduction) {
  const vite = await createViteServer({ server: { middlewareMode: true }, appType: 'spa' });
  app.use(vite.middlewares);
} else {
  app.use(express.static(path.join(__dirname, 'dist')));
}

app.use((req, res, next) => {
  if (req.method !== 'GET' || req.path.startsWith('/api/')) return next();
  const indexPath = path.join(__dirname, 'dist', 'index.html');
  if (fs.existsSync(indexPath)) return res.sendFile(indexPath);
  return res.status(404).send('Build non disponible. Lancez npm run build.');
});

app.listen(port, '0.0.0.0', () => {
  console.log(`ForumForge écoute sur le port ${port}`);
});
