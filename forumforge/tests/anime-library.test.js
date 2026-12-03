import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { ANIME_LIBRARIES, libraryImagesForScene } from '../lib/anime-library.js';
import { findStoryboardImages } from '../lib/image-search.js';
import { applySceneImageResults, nextSceneImage, selectSceneImage, isSceneImageUrl } from '../src/scene-images.js';

for (const [title, images] of Object.entries(ANIME_LIBRARIES)) {
  test(`${title}: all eight real image files exist and have JPEG bytes`, async () => {
    assert.equal(images.length, 8);
    for (const image of images) {
      const bytes = await readFile(new URL(`../public${image.url}`, import.meta.url));
      assert.ok(bytes.length > 20000, image.url);
      assert.equal(bytes[0], 0xff);
      assert.equal(bytes[1], 0xd8);
      assert.equal(isSceneImageUrl(image.url, title), true);
    }
  });

  test(`${title}: plans receive different subject-matched image selections without APIs`, async () => {
    const tags = [...new Set(images.flatMap((image) => image.tags))].slice(0, 5);
    const scenes = tags.map((tag, index) => ({ id: index + 1, title: `Plan ${index + 1}`, narration: `Une scène sur ${tag}.` }));
    const { body } = await findStoryboardImages({ anime: title, scenes }, { TAVILY_API_KEY: 'unavailable', GEMINI_API_KEY: 'unavailable' }, { fetchImpl: () => assert.fail('No external API must be called') });
    assert.equal(body.mode, 'curated-library');
    assert.equal(body.imagesByScene.length, 5);
    assert.ok(new Set(body.imagesByScene.map((scene) => scene.images[0])).size >= 3);
    const applied = applySceneImageResults(scenes, body.imagesByScene, title, scenes.map((scene) => scene.id));
    assert.ok(applied.every((scene) => scene.imageUrl && scene.suggestions.length > 0));
    let first = applied[0];
    const seen = new Set([first.imageUrl]);
    for (let index = 0; index < 24; index++) {
      const next = nextSceneImage(first, title);
      assert.ok(next);
      assert.notEqual(next, first.imageUrl);
      first = selectSceneImage(first, next, title);
      seen.add(next);
    }
    assert.ok(seen.size > 1);
  });
}

test('library cannot leak a different anime through relative URLs', () => {
  assert.equal(isSceneImageUrl('/anime-images/one-piece/01.jpg', 'Jujutsu Kaisen'), false);
  assert.equal(isSceneImageUrl('/anime-images/jujutsu-kaisen/01.jpg', 'One Piece'), false);
  assert.equal(isSceneImageUrl('/anime-images/one-piece/../private.jpg', 'One Piece'), false);
  assert.equal(isSceneImageUrl('//evil.test/image.jpg', 'One Piece'), false);
});

test('replacement excludes old images and preserves the explicit anime alias', async () => {
  const { body } = await findStoryboardImages({ anime: 'JJK', scenes: [{ id: 1, title: 'Sukuna combat', narration: 'Sukuna enters the combat.', excludeUrls: ['/anime-images/jujutsu-kaisen/01.jpg'] }] });
  assert.equal(body.imagesByScene[0].anime, 'JJK');
  assert.ok(body.imagesByScene[0].images.length > 0);
  assert.ok(!body.imagesByScene[0].images.includes('/anime-images/jujutsu-kaisen/01.jpg'));
});

test('seeded library selection varies by generation, is repeatable, and avoids duplicates across scenes', async () => {
  const scenes = Array.from({ length: 8 }, (_, index) => ({ id: index + 1, title: `Luffy scene ${index + 1}`, narration: 'Luffy and the crew sail together.' }));
  const request = (seed) => findStoryboardImages({ anime: 'One Piece', seed, scenes }, {}, { fetchImpl: () => assert.fail('No external API expected') });
  const a = (await request('generation-a')).body.imagesByScene.map((item) => item.images[0]);
  const aAgain = (await request('generation-a')).body.imagesByScene.map((item) => item.images[0]);
  const b = (await request('generation-b')).body.imagesByScene.map((item) => item.images[0]);
  assert.deepEqual(a, aAgain);
  assert.ok(new Set(a.filter(Boolean)).size > 1);
  assert.notDeepEqual(a, b);
});

test('global and scene exclusions are honored until exhausted, then a verified image is reused', async () => {
  const excluded = ANIME_LIBRARIES['One Piece'].slice(0, 8).map((entry) => entry.url);
  const result = await findStoryboardImages({ anime: 'One Piece', excludeUrls: excluded.slice(0, 7), scenes: [
    { id: 1, title: 'Luffy at sea', narration: 'Luffy sails with the crew.', excludeUrls: [excluded[7]] },
    { id: 2, title: 'Luffy and crew', narration: 'The crew stays together.' },
  ] }, {}, { fetchImpl: () => assert.fail('No external API expected') });
  const selected = result.body.imagesByScene.map((item) => item.images[0]).filter(Boolean);
  assert.ok(result.body.imagesByScene[0].images.length > 0);
  assert.ok(selected.every((url) => ANIME_LIBRARIES['One Piece'].some((entry) => entry.url === url)));
  assert.equal(selected.length, 2);
});


test('narration keywords prioritize the exact character, arc and action instead of substring matches', () => {
  const gojo = libraryImagesForScene('Jujutsu Kaisen', { title: 'Gojo à Shibuya', narration: 'Satoru Gojo entre dans le combat.' }, 0);
  assert.equal(gojo[0].url, '/anime-images/jujutsu-kaisen/06.jpg');
  const egghead = libraryImagesForScene('One Piece', { narration: 'Luffy arrive à Egghead avec son équipage.' }, 0);
  assert.equal(egghead[0].url, '/anime-images/one-piece/04.jpg');
  const partial = libraryImagesForScene('Jujutsu Kaisen', { narration: 'go traverse la ville.' }, 0);
  assert.notEqual(partial[0].url, '/anime-images/jujutsu-kaisen/06.jpg');
});

test('One Piece diversification keeps verified same-series alternatives after excluding prior renders', async () => {
  const previouslyUsed = [1, 2, 3, 5, 6].map((number) => `/anime-images/one-piece/0${number}.jpg`);
  const scenes = [
    { id: 1, title: 'Luffy à Egghead', narration: 'Luffy arrive à Egghead.', excludeUrls: previouslyUsed },
    { id: 2, title: 'Luffy à Wano', narration: 'Luffy et son équipage visitent Wano.', excludeUrls: previouslyUsed },
  ];
  const { body } = await findStoryboardImages({ anime: 'One Piece', useLibrary: true, useCatalog: false, scenes }, {}, { useLibrary: true, useCatalog: false });
  assert.equal(body.mode, 'curated-library');
  assert.ok(body.imagesByScene.every((scene) => scene.images.length > 0));
  assert.ok(body.imagesByScene.every((scene) => scene.images.every((url) => !previouslyUsed.includes(url))));
  assert.equal(body.imagesByScene[0].images[0], '/anime-images/one-piece/04.jpg');
  assert.equal(body.imagesByScene[1].images[0], '/anime-images/one-piece/08.jpg');
});

test('all previously used One Piece images still fall back to a phrase-matched image other than the current one', async () => {
  const allImages = ANIME_LIBRARIES['One Piece'].map((entry) => entry.url);
  const { body } = await findStoryboardImages({
    anime: 'One Piece', useLibrary: true, useCatalog: false,
    scenes: [{
      id: 1, title: 'Phrase 1', narration: 'Luffy arrive à Egghead.',
      currentImageUrl: '/anime-images/one-piece/02.jpg', excludeUrls: allImages,
    }],
  }, {}, { useLibrary: true, useCatalog: false });
  const result = body.imagesByScene[0];
  assert.equal(body.mode, 'curated-library');
  assert.ok(result.images.length > 0);
  assert.equal(result.images[0], '/anime-images/one-piece/04.jpg');
  assert.ok(!result.images.includes('/anime-images/one-piece/02.jpg'));
});
