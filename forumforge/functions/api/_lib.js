export { findStoryboardImages, searchTavilyImages as tavilyImages } from '../../lib/image-search.js';

export const demoSources = [
  { id: 'reddit-01', title: 'La vraie question derrière la fin de Jujutsu Kaisen', domain: 'reddit.com/r/anime', url: 'https://www.reddit.com/r/anime/', excerpt: 'Les lecteurs opposent la cohérence émotionnelle de la conclusion à la logique des règles établies par le manga.', date: 'il y a 2 jours', type: 'Forum' },
  { id: 'myanimelist-02', title: 'Pourquoi cette décision divise autant les fans ?', domain: 'myanimelist.net/forum', url: 'https://myanimelist.net/forum/', excerpt: 'Un échange très suivi confronte les arguments sur le rythme, la mise en scène et les attentes construites pendant l’arc final.', date: 'il y a 5 jours', type: 'Forum' },
  { id: 'anilist-03', title: 'Théories et contre-théories sur le dernier épisode', domain: 'anilist.co', url: 'https://anilist.co/forum/', excerpt: 'La communauté compare plusieurs lectures de la scène finale et repère les indices qui soutiennent chaque interprétation.', date: 'il y a 1 semaine', type: 'Discussion' },
  { id: 'youtube-04', title: 'Les détails que la discussion oublie peut-être', domain: 'youtube.com/comments', url: 'https://www.youtube.com/', excerpt: 'Dans les commentaires, une minorité rappelle le contexte de production et propose une lecture moins binaire du débat.', date: 'il y a 1 semaine', type: 'Commentaires' },
];

export const demoAnalysis = {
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
  script: `HOOK\nWhy can the same anime ending feel brilliant to one fan and completely broken to another?\n\nCONTEXT\nOnline discussions around the final arc reveal a precise disagreement: should an ending be judged by the emotion it creates, or by the rules it established?\n\nDEVELOPMENT\nOne side argues for an emotional reading. A story is not an accounting contract. If the final choice respects the characters’ journey, unanswered questions can become part of the meaning.\n\nThe opposing view demands mechanical consistency. Clues, powers and narrative promises must lead somewhere. Otherwise, a surprise can feel less like a choice and more like an escape route.\n\nTRANSITION\nThe interesting detail is that both sides use the same word: consistency. They simply measure different things.\n\nCONCLUSION\nThe debate cannot settle the ending once and for all. It reveals what each viewer expects from anime: an emotion that stays, or a mechanism that holds. Which side defines consistency for you?`,
};

demoAnalysis.anime = 'Jujutsu Kaisen';

export function json(data, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' } });
}

export function cleanSource(item, index) {
  const url = item.url || item.link || 'https://example.com';
  let domain = 'source web';
  try { domain = new URL(url).hostname.replace(/^www\./, ''); } catch {}
  const type = domain.includes('reddit') || domain.includes('forum') || domain.includes('myanimelist') ? 'Forum' : domain.includes('youtube') || domain.includes('tiktok') ? 'Commentaires' : 'Article';
  const dateValue = item.published_date ? new Date(item.published_date) : null;
  const date = dateValue && !Number.isNaN(dateValue.getTime()) ? dateValue.toLocaleDateString('fr-FR') : 'source récente';
  return { id: item.id || `source-${index + 1}`, title: item.title || 'Discussion sans titre', domain, url, excerpt: item.content || item.snippet || 'Extrait indisponible.', date, type };
}

export async function tavilySearch(query, apiKey) {
  const response = await fetch('https://api.tavily.com/search', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ api_key: apiKey, query: `${query} anime forum discussion arguments`, search_depth: 'advanced', include_answer: false, include_raw_content: false, max_results: 8 }) });
  if (!response.ok) throw new Error(`Tavily ${response.status}`);
  const data = await response.json();
  return (data.results || []).map(cleanSource);
}

export async function geminiGenerate(prompt, apiKey, model = 'gemini-2.0-flash') {
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`;
  const response = await fetch(endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }], generationConfig: { temperature: 0.35, responseMimeType: 'application/json' } }) });
  if (!response.ok) throw new Error(`Gemini ${response.status}`);
  const data = await response.json();
  return data.candidates?.[0]?.content?.parts?.map((part) => part.text || '').join('') || '';
}

export function parseModelJson(raw) {
  const cleaned = String(raw || '').replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();
  const start = cleaned.indexOf('{');
  const end = cleaned.lastIndexOf('}');
  if (start < 0 || end <= start) throw new Error('Réponse JSON Gemini introuvable');
  return JSON.parse(cleaned.slice(start, end + 1));
}

export function inferAnimeFromSources(sources = []) {
  const text = sources.map((source) => `${source?.title || ''} ${source?.excerpt || ''}`).join(' ').toLowerCase();
  const candidates = [
    ['One Piece', ['one piece', 'luffy', 'zoro', 'straw hat', 'grand line']],
    ['Naruto', ['naruto', 'sasuke', 'konoha', 'hokage']],
    ['Jujutsu Kaisen', ['jujutsu kaisen', 'sukuna', 'gojo', 'yuji itadori', 'cursed energy']],
    ['Attack on Titan', ['attack on titan', 'eren yeager', 'mikasa', 'survey corps', 'titans']],
    ['Demon Slayer', ['demon slayer', 'tanjiro', 'nezuko', 'breathing style']],
    ['My Hero Academia', ['my hero academia', 'deku', 'bakugo', 'quirk']],
    ['Dragon Ball', ['dragon ball', 'goku', 'vegeta', 'saiyan']],
    ['Bleach', ['bleach', 'ichigo kurosaki', 'soul society', 'bankai']],
    ['Chainsaw Man', ['chainsaw man', 'denji', 'makima', 'pochita']],
    ['Frieren: Beyond Journey’s End', ['frieren', 'fern', 'himmel the hero']],
  ];
  const ranked = candidates.map(([title, clues]) => ({ title, score: clues.reduce((sum, clue) => sum + (text.includes(clue) ? 1 : 0), 0) })).filter((item) => item.score).sort((a, b) => b.score - a.score);
  if (!ranked[0] || (ranked[1] && ranked[0].score <= ranked[1].score + 1)) return '';
  return ranked[0].title;
}

export function normalizeAnalysis(value, requestedAnime = '') {
  return {
    anime: requestedAnime || String(value?.anime || ''),
    angle: String(value?.angle || demoAnalysis.angle),
    ideas: Array.isArray(value?.ideas) ? value.ideas.slice(0, 4).map((idea, index) => ({ label: String(idea?.label || `Axe ${index + 1}`), text: String(idea?.text || '') })).filter((idea) => idea.text) : demoAnalysis.ideas,
    tensions: Array.isArray(value?.tensions) ? value.tensions.slice(0, 4).map((tension, index) => ({ side: String(tension?.side || (index ? 'CONTRE' : 'POUR')).toUpperCase(), text: String(tension?.text || '') })).filter((tension) => tension.text) : demoAnalysis.tensions,
    script: String(value?.script || demoAnalysis.script),
  };
}
