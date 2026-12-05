import test from 'node:test';
import assert from 'node:assert/strict';
import { analyzeYoutubeVideo, buildPrompt, isPublicYoutubeUrl, modelCandidates, normalizeVideoMatches, parseYoutubeStoryboard, parseYoutubeThumbnailStoryboard, storyboardMatchesFromSelection } from '../lib/video-clip-analyzer.js';
import { onRequestPost as analyzeRoute } from '../functions/api/video-clips/analyze.js';

test('dedicated video analysis route is independent from extraction jobs', async () => {
  const response = await analyzeRoute({
    request: new Request('https://forumforge.pages.dev/api/video-clips/analyze', { method: 'POST', body: JSON.stringify({ videoUrl: 'https://www.youtube.com/watch?v=video123', sentence: 'A rescue operation.' }) }),
    env: {},
  });
  assert.equal(response.status, 200);
  const result = await response.json();
  assert.equal(result.status, 'unavailable');
  assert.deepEqual(result.matches, []);
});

test('video prompt prioritizes the exact scene idea inside the article topic', () => {
  const prompt = buildPrompt('The debate focuses on narrative consistency.', 20, {
    articleTitle: 'Why this anime ending divides fans',
    articleContext: 'The article compares emotional and mechanical readings of the finale.',
    animeTitle: 'One Piece',
  });
  assert.match(prompt, /Why this anime ending divides fans/);
  assert.match(prompt, /narrative consistency/);
  assert.match(prompt, /generic anime close-up/i);
  assert.match(prompt, /Return an empty matches array/);
});

test('accepts public YouTube watch and short URLs only', () => {
  assert.equal(isPublicYoutubeUrl('https://www.youtube.com/watch?v=abc123'), true);
  assert.equal(isPublicYoutubeUrl('https://youtu.be/abc123'), true);
  assert.equal(isPublicYoutubeUrl('https://youtube.com/shorts/abc123'), false);
  assert.equal(isPublicYoutubeUrl('https://example.com/watch?v=abc123'), false);
});

test('normalizes, clamps and ranks valid video matches', () => {
  const result = normalizeVideoMatches({ matches: [
    { start: -4, end: 4, score: 0.7, description: 'valid', reason: 'direct', visualQuality: 'HIGH' },
    { start: 80, end: 95, score: 0.99, description: 'too long', reason: 'reject', visualQuality: 'high' },
    { start: 12, end: 16, score: 0.92, description: 'best', reason: 'direct', visualQuality: 'high' },
  ] }, 90);

  assert.deepEqual(result, [{
    start: 0,
    end: 4,
    score: 0.7,
    description: 'valid',
    reason: 'direct',
    visualQuality: 'high',
  }, {
    start: 12,
    end: 16,
    score: 0.92,
    description: 'best',
    reason: 'direct',
    visualQuality: 'high',
  }].sort((left, right) => right.score - left.score));
});

test('tries the configured fallback Gemini model after a failed primary call', async () => {
  const calls = [];
  const fetchImpl = async (url, options) => {
    calls.push({ url, options });
    if (url.includes('primary-model')) return new Response('unavailable', { status: 503 });
    return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify({ matches: [{ start: 5, end: 9, score: 0.88, description: 'glacier', reason: 'shows the subject', visualQuality: 'high' }] }) }] } }] }), { status: 200, headers: { 'Content-Type': 'application/json' } });
  };

  const result = await analyzeYoutubeVideo({
    videoUrl: 'https://www.youtube.com/watch?v=abc123',
    sentence: 'The glacier is melting.',
    durationSeconds: 20,
    env: { GEMINI_API_KEY: 'test', GEMINI_VIDEO_MODEL: 'primary-model', GEMINI_FALLBACK_MODEL: 'fallback-model' },
    fetchImpl,
  });

  assert.equal(result.status, 'success');
  assert.equal(result.model, 'fallback-model');
  assert.equal(result.matches[0].start, 5);
  assert.equal(calls.length, 2);
});

function mockYoutubeStoryboardHtml() {
  const playerResponse = {
    videoDetails: { lengthSeconds: '24' },
    storyboards: {
      playerStoryboardSpecRenderer: {
        spec: 'https://i.ytimg.com/sb/abc123/storyboard3_L$L/M$M.jpg?sqp=test|160#90#12#3#2#0#N0#signature',
      },
    },
  };
  return `<script>var ytInitialPlayerResponse = ${JSON.stringify(playerResponse)};</script>`;
}

function mockYoutubeWithoutStoryboardHtml() {
  return `<script>var ytInitialPlayerResponse = ${JSON.stringify({ videoDetails: { lengthSeconds: '40' } })};</script>`;
}

test('uses supported Gemini defaults and excludes retired fallback IDs', () => {
  assert.deepEqual(modelCandidates({
    GEMINI_VIDEO_MODEL: 'primary-model',
    GEMINI_FALLBACK_MODEL: 'gemini-2.5-flash',
  }), ['primary-model', 'gemini-3.8-flash', 'gemini-3.5-flash-lite']);
});

test('parses YouTube storyboard grids and maps a selected tile to a bounded clip', () => {
  const storyboard = parseYoutubeStoryboard(mockYoutubeStoryboardHtml(), 'abc123');
  assert.equal(storyboard.durationSeconds, 24);
  assert.equal(storyboard.columns, 3);
  assert.equal(storyboard.rows, 2);
  assert.equal(storyboard.pages.length, 2);
  assert.match(storyboard.pages[0].url, /M0\.jpg/);
  assert.equal(storyboard.pages[1].startSeconds, 12);
  assert.deepEqual(storyboardMatchesFromSelection({ matches: [{
    page: 1, tile: 1, score: 0.92, description: 'A glacier breaking apart', reason: 'Shows the narrated subject', visualQuality: 'high',
  }] }, storyboard), [{
    start: 1, end: 5, score: 0.92, description: 'A glacier breaking apart', reason: 'Shows the narrated subject', visualQuality: 'high',
  }]);
});

test('creates approximate quarter-video thumbnail positions without a detailed storyboard', () => {
  const storyboard = parseYoutubeThumbnailStoryboard(mockYoutubeWithoutStoryboardHtml(), 'abc123');
  assert.equal(storyboard.source, 'thumbnail-fallback');
  assert.equal(storyboard.durationSeconds, 40);
  assert.equal(storyboard.pages.length, 4);
  assert.match(storyboard.pages[2].url, /\/vi\/abc123\/2\.jpg$/);
  assert.equal(storyboard.pages[2].startSeconds, 20);
  assert.deepEqual(storyboardMatchesFromSelection({ matches: [{ page: 3, tile: 0, score: 0.8, description: 'A visible action', reason: 'Matches the narration', visualQuality: 'medium' }] }, storyboard)[0], {
    start: 23,
    end: 27,
    score: 0.8,
    description: 'A visible action',
    reason: 'Matches the narration',
    visualQuality: 'medium',
  });
});

test('falls through Gemini errors to OpenAI storyboard analysis in provider order', async () => {
  const calls = [];
  const fetchImpl = async (url, options = {}) => {
    calls.push(String(url));
    if (String(url).startsWith('https://generativelanguage.googleapis.com/')) return new Response('quota', { status: 429 });
    if (url === 'https://www.youtube.com/watch?v=abc123') return new Response(mockYoutubeStoryboardHtml(), { status: 200 });
    if (url === 'https://api.openai.com/v1/responses') {
      const request = JSON.parse(options.body);
      assert.equal(request.model, 'gpt-6-luna');
      assert.ok(request.input[0].content.some((part) => part.type === 'input_image'));
      return new Response(JSON.stringify({ output_text: JSON.stringify({ matches: [{
        page: 1, tile: 1, score: 0.94, description: 'A glacier breaking apart', reason: 'Shows the narrated subject', visualQuality: 'high',
      }] }) }), { status: 200, headers: { 'Content-Type': 'application/json' } });
    }
    throw new Error(`Unexpected request: ${url}`);
  };

  const result = await analyzeYoutubeVideo({
    videoUrl: 'https://www.youtube.com/watch?v=abc123', sentence: 'The glacier is melting.', durationSeconds: 24,
    env: { GEMINI_API_KEY: 'test', GEMINI_VIDEO_MODEL: 'primary-model', OPENAI_API_KEY: 'test', XAI_API_KEY: 'test' }, fetchImpl,
  });

  assert.equal(result.status, 'success');
  assert.equal(result.provider, 'openai');
  assert.equal(result.model, 'gpt-6-luna');
  assert.equal(result.matches[0].start, 1);
  assert.ok(calls.slice(0, 3).every((url) => url.startsWith('https://generativelanguage.googleapis.com/')));
  assert.equal(calls[3], 'https://www.youtube.com/watch?v=abc123');
  assert.equal(calls[4], 'https://api.openai.com/v1/responses');
});

test('falls through to xAI/Grok when OpenAI also fails', async () => {
  const calls = [];
  const fetchImpl = async (url, options = {}) => {
    calls.push(String(url));
    if (url === 'https://www.youtube.com/watch?v=abc123') return new Response(mockYoutubeStoryboardHtml(), { status: 200 });
    if (url === 'https://api.openai.com/v1/responses') return new Response('temporarily unavailable', { status: 503 });
    if (url === 'https://api.x.ai/v1/responses') {
      assert.equal(JSON.parse(options.body).model, 'grok-4.7');
      return new Response(JSON.stringify({ output_text: JSON.stringify({ matches: [{
        page: 2, tile: 0, score: 0.89, description: 'A glacier in the sunlight', reason: 'Relevant visual evidence', visualQuality: 'medium',
      }] }) }), { status: 200, headers: { 'Content-Type': 'application/json' } });
    }
    throw new Error(`Unexpected request: ${url}`);
  };

  const result = await analyzeYoutubeVideo({
    videoUrl: 'https://www.youtube.com/watch?v=abc123', sentence: 'The glacier is melting.', durationSeconds: 24,
    env: { OPENAI_API_KEY: 'test', XAI_API_KEY: 'test' }, fetchImpl,
  });

  assert.equal(result.status, 'success');
  assert.equal(result.provider, 'xai');
  assert.equal(result.model, 'grok-4.7');
  assert.equal(result.matches[0].start, 11);
  assert.deepEqual(calls, [
    'https://www.youtube.com/watch?v=abc123',
    'https://api.openai.com/v1/responses',
    'https://api.x.ai/v1/responses',
  ]);
});

test('uses GROQ_API_KEY for Groq Vision storyboard analysis', async () => {
  const calls = [];
  const fetchImpl = async (url, options = {}) => {
    calls.push(String(url));
    if (url === 'https://www.youtube.com/watch?v=abc123') return new Response(mockYoutubeStoryboardHtml(), { status: 200 });
    if (url === 'https://api.groq.com/openai/v1/chat/completions') {
      const request = JSON.parse(options.body);
      assert.equal(request.model, 'qwen/qwen3.8-27b');
      assert.equal(request.messages[0].content.filter((part) => part.type === 'image_url').length, 2);
      return new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify({ matches: [{ page: 2, tile: 0, score: 0.9, description: 'A glacier in sunlight', reason: 'Matches the narration', visualQuality: 'high' }] }) } }] }), { status: 200, headers: { 'Content-Type': 'application/json' } });
    }
    throw new Error(`Unexpected request: ${url}`);
  };

  const result = await analyzeYoutubeVideo({
    videoUrl: 'https://www.youtube.com/watch?v=abc123', sentence: 'The glacier is melting.', durationSeconds: 24,
    env: { GROQ_API_KEY: 'test' }, fetchImpl,
  });

  assert.equal(result.status, 'success');
  assert.equal(result.provider, 'groq');
  assert.equal(result.model, 'qwen/qwen3.8-27b');
  assert.equal(result.matches[0].start, 11);
  assert.deepEqual(calls, [
    'https://www.youtube.com/watch?v=abc123',
    'https://api.groq.com/openai/v1/chat/completions',
  ]);
});

test('uses Groq Vision with thumbnail fallback when YouTube has no storyboard', async () => {
  const calls = [];
  const fetchImpl = async (url, options = {}) => {
    calls.push(String(url));
    if (String(url).startsWith('https://generativelanguage.googleapis.com/')) return new Response('quota', { status: 429 });
    if (url === 'https://www.youtube.com/watch?v=abc123') return new Response(mockYoutubeWithoutStoryboardHtml(), { status: 200 });
    if (String(url).startsWith('https://api.groq.com/openai/v1/chat/completions')) {
      const request = JSON.parse(options.body);
      assert.equal(request.messages[0].content.filter((part) => part.type === 'image_url').length, 3);
      assert.match(request.messages[0].content[0].text, /approximate quarter-video positions/i);
      return new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify({ matches: [{ page: 3, tile: 0, score: 0.82, description: 'A visible action', reason: 'Matches the narration', visualQuality: 'medium' }] }) } }] }), { status: 200, headers: { 'Content-Type': 'application/json' } });
    }
    throw new Error(`Unexpected request: ${url}`);
  };

  const result = await analyzeYoutubeVideo({
    videoUrl: 'https://www.youtube.com/watch?v=abc123', sentence: 'The glacier is melting.', durationSeconds: 40,
    env: { GEMINI_API_KEY: 'test', GROQ_API_KEY: 'test' }, fetchImpl,
  });

  assert.equal(result.status, 'success');
  assert.equal(result.provider, 'groq');
  assert.equal(result.matches[0].start, 23);
  assert.deepEqual(calls, [
    'https://generativelanguage.googleapis.com/v1beta/models/gemini-3.8-flash:generateContent?key=test',
    'https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=test',
    'https://www.youtube.com/watch?v=abc123',
    'https://api.groq.com/openai/v1/chat/completions',
  ]);
});
