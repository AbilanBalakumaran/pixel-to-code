function animeIdentity(title) {
  return String(title || '').normalize('NFKC').trim().toLocaleLowerCase().replace(/[\s_-]+/g, ' ');
}

function isIdentifiableAnime(title) {
  const identity = animeIdentity(title);
  return Boolean(identity) && !new Set(['anime', 'unknown', 'your anime', 'unidentified anime', 'unconfirmed anime']).has(identity);
}

export function selectAnimeSources(sources = [], requestedAnime = '') {
  const identifiable = (Array.isArray(sources) ? sources : []).filter((source) => isIdentifiableAnime(source?.anime));
  const requested = String(requestedAnime || '').trim();
  if (requested) {
    if (!isIdentifiableAnime(requested)) return [];
    return identifiable.filter((source) => animeIdentity(source.anime) === animeIdentity(requestedAnime));
  }
  const counts = new Map();
  identifiable.forEach((source) => counts.set(source.anime, (counts.get(source.anime) || 0) + 1));
  const ranked = [...counts.entries()].sort((a, b) => b[1] - a[1]);
  if (!ranked.length || (ranked[1] && ranked[0][1] === ranked[1][1])) return [];
  return identifiable.filter((source) => source.anime === ranked[0][0]);
}
