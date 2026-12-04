import { constantTimeEqual, readJob, safeId, safeMediaId, sceneMediaKey, writeJob } from '../../../../render-job-lib.js';

function responseJson(data, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' } });
}
function tokenFrom(request) {
  return new URL(request.url).searchParams.get('token') || request.headers.get('Authorization')?.replace(/^Bearer\s+/i, '') || '';
}
function authorized(job, request) { return Boolean(job && constantTimeEqual(job.token, tokenFrom(request))); }

function limitStream(stream, maxBytes) {
  const reader = stream.getReader();
  let bytes = 0;
  const limited = new ReadableStream({
    async pull(controller) {
      const { done, value } = await reader.read();
      if (done) { controller.close(); return; }
      bytes += value.byteLength;
      if (bytes > maxBytes) {
        await reader.cancel();
        controller.error(new RangeError('MEDIA_TOO_LARGE'));
        return;
      }
      controller.enqueue(value);
    },
    cancel(reason) { return reader.cancel(reason); },
  });
  return { stream: limited, size: () => bytes };
}

export async function onRequestPut({ request, env, params }) {
  const { id, mediaId } = params;
  if (!safeId(id) || !safeMediaId(mediaId)) return responseJson({ error: 'Identifiant de média invalide.' }, 400);
  const job = await readJob(env, id);
  if (!authorized(job, request)) return responseJson({ error: 'Job introuvable.' }, 404);
  if (job.status !== 'uploading') return responseJson({ error: 'Ce job n’accepte plus de médias.' }, 409);
  const upload = (job.mediaUploads || []).find((item) => item.mediaId === mediaId);
  if (!upload) return responseJson({ error: 'Média non attendu pour ce job.' }, 404);
  const contentType = (request.headers.get('content-type') || '').toLowerCase().split(';')[0];
  if (contentType !== upload.contentType) return responseJson({ error: 'Le type MIME du média ne correspond pas au manifeste.' }, 415);
  if (!request.body) return responseJson({ error: 'Fichier vide.' }, 400);
  const contentLength = Number(request.headers.get('content-length'));
  if (Number.isFinite(contentLength) && contentLength > upload.maxBytes) return responseJson({ error: `Média trop volumineux (maximum ${Math.round(upload.maxBytes / 1024 / 1024)} Mo).` }, 413);
  const limited = limitStream(request.body, upload.maxBytes);
  try {
    await env.RENDER_BUCKET.put(sceneMediaKey(id, mediaId), limited.stream, { httpMetadata: { contentType: upload.contentType, cacheControl: 'private, no-store' } });
    if (!limited.size()) return responseJson({ error: 'Fichier vide.' }, 400);
    upload.uploaded = true;
    upload.bytes = limited.size();
    job.updatedAt = new Date().toISOString();
    await writeJob(env, job);
    return responseJson({ ok: true, mediaId, bytes: contentLength });
  } catch (error) {
    if (String(error?.message || '').includes('MEDIA_TOO_LARGE')) {
      try { await env.RENDER_BUCKET.delete?.(sceneMediaKey(id, mediaId)); } catch {}
      return responseJson({ error: `Média trop volumineux (maximum ${Math.round(upload.maxBytes / 1024 / 1024)} Mo).` }, 413);
    }
    return responseJson({ error: 'Échec de l’enregistrement temporaire du média.', detail: String(error?.message || error).slice(0, 200) }, 502);
  }
}

export async function onRequestGet({ request, env, params }) {
  const { id, mediaId } = params;
  if (!safeId(id) || !safeMediaId(mediaId)) return responseJson({ error: 'Identifiant de média invalide.' }, 400);
  const job = await readJob(env, id);
  if (!authorized(job, request)) return responseJson({ error: 'Job introuvable.' }, 404);
  const upload = (job.mediaUploads || []).find((item) => item.mediaId === mediaId);
  if (!upload || !upload.uploaded) return responseJson({ error: 'Média indisponible.' }, 404);
  const object = await env.RENDER_BUCKET.get(sceneMediaKey(id, mediaId));
  return object
    ? new Response(object.body, { headers: { 'Content-Type': upload.contentType, 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' } })
    : responseJson({ error: 'Média introuvable dans le stockage temporaire.' }, 404);
}
