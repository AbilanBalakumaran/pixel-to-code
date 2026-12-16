import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { firstSakugabooruSuggestionAssignments, MIN_SAKUGABOORU_DURATION_SECONDS, sakugabooruMediaProxyUrl, stableSakugabooruClipOrder } from './sakugabooru-clips.js';
import { duplicateSakugabooruSceneIds as getDuplicateSceneIds } from './scene-videos.js';
import { dispatchBackgroundJob, pollBackgroundJob, readBackgroundJobs, removeBackgroundJob, runBackgroundRushSearchWithQuotaFallback } from './background-jobs.js';
import { MAX_SAVED_CLIPS, SEARCH_COUNT_PREFIX, readSakugabooruSnapshot, saveSakugabooruSnapshot, sakugabooruSnapshotKey } from './sakugabooru-search-storage.js';

function readSavedSearchCount(generationId) {
  try { return Math.min(3, Math.max(0, Number(window.localStorage.getItem(`${SEARCH_COUNT_PREFIX}${generationId}`)) || 0)); }
  catch { return 0; }
}

function probeClipDuration(clip, timeoutMs = 5000) {
  return new Promise((resolve) => {
    let video;
    let timer;
    let settled = false;
    let onMetadata;
    let onError;
    const finish = (duration) => {
      if (settled) return;
      settled = true;
      if (timer) window.clearTimeout(timer);
      if (video) {
        if (onMetadata) video.removeEventListener('loadedmetadata', onMetadata);
        if (onError) video.removeEventListener('error', onError);
        try { video.pause(); video.removeAttribute('src'); video.load(); } catch { /* metadata probe cleanup is best effort */ }
      }
      resolve(Number.isFinite(duration) && duration > 0 ? duration : null);
    };
    try {
      video = document.createElement('video');
      video.preload = 'metadata';
      video.muted = true;
      video.playsInline = true;
      onMetadata = () => finish(Number(video.duration));
      onError = () => finish(null);
      video.addEventListener('loadedmetadata', onMetadata, { once: true });
      video.addEventListener('error', onError, { once: true });
      timer = window.setTimeout(() => finish(null), timeoutMs);
      video.src = sakugabooruMediaProxyUrl(clip.videoUrl);
      video.load();
    } catch { finish(null); }
  });
}

async function probeClipDurations(clips, concurrency = 6, onProgress = () => {}) {
  const durations = new Map();
  let cursor = 0;
  let completed = 0;
  const worker = async () => {
    while (cursor < clips.length) {
      const clip = clips[cursor++];
      const duration = await probeClipDuration(clip);
      if (duration) durations.set(String(clip.id), duration);
      completed += 1;
      onProgress(completed, clips.length);
    }
  };
  await Promise.all(Array.from({ length: Math.min(concurrency, clips.length) }, worker));
  return durations;
}

export default function SakugabooruClipSearch({ anime, mode = 'series', scenes, generationId = '', onUseClip, onAutoSelectClips = () => {}, onClearDuplicateClips = () => {}, onSuggestionsChange = () => {}, onSearchRepeat = () => {}, controllerRef, autoSearch = false, disabled = false, onBusyChange = () => {} }) {
  const snapshotKey = sakugabooruSnapshotKey(generationId, mode, anime);
  const [initialSnapshot] = useState(() => readSakugabooruSnapshot(snapshotKey));
  const [clips, setClips] = useState(() => initialSnapshot.clips);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [rotatedClipIdsByScene, setRotatedClipIdsByScene] = useState(() => initialSnapshot.rotatedClipIdsByScene);
  const [globalSearchCount, setGlobalSearchCount] = useState(() => Math.max(initialSnapshot.globalSearchCount, readSavedSearchCount(generationId)));
  const [suggestionCycleByScene, setSuggestionCycleByScene] = useState(() => initialSnapshot.suggestionCycleByScene);
  const [sceneRefreshing, setSceneRefreshing] = useState({});
  const [suggestionsByScene, setSuggestionsByScene] = useState(() => initialSnapshot.suggestionsByScene);
  const searchEpoch = useRef(0);
  const sceneRefreshEpoch = useRef({});
  const autoSearchedAnime = useRef('');
  const firstGlobalSearchPending = useRef(false);
  const onAutoSelectClipsRef = useRef(onAutoSelectClips);
  onAutoSelectClipsRef.current = onAutoSelectClips;
  const rankingWorkerRef = useRef(null);
  const rankingRequestsRef = useRef(new Map());
  const rankingRequestIdRef = useRef(0);
  const suggestionsEpochRef = useRef(0);
  const skipNextSuggestionAllocationRef = useRef(false);
  const refreshSceneSuggestionsRef = useRef(null);

  useEffect(() => {
    const worker = new Worker(new URL('./sakugabooru-rank.worker.js', import.meta.url), { type: 'module' });
    worker.onmessage = ({ data }) => {
      const pending = rankingRequestsRef.current.get(data?.requestId);
      if (!pending) return;
      rankingRequestsRef.current.delete(data.requestId);
      if (data.error) pending.reject(new Error(data.error));
      else pending.resolve(data.result);
    };
    worker.onerror = (event) => {
      const error = new Error(event.message || 'Le classement des extraits a échoué.');
      rankingRequestsRef.current.forEach(({ reject }) => reject(error));
      rankingRequestsRef.current.clear();
    };
    rankingWorkerRef.current = worker;
    return () => {
      worker.terminate();
      if (rankingWorkerRef.current === worker) rankingWorkerRef.current = null;
      rankingRequestsRef.current.forEach(({ reject }) => reject(new Error('Le classement des extraits a été interrompu.')));
      rankingRequestsRef.current.clear();
    };
  }, []);

  function runRankingTask(operation, payload) {
    return new Promise((resolve, reject) => {
      const worker = rankingWorkerRef.current;
      if (!worker) {
        reject(new Error('Le classement des extraits n’est pas disponible dans ce navigateur.'));
        return;
      }
      const requestId = ++rankingRequestIdRef.current;
      rankingRequestsRef.current.set(requestId, { resolve, reject });
      try {
        worker.postMessage({ requestId, operation, ...payload });
      } catch (error) {
        rankingRequestsRef.current.delete(requestId);
        reject(error);
      }
    });
  }

  async function finishGlobalSearch(body, epoch, mixedMode, searchCount, jobId) {
    if (epoch !== searchEpoch.current) return false;
    if (!body || !Array.isArray(body.clips)) throw new Error(body?.error || 'La réponse Sakugabooru est invalide.');
    setProgress(78);
    const results = body.clips.map((clip) => ({ ...clip, randomOrder: stableSakugabooruClipOrder(clip) }));
    const durationCandidates = await runRankingTask('allocate', { scenes, clips: results, options: { limit: 9, allowUnmeasuredDuration: true } });
    if (epoch !== searchEpoch.current) return false;
    setProgress(84);
    const probeLimit = Math.min(results.length, Math.max(36, scenes.length * 9));
    const candidatesByScene = scenes.map((scene) => durationCandidates[String(scene.id)] || []);
    const candidatesToProbe = [];
    const probedIds = new Set();
    for (let rank = 0; candidatesToProbe.length < probeLimit; rank += 1) {
      let addedInRound = false;
      for (const sceneCandidates of candidatesByScene) {
        const clip = sceneCandidates[rank];
        if (!clip || probedIds.has(String(clip.id))) continue;
        probedIds.add(String(clip.id));
        candidatesToProbe.push(clip);
        addedInRound = true;
        if (candidatesToProbe.length >= probeLimit) break;
      }
      if (!addedInRound) break;
    }
    let measuredDurations = new Map();
    if (candidatesToProbe.length) {
      setMessage(`Mesure des durées réelles de ${candidatesToProbe.length} extraits pour les rapprocher des phrases…`);
      measuredDurations = await probeClipDurations(candidatesToProbe, 6, (completed, total) => setProgress(84 + Math.floor((completed / total) * 14)));
    }
    if (epoch !== searchEpoch.current) return false;
    const measuredResults = results.map((clip) => {
      const durationSeconds = measuredDurations.get(String(clip.id));
      return durationSeconds ? { ...clip, durationSeconds } : clip;
    });
    setClips((current) => {
      const merged = new Map(current.map((clip) => [String(clip.id), clip]));
      for (const clip of measuredResults) merged.set(String(clip.id), clip);
      return [...merged.values()].slice(-MAX_SAVED_CLIPS);
    });
    setRotatedClipIdsByScene((current) => {
      const next = { ...current };
      for (const scene of scenes) {
        const key = String(scene.id);
        next[key] = [...new Set([...(current[key] || []).map(String), ...(suggestionsByScene[key] || []).map((clip) => String(clip.id))])];
      }
      return next;
    });
    setSuggestionCycleByScene({});
    const nextCount = Math.min(3, searchCount + 1);
    setGlobalSearchCount(nextCount);
    try { window.localStorage.setItem(`${SEARCH_COUNT_PREFIX}${generationId}`, String(nextCount)); } catch {}
    if (searchCount === 0 || !scenes.some((scene) => scene.videoSource === 'sakugabooru' && scene.videoClipId)) firstGlobalSearchPending.current = true;
    if (searchCount > 0) onSearchRepeat(scenes.map((scene) => String(scene.id)));
    setMessage(measuredResults.length
      ? mixedMode
        ? `${measuredResults.length} extraits trouvés par recherche globale · les clips mesurés d’au moins 10 s sont affectés selon le texte de chaque phase · droits non vérifiés.`
        : `${measuredResults.length} extraits de ${body.anime || anime} · les clips mesurés d’au moins 10 s sont affectés selon le texte de chaque phase · droits non vérifiés.`
      : mixedMode
        ? 'Aucun extrait mesuré d’au moins 10 s et correspondant au thème des phrases n’a été trouvé dans la recherche globale.'
        : `Aucun extrait mesuré d’au moins 10 s et correspondant au thème des phrases n’a été trouvé pour ${body.anime || anime}.`);
    setProgress(100);
    if (jobId) removeBackgroundJob(jobId);
    return true;
  }

  async function finishSceneSearch(body, scene, epoch, jobId, previousSuggestionIds = []) {
    const sceneKey = String(scene.id);
    if (sceneRefreshEpoch.current[sceneKey] !== epoch) return false;
    if (!body || !Array.isArray(body.clips)) throw new Error(body?.error || 'La réponse Sakugabooru est invalide.');
    setProgress(78);
    const results = body.clips.map((clip) => ({ ...clip, randomOrder: stableSakugabooruClipOrder(clip) }));
    const candidates = await runRankingTask('rank', { clips: results, scene, options: { limit: 36, allowNearDuplicates: true, allowUnmeasuredDuration: true, requireSceneMatch: true } });
    setProgress(84);
    const probeCandidates = candidates.slice(0, 12);
    const measuredDurations = await probeClipDurations(probeCandidates, 6, (completed, total) => setProgress(84 + Math.floor((completed / total) * 14)));
    if (sceneRefreshEpoch.current[sceneKey] !== epoch) return false;
    const measuredCandidates = candidates.map((clip) => {
      const durationSeconds = measuredDurations.get(String(clip.id)) || Number(clip.durationSeconds);
      return durationSeconds ? { ...clip, durationSeconds } : null;
    }).filter((clip) => clip && clip.durationSeconds >= MIN_SAKUGABOORU_DURATION_SECONDS);
    const clipsAlreadyUsedElsewhere = scenes
      .filter((item) => String(item.id) !== sceneKey && item.videoClipId)
      .map((item) => String(item.videoClipId));
    const unavailableIds = [...new Set([...previousSuggestionIds.map(String), ...clipsAlreadyUsedElsewhere])];
    let freshSuggestions = measuredCandidates.length
      ? await runRankingTask('rank', {
        clips: measuredCandidates,
        scene,
        options: {
          excludeIds: unavailableIds,
          limit: 3,
          allowNearDuplicates: true,
          requireSceneMatch: true,
        },
      })
      : [];
    if (sceneRefreshEpoch.current[sceneKey] !== epoch) return false;
    if (freshSuggestions.length < 3) {
      const selectedIds = [...unavailableIds, ...freshSuggestions.map((clip) => String(clip.id))];
      const unmeasuredCandidates = probeCandidates.filter((clip) => {
        const id = String(clip.id);
        const duration = Number(clip.durationSeconds);
        return !measuredDurations.has(id) && (!Number.isFinite(duration) || duration <= 0) && !selectedIds.includes(id);
      });
      if (unmeasuredCandidates.length) {
        const fallbackSuggestions = await runRankingTask('rank', {
          clips: unmeasuredCandidates,
          scene,
          options: {
            excludeIds: selectedIds,
            limit: 3 - freshSuggestions.length,
            allowNearDuplicates: true,
            allowUnmeasuredDuration: true,
            requireSceneMatch: true,
          },
        });
        freshSuggestions = [...freshSuggestions, ...fallbackSuggestions.map((clip) => ({ ...clip, durationUnverified: true }))];
      }
    }
    if (sceneRefreshEpoch.current[sceneKey] !== epoch) return false;
    skipNextSuggestionAllocationRef.current = true;
    setRotatedClipIdsByScene((current) => ({
      ...current,
      [sceneKey]: [...new Set([...(current[sceneKey] || []).map(String), ...previousSuggestionIds.map(String)])],
    }));
    setSuggestionsByScene((current) => ({ ...current, [sceneKey]: freshSuggestions }));
    setSuggestionCycleByScene((current) => ({ ...current, [sceneKey]: 0 }));
    const unverifiedCount = freshSuggestions.filter((clip) => clip.durationUnverified).length;
    setMessage(freshSuggestions.length
      ? `${freshSuggestions.length} nouvelle${freshSuggestions.length === 1 ? '' : 's'} proposition${freshSuggestions.length === 1 ? '' : 's'} pour le plan ${String(scene.id).padStart(2, '0')}, classée${freshSuggestions.length === 1 ? '' : 's'} selon le texte de cette phase.${unverifiedCount ? ` Durée non mesurée pour ${unverifiedCount} clip(s) : vérifiez l’aperçu avant utilisation.` : ''}`
      : `Aucun nouveau clip mesuré d’au moins ${MIN_SAKUGABOORU_DURATION_SECONDS} s ne correspond au texte du plan ${String(scene.id).padStart(2, '0')}. Réessayez ou modifiez son texte.`);
    setProgress(100);
    if (jobId) removeBackgroundJob(jobId);
    return true;
  }

  useEffect(() => {
    searchEpoch.current += 1;
    const savedSnapshot = readSakugabooruSnapshot(sakugabooruSnapshotKey(generationId, mode, anime));
    setClips(savedSnapshot.clips);
    setMessage('');
    setError('');
    setBusy(false);
    setProgress(0);
    setRotatedClipIdsByScene(savedSnapshot.rotatedClipIdsByScene);
    setSuggestionCycleByScene(savedSnapshot.suggestionCycleByScene);
    setSuggestionsByScene(savedSnapshot.suggestionsByScene);
    setSceneRefreshing({});
    setGlobalSearchCount(Math.max(savedSnapshot.globalSearchCount, readSavedSearchCount(generationId)));
    sceneRefreshEpoch.current = {};
    firstGlobalSearchPending.current = false;
    onBusyChange(false);
    return () => {
      searchEpoch.current += 1;
      sceneRefreshEpoch.current = {};
      onBusyChange(false);
    };
  }, [anime, generationId, mode, onBusyChange]);

  useEffect(() => {
    saveSakugabooruSnapshot(snapshotKey, { clips, suggestionsByScene, rotatedClipIdsByScene, suggestionCycleByScene, globalSearchCount });
  }, [snapshotKey, clips, suggestionsByScene, rotatedClipIdsByScene, suggestionCycleByScene, globalSearchCount]);

  useEffect(() => {
    const pending = readBackgroundJobs().filter((job) => job.kind === 'rush-search' && job.metadata?.scope === generationId);
    if (!pending.length) return undefined;
    let cancelled = false;
    const epoch = ++searchEpoch.current;
    setBusy(true);
    setProgress(3);
    onBusyChange(true);
    setMessage('Reprise de la recherche Sakugabooru en arrière-plan…');
    const recover = async () => {
      let currentJobId = '';
      try {
        for (const saved of pending) {
          currentJobId = saved.id;
          let job = saved;
          if (['queued', 'dispatching'].includes(job.status)) job = await dispatchBackgroundJob(job);
          const body = await pollBackgroundJob(job, { onUpdate: (update) => setProgress((current) => Math.max(current, Number(update.progress) || 0)) });
          if (cancelled || epoch !== searchEpoch.current) return;
          if (saved.metadata?.mode === 'scene') {
            const scene = scenes.find((item) => String(item.id) === String(saved.metadata?.scene?.id));
            if (!scene) { removeBackgroundJob(saved.id); continue; }
            const sceneKey = String(scene.id);
            const sceneEpoch = (sceneRefreshEpoch.current[sceneKey] || 0) + 1;
            sceneRefreshEpoch.current[sceneKey] = sceneEpoch;
            setSceneRefreshing((current) => ({ ...current, [sceneKey]: true }));
            await finishSceneSearch(body, scene, sceneEpoch, saved.id, (suggestionsByScene[sceneKey] || []).map((clip) => String(clip.id)));
            setSceneRefreshing((current) => ({ ...current, [sceneKey]: false }));
          } else {
            const mixedMode = saved.metadata?.mode === 'mixed';
            await finishGlobalSearch(body, epoch, mixedMode, Number(saved.metadata?.searchCount) || 0, saved.id);
          }
        }
      } catch (searchError) {
        if (!cancelled) {
          if (searchError?.taskFailed && currentJobId) removeBackgroundJob(currentJobId);
          setProgress(0);
          setMessage('');
          setError(searchError.message || 'La reprise de la recherche Sakugabooru a échoué.');
        }
      } finally {
        if (!cancelled && epoch === searchEpoch.current) {
          setBusy(false);
          onBusyChange(false);
        }
      }
    };
    void recover();
    return () => { cancelled = true; };
  }, [generationId, mode, anime, onBusyChange]);

  async function search() {
    const mixedMode = mode === 'mixed';
    if (globalSearchCount >= 3) return;
    if (!mixedMode && !String(anime || '').trim()) {
      setError('Choisissez un anime avant de rechercher des extraits.');
      return;
    }
    const epoch = ++searchEpoch.current;
    setBusy(true);
    setProgress(3);
    onBusyChange(true);
    setError('');
    setMessage(mixedMode ? 'Recherche de clips calmes dans plusieurs séries d’anime…' : `Recherche de vidéos calmes de ${anime}…`);
    let job;
    try {
      const params = new URLSearchParams(mixedMode ? { mode: 'mixed', all: '1', refresh: '1' } : { anime: String(anime || '').trim(), refresh: '1' });
      const { job: createdJob, result: body } = await runBackgroundRushSearchWithQuotaFallback(
        Object.fromEntries(params.entries()),
        { scope: generationId, mode: mixedMode ? 'mixed' : 'series', searchCount: globalSearchCount },
        {
          onFallback: () => setMessage('Plafond quotidien des tâches atteint · recherche Sakugabooru directe gratuite…'),
        },
      );
      job = createdJob;
      if (epoch !== searchEpoch.current) return;
      await finishGlobalSearch(body, epoch, mixedMode, globalSearchCount, job?.id);
    } catch (searchError) {
      if (epoch !== searchEpoch.current) return;
      if (searchError?.taskFailed && job?.id) removeBackgroundJob(job.id);
      setProgress(0);
      setMessage('');
      setError(searchError.message || 'La recherche Sakugabooru a échoué.');
    } finally {
      if (epoch === searchEpoch.current) {
        setBusy(false);
        onBusyChange(false);
      }
    }
  }

  async function refreshSceneSuggestions(scene) {
    const sceneKey = String(scene.id);
    const epoch = (sceneRefreshEpoch.current[sceneKey] || 0) + 1;
    sceneRefreshEpoch.current[sceneKey] = epoch;
    const previousSuggestionIds = [...new Set([
      ...(suggestionsByScene[sceneKey] || []).map((clip) => String(clip.id)),
      ...(scene.videoClipId ? [String(scene.videoClipId)] : []),
    ])];
    showMoreSuggestions(sceneKey, (suggestionsByScene[sceneKey] || []).filter((clip) => !scene.videoClipId || String(clip.id) !== String(scene.videoClipId)));
    setSceneRefreshing((current) => ({ ...current, [sceneKey]: true }));
    setProgress(3);
    onBusyChange(true);
    setError('');
    setMessage(`Recherche de clips adaptés au texte du plan ${String(scene.id).padStart(2, '0')}…`);
    let job;
    try {
      const params = new URLSearchParams({
        mode: 'scene',
        refresh: sceneKey,
        scene: JSON.stringify({
          id: String(scene.id).slice(0, 40),
          seconds: Number(scene.seconds) || 0,
          narration: String(scene.narration || '').slice(0, 600),
          title: String(scene.title || '').slice(0, 200),
          description: String(scene.description || '').slice(0, 350),
          tag: String(scene.tag || '').slice(0, 80),
        }),
      });
      const { job: createdJob, result: body } = await runBackgroundRushSearchWithQuotaFallback(
        Object.fromEntries(params.entries()),
        {
          scope: generationId,
          mode: 'scene',
          scene: { id: scene.id, narration: scene.narration, title: scene.title, description: scene.description, tag: scene.tag },
        },
        {
          onFallback: () => setMessage('Plafond quotidien des tâches atteint · recherche Sakugabooru directe gratuite…'),
        },
      );
      job = createdJob;
      if (sceneRefreshEpoch.current[sceneKey] !== epoch) return;
      await finishSceneSearch(body, scene, epoch, job?.id, previousSuggestionIds);
    } catch (searchError) {
      if (sceneRefreshEpoch.current[sceneKey] === epoch) {
        if (searchError?.taskFailed && job?.id) removeBackgroundJob(job.id);
        setProgress(0);
        setError(searchError.message || 'La recherche individuelle a échoué.');
      }
    } finally {
      if (sceneRefreshEpoch.current[sceneKey] === epoch) {
        setSceneRefreshing((current) => ({ ...current, [sceneKey]: false }));
        onBusyChange(false);
      }
    }
  }

  refreshSceneSuggestionsRef.current = refreshSceneSuggestions;

  useEffect(() => {
    const animeKey = `${mode}:${String(anime || '').trim().toLowerCase()}`;
    if (!autoSearch || (mode !== 'mixed' && !String(anime || '').trim()) || autoSearchedAnime.current === animeKey) return;
    autoSearchedAnime.current = animeKey;
    void search();
  }, [anime, mode, autoSearch]);

  const selectedClipIds = scenes.map((scene) => scene.videoClipId).filter(Boolean).map(String);
  const duplicateSceneIds = getDuplicateSceneIds(scenes).filter((sceneId) => !scenes.find((scene) => scene.id === sceneId)?.videoLocked);
  const selectedClipIdsKey = selectedClipIds.join('|');
  useEffect(() => {
    const epoch = ++suggestionsEpochRef.current;
    if (skipNextSuggestionAllocationRef.current) {
      skipNextSuggestionAllocationRef.current = false;
      return undefined;
    }
    if (!clips.length) {
      if (firstGlobalSearchPending.current) firstGlobalSearchPending.current = false;
      return undefined;
    }
    void runRankingTask('allocate', {
      scenes,
      clips,
      options: { excludeIds: selectedClipIds, excludedByScene: rotatedClipIdsByScene, limit: 3, requireSceneMatch: true },
    }).then((result) => {
      if (epoch !== suggestionsEpochRef.current) return;
      setSuggestionsByScene(result);
      if (firstGlobalSearchPending.current) {
        const assignments = firstSakugabooruSuggestionAssignments(scenes, result);
        firstGlobalSearchPending.current = false;
        if (assignments.length) onAutoSelectClipsRef.current(assignments);
      }
    }).catch((rankingError) => {
      if (epoch !== suggestionsEpochRef.current) return;
      firstGlobalSearchPending.current = false;
      setSuggestionsByScene({});
      setError(rankingError.message || 'Le classement des extraits a échoué.');
    });
    return () => {
      if (epoch === suggestionsEpochRef.current) suggestionsEpochRef.current += 1;
    };
  }, [scenes, clips, selectedClipIdsKey, rotatedClipIdsByScene]);
  useEffect(() => { onSuggestionsChange(suggestionsByScene); }, [onSuggestionsChange, suggestionsByScene]);
  useLayoutEffect(() => {
    if (!controllerRef) return undefined;
    const controller = { refreshSceneSuggestions: (scene) => refreshSceneSuggestionsRef.current?.(scene) };
    controllerRef.current = controller;
    return () => { if (controllerRef.current === controller) controllerRef.current = null; };
  }, [controllerRef]);

  function showMoreSuggestions(sceneId, currentCandidates) {
    setRotatedClipIdsByScene((current) => ({
      ...current,
      [String(sceneId)]: [...new Set([...(current[String(sceneId)] || []).map(String), ...currentCandidates.map((clip) => String(clip.id))])],
    }));
  }

  return <section className="sakuga-search" aria-label="Recherche d’extraits Sakugabooru">
    <div className="sakuga-search-toolbar">
      <div><strong>{mode === 'mixed' ? 'Rushes Sakugabooru · recherche multi-anime' : 'Rushes Sakugabooru'}</strong><small>{message || 'Choisissez une vignette sous le visualiseur de chaque plan. Les droits de réutilisation ne sont pas vérifiés.'}</small></div>
      <div className="sakuga-search-actions">
        <button type="button" className="sakuga-search-action" onClick={() => void search()} disabled={busy || disabled || globalSearchCount >= 3} aria-busy={busy} style={{ '--search-progress': `${progress}%` }}>{busy ? `Recherche en cours… ${progress}%` : globalSearchCount >= 3 ? 'Limite de recherche atteinte (3/3)' : globalSearchCount ? `Commencer la recherche (${globalSearchCount + 1}/3)` : 'Commencer la recherche'}</button>
      </div>
    </div>
    {duplicateSceneIds.length > 0 && <div className="sakuga-duplicate-warning" role="status"><p>Le même extrait Sakugabooru est affecté à plusieurs plans.</p><button type="button" className="sakuga-use-clip" onClick={onClearDuplicateClips} disabled={disabled}>Retirer les doublons ({duplicateSceneIds.length})</button></div>}
    {error && <p className="sakuga-search-error" role="alert">{error}</p>}
  </section>;
}
