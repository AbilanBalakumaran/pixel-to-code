// These real anime images are bundled in public/anime-images, not hotlinked.
// The series of every image was checked visually against the search catalog.
const image = (series, number, description, tags = []) => ({
  url: `/anime-images/${series}/${String(number).padStart(2, '0')}.jpg`,
  description,
  tags,
});

export const ANIME_LIBRARIES = {
  'Jujutsu Kaisen': [
    image('jujutsu-kaisen', 1, 'Megumi Fushiguro — capture de Jujutsu Kaisen', ['megumi', 'fushiguro']),
    image('jujutsu-kaisen', 2, 'Ryomen Sukuna — capture de Jujutsu Kaisen', ['sukuna', 'ryomen', 'combat']),
    image('jujutsu-kaisen', 3, 'Megumi Fushiguro de profil — capture de Jujutsu Kaisen', ['megumi', 'fushiguro', 'émotion']),
    image('jujutsu-kaisen', 4, 'Kento Nanami — capture de Jujutsu Kaisen', ['nanami', 'kento']),
    image('jujutsu-kaisen', 5, 'Kamo — capture de Jujutsu Kaisen', ['kamo', 'noritoshi']),
    image('jujutsu-kaisen', 6, 'Satoru Gojo à Shibuya — capture de Jujutsu Kaisen', ['gojo', 'satoru', 'shibuya']),
    image('jujutsu-kaisen', 7, 'Yuji Itadori au combat — capture de Jujutsu Kaisen', ['yuji', 'itadori', 'combat']),
    image('jujutsu-kaisen', 8, 'Yuji Itadori à Shibuya — capture de Jujutsu Kaisen', ['yuji', 'itadori', 'shibuya', 'émotion']),
  ],
  'One Piece': [
    image('one-piece', 1, 'Luffy en Gear 5 — image de One Piece', ['luffy', 'gear', 'combat']),
    image('one-piece', 2, 'Équipage du Chapeau de paille — image de One Piece', ['équipage', 'crew', 'nami', 'luffy']),
    image('one-piece', 3, 'Personnages de One Piece — illustration animée', ['équipage', 'crew', 'amis']),
    image('one-piece', 4, 'Luffy et les Chapeaux de paille à Egghead — image de One Piece', ['luffy', 'egghead', 'équipage']),
    image('one-piece', 5, 'Les Chapeaux de paille face à la mer — image animée de One Piece', ['zoro', 'nami', 'sanji', 'mer', 'départ']),
    image('one-piece', 6, 'Luffy et les membres de son équipage — image de One Piece', ['luffy', 'équipage', 'crew']),
    image('one-piece', 7, 'Équipage réuni — illustration animée de One Piece', ['chopper', 'équipage', 'crew']),
    image('one-piece', 8, 'Luffy et son équipage à Wano — image de One Piece', ['luffy', 'wano', 'équipage']),
  ],
  'Dragon Ball': [
    image('dragon-ball', 1, 'Goku et Vegeta face à face — capture Dragon Ball Z', ['goku', 'vegeta', 'tension', 'confrontation']),
    image('dragon-ball', 2, 'Majin Buu dans une scène de combat — capture Dragon Ball Z', ['buu', 'majin buu', 'combat', 'saga']),
    image('dragon-ball', 3, 'Goku Super Saiyan 3 sous le ciel nocturne — capture Dragon Ball Z', ['goku', 'super saiyan', 'nuit', 'émotion']),
    image('dragon-ball', 4, 'Goku Super Saiyan en gros plan — capture Dragon Ball Z', ['goku', 'super saiyan', 'personnage', 'émotion']),
    image('dragon-ball', 5, 'Cell face aux combattants — capture Dragon Ball Z', ['cell', 'combat', 'ennemi', 'confrontation']),
    image('dragon-ball', 6, 'Goku entouré d’une aura rouge — capture Dragon Ball Z', ['goku', 'combat', 'action', 'puissance']),
    image('dragon-ball', 7, 'Un Saiyan bouleversé — capture Dragon Ball Z', ['gohan', 'émotion', 'tristesse', 'personnage']),
    image('dragon-ball', 8, 'Kid Buu en gros plan — capture Dragon Ball Z', ['buu', 'majin buu', 'antagoniste', 'émotion']),
  ],
};

const normalize = (value) => String(value || '').normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase();

const hashSeed = (value) => {
  let hash = 2166136261;
  for (const char of String(value)) hash = Math.imul(hash ^ char.charCodeAt(0), 16777619);
  return hash >>> 0;
};

export function libraryImagesForScene(title, scene, offset = 0, options = {}) {
  const key = normalize(title).trim();
  const canonical = ['jujutsu kaisen', 'jjk', '呪術廻戦'].includes(key) ? 'Jujutsu Kaisen'
    : ['one piece', 'ワンピース'].includes(key) ? 'One Piece'
      : ['dragon ball', 'dragon ball z', 'dragon ball super', 'dbz', 'ドラゴンボール'].includes(key) ? 'Dragon Ball' : title;
  const library = ANIME_LIBRARIES[canonical];
  if (!library?.length) return [];
  const excluded = new Set([
    ...(Array.isArray(scene?.excludeUrls) ? scene.excludeUrls : []),
    ...(Array.isArray(options.excludeUrls) ? options.excludeUrls : []),
  ]);
  const text = normalize(`${scene?.title || ''} ${scene?.narration || ''}`);
  const matchesTag = (tag) => {
    const normalizedTag = normalize(tag).trim();
    if (!normalizedTag) return false;
    const escaped = normalizedTag.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return new RegExp(`(^|[^\\p{L}\\p{N}])${escaped}($|[^\\p{L}\\p{N}])`, 'u').test(text);
  };
  // Compare complete words/phrases so a fragment like “go” cannot select Gojo.
  // Character, arc and action tags share one ranking and can all guide the shot.
  const seed = hashSeed(`${options.seed ?? ''}:${offset}`);
  const rotated = [...library.slice(offset % library.length), ...library.slice(0, offset % library.length)];
  const ranked = rotated.map((entry, index) => ({ entry, index, score: entry.tags.filter(matchesTag).length,
    tie: hashSeed(`${seed}:${entry.url}`) }));
  const used = new Set(options.usedUrls || []);
  const relevant = options.requireTagMatch ? ranked.filter(({ score }) => score > 0) : ranked;
  return relevant
    .sort((a, b) => Number(used.has(a.entry.url)) - Number(used.has(b.entry.url)) || b.score - a.score || a.tie - b.tie || a.index - b.index)
    .map(({ entry }) => entry)
    .filter((entry) => !excluded.has(entry.url));
}
