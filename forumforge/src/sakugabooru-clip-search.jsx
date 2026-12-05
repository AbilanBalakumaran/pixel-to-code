import React, { useEffect, useMemo, useRef, useState } from 'react';
import SakugabooruClipPicker from './sakugabooru-clip-picker.jsx';
import { allocateUniqueSakugabooruSuggestions, firstSakugabooruSuggestionAssignments, rankSakugabooruClips } from './sakugabooru-clips.js';
import { duplicateSakugabooruSceneIds as getDuplicateSceneIds } from './scene-videos.js';

export default function SakugabooruClipSearch({ anime, mode = 'series', scenes, onUseClip, onAutoSelectClips = () => {}, onClearDuplicateClips = () => {}, autoSearch = false, disabled = false, onBusyChange = () => {} }) {
  const [clips, setClips] = useState([]);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [rotatedClipIdsByScene, setRotatedClipIdsByScene] = useState({});
  const [successfulSearchEpoch, setSuccessfulSearchEpoch] = useState(0);
  const [suggestionCycleByScene, setSuggestionCycleByScene] = useState({});
  const searchEpoch = useRef(0);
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
    setSuccessfulSearchEpoch(0);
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
      const params = new URLSearchParams(mixedMode ? { mode: 'mixed' } : { anime: String(anime || '').trim() });
      const response = await fetch(`/api/anime-clips?${params}`);
      const body = await response.json().catch(() => ({}));
      if (epoch !== searchEpoch.current) return;
      if (!response.ok) throw new Error(body.error || `Recherche impossible (${response.status}).`);
      const results = (Array.isArray(body.clips) ? body.clips : []).map((clip) => ({ ...clip, randomOrder: Math.random() }));
      setClips(results);
      setRotatedClipIdsByScene({});
      setSuggestionCycleByScene({});
      setSuccessfulSearchEpoch(epoch);
      setMessage(results.length
        ? mixedMode
          ? `${results.length} extraits calmes trouvés par recherche globale sans série imposée · sources et tags consultables pour choisir des univers variés · droits non vérifiés.`
          : `${results.length} extraits vidéo calmes de ${body.anime || anime} · présélection automatique pour les plans vides · droits non vérifiés.`
        : mixedMode
          ? 'Aucun extrait vidéo calme exploitable trouvé dans la recherche globale.'
          : `Aucun extrait vidéo calme exploitable trouvé pour ${body.anime || anime}.`);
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
      <div><strong>{mode === 'mixed' ? 'Mode vidéo · recherche multi-anime' : 'Mode vidéo · Sakugabooru'}</strong><small>{message || (mode === 'mixed' ? 'Recherche globale de clips calmes sans tag de série imposé. Consultez les tags et les sources pour composer une sélection variée.' : 'La recherche de vidéos démarre à l’entrée de l’étape 3. Les images de secours restent désactivées tant que vous ne les demandez pas.')}</small></div>
      <button type="button" onClick={() => void search()} disabled={busy || disabled}>{busy ? 'Recherche vidéo…' : clips.length ? 'Relancer la recherche vidéo' : 'Rechercher des extraits vidéo'}</button>
    </div>
    {clips.length > 0 && (emptyScenes.length > 0 || automaticScenes.length > 0) && <button type="button" className="secondary-action" onClick={selectNextSuggestions} disabled={disabled || busy}>
      {firstSuggestionAssignments.length
        ? `${cyclingSuggestionCount ? 'Sélectionner la proposition suivante' : 'Sélectionner la 1re proposition'} pour ${firstSuggestionAssignments.length} plan${firstSuggestionAssignments.length > 1 ? 's' : ''}`
        : automaticScenes.length ? 'Chercher d’autres propositions' : 'Chercher une première proposition'}
    </button>}
    <p className="sakuga-rights-notice"><b>Important :</b> un clip distinct est affecté automatiquement aux plans sans vidéo lorsqu’un candidat calme est disponible. Prévisualisez les clips dans le storyboard. Sakugabooru et ForumForge ne vérifient pas les droits de réutilisation ; le clic sur « Utiliser ce clip » exprime votre choix, tandis que les présélections automatiques restent non confirmées. Les tags n’identifient pas sûrement les personnages, et une scène sans candidat distinct reste sans clip.</p>
    {duplicateSceneIds.length > 0 && <div className="sakuga-duplicate-warning" role="status">
      <p>Le même extrait Sakugabooru est encore affecté à plusieurs plans, probablement depuis une ancienne sélection. Le nettoyage conserve la première affectation et ne touche pas aux autres clips.</p>
      <button type="button" className="sakuga-use-clip" onClick={onClearDuplicateClips} disabled={disabled}>Retirer {duplicateSceneIds.length} doublon{duplicateSceneIds.length > 1 ? 's' : ''} (plans {duplicateSceneIds.join(', ')})</button>
    </div>}
    {error && <p className="sakuga-search-error" role="alert">{error}</p>}
    {clips.length > 0 && <div className="sakuga-scene-results">
      {scenes.map((scene) => {
        const suggestions = suggestionsByScene[String(scene.id)] || [];
        const moreAvailable = rankSakugabooruClips(clips, scene, {
          excludeIds: [...selectedClipIds, ...allocatedSuggestionIds, ...(rotatedClipIdsByScene[String(scene.id)] || [])],
          limit: 1,
          allowNearDuplicates: true,
        }).length > 0;
        return <details key={scene.id} className="sakuga-scene-result">
          <summary><span>Plan {String(scene.id).padStart(2, '0')} · {scene.title || 'Phrase narrée'}</span><small>{scene.narration || scene.description || ''}</small></summary>
          <SakugabooruClipPicker
            scene={scene}
            candidates={suggestions}
            selectedClipIds={selectedClipIds}
            onUseClip={onUseClip}
            onMoreSuggestions={() => showMoreSuggestions(scene.id, suggestions)}
            moreAvailable={moreAvailable}
            disabled={disabled || busy}
          />
        </details>;
      })}
    </div>}
  </section>;
}
