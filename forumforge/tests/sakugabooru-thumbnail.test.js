import assert from 'node:assert/strict';
import test from 'node:test';
import { rankSakugabooruThumbnailScenes } from '../src/sakugabooru-thumbnail.js';

const scene = (id, tags, narration = '') => ({
  id,
  title: `Scene ${id}`,
  narration,
  videoUrl: `/api/anime-clip-media?url=https%3A%2F%2Fwww.sakugabooru.com%2Fdata%2F${String(id).padStart(32, '0')}.mp4`,
  videoSource: 'sakugabooru',
  videoClipId: String(id),
  videoTags: tags,
});

test('thumbnail scene ranking favors Sakugabooru tags that depict the selected theme', () => {
  const candidates = rankSakugabooruThumbnailScenes([
    scene(1, ['clouds', 'background_animation'], 'A quiet view of the sky.'),
    scene(2, ['character_acting', 'sports', 'portrait'], 'A boxer returns to training after losing.'),
    scene(3, ['animals', 'nature'], 'A bird crosses the forest.'),
  ], 'Take It Personal: discipline after failure and loss');

  assert.equal(candidates[0].scene.id, 2);
  assert.equal(candidates.length, 3);
  assert.ok(candidates[0].matchedTags.includes('sports'));
});

test('thumbnail ranking puts a theme-matched character portrait ahead of a generic background', () => {
  const candidates = rankSakugabooruThumbnailScenes([
    scene(1, ['sky', 'landscape', 'nature', 'background_animation'], 'A quiet sky behind the character.'),
    scene(2, ['fighting', 'character_acting', 'portrait', 'close_up', 'crying'], 'A character fights through fear and failure.'),
  ], 'Take It Personal: a war against yourself');

  assert.equal(candidates[0].scene.id, 2);
  assert.ok(candidates[0].characterFocusScore > 0);
  assert.ok(candidates[0].matchedTags.includes('portrait'));
  assert.ok(candidates[0].matchedTags.includes('close_up'));
});

test('thumbnail ranking prioritizes visible character action over a topic-matched landscape', () => {
  const candidates = rankSakugabooruThumbnailScenes([
    scene(1, ['sunset', 'landscape', 'nature', 'background_animation'], 'A moment in nature.'),
    scene(2, ['fighting', 'martial_arts', 'dynamic_pose', 'impact', 'character_acting'], 'A striking action sequence.'),
  ], 'A moment in nature');

  assert.equal(candidates[0].scene.id, 2);
  assert.ok(candidates[0].actionScore > 0);
  assert.ok(candidates[0].visualEvidenceScore > 0);
  assert.equal(candidates[1].scene.id, 1);
});

test('thumbnail ranking prioritizes a recognizable character expression over scenery', () => {
  const candidates = rankSakugabooruThumbnailScenes([
    scene(1, ['sky', 'landscape', 'nature'], 'A quiet sky at sunset.'),
    scene(2, ['portrait', 'close_up', 'character_acting', 'crying', 'eyes'], 'A close view of the character.'),
  ], 'A quiet moment after loss');

  assert.equal(candidates[0].scene.id, 2);
  assert.ok(candidates[0].expressionScore > candidates[0].actionScore);
  assert.ok(candidates[0].matchedTags.includes('portrait'));
});

test('thumbnail ranking preserves input order when relevance scores tie', () => {
  const candidates = rankSakugabooruThumbnailScenes([
    scene(9, ['running'], 'A run toward the next moment.'),
    scene(2, ['running'], 'A run toward the next moment.'),
  ], 'A moment to begin');

  assert.deepEqual(candidates.map(({ scene: item }) => item.id), [9, 2]);
});

test('thumbnail scene ranking ignores non-Sakugabooru scenes and duplicate clip assignments', () => {
  const duplicate = { ...scene(4, ['running', 'sports'], 'Run toward the next opportunity.'), id: 5 };
  const candidates = rankSakugabooruThumbnailScenes([
    { ...scene(1, ['running'], 'Run toward the goal.'), videoSource: 'youtube' },
    scene(4, ['running', 'sports'], 'Run toward the next opportunity.'),
    duplicate,
  ], 'Your moment is here: take the next opportunity');

  assert.deepEqual(candidates.map(({ scene: item }) => item.id), [4]);
});
