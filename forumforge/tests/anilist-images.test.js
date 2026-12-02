import test from 'node:test';
import assert from 'node:assert/strict';
import { findAnimeCatalogImages } from '../lib/anilist-images.js';
import { findStoryboardImages, resolveAnimeIdentity } from '../lib/image-search.js';
import { withLibraryImages } from '../src/scene-images.js';

const banner = 'https://s4.anilist.co/file/anilistcdn/media/anime/banner/20-test.jpg';
const cover = 'https://s4.anilist.co/file/anilistcdn/media/anime/cover/large/bx20-test.jpg';
const media = { id: 20, type: 'ANIME', title: { romaji: 'Naruto', english: 'Naruto', native: 'ナルト' }, bannerImage: banner, coverImage: { extraLarge: cover }, trailer: null };
const respond = (value) => async () => Response.json({ data: { Media: value } });

test('catalog ties safe image URLs to an exact typed anime record', async () => {
  const result = await findAnimeCatalogImages('Naruto', resolveAnimeIdentity('Naruto'), { fetchImpl: respond(media), useCache: false });
  assert.equal(result.id, 20);
  assert.deepEqual(result.images, [banner, cover]);
});

test('catalog rejects a different anime, a manga record, and untrusted image hosts', async () => {
  for (const value of [{ ...media, type: 'MANGA' }, { ...media, title: { english: 'One Piece' } }, { ...media, bannerImage: 'https://evil.test/image.jpg', coverImage: null }]) {
    assert.equal(await findAnimeCatalogImages('Naruto', resolveAnimeIdentity('Naruto'), { fetchImpl: respond(value), useCache: false }), null);
  }
});

test('catalog supports an exact anime title outside the local alias list', async () => {
  const result = await findAnimeCatalogImages('Kingdom', null, { fetchImpl: respond({ ...media, id: 12031, title: { english: 'Kingdom' } }), useCache: false });
  assert.equal(result.id, 12031);
});

test('storyboard uses catalog without Tavily or Gemini keys and retains the anime label', async () => {
  const { body } = await findStoryboardImages({ anime: 'Naruto', scenes: [{ id: 1 }, { id: 2 }] }, {}, { fetchImpl: respond(media) });
  assert.equal(body.mode, 'anime-catalog');
  assert.ok(body.imagesByScene.every((scene) => scene.anime === 'Naruto' && scene.images.length === 2 && scene.catalogId === 20));
  assert.notEqual(body.imagesByScene[0].images[0], body.imagesByScene[1].images[0]);
});

test('interface can fill confirmed JJK images with no image API request at all', () => {
  const scenes = [{ id: 1, title: 'Premier plan' }, { id: 2, title: 'Deuxième plan' }];
  const filled = withLibraryImages(scenes, 'Jujutsu Kaisen');
  assert.ok(filled.every((scene) => scene.imageUrl.startsWith('/anime-images/jujutsu-kaisen/')));
  assert.notEqual(filled[0].imageUrl, filled[1].imageUrl);
  assert.equal(withLibraryImages(scenes, 'Unknown')[0].imageUrl, '');
});
