import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { once } from 'node:events';
import { fileURLToPath } from 'node:url';
import { crc32, deflateSync } from 'node:zlib';
import {
  assessCandidate, buildImageQuery, downloadCandidateImage, extractImageCandidates,
  findStoryboardImages as findProductionImages, resolveAnimeIdentity, safeImageUrl,
} from '../lib/image-search.js';
import { onRequestPost as cloudflareImages } from '../functions/api/images.js';
import { onRequestPost as cloudflareAnalyze } from '../functions/api/analyze.js';
import { inferAnimeFromSources } from '../functions/api/_lib.js';
import { selectAnimeSources } from '../lib/source-selection.js';
import { containsGeminiRateLimit } from '../lib/gemini-rate-limit.js';

// Exercise the provider branch explicitly. Real production routes and the
// bundled reserve are checked separately, without mocking their image bytes.
const findStoryboardImages = (body, env, options = {}) => findProductionImages(body, env, { ...options, useLibrary: false, useCatalog: false });

const URL_A = 'https://static.wikia.nocookie.net/onepiece/images/a/ab/Luffy_scene.png';
const URL_B = 'https://static.wikia.nocookie.net/onepiece/images/b/bc/Zoro_scene.png';
const URL_C = 'https://cdn.myanimelist.net/images/anime/onepiece/one-piece-still.png';
const URL_JJK = 'https://static.wikia.nocookie.net/jujutsu-kaisen/images/a/ab/Gojo_scene.png';
// Local, fixed pixel fixture only; no external images or paid API requests.
function pngFixture(width = 640, height = 360) {
  const chunk = (type, data) => {
    const prefix = Buffer.alloc(4);
    prefix.writeUInt32BE(data.length);
    const content = Buffer.concat([Buffer.from(type), data]);
    const checksum = Buffer.alloc(4);
    checksum.writeUInt32BE(crc32(content));
    return Buffer.concat([prefix, content, checksum]);
  };
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header[8] = 8;
  header[9] = 2;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', header), chunk('IDAT', deflateSync(Buffer.alloc((width * 3 + 1) * height))), chunk('IEND', Buffer.alloc(0))]);
}
const PNG = pngFixture();
const picture = () => new Response(PNG, { headers: { 'content-type': 'image/png' } });
const candidate = (url = URL_A, description = 'One Piece anime episode screenshot of Luffy on a ship') => ({ url, description });
const scene = (id = 1, extra = {}) => ({ id, title: 'Luffy at sea', narration: 'The crew sails together.', ...extra });
const requestBody = (scenes = [scene()], anime = 'One Piece') => ({ anime, scenes });
const apiEnv = { TAVILY_API_KEY: 'fake-tavily-key' };
const visionEnv = { ...apiEnv, GEMINI_API_KEY: 'fake-gemini-key' };
const positiveVerdict = { series: 'One Piece', confidence: 0.99, sameSeries: true, cleanAnimatedScene: true, highQuality: true, sceneMatch: true, characterMatch: true, themeMatch: true, locationMatch: true, actionMatch: true, unsuitable: false };
const verdictResponse = (value) => Response.json({ candidates: [{ content: { parts: [{ text: JSON.stringify(value) }] } }] });

function mockFetch({ images = [candidate()], search, download, vision } = {}) {
  const calls = [];
  const fetchImpl = async (url, options = {}) => {
    calls.push({ url: String(url), options });
    if (String(url) === 'https://api.tavily.com/search') return search ? search(JSON.parse(options.body), options) : Response.json({ images });
    if (String(url).startsWith('https://generativelanguage.googleapis.com/')) return vision ? vision(JSON.parse(options.body), options) : verdictResponse(positiveVerdict);
    return download ? download(String(url), options) : picture();
  };
  return { fetchImpl, calls };
}

async function withFetch(fetchImpl, operation) {
  const original = globalThis.fetch;
  globalThis.fetch = fetchImpl;
  try { return await operation(); } finally { globalThis.fetch = original; }
}
const cfRequest = (body) => new Request('https://forumforge.test/api/images', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });

test('anime source selection rejects ties, keeps the clear dominant series, and honors manual choice', () => {
  const tie = selectAnimeSources([
    { id: 'n1', anime: 'Naruto' }, { id: 'n2', anime: 'Naruto' },
    { id: 'j1', anime: 'Jujutsu Kaisen' }, { id: 'j2', anime: 'Jujutsu Kaisen' },
  ]);
  assert.deepEqual(tie, []);

  const dominant = selectAnimeSources([
    ...Array.from({ length: 8 }, (_, index) => ({ id: `op-${index}`, anime: 'One Piece' })),
    { id: 'other', anime: 'Naruto' },
  ]);
  assert.equal(dominant.length, 8);
  assert.ok(dominant.every((source) => source.anime === 'One Piece'));

  const manual = selectAnimeSources([
    { id: 'op', anime: 'One Piece' }, { id: 'naruto', anime: 'Naruto' },
  ], 'naruto');
  assert.deepEqual(manual.map((source) => source.id), ['naruto']);
});

test('anime inference rejects a generic article that cites competing series', () => {
  const anime = inferAnimeFromSources([{
    title: 'Anime endings that split fans',
    excerpt: 'Dragon Ball, Attack on Titan, My Hero Academia and Death Note all have different controversial conclusions.',
  }]);
  assert.equal(anime, '');
});

test('identity is exact, supports aliases and rejects themes/placeholders/unknown titles', () => {
  assert.equal(resolveAnimeIdentity('One Piece')?.title, 'One Piece');
  assert.equal(resolveAnimeIdentity('ワンピース')?.title, 'One Piece');
  assert.equal(resolveAnimeIdentity('JJK')?.title, 'Jujutsu Kaisen');
  for (const value of ['', 'anime', 'Unknown', 'your anime', 'The ending that divides fans', 'One Piece ending debate', 'Another Unconfirmed Series']) {
    assert.equal(resolveAnimeIdentity(value), null, value);
  }
});

test('query stays focused on the locked anime and the scene, never the competing series', () => {
  const query = buildImageQuery(resolveAnimeIdentity('One Piece'), scene(1, { narration: 'Compare Jujutsu Kaisen and Luffy on the ship' }));
  assert.match(query, /^"One Piece" anime episode scene screenshot/);
  assert.match(query, /luffy/);
  assert.doesNotMatch(query, /jujutsu kaisen/i);
  assert.doesNotMatch(query, /-manga|-cosplay|-crossover/i);
});

test('image queries prioritize a named character or an explicit emotion, not a generic phrase title or article context', () => {
  const identity = resolveAnimeIdentity('One Piece');
  const characterQuery = buildImageQuery(identity, scene(12, {
    title: 'Phrase 12',
    narration: 'Luffy is terrified by a shadow looming over the crew.',
  }), 'latest trailer release date announced this week');
  assert.match(characterQuery, /luffy/i);
  assert.match(characterQuery, /fearful suspenseful dark anime scene/i);
  assert.doesNotMatch(characterQuery, /phrase 12|latest|trailer|release date|announced/i);

  const genericQuery = buildImageQuery(identity, scene(3, { title: 'Phrase 3', narration: 'A new chapter begins.' }), 'latest trailer release date');
  assert.match(genericQuery, /recognizable character memorable moment/i);
  assert.doesNotMatch(genericQuery, /phrase 3|latest|trailer|release date/i);
  const nextSceneQuery = buildImageQuery(identity, scene(4, { title: 'Phrase 4', narration: 'A new chapter begins.' }));
  assert.notEqual(genericQuery, nextSceneQuery, 'different scenes rotate the search angle even when their text is generic');
  const regeneratedQuery = buildImageQuery(identity, scene(3, { title: 'Phrase 3', narration: 'A new chapter begins.', searchVariant: 1 }));
  assert.match(regeneratedQuery, /official animated scene still frame/i, 'regeneration can rotate the angle independently of the scene ID');
  assert.notEqual(genericQuery, regeneratedQuery);
});

test('Tavily preserves image descriptions, titles and source provenance rather than flattening to URLs', () => {
  const data = extractImageCandidates({ images: [URL_A], results: [{ title: 'One Piece episode review', content: 'Source content', url: 'https://example.org/review', images: [{ url: URL_A, description: 'One Piece animated scene', title: 'Luffy at sea' }] }] });
  assert.equal(data.length, 1);
  assert.equal(data[0].description, 'One Piece animated scene');
  assert.equal(data[0].title, 'Luffy at sea');
  assert.equal(data[0].sourceDescription, 'Source content');
  assert.equal(data[0].sourceUrl, 'https://example.org/review');
});

test('Tavily attaches result provenance to top-level image URLs', () => {
  const [item] = extractImageCandidates({
    images: [URL_A],
    results: [{ title: 'One Piece episode review', content: 'Luffy scene from the anime.', url: 'https://example.org/one-piece' }],
  });
  assert.equal(item.sourceTitle, 'One Piece episode review');
  assert.match(item.sourceDescription, /Luffy scene/);
  assert.equal(assessCandidate(item, resolveAnimeIdentity('One Piece')).accepted, true);
});

test('metadata rejects other-series labels but lets ambiguous same-series candidates reach Gemini', () => {
  const identity = resolveAnimeIdentity('One Piece');
  for (const description of ['Jujutsu Kaisen anime episode screenshot', 'One Piece and Jujutsu Kaisen episode screenshot']) {
    assert.equal(assessCandidate(candidate(URL_A, description), identity).accepted, false, description);
  }
  assert.equal(assessCandidate(candidate('https://static.wikia.nocookie.net/other/images/a/ab/Unknown_shot.png', 'One Pieceman anime screenshot'), identity).accepted, false);
  for (const description of ['Beautiful anime landscape screenshot', 'Luffy anime screenshot']) {
    assert.equal(assessCandidate(candidate(URL_A, description), identity).accepted, true, description);
  }
  assert.equal(assessCandidate(candidate(URL_A, 'ワンピース animated episode scene'), identity).accepted, true);
});

test('metadata rejects only obvious non-image placeholders and lets Gemini assess ambiguous content', () => {
  const identity = resolveAnimeIdentity('One Piece');
  for (const term of ['avatar', 'logo', 'missing', '404', 'placeholder']) {
    assert.equal(assessCandidate(candidate(URL_A, `One Piece episode screenshot ${term}`), identity).accepted, false, term);
  }
  for (const term of ['live action', 'cosplay', 'realistic portrait', 'collage', 'crossover', 'manga panel', 'fan art', 'book cover']) {
    assert.equal(assessCandidate(candidate(URL_A, `One Piece episode screenshot ${term}`), identity).accepted, true, term);
  }
  assert.equal(assessCandidate(candidate('https://static.wikia.nocookie.net/onepiece/images/avatar.png'), identity).accepted, false);
  assert.equal(assessCandidate({ url: URL_A, sourceTitle: 'One Piece anime', description: 'Unidentified animated scene' }, identity).accepted, true);
});

test('strict URL allowlist refuses private, credentialed, arbitrary, proxy, SVG and malformed URLs', () => {
  for (const url of ['http://static.wikia.nocookie.net/a.png', 'https://127.0.0.1/a.png', 'https://[::1]/a.png', 'https://169.254.169.254/a.png', 'https://localhost/a.png', 'https://192.168.0.1/a.png', 'https://static.wikia.nocookie.net.evil.test/a.png', 'https://user:pass@static.wikia.nocookie.net/a.png', 'https://static.wikia.nocookie.net:8443/a.png', 'https://example.org/a.png', 'https://i0.wp.com/private/a.png', 'https://static.wikia.nocookie.net/a.svg', 'data:image/png;base64,abc', 'broken']) {
    assert.equal(safeImageUrl(url), null, url);
  }
  assert.equal(safeImageUrl(`${URL_A}#refresh`), URL_A);
});

test('unknown titles and placeholders fail closed without contacting any provider', async () => {
  for (const anime of ['Unknown', 'anime', 'The ending that divides fans', 'Uncatalogued Show']) {
    const { body } = await findStoryboardImages(requestBody([scene()], anime), apiEnv, { fetchImpl: () => assert.fail('No network expected') });
    assert.equal(body.imagesByScene[0].anime, anime);
    assert.deepEqual(body.imagesByScene[0].images, []);
    assert.equal(body.imagesByScene[0].reason, 'anime_unconfirmed');
  }
});

test('missing search key never returns generic/demo images and provides a reason', async () => {
  const { body } = await findStoryboardImages(requestBody(), {}, { fetchImpl: () => assert.fail('No network expected') });
  assert.deepEqual(body.imagesByScene[0].images, []);
  assert.equal(body.imagesByScene[0].anime, 'One Piece');
  assert.equal(body.imagesByScene[0].reason, 'search_not_configured');
});

test('metadata mode yields exactly one matching image, preserves its description and discloses its limitations', async () => {
  const mock = mockFetch({ images: [candidate(URL_JJK, 'Jujutsu Kaisen anime screenshot'), candidate(), candidate(URL_B)] });
  const { body } = await findStoryboardImages(requestBody(), apiEnv, mock);
  assert.deepEqual(body.imagesByScene[0].images, [URL_A]);
  assert.equal(body.imagesByScene[0].imageDetails[0].description, candidate().description);
  assert.equal(body.imagesByScene[0].validation, 'metadata-only');
  assert.match(body.limitation, /not semantically verified/);
  assert.equal(mock.calls.filter((call) => !call.url.includes('tavily')).length, 1);
});

test('all scene anime fields preserve the exact requested base even when narration names JJK', async () => {
  const mock = mockFetch();
  const { body } = await findStoryboardImages(requestBody([scene(1), scene(2, { anime: 'Jujutsu Kaisen', title: 'Jujutsu Kaisen and Gojo', narration: 'Discuss JJK' })], 'ワンピース'), apiEnv, mock);
  assert.deepEqual(body.imagesByScene.map((item) => item.anime), ['ワンピース', 'ワンピース']);
  for (const call of mock.calls.filter((item) => item.url.includes('tavily'))) assert.match(JSON.parse(call.options.body).query, /^"One Piece"/);
});

test('excludeUrls refresh chooses a different image and returns empty if all results were excluded', async () => {
  const mock = mockFetch({ images: [candidate(), candidate(URL_B)] });
  const { body } = await findStoryboardImages(requestBody([scene(1, { excludeUrls: [`${URL_A}#old`] }), scene(2, { excludeUrls: [URL_A, URL_B] })]), visionEnv, mock);
  assert.deepEqual(body.imagesByScene[0].images, [URL_B]);
  assert.deepEqual(body.imagesByScene[1].images, []);
  assert.equal(body.imagesByScene[1].rejections.excluded, 2);
  assert.equal(body.imagesByScene[1].reason, 'no_reliable_images');
});

test('a failed Tavily scene does not discard the successful scenes or change IDs/order', async () => {
  const mock = mockFetch({ search: (payload) => {
    if (payload.query.includes('brokenplan')) throw new Error('mock outage');
    return Response.json({ images: [candidate()] });
  } });
  const { body } = await findStoryboardImages(requestBody([scene('bad', { title: 'brokenplan' }), scene('good')]), apiEnv, mock);
  assert.deepEqual(body.imagesByScene.map((item) => item.id), ['bad', 'good']);
  assert.equal(body.imagesByScene[0].reason, 'scene_search_failed');
  assert.deepEqual(body.imagesByScene[0].images, []);
  assert.deepEqual(body.imagesByScene[1].images, [URL_A]);
});

test('no reliable metadata produces empty images with a reason, never generic fallback', async () => {
  const mock = mockFetch({ images: [URL_A, candidate(URL_JJK, 'Jujutsu Kaisen anime episode screenshot')] });
  const { body } = await findStoryboardImages(requestBody(), apiEnv, mock);
  assert.deepEqual(body.imagesByScene[0].images, []);
  assert.equal(body.imagesByScene[0].reason, 'no_reliable_images');
  assert.equal(mock.calls.length, 1);
});

test('unavailable images, HTML and invalid bytes are rejected before acceptance', async () => {
  for (const download of [() => new Response('missing', { status: 404 }), () => new Response('<html>bad</html>', { headers: { 'content-type': 'text/html' } }), () => new Response('not a PNG', { headers: { 'content-type': 'image/png' } }), () => new Response(pngFixture(1, 1), { headers: { 'content-type': 'image/png' } })]) {
    const mock = mockFetch({ download });
    const { body } = await findStoryboardImages(requestBody(), apiEnv, mock);
    assert.deepEqual(body.imagesByScene[0].images, []);
    assert.equal(body.imagesByScene[0].reason, 'no_reliable_images');
  }
});

test('Tavily search continues beyond three non-image URLs and verifies a later candidate within its one-call budget', async () => {
  const invalidUrls = Array.from({ length: 3 }, (_, index) => `https://lookaside.fbsbx.com/onepiece/frame-${index}.jpg`);
  const validUrl = 'https://media.thepopverse.com/onepiece/episode-frame.png';
  const images = [...invalidUrls, validUrl].map((url) => candidate(url, 'One Piece anime episode scene'));
  const mock = mockFetch({
    images,
    download: (url) => invalidUrls.includes(url)
      ? new Response('<html>not an image</html>', { headers: { 'content-type': 'text/html' } })
      : picture(),
  });
  const { body } = await findStoryboardImages(requestBody(), visionEnv, mock, { maxVisionCalls: 1 });
  const imageDownloads = mock.calls.filter((call) => invalidUrls.includes(call.url) || call.url === validUrl);
  const visionCalls = mock.calls.filter((call) => call.url.includes('generativelanguage.googleapis.com'));

  assert.deepEqual(body.imagesByScene[0].images, [validUrl]);
  assert.equal(imageDownloads.length, 4);
  assert.equal(visionCalls.length, 1);
});

test('downloads reject unverified redirects without making a request to the private target', async () => {
  const calls = [];
  await assert.rejects(downloadCandidateImage(URL_A, { fetchImpl: async (url, options) => {
    calls.push(url);
    assert.equal(options.redirect, 'manual');
    return new Response(null, { status: 302, headers: { location: 'http://169.254.169.254/latest/meta-data/' } });
  } }), /unsafe_image_url/);
  assert.deepEqual(calls, [URL_A]);
});

test('low-resolution thumbnails are rejected before visual verification', async () => {
  for (const [width, height] of [[320, 180], [639, 360]]) {
    await assert.rejects(downloadCandidateImage(URL_A, {
      fetchImpl: async () => new Response(pngFixture(width, height), { headers: { 'content-type': 'image/png' } }),
    }), new RegExp(`unsuitable_image_dimensions_${width}x${height}`));
  }
});

test('redirected images still respect excludeUrls and reject unsuitable final URL paths', async () => {
  for (const target of [URL_B, 'https://static.wikia.nocookie.net/onepiece/images/logo.png']) {
    const mock = mockFetch({ download: (url) => url === URL_A ? new Response(null, { status: 302, headers: { location: target } }) : picture() });
    const { body } = await findStoryboardImages(requestBody([scene(1, { excludeUrls: [URL_B] })]), apiEnv, mock);
    assert.deepEqual(body.imagesByScene[0].images, []);
  }
});

test('oversized content-length and oversized streamed images are rejected with a 1 MiB cap', async () => {
  const oversized = new Uint8Array(1024 * 1024 + 1);
  for (const response of [new Response(PNG, { headers: { 'content-type': 'image/png', 'content-length': '99999999' } }), new Response(oversized, { headers: { 'content-type': 'image/png' } })]) {
    await assert.rejects(downloadCandidateImage(URL_A, { fetchImpl: async () => response }), /image_too_large/);
  }
});

test('Gemini actually receives the image bytes, not just the URL/caption, and must confirm the locked series', async () => {
  const mock = mockFetch({ vision: (payload, options) => {
    const parts = payload.contents[0].parts;
    assert.equal(parts[1].inlineData.mimeType, 'image/png');
    assert.equal(parts[1].inlineData.data, PNG.toString('base64'));
    assert.match(parts[0].text, /ONLY permitted anime is "One Piece"/);
    assert.match(parts[0].text, /The crew sails together/);
    assert.match(parts[0].text, /sceneMatch/);
    assert.match(parts[0].text, /highQuality=true/);
    assert.match(parts[0].text, /sharp, clear, sufficiently detailed/i);
    assert.match(parts[0].text, /different anime, crossover, photo, real person, live action/);
    assert.equal(options.headers['x-goog-api-key'], 'fake-gemini-key');
    assert.equal(options.signal instanceof AbortSignal, true);
    return verdictResponse(positiveVerdict);
  } });
  const { body } = await findStoryboardImages(requestBody(), visionEnv, mock);
  assert.deepEqual(body.imagesByScene[0].images, [URL_A]);
  assert.equal(body.imagesByScene[0].validation, 'gemini-vision');
});

test('visual checks require an explicitly named character and the requested theme when narration calls for them', async () => {
  const sceneWithIntent = scene(1, { title: 'Phrase 1', narration: 'Luffy is terrified by the shadow.' });
  const mock = mockFetch({ vision: (payload) => {
    const prompt = payload.contents[0].parts[0].text;
    assert.match(prompt, /explicitly names Luffy/i);
    assert.match(prompt, /required visual emotion\/theme is fear/i);
    return verdictResponse(positiveVerdict);
  } });
  const { body } = await findStoryboardImages(requestBody([sceneWithIntent]), visionEnv, mock);
  assert.deepEqual(body.imagesByScene[0].images, [URL_A]);

  const mismatch = mockFetch({ vision: () => verdictResponse({ ...positiveVerdict, characterMatch: false }) });
  const rejected = await findStoryboardImages(requestBody([sceneWithIntent]), visionEnv, mismatch);
  assert.deepEqual(rejected.body.imagesByScene[0].images, []);
});

test('retired Gemini 2.0 Flash configuration is transparently migrated for image verification', async () => {
  const mock = mockFetch();
  const { body } = await findStoryboardImages(requestBody(), { ...visionEnv, GEMINI_MODEL: 'gemini-2.0-flash' }, mock);
  assert.deepEqual(body.imagesByScene[0].images, [URL_A]);
  const visionCalls = mock.calls.filter((call) => call.url.includes('generativelanguage.googleapis.com'));
  assert.equal(visionCalls.length, 1);
  assert.match(visionCalls[0].url, /models\/gemini-3\.6-flash:generateContent$/);
});

test('Gemini HTTP 429 retries image verification once with Gemini 3.1 Flash-Lite', async () => {
  let attempts = 0;
  const mock = mockFetch({ vision: () => ++attempts === 1
    ? new Response(JSON.stringify({ error: { message: 'quota exceeded' } }), { status: 429 })
    : verdictResponse(positiveVerdict) });
  const { body } = await findStoryboardImages(requestBody(), { ...visionEnv, GEMINI_MODEL: 'gemini-3.6-flash' }, mock);
  const visionCalls = mock.calls.filter((call) => call.url.includes('generativelanguage.googleapis.com'));

  assert.deepEqual(body.imagesByScene[0].images, [URL_A]);
  assert.deepEqual(visionCalls.map((call) => call.url.match(/models\/([^:]+):/)[1]), ['gemini-3.6-flash', 'gemini-3.1-flash-lite']);
  assert.deepEqual(body.diagnostics.events.filter((event) => event.event === 'gemini.model.fallback').map(({ from, to, reason }) => ({ from, to, reason })), [
    { from: 'gemini-3.6-flash', to: 'gemini-3.1-flash-lite', reason: 'http_429' },
  ]);
});

test('one scene receives a deduplicated pool of at most two visually verified alternatives', async () => {
  const mock = mockFetch({ images: [candidate(URL_A), candidate(URL_B, 'One Piece anime screenshot of Zoro on deck')] });
  const { body } = await findStoryboardImages(requestBody(), visionEnv, { ...mock, maxVisionCalls: 2 });
  const accepted = body.imagesByScene[0].images;
  assert.deepEqual(accepted, [URL_A, URL_B]);
  assert.equal(new Set(accepted).size, accepted.length);
  assert.equal(mock.calls.filter((call) => call.url.includes('generativelanguage.googleapis.com')).length, 2);
});

test('the verified image pool interleaves candidate image hosts instead of letting one host monopolize it', async () => {
  const mock = mockFetch({ images: [candidate(URL_A), candidate(URL_B), candidate(URL_C)] });
  const { body } = await findStoryboardImages(requestBody(), visionEnv, { ...mock, maxVisionCalls: 2 });
  assert.deepEqual(body.imagesByScene[0].images, [URL_A, URL_C]);
});

test('ambiguous metadata reaches Gemini rather than being discarded before visual verification', async () => {
  const mock = mockFetch({ images: [candidate(URL_A, 'One Piece animated scene from a manga comparison article')] });
  const { body } = await findStoryboardImages(requestBody(), visionEnv, mock);
  assert.deepEqual(body.imagesByScene[0].images, [URL_A]);
  assert.equal(mock.calls.filter((call) => call.url.includes('generativelanguage.googleapis.com')).length, 1);
});

test('image search checks a third candidate when Gemini rejects the first two', async () => {
  const third = 'https://static.wikia.nocookie.net/onepiece/images/c/cd/Sanji_scene.png';
  const mock = mockFetch({ images: [candidate(URL_A), candidate(URL_B), candidate(third)], vision: () => verdictResponse({ ...positiveVerdict, sceneMatch: false }) });
  const { body } = await findStoryboardImages(requestBody(), visionEnv, mock);
  assert.deepEqual(body.imagesByScene[0].images, []);
  assert.equal(mock.calls.filter((call) => call.url.includes('generativelanguage.googleapis.com')).length, 3);
});

test('Cloudflare bypasses article candidates and returns a Tavily image within its vision budget', async () => {
  const articleImages = Array.from({ length: 3 }, (_, index) => ({
    url: `https://article-images-${index}.example.org/one-piece/frame-${index}.png`,
    title: `One Piece animated scene candidate ${index}`,
  }));
  const mock = mockFetch();
  const response = await withFetch(mock.fetchImpl, () => cloudflareImages({
    request: cfRequest({ ...requestBody(), articleImages }), env: visionEnv,
  }));
  const body = await response.json();

  assert.equal(response.status, 200);
  assert.equal(body.mode, 'tavily');
  assert.deepEqual(body.imagesByScene[0].images, [URL_A]);
  assert.equal(mock.calls.filter((call) => call.url.includes('generativelanguage.googleapis.com')).length, 1);
  assert.equal(mock.calls.filter((call) => call.url === 'https://api.tavily.com/search').length, 1);
  assert.equal(mock.calls.some((call) => call.url.includes('article-images-')), false);
});

test('Cloudflare tries one alternate candidate after a visual rejection, within its two-check budget', async () => {
  const second = 'https://static.wikia.nocookie.net/onepiece/images/c/cd/Sanji_scene.png';
  let checks = 0;
  const mock = mockFetch({
    images: [candidate(URL_A), candidate(second)],
    vision: () => verdictResponse(++checks === 1 ? { ...positiveVerdict, sceneMatch: false } : positiveVerdict),
  });
  const response = await withFetch(mock.fetchImpl, () => cloudflareImages({
    request: cfRequest(requestBody()), env: visionEnv,
  }));
  const body = await response.json();

  assert.equal(response.status, 200);
  assert.deepEqual(body.imagesByScene[0].images, [second]);
  assert.equal(mock.calls.filter((call) => call.url.includes('generativelanguage.googleapis.com')).length, 2);
});

test('Gemini HTTP 429 is detectable so the client can stop the remaining scene calls', async () => {
  const mock = mockFetch({ vision: () => new Response(JSON.stringify({ error: { message: 'quota exceeded' } }), { status: 429 }) });
  const { body } = await findStoryboardImages(requestBody(), visionEnv, mock);

  assert.equal(body.imagesByScene[0].rejections.errors.visual_verification_failed_429, 1);
  assert.equal(containsGeminiRateLimit(body), true);
  assert.equal(containsGeminiRateLimit({ imagesByScene: [{ rejections: { errors: { visual_verification_failed_503: 1 } } }] }), false);
});

test('uncertain, mismatched, malformed and failed visual verdicts fail closed with no metadata fallback', async () => {
  const visions = [
    () => verdictResponse({ ...positiveVerdict, confidence: 0.7 }),
    () => verdictResponse({ ...positiveVerdict, highQuality: false }),
    () => verdictResponse({ ...positiveVerdict, series: 'Jujutsu Kaisen' }),
    () => verdictResponse({ ...positiveVerdict, unsuitable: true }),
    () => verdictResponse({ ...positiveVerdict, cleanAnimatedScene: false }),
    () => verdictResponse({ ...positiveVerdict, sameSeries: 'true' }),
    () => Response.json({ candidates: [{ content: { parts: [{ text: 'not JSON' }] } }] }),
    () => new Response('API outage', { status: 503 }),
    () => { throw new Error('mock timeout'); },
  ];
  for (const vision of visions) {
    const mock = mockFetch({ vision });
    const { body } = await findStoryboardImages(requestBody(), visionEnv, mock);
    assert.deepEqual(body.imagesByScene[0].images, []);
    assert.equal(body.imagesByScene[0].reason, 'no_reliable_images');
  }
});

test('visual verification failure in one scene is isolated from another', async () => {
  let searches = 0;
  const mock = mockFetch({ search: () => Response.json({ images: [candidate(++searches === 1 ? URL_A : URL_B)] }), vision: (payload) => {
    // Give the first request a simulated provider failure, then accept the other.
    if (payload && searches-- > 1) return new Response('unavailable', { status: 503 });
    return verdictResponse(positiveVerdict);
  } });
  const { body } = await findStoryboardImages(requestBody([scene(1), scene(2)]), visionEnv, mock);
  assert.equal(body.imagesByScene.filter((item) => item.images.length === 1).length, 1);
  assert.equal(body.imagesByScene.filter((item) => item.images.length === 0).length, 1);
});

test('vision requests and input size are bounded', async () => {
  const mock = mockFetch();
  const { body } = await findStoryboardImages(requestBody(Array.from({ length: 12 }, (_, i) => scene(i))), visionEnv, mock);
  assert.equal(mock.calls.filter((call) => call.url.includes('generativelanguage')).length, 8);
  assert.equal(body.imagesByScene.length, 12);
  assert.ok(body.imagesByScene.every((item) => item.images.length <= 2));
  const invalid = await findStoryboardImages(requestBody(Array.from({ length: 21 }, (_, i) => scene(i))), apiEnv, mock);
  assert.equal(invalid.status, 400);
});

test('Cloudflare serves confirmed One Piece images even if all external providers are down', async () => {
  const response = await withFetch(() => assert.fail('No external network expected'), () => cloudflareImages({ request: cfRequest(requestBody()), env: apiEnv }));
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('cache-control'), 'no-store');
  const body = await response.json();
  assert.equal(body.mode, 'curated-library');
  assert.ok(body.imagesByScene[0].images.length > 0);
  assert.ok(body.imagesByScene[0].images.every((url) => url.startsWith('/anime-images/one-piece/')));
  assert.equal(body.imagesByScene[0].anime, 'One Piece');
  const invalid = await cloudflareImages({ request: cfRequest({}), env: {} });
  assert.equal(invalid.status, 400);
});

test('Cloudflare can disable AniList catalog and still serve the verified One Piece library', async () => {
  const response = await withFetch(() => assert.fail('Curated images require no external API'), () => cloudflareImages({
    request: cfRequest({ ...requestBody(), useLibrary: true, useCatalog: false }),
    env: {},
  }));
  const body = await response.json();
  assert.equal(body.mode, 'curated-library');
  assert.ok(body.imagesByScene[0].images.length > 0);
});

test('Cloudflare image route honors explicit diversity bypass flags and keeps excludeUrls', async () => {
  const mock = mockFetch({ images: [candidate()] });
  const response = await withFetch(mock.fetchImpl, () => cloudflareImages({
    request: cfRequest({ ...requestBody([scene(1, { excludeUrls: [URL_A] })]), skipLibrary: true, skipCatalog: true }),
    env: apiEnv,
  }));
  const body = await response.json();
  assert.equal(body.mode, 'tavily');
  assert.deepEqual(body.imagesByScene[0].images, []);
  assert.equal(body.imagesByScene[0].rejections.excluded, 1);
});

test('Cloudflare analysis preserves requested One Piece in demo, Gemini and provider failure modes', async () => {
  const body = { anime: 'One Piece', sources: [{ title: 'One Piece debate', excerpt: 'Luffy sails', url: 'https://example.org/onepiece' }] };
  const demo = await cloudflareAnalyze({ request: cfRequest(body), env: {} });
  assert.equal((await demo.json()).analysis.anime, 'One Piece');
  const modelMock = mockFetch({ vision: (payload) => {
    assert.match(payload.contents[0].parts[0].text, /user selected the anime "One Piece"/);
    const script = Array.from({ length: 130 }, (_, index) => `distinctidea${index + 1}`).join(' ');
    return verdictResponse({ anime: 'Jujutsu Kaisen', angle: 'Community debate', script });
  } });
  const generated = await withFetch(modelMock.fetchImpl, () => cloudflareAnalyze({ request: cfRequest(body), env: visionEnv }));
  const generatedBody = await generated.json();
  assert.equal(generatedBody.mode, 'gemini');
  assert.equal(generatedBody.analysis.anime, 'One Piece');
  const failed = await withFetch(async () => { throw new Error('mock unavailable'); }, () => cloudflareAnalyze({ request: cfRequest(body), env: visionEnv }));
  assert.equal((await failed.json()).analysis.anime, 'One Piece');
});

test('Express HTTP routes keep One Piece in image and analysis responses without any API key', async (t) => {
  const socket = createServer();
  socket.listen(0, '127.0.0.1');
  await once(socket, 'listening');
  const port = socket.address().port;
  await new Promise((resolve) => socket.close(resolve));
  const cwd = fileURLToPath(new URL('../', import.meta.url));
  const child = spawn(process.execPath, ['server.js'], { cwd, env: { ...process.env, NODE_ENV: 'production', PORT: String(port), TAVILY_API_KEY: '', GEMINI_API_KEY: '' }, stdio: ['ignore', 'pipe', 'pipe'] });
  t.after(async () => { if (child.exitCode === null) { child.kill(); await once(child, 'exit'); } });
  await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Express startup timed out')), 10000);
    child.stdout.on('data', (chunk) => { if (String(chunk).includes('écoute')) { clearTimeout(timer); resolve(); } });
    child.once('error', (error) => { clearTimeout(timer); reject(error); });
    child.once('exit', (code) => { clearTimeout(timer); reject(new Error(`Express exited early: ${code}`)); });
  });
  const post = async (path, body) => (await fetch(`http://127.0.0.1:${port}${path}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })).json();
  const images = await post('/api/images', requestBody());
  assert.equal(images.imagesByScene[0].anime, 'One Piece');
  assert.ok(images.imagesByScene[0].images.length > 0);
  assert.equal(images.imagesByScene[0].validation, 'curated-library');
  const analysis = await post('/api/analyze', { anime: 'One Piece', sources: [{ title: 'One Piece', excerpt: 'A community debate' }] });
  assert.equal(analysis.analysis.anime, 'One Piece');
});

test('article image verification downloads and validates no more than three candidates per request', async () => {
  const articleImages = Array.from({ length: 24 }, (_, index) => ({
    url: `https://article-images-${index}.example.org/one-piece/frame-${index}.png`,
    title: `One Piece animated scene candidate ${index}`,
  }));
  const mock = mockFetch({ vision: () => verdictResponse({ ...positiveVerdict, sceneMatch: false }) });
  const { body } = await findProductionImages({ ...requestBody(), articleImages }, { GEMINI_API_KEY: 'fake-gemini-key' }, { fetchImpl: mock.fetchImpl });
  const downloads = mock.calls.filter((call) => call.url.includes('article-images-'));
  const visionCalls = mock.calls.filter((call) => call.url.includes('generativelanguage.googleapis.com'));

  assert.equal(downloads.length, 3);
  assert.equal(visionCalls.length, 3);
  assert.deepEqual(downloads.map((call) => call.url), articleImages.slice(0, 3).map((item) => item.url));
  assert.deepEqual(body.imagesByScene[0].images, []);
});
