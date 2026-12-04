import React, { useEffect, useMemo, useRef, useState } from 'react';
import SakugabooruClipPicker from './sakugabooru-clip-picker.jsx';
import { allocateUniqueSakugabooruSuggestions, rankSakugabooruClips } from './sakugabooru-clips.js';
import { duplicateSakugabooruSceneIds as getDuplicateSceneIds } from './scene-videos.js';

export default function SakugabooruClipSearch({ anime, scenes, onUseClip, onClearDuplicateClips = () => {}, autoSearch = false, disabled = false, onBusyChange = () => {} }) {
  const [clips, setClips] = useState([]);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [rotatedClipIdsByScene, setRotatedClipIdsByScene] = useState({});
  const searchEpoch = useRef(0);
  const autoSearchedAnime = useRef('');

  useEffect(() => {
    searchEpoch.current += 1;
    setClips([]);
    setMessage('');
    setError('');
    setBusy(false);
    setRotatedClipIdsByScene({});
    onBusyChange(false);
    return () => {
      searchEpoch.current += 1;
      onBusyChange(false);
    };
  }, [anime, onBusyChange]);

  async function search() {
    if (!String(anime || '').trim()) {
      setError('Choisissez un anime avant de rechercher des extraits.');
      return;
    }
    const epoch = ++searchEpoch.current;
    setBusy(true);
    onBusyChange(true);
    setError('');
    setMessage(`Recherche de vidéos calmes de ${anime}…`);
    try {
      const response = await fetch(`/api/anime-clips?anime=${encodeURIComponent(anime)}`);
      const body = await response.json().catch(() => ({}));
      if (epoch !== searchEpoch.current) return;
      if (!response.ok) throw new Error(body.error || `Recherche impossible (${response.status}).`);
      const results = Array.isArray(body.clips) ? body.clips : [];
      setClips(results);
      setRotatedClipIdsByScene({});
      setMessage(results.length
        ? `${results.length} extraits vidéo calmes de ${body.anime || anime} · candidats différents entre les plans · aperçu et confirmation manuelle requis.`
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
    const animeKey = String(anime || '').trim().toLowerCase();
    if (!autoSearch || !animeKey || autoSearchedAnime.current === animeKey) return;
    autoSearchedAnime.current = animeKey;
    void search();
  }, [anime, autoSearch]);

  const selectedClipIds = scenes.map((scene) => scene.videoClipId).filter(Boolean).map(String);
  const duplicateSceneIds = getDuplicateSceneIds(scenes);
  const suggestionsByScene = useMemo(() => allocateUniqueSakugabooruSuggestions(scenes, clips, {
    excludeIds: selectedClipIds,
    excludedByScene: rotatedClipIdsByScene,
    limit: 3,
  }), [scenes, clips, selectedClipIds.join('|'), rotatedClipIdsByScene]);
  const allocatedSuggestionIds = [...new Set(Object.values(suggestionsByScene).flatMap((suggestions) => suggestions.map((clip) => String(clip.id))))];

  function showMoreSuggestions(sceneId, currentCandidates) {
    setRotatedClipIdsByScene((current) => ({
      ...current,
      [String(sceneId)]: [...new Set([...(current[String(sceneId)] || []).map(String), ...currentCandidates.map((clip) => String(clip.id))])],
    }));
  }

  return <section className="sakuga-search" aria-label="Recherche d’extraits Sakugabooru">
    <div className="sakuga-search-toolbar">
      <div><strong>Mode vidéo · Sakugabooru</strong><small>{message || 'La recherche de vidéos démarre à l’entrée de l’étape 3. Les images de secours restent désactivées tant que vous ne les demandez pas.'}</small></div>
      <button type="button" onClick={() => void search()} disabled={busy || disabled}>{busy ? 'Recherche vidéo…' : clips.length ? 'Relancer la recherche vidéo' : 'Rechercher des extraits vidéo'}</button>
    </div>
    <p className="sakuga-rights-notice"><b>Important :</b> Sakugabooru ne vérifie pas les droits de réutilisation. Prévisualisez chaque cut et confirmez séparément que vous pouvez l’utiliser. Les tags n’identifient pas sûrement les personnages ; les scènes sans candidat adéquat restent sans clip. Les suggestions visibles sont réservées à un seul plan et « Autres suggestions » ne remplace pas un clip déjà affecté.</p>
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
