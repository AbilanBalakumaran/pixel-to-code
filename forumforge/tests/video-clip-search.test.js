import test from 'node:test';
import assert from 'node:assert/strict';
import { buildYoutubeSearchQuery, searchYoutubeVideos } from '../lib/video-clip-search.js';

test('YouTube search is driven only by the narrated event, not generic anime B-roll', () => {
  const query = buildYoutubeSearchQuery('The rescue operation began near the harbor.', 'One Piece');
  assert.equal(query, 'The rescue operation began near the harbor.');
  assert.doesNotMatch(query, /b-roll footage|One Piece/i);
});

test('returns clickable YouTube search results', async () => {
  const result = await searchYoutubeVideos({
    sentence: 'A flood reaches the town.',
    apiKey: 'test',
    fetchImpl: async (url) => {
      assert.match(url, /q=A\+flood\+reaches\+the\+town\./);
      return new Response(JSON.stringify({ items: [{ id: { videoId: 'vid123' }, snippet: { title: 'Flood footage', channelTitle: 'News', thumbnails: { medium: { url: 'https://img.example/thumb.jpg' } } } }] }), { status: 200 });
    },
  });
  assert.equal(result.videos[0].url, 'https://www.youtube.com/watch?v=vid123');
  assert.equal(result.videos[0].title, 'Flood footage');
});
