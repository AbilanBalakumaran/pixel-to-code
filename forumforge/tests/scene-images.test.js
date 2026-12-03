import test from 'node:test';
import assert from 'node:assert/strict';
import { animeIdentity, applySceneImageResults, discardSceneImage, isSceneImageUrl, nextSceneImage, resetSceneImage, restoreSceneImage, sceneImageCandidates, selectSceneImage, withLibraryImages } from '../src/scene-images.js';
import { libraryImagesForScene } from '../lib/anime-library.js';

const one = 'https://images.example/one-piece-1.jpg';
const two = 'https://images.example/one-piece-2.jpg';
const three = 'https://images.example/one-piece-3.jpg';
const scene = { id: 1, title: 'Le départ', narration: 'Luffy prend la mer.', imageUrl: one, imageSource: 'search', animeContext: 'One Piece', suggestions: [one, two, three], imageHistory: [one] };

test('normalizes title case and whitespace without mixing different anime', () => {
  assert.equal(animeIdentity('  ONE   PIECE '), animeIdentity('One Piece'));
  assert.notEqual(animeIdentity('One Piece'), animeIdentity('Jujutsu Kaisen'));
});

test('replacement changes only the requested shot and preserves its narration', () => {
  const other = { ...scene, id: 2 };
  const [changed, untouched] = applySceneImageResults([scene, other], [{ id: 1, anime: 'One Piece', images: [two] }], 'One Piece', [1], true);
  assert.equal(changed.imageUrl, two);
  assert.equal(changed.narration, scene.narration);
  assert.equal(untouched, other);
});

test('an unrelated anime response cannot populate an empty shot', () => {
  const empty = resetSceneImage(scene);
  const [result] = applySceneImageResults([empty], [{ id: 1, anime: 'Jujutsu Kaisen', images: [two] }], 'One Piece', [1]);
  assert.equal(result.imageUrl, '');
  assert.deepEqual(result.suggestions, []);
});

test('empty or unavailable search never inserts generic images', () => {
  const empty = resetSceneImage(scene);
  const [result] = applySceneImageResults([empty], [], 'One Piece', [1]);
  assert.equal(result.imageUrl, '');
  assert.deepEqual(result.suggestions, []);
});

test('a failed replacement keeps an existing confirmed image', () => {
  const previous = { ...scene, suggestions: [one] };
  const [result] = applySceneImageResults([previous], [], 'One Piece', [1], true);
  assert.equal(result.imageUrl, one);
});

test('missing-image search preserves a local upload', () => {
  const uploaded = { ...scene, imageSource: 'upload', imageUrl: 'data:image/png;base64,abc' };
  const [result] = applySceneImageResults([uploaded], [{ id: 1, anime: 'One Piece', images: [two] }], 'One Piece', [1]);
  assert.equal(result, uploaded);
});

test('replacement consumes unseen alternatives without cycling through used images', () => {
  const next = selectSceneImage(scene, nextSceneImage(scene, 'One Piece'), 'One Piece');
  assert.equal(next.imageUrl, two);
  assert.equal(nextSceneImage(next, 'One Piece'), three);
  assert.equal(nextSceneImage(next, 'Jujutsu Kaisen'), '');
});

test('video rendering can fall back to other scene images when the primary URL fails', () => {
  assert.deepEqual(sceneImageCandidates({ ...scene, rejectedImages: [two] }), [one, three]);
});

test('Dragon Ball uses a local image library for Dragon Ball, DBZ and Super', () => {
  const standard = libraryImagesForScene('Dragon Ball', scene);
  const z = libraryImagesForScene('Dragon Ball Z', scene);
  const dragonBallSuper = libraryImagesForScene('Dragon Ball Super', scene);
  assert.equal(standard.length, 8);
  assert.deepEqual(z, standard);
  assert.deepEqual(dragonBallSuper, standard);
  assert.ok(standard.every((image) => image.url.startsWith('/anime-images/dragon-ball/')));
});

test('new productions prefer images not present in previous exports and avoid duplicates within a storyboard', () => {
  const scenes = Array.from({ length: 5 }, (_, index) => ({ id: index + 1, title: `Scene ${index + 1}`, narration: 'The Straw Hat crew sails on.' }));
  const first = withLibraryImages(scenes, 'One Piece', { seed: 0 });
  const second = withLibraryImages(scenes, 'One Piece', { seed: 4, excludeUrls: first.map((item) => item.imageUrl) });
  const firstUrls = first.map((item) => item.imageUrl);
  const secondUrls = second.map((item) => item.imageUrl);
  assert.equal(new Set(firstUrls).size, firstUrls.length);
  assert.equal(new Set(secondUrls).size, secondUrls.length);
  assert.equal(secondUrls.filter((url) => !firstUrls.includes(url)).length, 3);
  const alternate = withLibraryImages(scenes, 'One Piece', { seed: 1 }).map((item) => item.imageUrl);
  assert.notDeepEqual(firstUrls, alternate);
});

test('Dragon Ball local images are accepted and old CDN scenes migrate to bundled files', () => {
  assert.equal(isSceneImageUrl('/anime-images/dragon-ball/06.jpg', 'Dragon Ball Z'), true);
  assert.equal(isSceneImageUrl('/anime-images/dragon-ball/09.jpg', 'Dragon Ball'), false);
  const stale = { ...scene, imageUrl: 'https://s4.anilist.co/file/anilistcdn/media/anime/banner/813.jpg', imageSource: 'search', animeContext: 'Dragon Ball' };
  const [migrated] = withLibraryImages([stale], 'Dragon Ball');
  assert.match(migrated.imageUrl, /^\/anime-images\/dragon-ball\/0[1-8]\.jpg$/);
  assert.equal(migrated.imageSource, 'search');
});

test('strict production mode leaves a scene empty when no local image tag matches its subject', () => {
  const subjects = [
    { id: 1, title: 'Gojo at Shibuya', narration: 'Satoru Gojo faces the crisis.' },
    { id: 2, title: 'A Sukuna battle', narration: 'Sukuna enters the combat.' },
    { id: 3, title: 'Unrelated ending theory', narration: 'Fans debate an abstract ending.' },
  ];
  const filled = withLibraryImages(subjects, 'Jujutsu Kaisen', { requireTagMatch: true });
  assert.ok(filled[0].imageUrl.endsWith('/06.jpg'));
  assert.ok(filled[1].imageUrl.endsWith('/02.jpg'));
  assert.equal(filled[2].imageUrl, '');
});

test('restoring a legacy gallery removes all unverified images', () => {
  const legacy = { ...scene, imageSource: undefined };
  const restored = restoreSceneImage(legacy, 'One Piece');
  assert.equal(restored.imageUrl, '');
  assert.deepEqual(restored.suggestions, []);
  assert.equal(restored.narration, scene.narration);
});

test('changing anime invalidates old online choices', () => {
  assert.equal(restoreSceneImage(scene, 'Naruto').imageUrl, '');
});

test('successive broken images are recorded and excluded from future replacements', () => {
  const firstFailure = discardSceneImage(scene, one, 'One Piece');
  assert.equal(firstFailure.imageUrl, two);
  const secondFailure = discardSceneImage(firstFailure, two, 'One Piece');
  assert.equal(secondFailure.imageUrl, three);
  const exhausted = discardSceneImage(secondFailure, three, 'One Piece');
  assert.equal(exhausted.imageUrl, '');
  assert.deepEqual(exhausted.imageHistory, [one, two, three]);
  assert.deepEqual(exhausted.suggestions, []);
  assert.equal(exhausted.narration, scene.narration);
  assert.equal(discardSceneImage(scene, 'https://old.example/image.png', 'One Piece'), scene);
});

test('unsafe URLs and a response without an anime identity are rejected', () => {
  const empty = resetSceneImage(scene);
  const [safe] = applySceneImageResults([empty], [{ id: '1', anime: 'One Piece', images: ['javascript:alert(1)', 'http://untrusted.example/image.png', two, two] }], 'One Piece', ['1']);
  assert.equal(safe.imageUrl, two);
  assert.deepEqual(safe.suggestions, [two]);
  const [unknown] = applySceneImageResults([empty], [{ id: 1, images: [two] }], 'One Piece', [1]);
  assert.equal(unknown.imageUrl, '');
});
