import { SAKUGABOORU_MEDIA_CACHE_VERSION_KEY } from './sakugabooru-search-storage.js';

const ACTION_GROUPS = [
  { tags: ['fighting', 'martial_arts', 'weapons', 'swords', 'beams', 'shooting'], words: /\b(fight|fighting|battle|combat|duel|attack|attacks|punch|punches|strike|strikes|brawl|war|bataille|attaque|attaquer|frappe|coup|épée|épées|arme|armes)\b/u },
  { tags: ['running', 'chase', 'flying', 'falling', 'sliding'], words: /\b(run|running|chase|chasing|escape|flee|fly|flying|fall|falling|pursuit|course|courir|fuir|fuite|chute|tomber|voler)\b/u },
  { tags: ['fire', 'explosions', 'lightning', 'impact_frames', 'effects'], words: /\b(fire|flame|flames|explosion|explosions|blast|lightning|thunder|impact|smoke|flammes?|feu|éclair|foudre|fumée)\b/u },
  { tags: ['crying', 'character_acting', 'dialogue'], words: /\b(cry|crying|tears|fear|afraid|terrified|sad|grief|shock|reaction|dialogue|talk|speak|plead|pleading|pleure|pleurer|larmes?|peur|effrayé|triste|chagrin|choc|réaction|parle|dialogue)\b/u },
  { tags: ['background_animation', 'wind', 'liquid', 'rotation'], words: /\b(ocean|sea|waves|rain|wind|storm|landscape|scenery|water|mer|océan|vagues?|pluie|vent|tempête|paysage|décor|eau)\b/u },
];

export const MIN_SAKUGABOORU_DURATION_SECONDS = 10;

export function stableSakugabooruClipOrder(clip = {}) {
  const key = String(clip.id ?? clip.videoUrl ?? '');
  let hash = 2166136261;
  for (let index = 0; index < key.length; index += 1) {
    hash = Math.imul(hash ^ key.charCodeAt(index), 16777619);
  }
  return (hash >>> 0) / 0xffffffff;
}

const SCENE_THEMES = [
  { words: /\b(sport|sports|football|soccer|basketball|volleyball|baseball|tennis|match|team|teamwork|athlete|athletic|sportif|sportive|equipe|entraînement|entrainement|joueur|joueuse|terrain|course)\b/u, tags: ['sports', 'soccer', 'football', 'basketball', 'volleyball', 'baseball', 'tennis', 'swimming', 'track_and_field', 'athletics', 'sports_anime'] },
  { words: /\b(school|schoollife|school[- ]life|classroom|student|students|teacher|lesson|homework|campus|école|ecole|scolaire|lycée|lycee|collège|college|classe|classes|élève|eleve|élèves|eleves|étudiant|etudiant|étudiants|etudiants|professeur|professeurs|devoirs|cours)\b/u, tags: ['school', 'school_life', 'student', 'students', 'classroom', 'school_uniform', 'school_rooftop', 'desk', 'teacher'] },
];

const SCENE_VISUAL_RULES = [
  { words: /\b(football|soccer|foot|footballer|footballeur|footballeuse)\b/u, tags: ['soccer', 'football'] },
  { words: /\b(basketball|basket|basketeur|basketballeur)\b/u, tags: ['basketball'] },
  { words: /\b(volleyball|volley)\b/u, tags: ['volleyball'] },
  { words: /\b(baseball|base-ball)\b/u, tags: ['baseball'] },
  { words: /\b(tennis)\b/u, tags: ['tennis'] },
  { words: /\b(sport|sports|athlete|athletic|sportif|sportive|equipe|team|match|entraînement|entrainement|joueur|joueuse|terrain)\b/u, tags: ['sports', 'sports_anime'] },
  { words: /\b(classroom|class|school|student|teacher|lesson|homework|campus|école|ecole|scolaire|lycée|lycee|collège|college|classe|élève|eleve|étudiant|etudiant|professeur|devoirs|cours)\b/u, tags: ['school_life', 'school', 'classroom'] },
  { words: /\b(rain|rainy|pluie|pluvieux|averse|storm|tempête|tempete)\b/u, tags: ['rain', 'umbrella', 'weather'] },
  { words: /\b(snow|snowfall|snowing|neige|neiger|neigeux|hiver|winter)\b/u, tags: ['snow', 'snowfall', 'winter'] },
  { words: /\b(ocean|sea|beach|waves?|river|lake|water|mer|océan|plage|vague|vagues|rivière|riviere|lac|eau|marin)\b/u, tags: ['ocean', 'sea', 'water', 'waves', 'beach', 'river'] },
  { words: /\b(city|cityscape|urban|street|town|ville|urbain|urbaine|rue|quartier|immeuble|bâtiment|batiment)\b/u, tags: ['cityscape', 'city', 'street', 'urban'] },
  { words: /\b(night|nighttime|dark|darkness|nocturne|nuit|sombre|obscurité|obscurite)\b/u, tags: ['night', 'night_sky'] },
  { words: /\b(sunset|sunrise|dawn|coucher de soleil|lever de soleil|crépuscule|crepuscule|aube)\b/u, tags: ['sunset', 'sunrise', 'sky'] },
  { words: /\b(forest|tree|trees|flower|flowers|garden|park|nature|forêt|foret|arbre|arbres|fleur|fleurs|jardin|parc)\b/u, tags: ['nature', 'forest', 'trees', 'flowers', 'landscape'] },
  { words: /\b(food|eat|eating|meal|cook|cooking|drink|drinking|repas|manger|mange|mangent|cuisine|cuisiner|boire|boit|nourriture|plat)\b/u, tags: ['food', 'eating', 'cooking', 'drinking'] },
  { words: /\b(dance|dancing|dancer|danse|danser|danseur|danseuse)\b/u, tags: ['dancing', 'dance'] },
  { words: /\b(music|musician|sing|singing|song|instrument|musique|musicien|musicienne|chanter|chanson)\b/u, tags: ['music', 'singing', 'musical_instrument'] },
  { words: /\b(animal|animals|cat|cats|dog|dogs|bird|birds|horse|fox|pet|animaux|chat|chats|chien|chiens|oiseau|oiseaux|cheval|renard)\b/u, tags: ['animals', 'cat', 'dog', 'bird'] },
  { words: /\b(train|railway|station|metro|subway|bus|car|vehicle|voyage|gare|métro|metro|voiture|véhicule|vehicule|transport)\b/u, tags: ['train', 'railway', 'station', 'vehicle'] },
  { words: /\b(walk|walking|walks|stroll|marche|marcher|marcheur|promenade|se promène|se promene)\b/u, tags: ['walking', 'walk_cycle'] },
  { words: /\b(sit|sitting|seat|assis|assise|s'asseoir|s’assoit|assied)\b/u, tags: ['sitting', 'sitting_on_floor'] },
  { words: /\b(sleep|sleeping|dream|rest|dormir|dort|sommeil|rêve|reve|se reposer|repos)\b/u, tags: ['sleeping', 'resting', 'dream'] },
  { words: /\b(read|reading|book|write|writing|letter|phone|telephone|téléphone|lire|lecture|livre|écrire|ecrire|lettre|appel)\b/u, tags: ['reading', 'book', 'writing', 'phone'] },
  { words: /\b(talk|talking|speak|speaking|conversation|discuss|discussion|argue|argument|debate|dialogue|parler|parle|parlent|débat|debat|échange|echange)\b/u, tags: ['dialogue', 'character_acting'] },
  { words: /\b(cry|crying|tear|tears|sad|grief|pleure|pleurer|larmes?|triste|chagrin|pleurs)\b/u, tags: ['crying', 'sad'] },
  { words: /\b(smile|smiling|laugh|laughing|happy|joy|sourire|sourit|rire|rit|heureux|heureuse|joie)\b/u, tags: ['smiling', 'laughing'] },
  { words: /\b(character|person|people|boy|girl|man|woman|friend|friends|ami|amie|amis|amies|personnage|personnages|garçon|garcon|fille|homme|femme)\b/u, tags: ['character_acting', 'portrait'] },
];
const FALLBACK_SCENE_SEARCH_TAGS = ['character_acting', 'dialogue', 'walking', 'background_animation', 'landscape'];

const CHILL_CATEGORIES = [
  { id: 'personnages', label: 'Personnages', tags: ['character_acting', 'dialogue', 'smiling', 'laughing', 'crying', 'portrait', 'close_up', 'sitting', 'standing'] },
  { id: 'quotidien', label: 'Vie quotidienne', tags: ['school', 'school_life', 'student', 'students', 'classroom', 'school_uniform', 'school_rooftop', 'desk', 'teacher', 'sports', 'soccer', 'football', 'basketball', 'volleyball', 'baseball', 'tennis', 'swimming', 'track_and_field', 'athletics', 'walking', 'walk_cycle', 'eating', 'food', 'drinking', 'cooking', 'sleeping', 'resting', 'relaxing', 'dancing'] },
  { id: 'decors', label: 'Décors et ambiance', tags: ['background_animation', 'landscape', 'ocean', 'sea', 'water', 'wind', 'rain', 'sky', 'clouds', 'sunset', 'nature'] },
  { id: 'details', label: 'Détails animés', tags: ['hair', 'fabric', 'animals', 'leaves', 'liquid'] },
];
const CHILL_TAGS = new Set(CHILL_CATEGORIES.flatMap((category) => category.tags));
const INTENSE_TAGS = new Set([
  'action', 'battle', 'beams', 'blood', 'chase', 'debris', 'explosions', 'falling', 'fighting', 'fire',
  'flying', 'impact_frames', 'kicking', 'lightning', 'martial_arts', 'punches', 'shooting',
  'swords', 'violence', 'war', 'weapons', 'smears', 'smoke', 'sparks',
]);
const GENERIC_CHILL_TAGS = new Set(['character_acting', 'background_animation', 'wind']);
const MAX_TAG_SIMILARITY = 0.3;

const normalizeText = (value) => String(value || '').normalize('NFKD')
  .replace(/[\u0300-\u036f]/g, '').toLowerCase();
const clipTags = (clip) => Array.isArray(clip?.tags) ? clip.tags : String(clip?.tags || '').split(/\s+/).filter(Boolean);

export function sceneActionTags(scene = {}) {
  const text = normalizeText(`${scene.title || ''} ${scene.description || ''} ${scene.narration || ''}`);
  const found = new Set();
  for (const group of ACTION_GROUPS) {
    if (group.words.test(text)) for (const tag of group.tags) found.add(tag);
  }
  return [...found];
}

export function sceneThemeTags(scene = {}) {
  const text = normalizeText(`${scene.title || ''} ${scene.description || ''} ${scene.narration || ''}`);
  return SCENE_THEMES.filter((theme) => theme.words.test(text)).flatMap((theme) => theme.tags);
}

export function sceneSearchTags(scene = {}) {
  const text = normalizeText(`${scene.title || ''} ${scene.description || ''} ${scene.narration || ''} ${scene.tag || ''}`);
  const found = new Set();
  for (const rule of SCENE_VISUAL_RULES) {
    if (rule.words.test(text)) for (const tag of rule.tags) found.add(tag);
  }
  return found.size ? [...found] : [...FALLBACK_SCENE_SEARCH_TAGS];
}

export function isChillSakugabooruClip(clip = {}) {
  const tags = new Set(clipTags(clip));
  return [...tags].some((tag) => INTENSE_TAGS.has(tag)) === false
    && [...tags].some((tag) => CHILL_TAGS.has(tag));
}

function categoryOptions(tags) {
  return CHILL_CATEGORIES.map((category, index) => ({
    ...category,
    index,
    matches: tags.filter((tag) => category.tags.includes(tag)).length,
  })).filter((category) => category.matches > 0)
    .sort((a, b) => b.matches - a.matches || a.index - b.index);
}

function chillTagSimilarity(first, second) {
  const firstTags = new Set(clipTags(first).filter((tag) => CHILL_TAGS.has(tag) && !GENERIC_CHILL_TAGS.has(tag)));
  const secondTags = new Set(clipTags(second).filter((tag) => CHILL_TAGS.has(tag) && !GENERIC_CHILL_TAGS.has(tag)));
  if (!firstTags.size || !secondTags.size) return 0;
  const shared = [...firstTags].filter((tag) => secondTags.has(tag)).length;
  return shared / new Set([...firstTags, ...secondTags]).size;
}

function durationPreference(clip, scene) {
  const target = Number(scene?.seconds);
  const source = Number(clip?.durationSeconds);
  if (!Number.isFinite(target) || target <= 0 || !Number.isFinite(source) || source <= 0) return 1.5;
  const difference = Math.abs(source - target);
  const tolerance = Math.max(1.25, target * 0.3);
  return difference <= tolerance ? difference / tolerance : 2 + difference / Math.max(target, 1);
}

export function rankSakugabooruClips(clips = [], scene = {}, { excludeIds = [], limit = 3, allowNearDuplicates = false, allowUnmeasuredDuration = false, requireSceneMatch = false } = {}) {
  const excluded = new Set(excludeIds.map(String));
  const seenIds = new Set();
  const wanted = new Set(sceneActionTags(scene).filter((tag) => CHILL_TAGS.has(tag)));
  const themeTags = new Set(sceneThemeTags(scene));
  const visualTags = new Set(sceneSearchTags(scene));
  let candidates = clips.filter((clip) => {
    const id = String(clip?.id ?? '');
    const duration = Number(clip?.durationSeconds);
    if (!id || excluded.has(id) || seenIds.has(id) || !isChillSakugabooruClip(clip)) return false;
    if (Number.isFinite(duration) && duration > 0 ? duration < MIN_SAKUGABOORU_DURATION_SECONDS : !allowUnmeasuredDuration) return false;
    seenIds.add(id);
    return true;
  }).map((clip) => {
    const tags = clipTags(clip);
    const themeRelevance = tags.filter((tag) => themeTags.has(tag)).length;
    return {
      clip,
      options: categoryOptions(tags),
      matchedTags: tags.filter((tag) => wanted.has(tag) || themeTags.has(tag)),
      relevance: tags.filter((tag) => wanted.has(tag)).length,
      themeRelevance,
      visualRelevance: tags.filter((tag) => visualTags.has(tag)).length,
      durationPreference: durationPreference(clip, scene),
    };
  });
  const textMatches = candidates.filter((candidate) => candidate.visualRelevance > 0 || candidate.themeRelevance > 0);
  if (requireSceneMatch && textMatches.length) candidates = textMatches;

  const requested = Number.isFinite(Number(limit)) ? Math.max(0, Math.floor(Number(limit))) : candidates.length;
  const selected = [];
  const usedCategories = new Set();
  while (selected.length < requested && candidates.length) {
    const ranked = candidates.map((candidate) => {
      const unusedCategories = candidate.options.filter((category) => !usedCategories.has(category.id));
      const category = unusedCategories[0];
      const similarity = selected.reduce((maximum, previous) => Math.max(maximum, chillTagSimilarity(candidate.clip, previous)), 0);
      return { candidate, category, similarity };
      }).filter((entry) => entry.category && entry.similarity <= MAX_TAG_SIMILARITY)
      .sort((a, b) => b.candidate.visualRelevance - a.candidate.visualRelevance
        || b.candidate.themeRelevance - a.candidate.themeRelevance
        || b.candidate.relevance - a.candidate.relevance
        || a.candidate.durationPreference - b.candidate.durationPreference
        || (Number(a.candidate.clip.randomOrder) || 0) - (Number(b.candidate.clip.randomOrder) || 0)
        || a.similarity - b.similarity
        || (Number(b.candidate.clip.score) || 0) - (Number(a.candidate.clip.score) || 0)
        || String(a.candidate.clip.id).localeCompare(String(b.candidate.clip.id)));

    // Prefer distinct categories first. If Sakugabooru only has one calm tag
    // category, global allocation may use other distinct clips even when tags are sparse.
    const fallback = ranked.length ? ranked : candidates.map((candidate) => {
      const similarity = selected.reduce((maximum, previous) => Math.max(maximum, chillTagSimilarity(candidate.clip, previous)), 0);
      return { candidate, category: candidate.options[0], similarity };
      }).filter((entry) => entry.category && (allowNearDuplicates || entry.similarity <= MAX_TAG_SIMILARITY))
      .sort((a, b) => b.candidate.visualRelevance - a.candidate.visualRelevance
        || b.candidate.themeRelevance - a.candidate.themeRelevance
        || b.candidate.relevance - a.candidate.relevance
        || a.candidate.durationPreference - b.candidate.durationPreference
        || (Number(a.candidate.clip.randomOrder) || 0) - (Number(b.candidate.clip.randomOrder) || 0)
        || a.similarity - b.similarity
        || (Number(b.candidate.clip.score) || 0) - (Number(a.candidate.clip.score) || 0)
        || String(a.candidate.clip.id).localeCompare(String(b.candidate.clip.id)));
    if (!fallback.length) break;
    const next = fallback[0];
    usedCategories.add(next.category.id);
    selected.push({
      ...next.candidate.clip,
      matchedTags: next.candidate.matchedTags,
      relevance: next.candidate.relevance,
      themeRelevance: next.candidate.themeRelevance,
      visualRelevance: next.candidate.visualRelevance,
      category: next.category.label,
    });
    candidates.splice(candidates.indexOf(next.candidate), 1);
  }
  return selected;
}

export function allocateUniqueSakugabooruSuggestions(scenes = [], clips = [], { excludeIds = [], excludedByScene = {}, limit = 3, allowUnmeasuredDuration = false, requireSceneMatch = false } = {}) {
  const blocked = new Set(excludeIds.map(String));
  const allocations = Object.fromEntries(scenes.map((scene) => [String(scene.id), []]));
  const orderedScenes = [...scenes];
  const rankLimit = Math.min(clips.length, Math.max(1, scenes.length * Math.max(1, Number(limit) || 1) + 3));
  const rankedByScene = orderedScenes.map((scene) => {
    const rotatedIds = (excludedByScene[String(scene.id)] || []).map(String);
    return {
      scene,
      candidates: rankSakugabooruClips(clips, scene, { excludeIds: [...blocked, ...rotatedIds], limit: rankLimit, allowNearDuplicates: true, allowUnmeasuredDuration, requireSceneMatch }),
    };
  });
  const rounds = Number.isFinite(Number(limit)) ? Math.max(0, Math.floor(Number(limit))) : 3;
  for (let round = 0; round < rounds; round += 1) {
    for (const { scene, candidates } of rankedByScene) {
      const next = candidates.find((candidate) => !blocked.has(String(candidate.id)));
      if (!next) continue;
      allocations[String(scene.id)].push(next);
      blocked.add(String(next.id));
    }
  }
  return allocations;
}

export function uniqueSakugabooruClipOptions(currentClip, latestSuggestions = [], savedAlternates = [], excludedClipIds = [], limit = 3) {
  const excluded = new Set(excludedClipIds.map(String));
  const seen = new Set();
  return [currentClip, ...latestSuggestions, ...savedAlternates]
    .filter((clip) => {
      if (!clip || clip.id == null) return false;
      const id = String(clip.id);
      if (excluded.has(id) || seen.has(id)) return false;
      seen.add(id);
      return true;
    })
    .slice(0, Math.max(0, Number(limit) || 0));
}

export function firstSakugabooruSuggestionAssignments(scenes = [], suggestionsByScene = {}, { includeAutomatic = false, includeExisting = false, rotationByScene = {} } = {}) {
  return scenes
    .filter((scene) => {
      if (scene.videoLocked) return false;
      const empty = !scene.videoUrl && !scene.videoSource && !scene.videoClipId && !scene.videoFilename;
      const automatic = includeAutomatic && scene.videoSource === 'sakugabooru' && scene.videoRightsConfirmed === false && Boolean(scene.videoClipId);
      return empty || automatic || includeExisting;
    })
    .map((scene) => {
      const suggestions = suggestionsByScene[String(scene.id)] || [];
      const automatic = scene.videoSource === 'sakugabooru' && scene.videoRightsConfirmed === false && Boolean(scene.videoClipId);
      const cycle = Math.max(0, Math.floor(Number(rotationByScene[String(scene.id)]) || 0));
      const index = automatic && cycle > 0 && suggestions.length ? (cycle - 1) % suggestions.length : 0;
      return { sceneId: scene.id, clip: suggestions[index] };
    })
    .filter((assignment) => assignment.clip);
}

export function sakugabooruMediaProxyUrl(sourceUrl) {
  const url = new URL(String(sourceUrl || ''));
  if (url.protocol !== 'https:' || url.hostname !== 'www.sakugabooru.com' || url.search || url.hash || !/^\/data\/[a-f0-9]{32}\.(?:mp4|webm)$/i.test(url.pathname)) {
    throw new Error('Adresse vidéo Sakugabooru invalide.');
  }
  let version = '1';
  try { version = globalThis.localStorage?.getItem(SAKUGABOORU_MEDIA_CACHE_VERSION_KEY) || version; } catch { /* local storage can be disabled */ }
  return `/api/anime-clip-media?url=${encodeURIComponent(url.href)}&v=${encodeURIComponent(version)}`;
}
