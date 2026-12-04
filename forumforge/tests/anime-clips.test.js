import assert from 'node:assert/strict';
import test from 'node:test';
import { onRequestGet, searchAnimeClips } from '../functions/api/anime-clips.js';
import { rankSakugabooruClips, sakugabooruMediaProxyUrl, sceneActionTags } from '../src/sakugabooru-clips.js';

const post = (overrides = {}) => ({
  id: 11,
  tags: 'one_piece animated fighting impact_frames luffy',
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

test('searchAnimeClips resolves One Piece to its exact series tag and returns source/rights metadata', async () => {
  const { fetchImpl, calls } = mockFetch([post()]);
  const result = await searchAnimeClips('One Piece', fetchImpl);
  assert.equal(result.status, 200);
  assert.equal(result.body.seriesTag, 'one_piece');
  assert.equal(result.body.clips[0].id, '11');
  assert.equal(result.body.clips[0].rightsStatus, 'non-vérifiés');
  assert.match(result.body.rightsNotice, /licence de réutilisation n’est pas vérifiée/i);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url.searchParams.get('tags'), 'one_piece order:score');
  assert.match(calls[0].options.headers['User-Agent'], /ForumForge/);
});

test('search route validates empty anime and handles upstream failure as structured JSON', async (t) => {
  const empty = await onRequestGet({ request: new Request('https://forumforge.test/api/anime-clips') });
  assert.equal(empty.status, 400);
  t.mock.method(globalThis, 'fetch', async () => { throw new Error('network unavailable'); });
  const failed = await onRequestGet({ request: new Request('https://forumforge.test/api/anime-clips?anime=One%20Piece') });
  assert.equal(failed.status, 502);
  assert.match((await failed.json()).error, /recherche Sakugabooru a échoué/i);
});

test('search filters non-video, explicit, low-resolution, non-landscape and oversized candidates', async () => {
  const { fetchImpl } = mockFetch([
    post(),
    post({ id: 12, file_ext: 'jpg' }),
    post({ id: 13, rating: 'e' }),
    post({ id: 14, rating: 'q' }),
    post({ id: 15, height: 320 }),
    post({ id: 16, width: 640, height: 480 }),
    post({ id: 17, file_size: 101 * 1024 * 1024 }),
    post({ id: 18, tags: 'one_piece genga fighting' }),
    post({ id: 19, file_url: 'https://evil.example/data/0123456789abcdef0123456789abcdef.mp4' }),
  ]);
  const result = await searchAnimeClips('One Piece', fetchImpl);
  assert.deepEqual(result.body.clips.map((clip) => clip.id), ['11']);
});

test('unsupported series are not guessed from a loose partial title', async () => {
  const fetchImpl = async () => Response.json([{ id: 1, name: 'attack_titan_side_project', count: 200, type: 3 }]);
  const result = await searchAnimeClips('Attack Titan', fetchImpl);
  assert.equal(result.status, 404);
});

test('scene action ranking prefers matching Sakugabooru tags and avoids already-used clips', () => {
  const scene = { title: 'Le combat', narration: 'Luffy frappe et déclenche une explosion.' };
  const tags = sceneActionTags(scene);
  assert.ok(tags.includes('fighting'));
  const ranked = rankSakugabooruClips([
    { id: 1, tags: ['dialogue'], score: 500 },
    { id: 2, tags: ['fighting', 'explosions'], score: 20 },
    { id: 3, tags: ['fighting'], score: 100 },
  ], scene, { excludeIds: ['3'], limit: 3 });
  assert.deepEqual(ranked.map((clip) => clip.id), [2, 1]);
  assert.deepEqual(ranked[0].matchedTags, ['fighting', 'explosions']);
});

test('media URLs must be Sakugabooru data files with valid hashed names', () => {
  assert.match(sakugabooruMediaProxyUrl('https://www.sakugabooru.com/data/0123456789abcdef0123456789abcdef.mp4'), /^\/api\/anime-clip-media\?/);
  assert.throws(() => sakugabooruMediaProxyUrl('https://evil.example/video.mp4'), /invalide/i);
});
