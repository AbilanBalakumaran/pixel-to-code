const ACTION_GROUPS = [
  { tags: ['fighting', 'martial_arts', 'weapons', 'swords', 'beams', 'shooting'], words: /\b(fight|fighting|battle|combat|duel|attack|attacks|punch|punches|strike|strikes|brawl|war|fight|combat|bataille|duel|attaque|attaquer|frappe|coup|épée|épées|arme|armes)\b/u },
  { tags: ['running', 'chase', 'flying', 'falling', 'sliding'], words: /\b(run|running|chase|chasing|escape|flee|fly|flying|fall|falling|pursuit|course|courir|fuir|fuite|chute|tomber|voler)\b/u },
  { tags: ['fire', 'explosions', 'lightning', 'impact_frames', 'effects'], words: /\b(fire|flame|flames|explosion|explosions|blast|lightning|thunder|impact|smoke|flammes?|feu|explosion|éclair|foudre|impact|fumée)\b/u },
  { tags: ['crying', 'character_acting', 'dialogue'], words: /\b(cry|crying|tears|fear|afraid|terrified|sad|grief|shock|reaction|dialogue|talk|speak|plead|pleading|pleure|pleurer|larmes?|peur|effrayé|triste|chagrin|choc|réaction|parle|dialogue)\b/u },
  { tags: ['background_animation', 'wind', 'liquid', 'rotation'], words: /\b(ocean|sea|waves|rain|wind|storm|landscape|scenery|water|mer|océan|vagues?|pluie|vent|tempête|paysage|décor|eau)\b/u },
];

export function sceneActionTags(scene = {}) {
  const text = `${scene.title || ''} ${scene.description || ''} ${scene.narration || ''}`
    .normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const found = new Set();
  for (const group of ACTION_GROUPS) {
    if (group.words.test(text)) for (const tag of group.tags) found.add(tag);
  }
  return [...found];
}

export function rankSakugabooruClips(clips = [], scene = {}, { excludeIds = [], limit = 3 } = {}) {
  const excluded = new Set(excludeIds.map(String));
  const wanted = new Set(sceneActionTags(scene));
  return clips
    .filter((clip) => !excluded.has(String(clip.id)))
    .map((clip) => {
      const matchedTags = (Array.isArray(clip.tags) ? clip.tags : []).filter((tag) => wanted.has(tag));
      return { ...clip, matchedTags, relevance: matchedTags.length };
    })
    .sort((a, b) => b.relevance - a.relevance || (Number(b.score) || 0) - (Number(a.score) || 0) || (Number(b.height) || 0) - (Number(a.height) || 0))
    .slice(0, Math.max(0, limit));
}

export function sakugabooruMediaProxyUrl(sourceUrl) {
  const url = new URL(String(sourceUrl || ''));
  if (url.protocol !== 'https:' || url.hostname !== 'www.sakugabooru.com' || url.search || url.hash || !/^\/data\/[a-f0-9]{32}\.(?:mp4|webm)$/i.test(url.pathname)) {
    throw new Error('Adresse vidéo Sakugabooru invalide.');
  }
  return `/api/anime-clip-media?url=${encodeURIComponent(url.href)}`;
}
