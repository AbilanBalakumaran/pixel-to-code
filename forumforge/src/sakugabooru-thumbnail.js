const VISUAL_TAG_GROUPS = [
  { words: /\b(?:war|fight|battle|conflict|struggle|combat|enemy|against|yourself|overcome|challenge|fear|failure|lose|pain|hurt)\b/u, tags: ['fighting', 'martial_arts', 'weapons', 'sports', 'character_acting', 'portrait', 'close_up', 'crying'] },
  { words: /\b(?:moment|now|start|begin|opportunity|future|dream|goal|potential|progress|grow|growth|journey|discipline|training|focus|work|career)\b/u, tags: ['running', 'walking', 'sports', 'sunset', 'sunrise', 'sky', 'landscape', 'nature', 'standing'] },
  { words: /\b(?:personal|self|identity|worth|confidence|emotion|feel|care|anger|angry|love|heart|character)\b/u, tags: ['character_acting', 'portrait', 'close_up', 'sports', 'crying', 'smiling', 'fighting'] },
  { words: /\b(?:alone|solitude|lonely|quiet|calm|nonchalant|inner|peace|stoic|reflect|reflection)\b/u, tags: ['sitting', 'walking', 'sky', 'sunset', 'landscape', 'nature', 'background_animation', 'portrait', 'character_acting'] },
];

const STOP_WORDS = new Set(['about', 'after', 'against', 'also', 'and', 'are', 'because', 'being', 'between', 'from', 'have', 'here', 'into', 'just', 'more', 'than', 'that', 'their', 'them', 'there', 'these', 'they', 'this', 'those', 'through', 'under', 'very', 'what', 'when', 'where', 'which', 'while', 'with', 'your', 'you', 'the', 'for', 'not', 'but', 'was', 'were', 'will', 'can', 'its', 'our', 'how', 'why', 'who', 'les', 'des', 'une', 'dans', 'pour', 'avec', 'sans', 'plus', 'être', 'est', 'que', 'qui', 'sur', 'par', 'son', 'ses', 'aux', 'pas', 'mais', 'comme', 'vers', 'tout', 'tous', 'nous', 'vous', 'elle', 'elles', 'ils', 'leur', 'leurs', 'ceux', 'cette', 'ces', 'dans', 'lors', 'donc', 'alors', 'video', 'anime']);
const CHARACTER_FOCUS_WEIGHTS = { portrait: 7, close_up: 7, character_acting: 4 };
const ACTION_TAG_WEIGHTS = { fighting: 10, fight: 10, battle: 9, combat: 9, martial_arts: 9, attack: 9, impact: 9, dynamic_pose: 9, punching: 9, punch: 9, kicking: 9, kick: 8, jumping: 7, running: 6, weapons: 6, weapon: 6, sword: 6, sports: 5, action: 5, spinning: 5, dancing: 4 };
const EXPRESSION_TAG_WEIGHTS = { crying: 10, tears: 9, screaming: 10, scream: 9, shocked: 9, shock: 8, angry: 9, anger: 8, laughing: 9, laugh: 8, smiling: 8, smile: 8, grin: 8, sad: 8, sadness: 7, fear: 8, scared: 8, surprised: 8, surprise: 8, determined: 7, grimace: 7, expression: 6, face: 4, eyes: 3 };
const BACKGROUND_ONLY_WEIGHTS = { background_animation: 5, landscape: 4, scenery: 4, nature: 3, sky: 3, cityscape: 3 };

const normalize = (value) => String(value || '').normalize('NFKD')
  .replace(/[\u0300-\u036f]/g, '').toLowerCase();
const words = (value) => normalize(value).match(/[a-z0-9]{3,}/g) || [];

export function rankSakugabooruThumbnailScenes(scenes = [], topic = '', limit = 10) {
  const topicText = normalize(topic);
  const topicWords = new Set(words(topicText).filter((word) => !STOP_WORDS.has(word)));
  const desiredTags = new Set([
    ...VISUAL_TAG_GROUPS.filter((group) => group.words.test(topicText)).flatMap((group) => group.tags),
    ...Object.keys(CHARACTER_FOCUS_WEIGHTS),
  ]);
  const seenClips = new Set();
  const candidates = [];

  for (const [sceneIndex, scene] of (Array.isArray(scenes) ? scenes : []).entries()) {
    if (scene?.videoSource !== 'sakugabooru' || !scene.videoUrl) continue;
    const clipId = String(scene.videoClipId || scene.id || '');
    if (clipId && seenClips.has(clipId)) continue;
    if (clipId) seenClips.add(clipId);

    const tags = (Array.isArray(scene.videoTags) ? scene.videoTags : String(scene.videoTags || '').split(/\s+/))
      .map((tag) => String(tag).trim().toLowerCase()).filter(Boolean);
    const text = normalize(`${scene.title || ''} ${scene.description || ''} ${scene.narration || ''} ${tags.join(' ')}`);
    const matchedWords = [...topicWords].filter((word) => text.includes(word));
    const matchedTags = [...desiredTags].filter((tag) => tags.includes(tag));
    const semanticScore = matchedTags.length * 5 + matchedWords.length * 2;
    const characterFocusScore = tags.reduce((score, tag) => score + (CHARACTER_FOCUS_WEIGHTS[tag] || 0), 0);
    const actionScore = tags.reduce((score, tag) => score + (ACTION_TAG_WEIGHTS[tag] || 0), 0);
    const expressionScore = tags.reduce((score, tag) => score + (EXPRESSION_TAG_WEIGHTS[tag] || 0), 0);
    const backgroundOnlyScore = tags.reduce((score, tag) => score + (BACKGROUND_ONLY_WEIGHTS[tag] || 0), 0);
    const visualEvidenceScore = Math.max(actionScore, expressionScore);
    const score = semanticScore + characterFocusScore * 2 + visualEvidenceScore * 3 - backgroundOnlyScore;
    candidates.push({ scene, score, semanticScore, characterFocusScore, actionScore, expressionScore, visualEvidenceScore, matchedWords, matchedTags, sceneIndex });
  }

  return candidates.sort((a, b) => b.score - a.score
    || b.visualEvidenceScore - a.visualEvidenceScore
    || b.characterFocusScore - a.characterFocusScore
    || b.semanticScore - a.semanticScore
    || a.sceneIndex - b.sceneIndex)
    .slice(0, Math.max(0, Math.min(12, Math.floor(Number(limit) || 10))))
    .map(({ sceneIndex, ...candidate }) => candidate);
}
