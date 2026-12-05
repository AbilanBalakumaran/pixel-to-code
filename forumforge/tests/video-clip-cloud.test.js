import test from 'node:test';
import assert from 'node:assert/strict';
import { extractYoutubeClip } from '../src/video-clip-cloud.js';

test('le client storyboard crée un job puis attache le WebM après polling', async () => {
  const calls = [];
  const progress = [];
  const fetchImpl = async (url, options = {}) => {
    calls.push({ url: String(url), options });
    if (calls.length === 1) return Response.json({ jobId: 'clip-job-12345678', token: 'token', sceneId: '3', status: 'dispatched' }, { status: 201 });
    return Response.json({ id: 'clip-job-12345678', sceneId: '3', status: 'completed', progress: 100, mediaUrl: 'https://forumforge.pages.dev/api/video-clips/clip-job-12345678/media?token=token' });
  };
  const result = await extractYoutubeClip({ sceneId: '3', youtubeUrl: 'https://youtu.be/abc', startSeconds: 1, endSeconds: 5, rightsConfirmed: false, license: 'creativeCommon', fetchImpl, onProgress: (value) => progress.push(value.status) });
  assert.equal(calls.length, 2);
  assert.equal(JSON.parse(calls[0].options.body).license, 'creativeCommon');
  assert.match(calls[1].url, /clip-job-12345678\?token=token/);
  assert.equal(result.videoUrl, 'https://forumforge.pages.dev/api/video-clips/clip-job-12345678/media?token=token');
  assert.deepEqual(progress, ['completed']);
});

test('le client storyboard remonte l’échec du job cloud', async () => {
  let call = 0;
  const fetchImpl = async () => (++call === 1
    ? Response.json({ jobId: 'clip-job-12345678', token: 'token', status: 'dispatched' }, { status: 201 })
    : Response.json({ status: 'failed', error: 'URL YouTube indisponible' }));
  await assert.rejects(() => extractYoutubeClip({ sceneId: '1', youtubeUrl: 'https://youtu.be/abc', startSeconds: 0, endSeconds: 2, rightsConfirmed: true, fetchImpl }), /URL YouTube indisponible/);
});
