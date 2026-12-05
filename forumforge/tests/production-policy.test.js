import test from 'node:test';
import assert from 'node:assert/strict';
import { effectiveMusicVolume, effectiveVoiceProvider, isPhilosophyProject, requiresPhilosophyMediaRefresh } from '../lib/production-policy.js';
import { prepareBackgroundMusic } from '../src/background-music.js';
import { buildNarrationScenes } from '../src/narration-scenes.js';

for (const project of [{ contentMode: 'general' }, { contentMode: 'series', editorialTheme: 'resilience' }]) {
  test(`philosophy production keeps adjustable music and preserves the selected voice provider: ${JSON.stringify(project)}`, () => {
    assert.equal(isPhilosophyProject(project), true);
    assert.equal(effectiveMusicVolume(project, 0.2), 0.2);
    assert.equal(effectiveMusicVolume(project, 0), 0);
    assert.equal(effectiveMusicVolume(project), 0.08);
    assert.equal(effectiveVoiceProvider(project, 'google-translate-free'), 'google-translate-free');
    assert.equal(effectiveVoiceProvider(project, 'auto'), 'auto');
    assert.equal(effectiveVoiceProvider(project, 'gemini'), 'gemini');
  });
}

test('article mode retains its original voice and music controls', () => {
  assert.equal(isPhilosophyProject({ contentMode: 'series' }), false);
  assert.equal(effectiveMusicVolume({}, 0.08), 0.08);
  assert.equal(effectiveMusicVolume({}, 10), 0.2);
  assert.equal(effectiveVoiceProvider({}, 'google-translate-free'), 'google-translate-free');
});

test('disabled music performs no network, decoding or audio graph operation', async () => {
  const fail = () => assert.fail('Disabled music must not access the audio graph or network');
  const context = { decodeAudioData: fail, createBufferSource: fail, createGain: fail };
  assert.deepEqual(await prepareBackgroundMusic(context, {}, 0, fail), { source: null, gain: null, unavailable: false });
});

test('enabled soundtrack loops and is connected to the recording destination', async () => {
  const connections = [];
  const destination = {};
  const source = { connect: (node) => connections.push(node) };
  const gain = { gain: {}, connect: (node) => connections.push(node) };
  const buffer = {};
  const context = { decodeAudioData: async () => buffer, createBufferSource: () => source, createGain: () => gain };
  const result = await prepareBackgroundMusic(context, destination, 0.08, async () => new Response(new Uint8Array([1])));
  assert.equal(result.source.buffer, buffer);
  assert.equal(result.source.loop, true);
  assert.equal(result.gain.gain.value, 0);
  assert.deepEqual(connections, [gain, destination]);
});

test('legacy philosophy audio must be regenerated but compliant and article audio can be restored', () => {
  assert.equal(requiresPhilosophyMediaRefresh({ contentMode: 'general', voiceReady: true }), true);
  assert.equal(requiresPhilosophyMediaRefresh({ contentMode: 'series', editorialTheme: 'resilience' }), true);
  assert.equal(requiresPhilosophyMediaRefresh({ contentMode: 'general', voiceProfile: 'philosophy-deep' }), false);
  assert.equal(requiresPhilosophyMediaRefresh({ contentMode: 'series' }), false);
});

test('strict narration rebuilding never moves a previous clip or suggestion onto a different sentence', () => {
  const scenes = buildNarrationScenes(
    [{ text: 'Write down one small task.', start: 0, end: 3, seconds: 3 }],
    [{ narration: 'Someone is fighting.', videoUrl: 'blob:fight', imageUrl: 'data:image/png;base64,AA==', imageSource: 'upload', youtubeSuggestions: [{ videoId: 'fight' }] }],
    'Anime mixte', { strictNarrationMatch: true },
  );
  assert.equal(scenes[0].videoUrl, undefined);
  assert.equal(scenes[0].imageUrl, '');
  assert.equal(scenes[0].youtubeSuggestions, undefined);
});
