import express from 'express';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createServer as createViteServer } from 'vite';
import { findStoryboardImages } from './lib/image-search.js';
import { onRequestPost as analyzeRequest } from './functions/api/analyze.js';
import { onRequestPost as voiceRequest } from './functions/api/voice.js';
import { onRequestGet as elevenLabsVoicesRequest } from './functions/api/elevenlabs-voices.js';
import { onRequestPost as articleImagesRequest } from './functions/api/article-images.js';
import { onRequestGet as animeClipsRequest } from './functions/api/anime-clips.js';
import { onRequestGet as animeClipMediaRequest } from './functions/api/anime-clip-media.js';
import { onRequestGet as animeClipPreviewRequest } from './functions/api/anime-clip-preview.js';
import { onRequestPost as videoClipsAnalyzeRequest } from './functions/api/video-clips/analyze.js';
import { onRequestPost as videoClipSearchRequest } from './functions/api/video-clip-search.js';
import { onRequestPost as thumbnailVisualsRequest } from './functions/api/thumbnail-visuals.js';
import { searchAnimeArticles } from './functions/api/_lib.js';
import { downloadYoutubeClip } from './lib/local-video-clip.js';
import { verifyYoutubeCreativeCommons } from './lib/video-clip-search.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
const port = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

app.use(express.json({ limit: '4mb' }));

const demoSources = [
  {
    id: 'reddit-01',
    title: 'La vraie question derrière une fin d’anime',
    domain: 'animecorner.me',
    url: 'https://animecorner.me/',
    excerpt: 'Les lecteurs opposent la cohérence émotionnelle d’une conclusion à la logique des règles établies par le manga.',
    date: 'il y a 2 jours',
    type: 'Article',
  },
  {
    id: 'myanimelist-02',
    title: 'Pourquoi cette décision divise autant les fans ?',
    domain: 'cbr.com',
    url: 'https://www.cbr.com/',
    excerpt: 'Un échange très suivi confronte les arguments sur le rythme, la mise en scène et les attentes construites pendant l’arc final.',
    date: 'il y a 5 jours',
    type: 'Article',
  },
  {
    id: 'anilist-03',
    title: 'Théories et contre-théories sur le dernier épisode',
    domain: 'screenrant.com',
    url: 'https://screenrant.com/',
    excerpt: 'La communauté compare plusieurs lectures de la scène finale et repère les indices qui soutiennent chaque interprétation.',
    date: 'il y a 1 semaine',
    type: 'Article',
  },
  {
    id: 'youtube-04',
    title: 'Les détails que la discussion oublie peut-être',
    domain: 'polygon.com',
    url: 'https://www.polygon.com/',
    excerpt: 'Dans les commentaires, une minorité rappelle le contexte de production et propose une lecture moins binaire du débat.',
    date: 'il y a 1 semaine',
    type: 'Article',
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

function inferAnimeFromSources(sources = []) {
  const text = sources.map((source) => String(source?.title || '')).join(' ').toLocaleLowerCase();
  const candidates = [
    ['One Piece', ['one piece']], ['Naruto', ['naruto']], ['Jujutsu Kaisen', ['jujutsu kaisen']],
    ['Attack on Titan', ['attack on titan']], ['Demon Slayer', ['demon slayer']],
    ['My Hero Academia', ['my hero academia']], ['Dragon Ball', ['dragon ball']], ['Bleach', ['bleach']],
    ['Chainsaw Man', ['chainsaw man']], ['Frieren: Beyond Journey’s End', ['frieren']],
  ];
  const ranked = candidates.map(([title, clues]) => ({ title, score: clues.reduce((sum, clue) => sum + (text.includes(clue) ? 1 : 0), 0) })).filter((item) => item.score).sort((a, b) => b.score - a.score);
  if (!ranked[0] || (ranked[1] && ranked[0].score <= ranked[1].score + 1)) return '';
  return ranked[0].title;
}

function identifySources(sources = []) {
  return sources
    .filter((source) => !source?.type || source.type === 'Article' || source.type === 'Blog')
    .map((source) => ({ ...source, anime: inferAnimeFromSources([source]) }))
    .filter((source) => source.anime);
}

function classifySourcesForAnime(sources = [], requestedAnime = '') {
  const requested = String(requestedAnime || '').trim();
  if (!requested) return identifySources(sources);
  return sources.map((source) => {
    if (source?.type !== 'Article' && source?.type !== 'Blog') return null;
    const title = String(source?.title || '').toLocaleLowerCase();
    if (!title.includes(requested.toLocaleLowerCase())) return null;
    return { ...source, anime: requested };
  }).filter(Boolean);
}

function demoSourcesForQuery(query) {
  // Ne jamais choisir une série parce qu’elle était codée dans un exemple historique.
  // Le jeu de démonstration Jujutsu Kaisen n’est disponible que si la requête le cite.
  if (!String(query || '').toLocaleLowerCase().includes('jujutsu kaisen')) {
    return identifySources([
      { ...demoSources[0], title: 'La vraie question derrière la fin de One Piece' },
      { ...demoSources[1], title: 'Pourquoi cette décision divise autant les fans de Naruto ?' },
      { ...demoSources[2], title: 'Théories et contre-théories sur le dernier épisode de Demon Slayer' },
    ]);
  }
  return identifySources([
    { ...demoSources[0], title: 'La vraie question derrière la fin de Jujutsu Kaisen' },
    { ...demoSources[1], title: 'Pourquoi cette décision divise autant les fans de Jujutsu Kaisen ?' },
    { ...demoSources[2], title: 'Théories et contre-théories sur le dernier épisode de Jujutsu Kaisen' },
    { ...demoSources[3], title: 'Les détails que la discussion sur Jujutsu Kaisen oublie peut-être' },
  ]);
}

function normalizeAnalysis(value, requestedAnime = '') {
  return {
    anime: requestedAnime || String(value?.anime || ''),
    angle: String(value?.angle || demoAnalysis.angle),
    ideas: Array.isArray(value?.ideas) ? value.ideas.slice(0, 4).map((idea, index) => ({ label: String(idea?.label || `Axe ${index + 1}`), text: String(idea?.text || '') })).filter((idea) => idea.text) : demoAnalysis.ideas,
    tensions: Array.isArray(value?.tensions) ? value.tensions.slice(0, 4).map((tension, index) => ({ side: String(tension?.side || (index ? 'CONTRE' : 'POUR')).toUpperCase(), text: String(tension?.text || '') })).filter((tension) => tension.text) : demoAnalysis.tensions,
    script: String(value?.script || demoAnalysis.script),
  };
}

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, providers: { tavily: Boolean(process.env.TAVILY_API_KEY), gemini: Boolean(process.env.GEMINI_API_KEY), groq: Boolean(process.env.GROQ_API_KEY), elevenlabs: Boolean(process.env.ELEVENLABS_API_KEY), mistral: Boolean(process.env.MISTRAL_API_KEY), voice: true, voiceFallback: true } });
});

app.get('/api/image-proxy', async (req, res) => {
  let target;
  try { target = new URL(String(req.query.url || '')); } catch { return res.status(400).send('Invalid image URL'); }
  const publicHostname = target.hostname.includes('.')
    && !/^(?:localhost|.*\.local|127\.|10\.|192\.168\.|169\.254\.|172\.(?:1[6-9]|2\d|3[01])\.|0\.)/i.test(target.hostname)
    && !/^\d+(?:\.\d+){3}$/.test(target.hostname);
  if (target.protocol !== 'https:' || target.username || target.password || !publicHostname) return res.status(403).send('Image host not allowed');
  try {
    const response = await fetch(target.href, { headers: { Accept: 'image/avif,image/webp,image/*,*/*;q=0.8', 'User-Agent': 'Mozilla/5.0 ForumForge image proxy', Referer: 'https://onepiece.fandom.com/' } });
    if (!response.ok) return res.status(502).send('Image unavailable');
    const contentType = response.headers.get('content-type') || '';
    if (!contentType.startsWith('image/')) return res.status(415).send('Not an image');
    res.set('Cache-Control', 'public, max-age=86400');
    res.type(contentType);
    return res.send(Buffer.from(await response.arrayBuffer()));
  } catch { return res.status(502).send('Image proxy failed'); }
});

app.post('/api/search', async (req, res) => {
  const query = String(req.body?.query || '').trim();
  const requestedAnime = String(req.body?.anime || '').trim().slice(0, 200);
  if (!query) return res.status(400).json({ error: 'A search query is required.' });
  if (!requestedAnime) return res.status(400).json({ error: 'Choisissez un anime avant de rechercher des articles.' });
  if (!process.env.TAVILY_API_KEY) return res.json({ mode: 'demo', query, sources: classifySourcesForAnime(demoSourcesForQuery(query), requestedAnime) });
  try { return res.json({ mode: 'tavily', query, updatedAt: new Date().toISOString(), sources: await searchAnimeArticles(query, requestedAnime, process.env.TAVILY_API_KEY) }); }
  catch (error) { console.error('[search]', error.message); return res.json({ mode: 'fallback', query, sources: [] }); }
});

app.post('/api/images', async (req, res) => {
  const result = await findStoryboardImages(req.body, process.env, {
    useLibrary: req.body?.useLibrary !== false,
    useCatalog: req.body?.useCatalog !== false,
  });
  return res.status(result.status).json(result.body);
});

// Share the generation implementation with Cloudflare Pages Functions.
const forwardGeneration = (handler) => async (req, res) => {
  try {
    const request = new Request(`http://localhost${req.path}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(req.body || {}) });
    const response = await handler({ request, env: process.env });
    response.headers.forEach((value, name) => res.set(name, value));
    return res.status(response.status).send(Buffer.from(await response.arrayBuffer()));
  } catch (error) {
    console.error('[generation]', error.message);
    return res.status(502).json({ error: 'La génération a échoué. Réessayez dans quelques instants.' });
  }
};
app.post('/api/analyze', forwardGeneration(analyzeRequest));
app.post('/api/voice', forwardGeneration(voiceRequest));
app.post('/api/article-images', forwardGeneration(articleImagesRequest));
app.post('/api/video-clips/analyze', forwardGeneration(videoClipsAnalyzeRequest));
app.post('/api/video-clip-search', forwardGeneration(videoClipSearchRequest));
app.post('/api/thumbnail-visuals', forwardGeneration(thumbnailVisualsRequest));

app.post('/api/video-clips/download', async (req, res) => {
  try {
    if (req.body?.license === 'creativeCommon' && !await verifyYoutubeCreativeCommons(req.body.videoUrl, process.env.YOUTUBE_API_KEY)) return res.status(403).json({ error: 'La licence Creative Commons de cette vidéo n’a pas pu être vérifiée.' });
    const clip = await downloadYoutubeClip({ ...req.body, env: process.env });
    res.set({ 'Content-Type': clip.contentType, 'Content-Disposition': `attachment; filename="${clip.filename}"`, 'Cache-Control': 'no-store' });
    return res.send(clip.bytes);
  } catch (error) {
    console.error('[video-clips/download]', String(error?.message || error).slice(0, 300));
    return res.status(/yt-dlp|spawn|ENOENT/i.test(String(error?.message || error)) ? 503 : 400).json({ error: String(error?.message || 'Téléchargement impossible.').slice(0, 300) });
  }
});

const forwardPageGet = (handler) => async (req, res) => {
  try {
    const headers = req.headers.range ? { Range: req.headers.range } : {};
    const request = new Request(`http://localhost${req.originalUrl}`, { method: 'GET', headers });
    const response = await handler({ request, env: process.env });
    response.headers.forEach((value, name) => res.set(name, value));
    return res.status(response.status).send(Buffer.from(await response.arrayBuffer()));
  } catch (error) {
    console.error('[anime clip]', error.message);
    return res.status(502).send('Le service de clips anime a échoué.');
  }
};
app.get('/api/anime-clips', forwardPageGet(animeClipsRequest));
app.get('/api/anime-clip-media', forwardPageGet(animeClipMediaRequest));
app.get('/api/anime-clip-preview', forwardPageGet(animeClipPreviewRequest));
app.get('/api/elevenlabs-voices', forwardPageGet(elevenLabsVoicesRequest));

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
