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


test('general philosophy searches the local narration, not the global article or theme', () => {
  const query = buildYoutubeSearchQuery('Elle tombe puis reprend le même exercice.', 'Naruto', 'La discipline au-delà de la motivation', { contentMode: 'general' });
  assert.equal(query, 'tombe puis reprend même exercice Naruto');
  assert.doesNotMatch(query, /discipline|motivation|compilation/i);
});

test('editorial themes and explicit strict flags also remove global topic search terms', () => {
  for (const options of [{ editorialTheme: 'discipline' }, { strictNarrationMatch: true }, { matchMode: 'strict' }]) {
    assert.equal(buildYoutubeSearchQuery('A bridge collapses into the river.', '', 'The power of courage', options), 'bridge collapses river');
  }
});

test('strict query preserves local words before optional long anime context', () => {
  const query = buildYoutubeSearchQuery('A bridge collapses into the river.', 'A'.repeat(200), 'Courage', { contentMode: 'general' });
  assert.ok(query.startsWith('bridge collapses river'));
  assert.ok(query.length <= 120);
  assert.doesNotMatch(query, /Courage/);
});

test('no usable local narration means no network call, no broad anime compilation fallback', async () => {
  let calls = 0;
  const result = await searchYoutubeVideos({
    sentence: 'et de la', anime: 'anime', articleTitle: 'Discipline and motivation', contentMode: 'general', apiKey: 'test',
    fetchImpl: async () => { calls += 1; throw new Error('must not call YouTube'); },
  });
  assert.equal(calls, 0);
  assert.deepEqual(result.videos, []);
  assert.equal(result.query, '');
  assert.equal(result.noMatchReason, 'insufficient_narration');
});

test('empty strict search does not retry a broader query and labels all search hits unverified', async () => {
  let calls = 0;
  const result = await searchYoutubeVideos({
    sentence: 'Elle tombe puis reprend le même exercice.', anime: 'anime', articleTitle: 'Discipline', contentMode: 'general', apiKey: 'test',
    creativeCommonsOnly: true,
    fetchImpl: async (url) => {
      calls += 1;
      assert.doesNotMatch(new URL(url).searchParams.get('q'), /discipline|compilation/i);
      assert.equal(new URL(url).searchParams.get('videoLicense'), 'creativeCommon');
      return Response.json({ items: [] });
    },
  });
  assert.equal(calls, 1);
  assert.deepEqual(result.videos, []);
  assert.equal(result.matchMode, 'strict');
  assert.equal(result.strictNarrationMatch, true);
  const hit = await searchYoutubeVideos({ sentence: 'Elle reprend son exercice.', contentMode: 'general', apiKey: 'test', fetchImpl: async () => Response.json({ items: [{ id: { videoId: 'candidate' }, snippet: { title: 'A possible scene' } }] }) });
  assert.equal(hit.videos[0].verification, 'unverified');
  assert.equal(hit.videos[0].strictlyEligible, false);
});

test('search API passes general/editorial strict policy to the search layer', async (t) => {
  const { onRequestPost } = await import('../functions/api/video-clip-search.js');
  t.mock.method(globalThis, 'fetch', async (url) => {
    assert.equal(new URL(url).searchParams.get('q'), 'reprend même exercice Naruto');
    return Response.json({ items: [] });
  });
  const response = await onRequestPost({ request: new Request('https://forumforge.test/api/video-clip-search', {
    method: 'POST', body: JSON.stringify({ sentence: 'Elle reprend le même exercice.', anime: 'Naruto', articleTitle: 'La motivation', contentMode: 'general', editorialTheme: 'discipline', strictNarrationMatch: false }),
  }), env: { YOUTUBE_API_KEY: 'test' } });
  assert.equal(response.status, 200);
  const result = await response.json();
  assert.equal(result.strictNarrationMatch, true);
  assert.equal(result.matchMode, 'strict');
});
