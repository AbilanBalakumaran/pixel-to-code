import test from 'node:test';
import assert from 'node:assert/strict';
import { buildYoutubeSearchQuery, searchYoutubeVideos, verifyYoutubeCreativeCommons } from '../lib/video-clip-search.js';

test('YouTube search uses the anime title and concise narrative keywords instead of the full sentence', () => {
  const query = buildYoutubeSearchQuery('The rescue operation began near the harbor after the storm.', 'One Piece');
  assert.equal(query, 'One Piece rescue operation began harbor storm');
  assert.doesNotMatch(query, /\b(the|near|after)\b/i);
});

test('YouTube search combines the article topic with the scene sentence', () => {
  assert.equal(buildYoutubeSearchQuery('The rules must lead somewhere.', 'One Piece', 'Why the ending divides fans'), 'One Piece ending divides fans rules must lead somewhere');
});

test('the narrative-only fallback query stays focused on useful content words', () => {
  assert.equal(buildYoutubeSearchQuery('A flood reaches the town near the river.'), 'flood reaches town river');
});

test('returns clickable YouTube search results', async () => {
  const result = await searchYoutubeVideos({
    sentence: 'A flood reaches the town.',
    anime: 'One Piece',
    apiKey: 'test',
    fetchImpl: async (url) => {
      assert.match(url, /q=One\+Piece\+flood\+reaches\+town/);
      return new Response(JSON.stringify({ items: [{ id: { videoId: 'vid123' }, snippet: { title: 'Flood footage', channelTitle: 'News', thumbnails: { medium: { url: 'https://img.example/thumb.jpg' } } } }] }), { status: 200 });
    },
  });
  assert.equal(result.videos[0].url, 'https://www.youtube.com/watch?v=vid123');
  assert.equal(result.videos[0].title, 'Flood footage');
});

test('Creative Commons search asks YouTube to filter licensed videos', async () => {
  const result = await searchYoutubeVideos({ sentence: 'The parade starts.', apiKey: 'test', creativeCommonsOnly: true, fetchImpl: async (url) => {
    assert.match(url, /videoLicense=creativeCommon/);
    return Response.json({ items: [{ id: { videoId: 'licensed1' }, snippet: { title: 'Parade', channelTitle: 'Archive' } }] });
  } });
  assert.equal(result.videos[0].license, 'creativeCommon');
});

test('automatic download license validation checks the canonical YouTube video status', async () => {
  const valid = await verifyYoutubeCreativeCommons('https://www.youtube.com/watch?v=video123', 'test', async (url) => {
    assert.match(url, /part=status/);
    return Response.json({ items: [{ status: { license: 'creativeCommon' } }] });
  });
  assert.equal(valid, true);
  const invalid = await verifyYoutubeCreativeCommons('https://youtu.be/video123', 'test', async () => Response.json({ items: [{ status: { license: 'youtube' } }] }));
  assert.equal(invalid, false);
});
