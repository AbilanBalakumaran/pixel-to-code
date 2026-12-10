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
  assert.equal(candidates.length, 1);
  assert.ok(candidates[0].matchedTags.includes('sports'));
});

test('thumbnail eligibility excludes scenery and action clips without a qualifying character composition', () => {
  const candidates = rankSakugabooruThumbnailScenes([
    scene(1, ['sky', 'landscape', 'nature', 'background_animation']),
    scene(2, ['fighting', 'character_acting', 'dynamic_pose']),
    scene(3, ['wide_shot', 'multiple_characters', 'landscape']),
    scene(4, ['close_up', 'object', 'sword']),
  ], 'A battle under the sky');

  assert.deepEqual(candidates, []);
});

test('thumbnail eligibility accepts a face portrait or a distant multi-character interaction', () => {
  const candidates = rankSakugabooruThumbnailScenes([
    scene(1, ['wide_shot', 'multiple_characters', 'fighting']),
    scene(2, ['close_up', 'character_acting', 'crying']),
    scene(3, ['wide_shot', 'multiple_characters', 'landscape']),
    scene(4, ['portrait', 'smiling']),
  ], 'A quiet moment');

  assert.deepEqual(candidates.map(({ scene: item, visualCue }) => [item.id, visualCue]), [
    [2, 'Gros plan visage'],
    [4, 'Gros plan visage'],
    [1, 'Interaction en plan éloigné'],
  ]);
});

test('thumbnail candidates with human tags are only shown after visual validation', () => {
  const unverified = scene(11, ['character_acting', 'fighting']);
  assert.deepEqual(rankSakugabooruThumbnailScenes([unverified], 'A fight'), []);

  const preselected = rankSakugabooruThumbnailScenes([unverified], 'A fight', 12, { allowVisualAnalysis: true });
  assert.equal(preselected.length, 1);
  assert.equal(preselected[0].visualCue, 'À valider visuellement');
  assert.deepEqual(rankSakugabooruThumbnailScenes(preselected.map(({ scene: item }) => item), 'A fight', 12, { requireVisualValidation: true }), []);

  const verified = { ...unverified, thumbnailVisionValidated: true, thumbnailVisionCue: 'Interaction en plan éloigné' };
  assert.equal(rankSakugabooruThumbnailScenes([verified], 'A fight', 12, { requireVisualValidation: true })[0].visualCue, 'Interaction en plan éloigné');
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
    scene(2, ['wide_shot', 'multiple_characters', 'fighting', 'martial_arts', 'dynamic_pose', 'impact', 'character_acting'], 'A striking action sequence.'),
  ], 'A moment in nature');

  assert.equal(candidates[0].scene.id, 2);
  assert.ok(candidates[0].actionScore > 0);
  assert.ok(candidates[0].visualEvidenceScore > 0);
  assert.equal(candidates.length, 1);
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
    scene(9, ['running', 'wide_shot', 'multiple_characters', 'dialogue'], 'A run toward the next moment.'),
    scene(2, ['running', 'wide_shot', 'multiple_characters', 'dialogue'], 'A run toward the next moment.'),
  ], 'A moment to begin');

  assert.deepEqual(candidates.map(({ scene: item }) => item.id), [9, 2]);
});

test('thumbnail scene ranking ignores non-Sakugabooru scenes and duplicate clip assignments', () => {
  const duplicate = { ...scene(4, ['running', 'sports', 'portrait'], 'Run toward the next opportunity.'), id: 5 };
  const candidates = rankSakugabooruThumbnailScenes([
    { ...scene(1, ['running', 'portrait'], 'Run toward the goal.'), videoSource: 'youtube' },
    scene(4, ['running', 'sports', 'portrait'], 'Run toward the next opportunity.'),
    duplicate,
  ], 'Your moment is here: take the next opportunity');

  assert.deepEqual(candidates.map(({ scene: item }) => item.id), [4]);
});
