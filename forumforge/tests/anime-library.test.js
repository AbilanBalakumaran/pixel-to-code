import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { ANIME_LIBRARIES } from '../lib/anime-library.js';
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

  test(`${title}: five plans receive five different image selections without APIs`, async () => {
    const scenes = Array.from({ length: 5 }, (_, index) => ({ id: index + 1, title: `Plan ${index + 1}`, narration: 'Une discussion sur la cohérence de la fin.' }));
    const { body } = await findStoryboardImages({ anime: title, scenes }, { TAVILY_API_KEY: 'unavailable', GEMINI_API_KEY: 'unavailable' }, { fetchImpl: () => assert.fail('No external API must be called') });
    assert.equal(body.mode, 'curated-library');
    assert.equal(body.imagesByScene.length, 5);
    assert.equal(new Set(body.imagesByScene.map((scene) => scene.images[0])).size, 5);
    const applied = applySceneImageResults(scenes, body.imagesByScene, title, scenes.map((scene) => scene.id));
    assert.ok(applied.every((scene) => scene.imageUrl && scene.suggestions.length === 8));
    let first = applied[0];
    const seen = new Set([first.imageUrl]);
    for (let index = 0; index < 24; index++) {
      const next = nextSceneImage(first, title);
      assert.ok(next);
      assert.notEqual(next, first.imageUrl);
      first = selectSceneImage(first, next, title);
      seen.add(next);
    }
    assert.equal(seen.size, 8);
  });
}

test('library cannot leak a different anime through relative URLs', () => {
  assert.equal(isSceneImageUrl('/anime-images/one-piece/01.jpg', 'Jujutsu Kaisen'), false);
  assert.equal(isSceneImageUrl('/anime-images/jujutsu-kaisen/01.jpg', 'One Piece'), false);
  assert.equal(isSceneImageUrl('/anime-images/one-piece/../private.jpg', 'One Piece'), false);
  assert.equal(isSceneImageUrl('//evil.test/image.jpg', 'One Piece'), false);
});

test('replacement excludes old images and preserves the explicit anime alias', async () => {
  const { body } = await findStoryboardImages({ anime: 'JJK', scenes: [{ id: 1, excludeUrls: ['/anime-images/jujutsu-kaisen/01.jpg'] }] });
  assert.equal(body.imagesByScene[0].anime, 'JJK');
  assert.equal(body.imagesByScene[0].images.length, 7);
  assert.ok(!body.imagesByScene[0].images.includes('/anime-images/jujutsu-kaisen/01.jpg'));
});
