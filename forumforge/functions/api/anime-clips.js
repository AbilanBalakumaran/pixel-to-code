import { isChillSakugabooruClip, sceneSearchTags } from '../../src/sakugabooru-clips.js';

const API_BASE = 'https://www.sakugabooru.com';
const USER_AGENT = 'ForumForge/0.2 (+https://forumforge.pages.dev)';
const MAX_CLIPS = 300;
const RESULT_PAGES = [1, 2, 3];
const EXTENDED_RESULT_PAGES = Array.from({ length: 10 }, (_, index) => index + 1);
const UPSTREAM_EXCLUSIONS = ['fighting', 'impact_frames', 'explosions'];
const MAX_FILE_BYTES = 100 * 1024 * 1024;
const MIXED_SEARCH_TAGS = ['character_acting', 'walking', 'background_animation', 'wind', 'hair', 'animals', 'school_life', 'classroom', 'sports', 'soccer', 'basketball', 'volleyball'];

// A few well-known series use Japanese/legacy copyright tags on Sakugabooru.
// Unknown titles are resolved through the site's copyright-tag catalogue.
const SERIES_TAGS = new Map([
  ['one piece', 'one_piece'],
  ['naruto shippuden', 'naruto_shippuuden'],
  ['naruto', 'naruto'],
  ['jujutsu kaisen', 'jujutsu_kaisen_series'],
  ['demon slayer', 'kimetsu_no_yaiba_series'],
  ['attack on titan', 'shingeki_no_kyojin_series'],
  ['my hero academia', 'my_hero_academia_series'],
  ['dragon ball', 'dragon_ball_series'],
  ['chainsaw man', 'chainsaw_man_series'],
  ['frieren', 'sousou_no_frieren_series'],
  ['bleach', 'bleach_series'],
  ['hunter x hunter', 'hunter_x_hunter_2011'],
  ['mob psycho 100', 'mob_psycho_100_ii'],
  ['one punch man', 'one-punch_man_series'],
  ['spy x family', 'spy_x_family_series'],
  ['blue lock', 'blue_lock_series'],
  ['dandadan', 'dandadan'],
]);

const EXCLUDED_TAGS = new Set([
  'genga', 'production_materials', 'layout', 'douga', 'settei', 'storyboard',
  'character_design', 'background_design', 'concept_art', 'color_script', 'timesheet',
  'rough', 'shiage', 'illustration', 'sprite', 'cel', 'flipbook', 'comparison',
  'genga_comparison', 'title_animation', 'screencap', 'live_action', 'stop_motion', 'tagme',
]);

const normalize = (value) => String(value || '').normalize('NFKD')
  .replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const slug = (value) => normalize(value).replace(/\s+/g, '_');
const safeTag = (value) => /^[a-z0-9_:.!'-]{1,100}$/i.test(value);
const wait = (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds));

function json(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': status >= 400 ? 'no-store' : 'public, max-age=1800, s-maxage=21600, stale-while-revalidate=86400',
    },
  });
}

async function api(path, params, fetchImpl) {
  const url = new URL(path, API_BASE);
  for (const [key, value] of Object.entries(params)) url.searchParams.set(key, String(value));
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      const response = await fetchImpl(url, {
        headers: { Accept: 'application/json', 'User-Agent': USER_AGENT },
        signal: AbortSignal.timeout(12_000),
      });
      if (!response.ok) {
        if (attempt === 0 && (response.status === 429 || response.status >= 500)) {
          try { await response.body?.cancel(); } catch {}
          await wait(200);
          continue;
        }
        throw new Error(`Sakugabooru ${response.status}`);
      }
      return await response.json();
    } catch (error) {
      if (attempt > 0) throw error;
      await wait(200);
    }
  }
  throw new Error('La requête Sakugabooru a échoué après une nouvelle tentative.');
}

async function resolveSeriesTag(anime, fetchImpl) {
  const normalized = normalize(anime);
  const curated = SERIES_TAGS.get(normalized);
  if (curated) return curated;

  const pattern = slug(anime);
  if (!pattern) return '';
  const tags = await api('/tag.json', { name: pattern, type: 3, order: 'count', limit: 30 }, fetchImpl);
  const usable = (Array.isArray(tags) ? tags : []).filter((tag) => tag?.type === 3 && Number(tag.count) > 0 && safeTag(tag.name));
  const exact = usable.find((tag) => tag.name.toLowerCase() === pattern);
  if (exact) return exact.name;
  const normalizedExact = usable.find((tag) => normalize(tag.name.replace(/_series$/, '')) === normalized);
  if (normalizedExact) return normalizedExact.name;
  return '';
}

function usablePost(post) {
  if (!post || !['mp4', 'webm'].includes(String(post.file_ext || '').toLowerCase())) return false;
  if (post.rating === 'e' || post.rating === 'q') return false;
  const size = Number(post.file_size) || 0;
  if (size <= 0 || size > MAX_FILE_BYTES) return false;
  const width = Number(post.width) || 0;
  const height = Number(post.height) || 0;
  if (height < 400 || width < 1) return false;
  const ratio = width / height;
  if (ratio < 1.55 || ratio > 1.95) return false;
  const tags = String(post.tags || '').split(/\s+/).filter(Boolean);
  if (tags.some((tag) => EXCLUDED_TAGS.has(tag))) return false;
  let media;
  try { media = new URL(post.file_url); } catch { return false; }
  if (media.protocol !== 'https:' || media.hostname !== 'www.sakugabooru.com' || !/^\/data\/[a-f0-9]{32}\.(?:mp4|webm)$/i.test(media.pathname) || media.search || media.hash) return false;
  return true;
}

function toClip(post) {
  const tags = String(post.tags || '').split(/\s+/).filter(Boolean);
  const media = new URL(post.file_url);
  return {
    id: String(post.id),
    name: tags.filter((tag) => ['character_acting', 'dialogue', 'smiling', 'laughing', 'crying', 'background_animation', 'wind', 'walk_cycle', 'food', 'hair', 'fabric', 'animals', 'landscape', 'ocean'].includes(tag)).slice(0, 5).join(', ') || 'Cut de la série',
    videoUrl: media.href,
    previewUrl: String(post.preview_url || ''),
    pageUrl: `https://www.sakugabooru.com/post/show/${encodeURIComponent(String(post.id))}`,
    source: String(post.source || '').slice(0, 120),
    score: Number(post.score) || 0,
    width: Number(post.width) || 0,
    height: Number(post.height) || 0,
    fileSize: Number(post.file_size) || 0,
    fileExt: String(post.file_ext || '').toLowerCase(),
    rating: String(post.rating || 's'),
    tags,
    rightsStatus: 'non-vérifiés',
  };
}

export async function searchAnimeClips(anime, fetchImpl = fetch) {
  const title = String(anime || '').trim().slice(0, 100);
  if (!title) return { status: 400, body: { error: 'Indiquez un anime avant de chercher des extraits.' } };
  const seriesTag = await resolveSeriesTag(title, fetchImpl);
  if (!seriesTag) return { status: 404, body: { error: `Aucun tag de série Sakugabooru suffisamment précis n’a été trouvé pour « ${title} ».` } };
  const searchTags = `${seriesTag} ${UPSTREAM_EXCLUSIONS.map((tag) => `-${tag}`).join(' ')} order:score`;
  const pages = await Promise.all(RESULT_PAGES.map((page) => api('/post.json', { tags: searchTags, limit: 100, page }, fetchImpl)));
  const seenIds = new Set();
  const clips = [];
  for (const posts of pages) {
    for (const post of Array.isArray(posts) ? posts : []) {
      const id = String(post?.id ?? '');
      if (!id || seenIds.has(id) || !usablePost(post) || !isChillSakugabooruClip({ tags: post.tags })) continue;
      seenIds.add(id);
      clips.push(toClip(post));
    }
  }
  clips.splice(MAX_CLIPS);
  return {
    status: 200,
    body: {
      anime: title,
      seriesTag,
      total: clips.length,
      source: 'Sakugabooru',
      rightsNotice: 'La licence de réutilisation n’est pas vérifiée par Sakugabooru ni par ForumForge. Vérifiez la source avant chaque utilisation.',
      clips,
    },
  };
}

export async function searchMixedAnimeClips(fetchImpl = fetch, { exhaustive = false, refresh = false } = {}) {
  if (exhaustive) {
    const order = refresh ? 'order:random' : 'order:score';
    const tags = `${UPSTREAM_EXCLUSIONS.map((excluded) => `-${excluded}`).join(' ')} ${order}`;
    const pages = await Promise.all(EXTENDED_RESULT_PAGES.map((page) => api('/post.json', { tags, limit: 100, page }, fetchImpl)));
    const seenIds = new Set();
    const clips = [];
    for (const posts of pages) {
      for (const post of Array.isArray(posts) ? posts : []) {
        const id = String(post?.id ?? '');
        if (!id || seenIds.has(id) || !usablePost(post) || !isChillSakugabooruClip({ tags: post.tags })) continue;
        seenIds.add(id);
        clips.push({ ...toClip(post), searchTag: 'catalogue-global' });
      }
    }
    clips.splice(1000);
    return {
      status: 200,
      body: {
        anime: 'Catalogue Sakugabooru complet',
        mode: 'mixed',
        exhaustive: true,
        refreshed: refresh,
        total: clips.length,
        source: 'Sakugabooru',
        searchTags: ['catalogue-global'],
        rightsNotice: 'La licence de réutilisation n’est pas vérifiée par Sakugabooru ni par ForumForge. Vérifiez la source avant chaque utilisation.',
        clips,
      },
    };
  }
  const searches = await Promise.allSettled(MIXED_SEARCH_TAGS.map(async (tag) => {
    const tags = `${tag} ${UPSTREAM_EXCLUSIONS.map((excluded) => `-${excluded}`).join(' ')} order:score`;
    const posts = await api('/post.json', { tags, limit: 100, page: 1 }, fetchImpl);
    return { tag, posts: Array.isArray(posts) ? posts : [] };
  }));
  const successfulSearches = searches.filter((result) => result.status === 'fulfilled').map((result) => result.value);
  if (!successfulSearches.length) throw searches.find((result) => result.status === 'rejected')?.reason || new Error('Aucune catégorie Sakugabooru accessible.');
  const seenIds = new Set();
  const clips = [];
  for (const { tag: searchTag, posts } of successfulSearches) {
    for (const post of posts) {
      const id = String(post?.id ?? '');
      if (!id || seenIds.has(id) || !usablePost(post) || !isChillSakugabooruClip({ tags: post.tags })) continue;
      seenIds.add(id);
      clips.push({ ...toClip(post), searchTag });
    }
  }
  clips.sort((left, right) => right.score - left.score || left.id.localeCompare(right.id));
  clips.splice(MAX_CLIPS);
  return {
    status: 200,
    body: {
      anime: 'Anime mixte',
      mode: 'mixed',
      total: clips.length,
      source: 'Sakugabooru',
      searchTags: successfulSearches.map(({ tag }) => tag),
      rightsNotice: 'La licence de réutilisation n’est pas vérifiée par Sakugabooru ni par ForumForge. Vérifiez la source avant chaque utilisation.',
      clips,
    },
  };
}

export async function searchSceneAnimeClips(scene = {}, fetchImpl = fetch, { refresh = false } = {}) {
  const sceneTags = sceneSearchTags(scene).filter(safeTag).slice(0, 6);
  if (!sceneTags.length) {
    return { status: 400, body: { error: 'Le texte de cette phase ne contient pas encore de sujet visuel identifiable. Ajoutez une description plus précise.' } };
  }

  const order = refresh ? 'order:random' : 'order:score';
  const queryTags = (tag) => `${tag} ${UPSTREAM_EXCLUSIONS.map((excluded) => `-${excluded}`).join(' ')} ${order}`;
  const fetchTagPage = (tags, page) => Promise.allSettled(tags.map(async (tag) => {
    const posts = await api('/post.json', { tags: queryTags(tag), limit: 100, page }, fetchImpl);
    return { tag, posts: Array.isArray(posts) ? posts : [] };
  }));
  const firstPage = await fetchTagPage(sceneTags, 1);
  const firstPageResults = firstPage.filter((result) => result.status === 'fulfilled').map((result) => result.value);
  let successfulTags = firstPageResults.map(({ tag }) => tag);
  if (!firstPageResults.length) throw firstPage.find((result) => result.status === 'rejected')?.reason || new Error('Aucune recherche Sakugabooru adaptée à cette phase n’a abouti.');

  const seenIds = new Set();
  const clips = [];
  const collect = ({ tag: searchTag, posts }) => {
    for (const post of posts) {
      const id = String(post?.id ?? '');
      if (!id || seenIds.has(id) || !usablePost(post) || !isChillSakugabooruClip({ tags: post.tags })) continue;
      seenIds.add(id);
      clips.push({ ...toClip(post), searchTag });
    }
  };
  firstPageResults.forEach(collect);
  for (const page of [2, 3]) {
    if (clips.length >= 12 || !successfulTags.length) break;
    const nextPage = await fetchTagPage(successfulTags, page);
    const pageResults = nextPage.filter((result) => result.status === 'fulfilled').map((result) => result.value);
    successfulTags = pageResults.map(({ tag }) => tag);
    pageResults.forEach(collect);
  }
  clips.sort((left, right) => right.score - left.score || left.id.localeCompare(right.id));
  clips.splice(MAX_CLIPS);
  return {
    status: 200,
    body: {
      mode: 'scene',
      sceneTags,
      total: clips.length,
      source: 'Sakugabooru',
      searchTags: sceneTags,
      rightsNotice: 'La licence de réutilisation n’est pas vérifiée par Sakugabooru ni par ForumForge. Vérifiez la source avant chaque utilisation.',
      clips,
    },
  };
}

export async function searchThumbnailClips(fetchImpl = fetch, { refresh = false } = {}) {
  const order = refresh ? 'order:random' : 'order:score';
  const pages = await Promise.all(EXTENDED_RESULT_PAGES.map((page) => api('/post.json', { tags: order, limit: 100, page }, fetchImpl)));
  const seenIds = new Set();
  const clips = [];
  for (const posts of pages) {
    for (const post of Array.isArray(posts) ? posts : []) {
      const id = String(post?.id ?? '');
      if (!id || seenIds.has(id) || !usablePost(post)) continue;
      seenIds.add(id);
      clips.push(toClip(post));
    }
  }
  clips.splice(1000);
  return {
    status: 200,
    body: {
      mode: 'thumbnail',
      anime: 'Catalogue Sakugabooru complet',
      total: clips.length,
      source: 'Sakugabooru',
      rightsNotice: 'La licence de réutilisation n’est pas vérifiée par Sakugabooru ni par ForumForge. Vérifiez la source avant chaque utilisation.',
      clips,
    },
  };
}

export async function onRequestGet({ request }) {
  const url = new URL(request.url);
  try {
    const mode = url.searchParams.get('mode');
    let scene = {};
    if (mode === 'scene') {
      try { scene = JSON.parse(url.searchParams.get('scene') || '{}'); }
      catch { return json({ error: 'Les données de texte de la phase sont invalides.' }, 400); }
      if (!scene || typeof scene !== 'object' || Array.isArray(scene)) return json({ error: 'Les données de texte de la phase sont invalides.' }, 400);
    }
    const result = mode === 'thumbnail'
      ? await searchThumbnailClips(fetch, { refresh: Boolean(url.searchParams.get('refresh')) })
      : mode === 'scene'
        ? await searchSceneAnimeClips(scene, fetch, { refresh: Boolean(url.searchParams.get('refresh')) })
      : mode === 'mixed'
        ? await searchMixedAnimeClips(fetch, { exhaustive: url.searchParams.get('all') === '1', refresh: Boolean(url.searchParams.get('refresh')) })
        : await searchAnimeClips(url.searchParams.get('anime'));
    const response = json(result.body, result.status);
    if (url.searchParams.has('refresh')) response.headers.set('Cache-Control', 'no-store');
    return response;
  } catch (error) {
    console.error('[anime-clips]', String(error?.message || error).slice(0, 220));
    return json({ error: 'La recherche Sakugabooru a échoué. Réessayez dans un instant.' }, 502);
  }
}
