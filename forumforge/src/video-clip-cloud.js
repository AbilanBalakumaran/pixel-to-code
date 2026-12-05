export async function extractYoutubeClip({ sceneId, youtubeUrl, startSeconds, endSeconds, rightsConfirmed, license = '', fetchImpl = fetch, signal, onProgress = () => {} } = {}) {
  const createdResponse = await fetchImpl('/api/video-clips', {
    method: 'POST',
    signal,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ sceneId, youtubeUrl, startSeconds, endSeconds, rightsConfirmed, license }),
  });
  const created = await createdResponse.json().catch(() => ({}));
  if (!createdResponse.ok) throw new Error(created.error || 'Création du clip YouTube impossible.');
  const job = { id: created.jobId, token: created.token, sceneId: created.sceneId || sceneId, status: created.status, progress: created.progress || 0, mediaUrl: created.mediaUrl || '' };
  if (!job.id || !job.token) throw new Error('Le serveur n’a pas renvoyé les accès du job vidéo.');
  for (let attempt = 0; attempt < 240; attempt += 1) {
    if (signal?.aborted) throw signal.reason || new DOMException('Aborted', 'AbortError');
    const statusResponse = await fetchImpl(`/api/video-clips/${encodeURIComponent(job.id)}?token=${encodeURIComponent(job.token)}`, { signal });
    const status = await statusResponse.json().catch(() => ({}));
    if (!statusResponse.ok) throw new Error(status.error || 'Suivi du clip YouTube impossible.');
    onProgress(status);
    if (status.status === 'completed' && status.mediaUrl) return { ...job, ...status, videoUrl: status.mediaUrl };
    if (status.status === 'failed') throw new Error(status.error || 'Extraction du clip YouTube échouée.');
    await new Promise((resolve, reject) => {
      const timer = setTimeout(resolve, Math.max(1000, Number(status.pollAfterMs || 2500)));
      signal?.addEventListener('abort', () => { clearTimeout(timer); reject(signal.reason || new DOMException('Aborted', 'AbortError')); }, { once: true });
    });
  }
  throw new Error('Le clip YouTube dépasse le délai d’extraction autorisé.');
}
