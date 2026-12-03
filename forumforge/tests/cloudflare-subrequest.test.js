import test from 'node:test';
import assert from 'node:assert/strict';
import { findStoryboardImages } from '../lib/image-search.js';

const IMAGE_URL = 'https://static.wikia.nocookie.net/onepiece/images/a/ab/Luffy_scene.png';

test('image search stops candidate checks immediately after Cloudflare subrequest exhaustion', async () => {
  const calls = [];
  const fetchImpl = async (url) => {
    calls.push(String(url));
    if (String(url) === 'https://api.tavily.com/search') {
      return Response.json({ images: [
        { url: IMAGE_URL, title: 'One Piece episode scene', description: 'One Piece anime episode screenshot of Luffy at sea' },
        { url: IMAGE_URL.replace('Luffy_scene', 'Zoro_scene'), title: 'One Piece episode scene', description: 'One Piece anime episode screenshot of Zoro at sea' },
      ] });
    }
    throw new Error('Too many subrequests by single Worker invocation.');
  };
  const result = await findStoryboardImages({
    anime: 'One Piece',
    scenes: [{ id: 1, title: 'Luffy at sea', narration: 'Luffy sails across the sea.' }],
  }, { TAVILY_API_KEY: 'test-tavily', GEMINI_API_KEY: 'test-gemini' }, { fetchImpl });

  assert.equal(result.body.imagesByScene[0].reason, 'subrequest_limit');
  assert.equal(result.body.imagesByScene[0].rejections.subrequest_limit, 1);
  assert.equal(calls.filter((url) => url === 'https://api.tavily.com/search').length, 1);
  assert.equal(calls.filter((url) => url === IMAGE_URL || url.includes('Zoro_scene')).length, 1);
  assert.equal(calls.filter((url) => url.includes('generativelanguage.googleapis.com')).length, 0);
});
