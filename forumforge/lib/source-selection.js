function animeIdentity(title) {
  return String(title || '').normalize('NFKC').trim().toLocaleLowerCase().replace(/[\s_-]+/g, ' ');
}

export function selectAnimeSources(sources = [], requestedAnime = '') {
  const identifiable = (Array.isArray(sources) ? sources : []).filter((source) => source?.anime);
  if (String(requestedAnime || '').trim()) {
    return identifiable.filter((source) => animeIdentity(source.anime) === animeIdentity(requestedAnime));
  }
  const counts = new Map();
  identifiable.forEach((source) => counts.set(source.anime, (counts.get(source.anime) || 0) + 1));
  const ranked = [...counts.entries()].sort((a, b) => b[1] - a[1]);
  if (!ranked.length || (ranked[1] && ranked[0][1] === ranked[1][1])) return [];
  return identifiable.filter((source) => source.anime === ranked[0][0]);
}
