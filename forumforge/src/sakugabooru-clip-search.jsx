import React, { useEffect, useMemo, useRef, useState } from 'react';
import { allocateUniqueSakugabooruSuggestions, firstSakugabooruSuggestionAssignments, rankSakugabooruClips, sakugabooruMediaProxyUrl } from './sakugabooru-clips.js';
import { duplicateSakugabooruSceneIds as getDuplicateSceneIds } from './scene-videos.js';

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

async function probeClipDurations(clips, concurrency = 6) {
  const durations = new Map();
  let cursor = 0;
  const worker = async () => {
    while (cursor < clips.length) {
      const clip = clips[cursor++];
      const duration = await probeClipDuration(clip);
      if (duration) durations.set(String(clip.id), duration);
    }
  };
  await Promise.all(Array.from({ length: Math.min(concurrency, clips.length) }, worker));
  return durations;
}

export default function SakugabooruClipSearch({ anime, mode = 'series', scenes, onUseClip, onAutoSelectClips = () => {}, onClearDuplicateClips = () => {}, onSuggestionsChange = () => {}, controllerRef, autoSearch = false, disabled = false, onBusyChange = () => {} }) {
  const [clips, setClips] = useState([]);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [rotatedClipIdsByScene, setRotatedClipIdsByScene] = useState({});
  const [successfulSearchEpoch, setSuccessfulSearchEpoch] = useState(0);
  const [suggestionCycleByScene, setSuggestionCycleByScene] = useState({});
  const [sceneRefreshing, setSceneRefreshing] = useState({});
  const searchEpoch = useRef(0);
  const sceneRefreshEpoch = useRef({});
  const autoSearchedAnime = useRef('');
  const autoAssignedSearchEpoch = useRef(0);

  useEffect(() => {
    searchEpoch.current += 1;
    setClips([]);
    setMessage('');
    setError('');
    setBusy(false);
    setRotatedClipIdsByScene({});
    setSuggestionCycleByScene({});
    setSceneRefreshing({});
    setSuccessfulSearchEpoch(0);
    sceneRefreshEpoch.current = {};
    autoAssignedSearchEpoch.current = 0;
    onBusyChange(false);
    return () => {
      searchEpoch.current += 1;
      onBusyChange(false);
    };
  }, [anime, mode, onBusyChange]);

  async function search() {
    const mixedMode = mode === 'mixed';
    if (!mixedMode && !String(anime || '').trim()) {
      setError('Choisissez un anime avant de rechercher des extraits.');
      return;
    }
    const epoch = ++searchEpoch.current;
    setBusy(true);
    onBusyChange(true);
    setError('');
    setMessage(mixedMode ? 'Recherche de clips calmes dans plusieurs séries d’anime…' : `Recherche de vidéos calmes de ${anime}…`);
    try {
      const params = new URLSearchParams(mixedMode ? { mode: 'mixed', all: '1', refresh: '1' } : { anime: String(anime || '').trim() });
      const response = await fetch(`/api/anime-clips?${params}`);
      const body = await response.json().catch(() => ({}));
      if (epoch !== searchEpoch.current) return;
      if (!response.ok) throw new Error(body.error || `Recherche impossible (${response.status}).`);
      const results = (Array.isArray(body.clips) ? body.clips : []).map((clip) => ({ ...clip, randomOrder: Math.random() }));
      const durationCandidates = allocateUniqueSakugabooruSuggestions(scenes, results, { limit: 6, allowUnmeasuredDuration: true });
      const probeLimit = Math.min(36, Math.max(6, scenes.length * 3));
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
        measuredDurations = await probeClipDurations(candidatesToProbe);
      }
      if (epoch !== searchEpoch.current) return;
      const measuredResults = results.map((clip) => {
        const durationSeconds = measuredDurations.get(String(clip.id));
        return durationSeconds ? { ...clip, durationSeconds } : clip;
      });
      setClips(measuredResults);
      setRotatedClipIdsByScene({});
      setSuggestionCycleByScene({});
      setSuccessfulSearchEpoch(epoch);
      setMessage(measuredResults.length
        ? mixedMode
          ? `${measuredResults.length} extraits trouvés par recherche globale · seuls les clips mesurés d’au moins 10 s sont proposés, avec priorité au thème de chaque phrase · droits non vérifiés.`
          : `${measuredResults.length} extraits de ${body.anime || anime} · seuls les clips mesurés d’au moins 10 s sont proposés, avec priorité au thème de chaque phrase · droits non vérifiés.`
        : mixedMode
          ? 'Aucun extrait mesuré d’au moins 10 s et correspondant au thème des phrases n’a été trouvé dans la recherche globale.'
          : `Aucun extrait mesuré d’au moins 10 s et correspondant au thème des phrases n’a été trouvé pour ${body.anime || anime}.`);
    } catch (searchError) {
      if (epoch !== searchEpoch.current) return;
      setClips([]);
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
    setSceneRefreshing((current) => ({ ...current, [sceneKey]: true }));
    onBusyChange(true);
    setError('');
    setMessage(`Recherche de 3 nouvelles propositions pour le plan ${String(scene.id).padStart(2, '0')}…`);
    try {
      const params = new URLSearchParams({ mode: 'mixed', all: '1', refresh: sceneKey });
      const response = await fetch(`/api/anime-clips?${params}`);
      const body = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(body.error || `Recherche impossible (${response.status}).`);
      if (sceneRefreshEpoch.current[sceneKey] !== epoch) return;
      const results = (Array.isArray(body.clips) ? body.clips : []).map((clip) => ({ ...clip, randomOrder: Math.random() }));
      const candidates = rankSakugabooruClips(results, scene, { limit: 36, allowNearDuplicates: true, allowUnmeasuredDuration: true });
      const measuredDurations = await probeClipDurations(candidates);
      if (sceneRefreshEpoch.current[sceneKey] !== epoch) return;
      const measuredResults = results.map((clip) => {
        const durationSeconds = measuredDurations.get(String(clip.id));
        return durationSeconds ? { ...clip, durationSeconds } : clip;
      });
      setClips((current) => {
        const merged = new Map(current.map((clip) => [String(clip.id), clip]));
        for (const clip of measuredResults) merged.set(String(clip.id), clip);
        return [...merged.values()];
      });
      setRotatedClipIdsByScene((current) => ({
        ...current,
        [sceneKey]: [...new Set([...(current[sceneKey] || []).map(String), ...(suggestionsByScene[sceneKey] || []).map((clip) => String(clip.id))])],
      }));
      setSuggestionCycleByScene((current) => ({ ...current, [sceneKey]: 0 }));
      setMessage(candidates.length ? `Plan ${String(scene.id).padStart(2, '0')} actualisé · 3 propositions recalculées avec le catalogue Sakugabooru.` : `Aucun clip pertinent trouvé pour le plan ${String(scene.id).padStart(2, '0')}.`);
    } catch (searchError) {
      if (sceneRefreshEpoch.current[sceneKey] === epoch) setError(searchError.message || 'La recherche individuelle a échoué.');
    } finally {
      if (sceneRefreshEpoch.current[sceneKey] === epoch) {
        setSceneRefreshing((current) => ({ ...current, [sceneKey]: false }));
        onBusyChange(false);
      }
    }
  }

  useEffect(() => {
    const animeKey = `${mode}:${String(anime || '').trim().toLowerCase()}`;
    if (!autoSearch || (mode !== 'mixed' && !String(anime || '').trim()) || autoSearchedAnime.current === animeKey) return;
    autoSearchedAnime.current = animeKey;
    void search();
  }, [anime, mode, autoSearch]);

  const selectedClipIds = scenes.map((scene) => scene.videoClipId).filter(Boolean).map(String);
  const duplicateSceneIds = getDuplicateSceneIds(scenes).filter((sceneId) => !scenes.find((scene) => scene.id === sceneId)?.videoLocked);
  const emptyScenes = scenes.filter((scene) => !scene.videoLocked && !scene.videoUrl && !scene.videoSource && !scene.videoClipId && !scene.videoFilename);
  const automaticScenes = scenes.filter((scene) => !scene.videoLocked && scene.videoSource === 'sakugabooru' && scene.videoRightsConfirmed === false && Boolean(scene.videoClipId));
  const suggestionsByScene = useMemo(() => allocateUniqueSakugabooruSuggestions(scenes, clips, {
    excludeIds: selectedClipIds,
    excludedByScene: rotatedClipIdsByScene,
    limit: 3,
  }), [scenes, clips, selectedClipIds.join('|'), rotatedClipIdsByScene]);
  useEffect(() => { onSuggestionsChange(suggestionsByScene); }, [onSuggestionsChange, suggestionsByScene]);
  useEffect(() => {
    if (!controllerRef) return undefined;
    controllerRef.current = { refreshSceneSuggestions };
    return () => { if (controllerRef.current?.refreshSceneSuggestions === refreshSceneSuggestions) controllerRef.current = null; };
  }, [controllerRef, refreshSceneSuggestions]);
  const allocatedSuggestionIds = [...new Set(Object.values(suggestionsByScene).flatMap((suggestions) => suggestions.map((clip) => String(clip.id))))];
  const firstSuggestionAssignments = firstSakugabooruSuggestionAssignments(scenes, suggestionsByScene, { includeAutomatic: true, rotationByScene: suggestionCycleByScene });
  const cyclingSuggestionCount = firstSuggestionAssignments.filter(({ sceneId }) => automaticScenes.some((scene) => String(scene.id) === String(sceneId))).length;

  function selectNextSuggestions() {
    if (!firstSuggestionAssignments.length) {
      if (emptyScenes.length || automaticScenes.length) void search();
      return;
    }
    setSuggestionCycleByScene((current) => {
      const next = { ...current };
      for (const { sceneId } of firstSuggestionAssignments) {
        const key = String(sceneId);
        next[key] = (Number(current[key]) || 0) + 1;
      }
      return next;
    });
    onAutoSelectClips(firstSuggestionAssignments);
  }

  useEffect(() => {
    if (!autoSearch || !successfulSearchEpoch || autoAssignedSearchEpoch.current === successfulSearchEpoch) return;
    autoAssignedSearchEpoch.current = successfulSearchEpoch;
    const assignments = scenes
      .filter((scene) => !scene.videoLocked && !scene.videoUrl && !scene.videoSource && !scene.videoClipId && !scene.videoFilename)
      .map((scene) => ({ sceneId: scene.id, clip: suggestionsByScene[String(scene.id)]?.[0] }))
      .filter((assignment) => assignment.clip);
    if (assignments.length) onAutoSelectClips(assignments);
  }, [autoSearch, successfulSearchEpoch, scenes, suggestionsByScene, onAutoSelectClips]);

  function showMoreSuggestions(sceneId, currentCandidates) {
    setRotatedClipIdsByScene((current) => ({
      ...current,
      [String(sceneId)]: [...new Set([...(current[String(sceneId)] || []).map(String), ...currentCandidates.map((clip) => String(clip.id))])],
    }));
  }

  return <section className="sakuga-search" aria-label="Recherche d’extraits Sakugabooru">
    <div className="sakuga-search-toolbar">
      <div><strong>{mode === 'mixed' ? 'Rushes Sakugabooru · recherche multi-anime' : 'Rushes Sakugabooru'}</strong><small>{message || 'Choisissez une vignette sous le visualiseur de chaque plan. Les droits de réutilisation ne sont pas vérifiés.'}</small></div>
      <button type="button" className="sakuga-search-refresh" onClick={() => void search()} disabled={busy || disabled} aria-label="Rechercher de nouveaux rushes" title="Rechercher de nouveaux rushes"><span className={busy ? 'is-spinning' : ''}>↻</span></button>
    </div>
    {duplicateSceneIds.length > 0 && <div className="sakuga-duplicate-warning" role="status"><p>Le même extrait Sakugabooru est affecté à plusieurs plans.</p><button type="button" className="sakuga-use-clip" onClick={onClearDuplicateClips} disabled={disabled}>Retirer les doublons ({duplicateSceneIds.length})</button></div>}
    {error && <p className="sakuga-search-error" role="alert">{error}</p>}
  </section>;
}
