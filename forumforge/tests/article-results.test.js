import test from 'node:test';
import assert from 'node:assert/strict';
import { buildGrowthThemeFeed, paginateArticleResults, sortArticleResults } from '../src/article-results.js';
import { cleanSource, searchAnimeArticles } from '../functions/api/_lib.js';

test('article list sorts dated publications newest to oldest and leaves undated items last', () => {
  const sorted = sortArticleResults([
    { id: 'old', publishedAt: '2024-02-01T00:00:00Z' },
    { id: 'unknown' },
    { id: 'new', publishedAt: '2026-11-20T00:00:00Z' },
    { id: 'middle', published_date: '2025-07-01T00:00:00Z' },
  ]);
  assert.deepEqual(sorted.map((item) => item.id), ['new', 'middle', 'old', 'unknown']);
});

test('article pagination exposes ten items per page and clamps the requested page', () => {
  const articles = Array.from({ length: 30 }, (_, index) => ({ id: index + 1 }));
  const second = paginateArticleResults(articles, 2, 10);
  assert.equal(second.page, 2);
  assert.equal(second.pageCount, 3);
  assert.deepEqual(second.items.map((item) => item.id), Array.from({ length: 10 }, (_, index) => index + 11));
  assert.equal(paginateArticleResults(articles, 99, 10).page, 3);
  assert.deepEqual(paginateArticleResults([], 2, 10).items, []);
});

test('new article themes lead the permanent theme feed in strict publication-date order', () => {
  const feed = buildGrowthThemeFeed([
    { id: 'old', title: 'Older', publishedAt: '2025-02-01T00:00:00Z' },
    { id: 'unknown', title: 'Undated' },
    { id: 'new', title: 'Newest', publishedAt: '2026-11-20T00:00:00Z' },
  ], [{ id: 'evergreen', title: 'Permanent' }]);
  assert.deepEqual(feed.map((item) => item.id), ['article:new', 'article:old', 'article:unknown', 'evergreen']);
  assert.equal(feed[0].articleSource.id, 'new');
  assert.equal(feed.at(-1).articleSource, null);
});

test('article without a valid publication date is not labeled recent', () => {
  assert.equal(cleanSource({ title: 'Undated', url: 'https://example.org/story' }, 0).date, 'date inconnue');
  assert.equal(cleanSource({ title: 'Invalid date', url: 'https://example.org/story', published_date: 'not-a-date' }, 0).publishedAt, '');
});

test('anime search requests fresh results, deduplicates, sorts and caps output at thirty', async () => {
  const calls = [];
  const makeResults = (offset) => Array.from({ length: 20 }, (_, index) => {
    const number = offset + index;
    return {
      title: `One Piece news story ${number}`,
      url: `https://news.example/articles/${number}`,
      content: 'One Piece anime article with a recent update.',
      published_date: new Date(Date.UTC(2026, 0, 1 + number)).toISOString(),
    };
  });
  const fetchImpl = async (_url, options) => {
    const body = JSON.parse(options.body);
    calls.push(body);
    return Response.json({ results: makeResults(calls.length === 1 ? 0 : 15) });
  };
  const sources = await searchAnimeArticles('One Piece article', 'One Piece', 'test-key', fetchImpl);
  assert.equal(calls.length, 2);
  assert.ok(calls.every((body) => body.max_results === 20 && body.search_depth === 'basic'));
  assert.ok(calls.some((body) => body.topic === 'news' && body.time_range === 'month'));
  assert.equal(sources.length, 30);
  assert.equal(new Set(sources.map((source) => source.url)).size, 30);
  assert.equal(sources[0].title, 'One Piece news story 34');
  assert.ok(sources.every((source) => source.anime === 'One Piece' && source.publishedAt));
});
