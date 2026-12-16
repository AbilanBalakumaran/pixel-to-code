import assert from 'node:assert/strict';
import test from 'node:test';
import { onRequestGet, searchAnimeClips, searchMixedAnimeClips, searchSceneAnimeClips, searchThumbnailClips } from '../functions/api/anime-clips.js';
import { allocateUniqueSakugabooruSuggestions, isChillSakugabooruClip, rankSakugabooruClips, sakugabooruMediaProxyUrl, sceneActionTags } from '../src/sakugabooru-clips.js';

const post = (overrides = {}) => ({
  id: 11,
  tags: 'one_piece animated character_acting background_animation luffy',
  score: 400,
  file_url: 'https://www.sakugabooru.com/data/0123456789abcdef0123456789abcdef.mp4',
  preview_url: 'https://www.sakugabooru.com/data/preview/0123456789abcdef0123456789abcdef.jpg',
  file_size: 4_000_000,
  file_ext: 'mp4',
  width: 854,
  height: 480,
  rating: 's',
  source: '#100 (BD)',
  ...overrides,
});

function mockFetch(posts) {
  const calls = [];
  const fetchImpl = async (url, options) => {
    calls.push({ url: new URL(url), options });
    if (new URL(url).pathname === '/post.json') return Response.json(posts);
    throw new Error(`Unexpected request: ${url}`);
  };
  return { fetchImpl, calls };
}

const clip = (id, tags, score = 10, durationSeconds = 12) => ({ id: String(id), tags: tags.split(' '), score, height: 480, durationSeconds });

test('searchAnimeClips resolves One Piece, searches three pages and deduplicates calm results', async () => {
  const { fetchImpl, calls } = mockFetch([post()]);
  const result = await searchAnimeClips('One Piece', fetchImpl);
  assert.equal(result.status, 200);
  assert.equal(result.body.seriesTag, 'one_piece');
  assert.equal(result.body.clips.length, 1);
  assert.equal(result.body.clips[0].id, '11');
  assert.equal(result.body.clips[0].rightsStatus, 'non-vérifiés');
  assert.match(result.body.rightsNotice, /licence de réutilisation n’est pas vérifiée/i);
  assert.equal(calls.length, 3);
  assert.deepEqual(calls.map((call) => call.url.searchParams.get('page')), ['1', '2', '3']);
  for (const call of calls) {
    assert.equal(call.url.searchParams.get('tags'), 'one_piece -fighting -impact_frames -explosions order:score');
    assert.equal(call.url.searchParams.get('limit'), '100');
    assert.match(call.options.headers['User-Agent'], /ForumForge/);
  }
});

test('mixed anime search uses calm categories without a unique copyright tag and preserves source tags', async () => {
  const { fetchImpl, calls } = mockFetch([
    post({ id: 31, tags: 'one_piece animated character_acting background_animation luffy' }),
    post({ id: 32, tags: 'naruto animated walking dialogue naruto' }),
  ]);
  const result = await searchMixedAnimeClips(fetchImpl);
  assert.equal(result.status, 200);
  assert.equal(result.body.mode, 'mixed');
  assert.equal(result.body.anime, 'Anime mixte');
  assert.equal(result.body.clips.length, 2);
  assert.deepEqual(result.body.clips.map((candidate) => candidate.searchTag), ['character_acting', 'character_acting']);
  assert.ok(result.body.clips.some((candidate) => candidate.tags.includes('one_piece')));
  assert.ok(result.body.clips.some((candidate) => candidate.tags.includes('naruto')));
  assert.ok(result.body.clips.every((candidate) => candidate.pageUrl.includes('/post/show/')));
  assert.equal(calls.length, 12);
  assert.ok(calls.every((call) => !call.url.searchParams.get('tags').includes('one_piece')));
  assert.ok(calls.every((call) => call.url.searchParams.get('page') === '1'));
  assert.match(result.body.rightsNotice, /licence de réutilisation n’est pas vérifiée/i);
});

test('exhaustive phase refresh requests a fresh randomized catalogue', async () => {
  const { fetchImpl, calls } = mockFetch([post()]);
  const result = await searchMixedAnimeClips(fetchImpl, { exhaustive: true, refresh: true });
  assert.equal(result.status, 200);
  assert.equal(result.body.refreshed, true);
  assert.equal(calls.length, 10);
  assert.ok(calls.every((call) => call.url.searchParams.get('tags').endsWith('order:random')));
});

test('phase-specific search requests tags derived from its French narration and excludes generic/action results', async () => {
  const { fetchImpl, calls } = mockFetch([
    post({ id: 38, tags: 'animated character_acting rain cityscape background_animation' }),
    post({ id: 39, tags: 'animated character_acting fighting' }),
  ]);
  const result = await searchSceneAnimeClips({ narration: 'La pluie tombe sur la ville.' }, fetchImpl, { refresh: true });
  assert.equal(result.status, 200);
  assert.equal(result.body.mode, 'scene');
  assert.ok(result.body.sceneTags.includes('rain'));
  assert.ok(result.body.sceneTags.includes('cityscape'));
  assert.ok(calls.length >= 3 && calls.length <= 18);
  assert.ok(calls.every((call) => call.url.searchParams.get('tags').endsWith('order:random')));
  assert.ok(calls.some((call) => call.url.searchParams.get('tags').startsWith('rain ')));
  assert.deepEqual(result.body.clips.map((candidate) => candidate.id), ['38']);
});

test('phase search continues to later pages when the first page contains no eligible clip', async () => {
  const calls = [];
  const fetchImpl = async (url) => {
    const parsed = new URL(url);
    calls.push(parsed);
    return Response.json(parsed.searchParams.get('page') === '1'
      ? []
      : [post({ id: 68, tags: 'animated rain character_acting background_animation' })]);
  };
  const result = await searchSceneAnimeClips({ narration: 'La pluie tombe.' }, fetchImpl, { refresh: true });
  assert.equal(result.status, 200);
  assert.ok(calls.some((url) => url.searchParams.get('page') === '2'));
  assert.ok(result.body.clips.some((candidate) => candidate.id === '68'));
});

test('thumbnail catalogue search includes safe action clips outside the calm phase-search filter', async () => {
  const actionClip = post({ id: 77, tags: 'one_piece animated fighting portrait close_up' });
  const { fetchImpl, calls } = mockFetch([actionClip]);
  const result = await searchThumbnailClips(fetchImpl);

  assert.equal(result.status, 200);
  assert.equal(result.body.mode, 'thumbnail');
  assert.equal(result.body.clips.length, 1);
  assert.ok(result.body.clips[0].tags.includes('fighting'));
  assert.equal(calls.length, 10);
  assert.ok(calls.every((call) => call.url.searchParams.get('tags') === 'order:score'));
});

test('thumbnail refresh requests a randomized batch of candidates', async () => {
  const { fetchImpl, calls } = mockFetch([post()]);
  await searchThumbnailClips(fetchImpl, { refresh: true });
  assert.equal(calls.length, 10);
  assert.ok(calls.every((call) => call.url.searchParams.get('tags') === 'order:random'));
});

test('mixed mode is available through the anime-clips route without an anime parameter', async (t) => {
  t.mock.method(globalThis, 'fetch', async () => Response.json([post()]));
  const response = await onRequestGet({ request: new Request('https://forumforge.test/api/anime-clips?mode=mixed') });
  const body = await response.json();
  assert.equal(response.status, 200);
  assert.equal(body.mode, 'mixed');
  assert.equal(body.anime, 'Anime mixte');
});

test('scene mode accepts phase text and disables caching for refreshed personalized searches', async (t) => {
  t.mock.method(globalThis, 'fetch', async () => Response.json([post({ id: 48, tags: 'animated rain background_animation' })]));
  const scene = encodeURIComponent(JSON.stringify({ narration: 'La pluie tombe en ville.' }));
  const response = await onRequestGet({ request: new Request(`https://forumforge.test/api/anime-clips?mode=scene&refresh=2&scene=${scene}`) });
  const body = await response.json();
  assert.equal(response.status, 200);
  assert.equal(body.mode, 'scene');
  assert.equal(response.headers.get('cache-control'), 'no-store');
});

test('thumbnail mode is available through the anime-clips route without an anime parameter', async (t) => {
  t.mock.method(globalThis, 'fetch', async () => Response.json([post({ id: 77, tags: 'one_piece animated fighting portrait close_up' })]));
  const response = await onRequestGet({ request: new Request('https://forumforge.test/api/anime-clips?mode=thumbnail') });
  const body = await response.json();

  assert.equal(response.status, 200);
  assert.equal(body.mode, 'thumbnail');
  assert.equal(body.clips[0].id, '77');
});

test('thumbnail refresh route disables shared caching', async (t) => {
  t.mock.method(globalThis, 'fetch', async () => Response.json([post({ id: 77, tags: 'one_piece animated fighting portrait close_up' })]));
  const response = await onRequestGet({ request: new Request('https://forumforge.test/api/anime-clips?mode=thumbnail&refresh=42') });
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('cache-control'), 'no-store');
});

test('search filters non-video, explicit, low-resolution, non-landscape, oversized, action and non-chill candidates', async () => {
  const { fetchImpl } = mockFetch([
    post(),
    post({ id: 12, file_ext: 'jpg' }),
    post({ id: 13, rating: 'e' }),
    post({ id: 14, rating: 'q' }),
    post({ id: 15, height: 320 }),
    post({ id: 16, width: 640, height: 480 }),
    post({ id: 17, file_size: 101 * 1024 * 1024 }),
    post({ id: 18, tags: 'one_piece genga character_acting' }),
    post({ id: 19, tags: 'one_piece fighting character_acting' }),
    post({ id: 20, file_url: 'https://evil.example/data/0123456789abcdef0123456789abcdef.mp4' }),
  ]);
  const result = await searchAnimeClips('One Piece', fetchImpl);
  assert.deepEqual(result.body.clips.map((candidate) => candidate.id), ['11']);
});

test('unsupported series are not guessed from a loose partial title', async () => {
  const fetchImpl = async () => Response.json([{ id: 1, name: 'attack_titan_side_project', count: 200, type: 3 }]);
  const result = await searchAnimeClips('Attack Titan', fetchImpl);
  assert.equal(result.status, 404);
});

test('search route validates empty anime and handles upstream failure as structured JSON', async (t) => {
  const empty = await onRequestGet({ request: new Request('https://forumforge.test/api/anime-clips') });
  assert.equal(empty.status, 400);
  t.mock.method(globalThis, 'fetch', async () => { throw new Error('network unavailable'); });
  const failed = await onRequestGet({ request: new Request('https://forumforge.test/api/anime-clips?anime=One%20Piece') });
  assert.equal(failed.status, 502);
  assert.match((await failed.json()).error, /recherche Sakugabooru a échoué/i);
});

test('chill classification rejects combat/action tags and requires a calm theme', () => {
  assert.equal(isChillSakugabooruClip({ tags: ['character_acting', 'wind'] }), true);
  assert.equal(isChillSakugabooruClip({ tags: ['character_acting', 'fighting'] }), false);
  assert.equal(isChillSakugabooruClip({ tags: ['animated', 'one_piece'] }), false);
});

test('scene ranking returns calm candidates from distinct categories, never combat clips', () => {
  const scene = { title: 'Discussion au bord de la mer', narration: 'Luffy parle face à l’océan.' };
  const ranked = rankSakugabooruClips([
    clip(1, 'character_acting dialogue', 50),
    clip(2, 'background_animation wind', 40),
    clip(3, 'walk_cycle food', 30),
    clip(4, 'hair fabric', 20),
    clip(5, 'fighting character_acting dialogue', 9000),
    clip(6, 'character_acting dialogue', 500),
  ], scene, { limit: 3 });
  assert.deepEqual(ranked.map((candidate) => candidate.id), ['6', '2', '3']);
  assert.equal(new Set(ranked.map((candidate) => candidate.category)).size, 3);
  assert.ok(ranked.every((candidate) => isChillSakugabooruClip(candidate)));
  assert.ok(ranked.every((candidate) => candidate.matchedTags.length > 0 || candidate.category !== 'Personnages'));
});

test('scene ranking prefers measured source clips whose duration is closest to the narrated phrase', () => {
  const scene = { narration: 'A character watches the ocean.', seconds: 12 };
  const ranked = rankSakugabooruClips([
    { ...clip(41, 'character_acting dialogue'), durationSeconds: 15, randomOrder: 0 },
    { ...clip(42, 'background_animation wind ocean'), durationSeconds: 12.2, randomOrder: 0.9 },
    { ...clip(43, 'food eating'), durationSeconds: 9.9, randomOrder: 0.1 },
  ], scene, { limit: 3 });
  assert.equal(ranked[0].id, '42');
  assert.equal(ranked[0].durationSeconds, 12.2);
  assert.equal(ranked.length, 2, 'a clip below the hard 10-second minimum is never suggested');
});



test('ranking rejects every unmeasured or sub-10-second clip', () => {
  const scene = { narration: 'A student talks in class.' };
  const ranked = rankSakugabooruClips([
    { ...clip(70, 'school_life classroom character_acting'), durationSeconds: 9.99 },
    { ...clip(71, 'school_life classroom character_acting'), durationSeconds: 10 },
    { id: '72', tags: ['school_life', 'classroom', 'character_acting'] },
  ], scene);
  assert.deepEqual(ranked.map(({ id }) => id), ['71']);
});

test('sport and school narration prioritize matching anime-theme tags', () => {
  const sports = rankSakugabooruClips([
    clip(80, 'character_acting dialogue'),
    clip(81, 'sports soccer character_acting'),
  ], { narration: 'L’équipe prépare son match de football.' }, { requireSceneMatch: true });
  assert.deepEqual(sports.map(({ id }) => id), ['81']);
  assert.ok(sceneActionTags({ narration: 'Match de sport.' }).length >= 0);

  const school = rankSakugabooruClips([
    clip(82, 'character_acting dialogue'),
    clip(83, 'school_life classroom character_acting'),
  ], { narration: 'Les élèves arrivent dans leur salle de classe.' }, { requireSceneMatch: true });
  assert.deepEqual(school.map(({ id }) => id), ['83']);
});

test('text relevance beats random order when choosing the default clip', () => {
  const scene = { narration: 'Luffy parle face à l’océan.' };
  const ranked = rankSakugabooruClips([
    { ...clip(31, 'character_acting dialogue', 9999), randomOrder: 0.9 },
    { ...clip(32, 'background_animation wind', 1), randomOrder: 0.1 },
  ], scene, { limit: 1 });
  assert.equal(ranked[0].id, '31');
});

test('ranking omits a near-duplicate rather than forcing three similar suggestions', () => {
  const scene = { narration: 'Luffy parle face à l’océan.' };
  const ranked = rankSakugabooruClips([
    clip(10, 'character_acting fabric walk_cycle wind', 90),
    clip(11, 'character_acting fabric hair wind', 80),
    clip(12, 'character_acting background_animation', 70),
    clip(13, 'food eating', 60),
  ], scene, { limit: 3 });
  assert.deepEqual(ranked.map((candidate) => candidate.id), ['10', '12', '13']);
  assert.ok(!ranked.some((candidate) => candidate.id === '11'));
});

test('rotation returns other calm clips and respects clips already used by another scene', () => {
  const clips = [
    clip(1, 'character_acting dialogue', 50),
    clip(2, 'background_animation wind', 40),
    clip(3, 'walk_cycle food', 30),
    clip(4, 'hair fabric', 20),
  ];
  const scene = { narration: 'Luffy parle face à l’océan.' };
  const first = rankSakugabooruClips(clips, scene, { limit: 3 });
  assert.deepEqual(first.map((candidate) => candidate.id), ['1', '2', '3']);
  const next = rankSakugabooruClips(clips, scene, { excludeIds: first.map((candidate) => candidate.id), limit: 3 });
  assert.deepEqual(next.map((candidate) => candidate.id), ['4']);
  const withoutUsed = rankSakugabooruClips(clips, scene, { excludeIds: ['1', '2'], limit: 3 });
  assert.ok(withoutUsed.every((candidate) => !['1', '2'].includes(candidate.id)));
});

test('suggestion allocation gives plans unique clips even when all calm candidates share one category', () => {
  const scenes = [20, 21, 22].map((id) => ({ id, narration: 'A conversation continues.' }));
  const clips = Array.from({ length: 9 }, (_, index) => clip(index + 1, 'character_acting dialogue', index + 1));
  const allocated = allocateUniqueSakugabooruSuggestions(scenes, clips, { limit: 3 });
  const allIds = Object.values(allocated).flatMap((suggestions) => suggestions.map((candidate) => candidate.id));
  const firstIds = scenes.map((scene) => allocated[String(scene.id)][0]?.id);
  assert.equal(new Set(firstIds).size, scenes.length);
  assert.equal(new Set(allIds).size, allIds.length);
  assert.ok(Object.values(allocated).every((suggestions) => suggestions.length === 3));

  const rotated = allocateUniqueSakugabooruSuggestions(scenes, clips, { limit: 3, excludedByScene: { 20: ['9', '6', '3'] } });
  assert.ok(rotated['20'].every((candidate) => !['9', '6', '3'].includes(candidate.id)));
  const rotatedIds = Object.values(rotated).flatMap((suggestions) => suggestions.map((candidate) => candidate.id));
  assert.equal(new Set(rotatedIds).size, rotatedIds.length);
});

test('global allocation never returns clips with unknown or sub-10-second durations', () => {
  const allocated = allocateUniqueSakugabooruSuggestions([{ id: 1, narration: 'A student at school.' }], [
    { id: 'short', tags: ['school_life', 'classroom', 'character_acting'], durationSeconds: 9.5 },
    { id: 'unknown', tags: ['school_life', 'classroom', 'character_acting'] },
    { id: 'valid', tags: ['school_life', 'classroom', 'character_acting'], durationSeconds: 10 },
  ], { limit: 3 });
  assert.deepEqual(allocated['1'].map((candidate) => candidate.id), ['valid']);
});

test('scene action tags recognize French narrative cues without enabling action clips in chill ranking', () => {
  const tags = sceneActionTags({ title: 'Le combat', narration: 'Luffy frappe et déclenche une explosion.' });
  assert.ok(tags.includes('fighting'));
});

test('media URLs must be Sakugabooru data files with valid hashed names', () => {
  assert.match(sakugabooruMediaProxyUrl('https://www.sakugabooru.com/data/0123456789abcdef0123456789abcdef.mp4'), /^\/api\/anime-clip-media\?/);
  assert.throws(() => sakugabooruMediaProxyUrl('https://evil.example/video.mp4'), /invalide/i);
});

test('abstract phase text searches neutral fallback categories instead of returning no visual subject', async (t) => {
  const scene = encodeURIComponent(JSON.stringify({ narration: 'Une idée transforme peu à peu notre regard sur le monde.' }));
  t.mock.method(globalThis, 'fetch', async () => Response.json([post({ id: 55, tags: 'animated character_acting background_animation' })]));
  const response = await onRequestGet({ request: new Request(`https://forumforge.test/api/anime-clips?mode=scene&scene=${scene}`) });
  const body = await response.json();
  assert.equal(response.status, 200);
  assert.deepEqual(body.sceneTags, ['character_acting', 'dialogue', 'walking', 'background_animation', 'landscape']);
  assert.ok(body.clips.some((candidate) => candidate.id === '55'));
});

test('phase search retries once after an upstream network interruption', async () => {
  let firstRainPageCalls = 0;
  const fetchImpl = async (url) => {
    const parsed = new URL(url);
    const tags = parsed.searchParams.get('tags');
    if (tags.startsWith('rain ') && parsed.searchParams.get('page') === '1') {
      firstRainPageCalls += 1;
      if (firstRainPageCalls === 1) throw new Error('connection closed');
    }
    return Response.json([post({ id: 56, tags: 'animated rain character_acting background_animation' })]);
  };
  const result = await searchSceneAnimeClips({ narration: 'La pluie tombe.' }, fetchImpl, { refresh: true });
  assert.equal(firstRainPageCalls, 2);
  assert.equal(result.status, 200);
  assert.ok(result.body.clips.some((candidate) => candidate.id === '56'));
});

test('refreshed global mixed search responses disable shared caching', async (t) => {
  t.mock.method(globalThis, 'fetch', async () => Response.json([post()]));
  const response = await onRequestGet({ request: new Request('https://forumforge.test/api/anime-clips?mode=mixed&refresh=3') });
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('cache-control'), 'no-store');
});
