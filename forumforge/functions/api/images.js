import { findStoryboardImages, json } from './_lib.js';

export async function onRequestPost({ request, env }) {
  const body = await request.json().catch(() => ({}));
  const result = await findStoryboardImages(body, env, {
    useLibrary: body?.skipLibrary !== true && body?.skipCatalog !== true && body?.useLibrary !== false && body?.useCatalog !== false,
    useCatalog: body?.skipCatalog !== true && body?.useCatalog !== false,
  });
  return json(result.body, result.status);
}
