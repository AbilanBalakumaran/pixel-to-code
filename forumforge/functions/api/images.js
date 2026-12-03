import { findStoryboardImages, json } from './_lib.js';

export async function onRequestPost({ request, env }) {
  const body = await request.json().catch(() => ({}));
  const result = await findStoryboardImages(body, env);
  return json(result.body, result.status);
}
