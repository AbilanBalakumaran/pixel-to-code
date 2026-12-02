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
  script: `ACCROCHE\nPourquoi une même fin peut-elle être brillante pour certains… et complètement ratée pour d’autres ?\n\nCONTEXTE\nDepuis la conclusion de l’arc final, les forums anime tournent autour d’un désaccord très précis : faut-il juger une fin sur l’émotion qu’elle produit, ou sur les règles qu’elle a elle-même établies ?\n\nDÉVELOPPEMENT\nLe premier camp défend une lecture émotionnelle. Pour lui, une histoire n’est pas un contrat comptable. Si la dernière décision respecte la trajectoire des personnages, les zones d’ombre deviennent une partie du propos.\n\nEn face, une autre lecture réclame une logique plus mécanique. Les indices, les pouvoirs et les promesses narratives doivent aboutir. Sinon, la surprise ressemble moins à un choix qu’à une sortie de secours.\n\nTRANSITION\nLe détail intéressant, c’est que les deux camps emploient le même mot : cohérence. Mais ils ne mesurent pas la même chose.\n\nCONCLUSION\nLe débat ne permet donc pas de trancher définitivement la qualité de la fin. Il montre surtout ce que chacun attend d’un anime : une émotion qui reste, ou une mécanique qui tient. Et vous, de quel côté placez-vous la cohérence ?`,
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

export async function tavilyImages(query, apiKey) {
  const response = await fetch('https://api.tavily.com/search', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ api_key: apiKey, query, search_depth: 'advanced', include_images: true, include_image_descriptions: true, include_answer: false, max_results: 5 }) });
  if (!response.ok) throw new Error(`Tavily images ${response.status}`);
  const data = await response.json();
  const values = [...(data.images || []), ...(data.results || []).flatMap((result) => result.images || [])];
  return [...new Set(values.map((image) => typeof image === 'string' ? image : image?.url).filter((url) => /^https?:\/\//i.test(String(url))))].slice(0, 8);
}

export async function geminiGenerate(prompt, apiKey, model = 'gemini-2.0-flash') {
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`;
  const response = await fetch(endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }], generationConfig: { temperature: 0.35, responseMimeType: 'application/json' } }) });
  if (!response.ok) throw new Error(`Gemini ${response.status}`);
  const data = await response.json();
  return data.candidates?.[0]?.content?.parts?.map((part) => part.text || '').join('') || '';
}

export async function detectSceneAnime(baseAnime, scenes, apiKey, model = 'gemini-2.0-flash') {
  const fallback = scenes.map((scene) => ({ id: scene.id, anime: baseAnime }));
  if (!apiKey) return fallback;
  const sceneText = scenes.map((scene) => `ID: ${scene.id}\nTEXT: ${scene.narration || scene.title}`).join('\n\n');
  const prompt = `Identify the anime title that should provide images for each narration passage. The primary anime is "${baseAnime}". Keep the primary anime unless the passage explicitly names a different anime. Do not infer a different anime from vague words. Return strict JSON only in this shape: {"scenes":[{"id":1,"anime":"Anime title"}]}.\n\n${sceneText}`;
  try {
    const result = parseModelJson(await geminiGenerate(prompt, apiKey, model));
    return scenes.map((scene) => ({ id: scene.id, anime: String(result.scenes?.find((item) => String(item.id) === String(scene.id))?.anime || baseAnime) }));
  } catch { return fallback; }
}

export function parseModelJson(raw) {
  const cleaned = String(raw || '').replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();
  const start = cleaned.indexOf('{');
  const end = cleaned.lastIndexOf('}');
  if (start < 0 || end <= start) throw new Error('Réponse JSON Gemini introuvable');
  return JSON.parse(cleaned.slice(start, end + 1));
}

export function normalizeAnalysis(value) {
  return {
    anime: String(value?.anime || demoAnalysis.anime || 'Jujutsu Kaisen'),
    angle: String(value?.angle || demoAnalysis.angle),
    ideas: Array.isArray(value?.ideas) ? value.ideas.slice(0, 4).map((idea, index) => ({ label: String(idea?.label || `Axe ${index + 1}`), text: String(idea?.text || '') })).filter((idea) => idea.text) : demoAnalysis.ideas,
    tensions: Array.isArray(value?.tensions) ? value.tensions.slice(0, 4).map((tension, index) => ({ side: String(tension?.side || (index ? 'CONTRE' : 'POUR')).toUpperCase(), text: String(tension?.text || '') })).filter((tension) => tension.text) : demoAnalysis.tensions,
    script: String(value?.script || demoAnalysis.script),
  };
}
