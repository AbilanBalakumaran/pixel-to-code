import React, { useEffect, useRef, useState } from 'react';
import SakugabooruClipPicker from './sakugabooru-clip-picker.jsx';
import { duplicateSakugabooruSceneIds } from './scene-videos.js';

export default function SakugabooruClipSearch({ anime, scenes, onUseClip, onClearDuplicateClips = () => {}, disabled = false, onBusyChange = () => {} }) {
  const [clips, setClips] = useState([]);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const searchEpoch = useRef(0);

  useEffect(() => {
    searchEpoch.current += 1;
    setClips([]);
    setMessage('');
    setError('');
    setBusy(false);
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
    setMessage(`Recherche des cuts Sakugabooru pour ${anime}…`);
    try {
      const response = await fetch(`/api/anime-clips?anime=${encodeURIComponent(anime)}`);
      const body = await response.json().catch(() => ({}));
      if (epoch !== searchEpoch.current) return;
      if (!response.ok) throw new Error(body.error || `Recherche impossible (${response.status}).`);
      const results = Array.isArray(body.clips) ? body.clips : [];
      setClips(results);
      setMessage(results.length
        ? `${results.length} clips calmes de ${body.anime || anime} · combats écartés · aperçu et vérification manuelle requis.`
        : `Aucun extrait calme exploitable trouvé pour ${body.anime || anime}.`);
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

  const selectedClipIds = scenes.map((scene) => scene.videoClipId).filter(Boolean);
  const duplicateSceneIds = duplicateSakugabooruSceneIds(scenes);
  return <section className="sakuga-search" aria-label="Recherche d’extraits Sakugabooru">
    <div className="sakuga-search-toolbar">
      <div><strong>Recherche par série · Sakugabooru</strong><small>{message || 'Cherche des extraits du même anime. Le mode calme est privilégié et les tags de combat ou d’action intense sont écartés.'}</small></div>
      <button type="button" onClick={() => void search()} disabled={busy || disabled}>{busy ? 'Recherche…' : 'Rechercher des extraits de cet anime'}</button>
    </div>
    <p className="sakuga-rights-notice"><b>Important :</b> Sakugabooru ne vérifie pas les droits de réutilisation. Prévisualisez chaque cut et confirmez séparément que vous pouvez l’utiliser. Les tags n’identifient pas sûrement les personnages ; les scènes sans candidat adéquat restent sans clip. « Autres suggestions » ne remplace pas un clip déjà affecté : confirmez un autre candidat ou retirez le clip dans son plan.</p>
    {duplicateSceneIds.length > 0 && <div className="sakuga-duplicate-warning" role="status">
      <p>Le même extrait Sakugabooru est encore affecté à plusieurs plans, probablement depuis une ancienne sélection. Le nettoyage conserve la première affectation et ne touche pas aux autres clips.</p>
      <button type="button" className="sakuga-use-clip" onClick={onClearDuplicateClips} disabled={disabled}>Retirer {duplicateSceneIds.length} doublon{duplicateSceneIds.length > 1 ? 's' : ''} (plans {duplicateSceneIds.join(', ')})</button>
    </div>}
    {error && <p className="sakuga-search-error" role="alert">{error}</p>}
    {clips.length > 0 && <div className="sakuga-scene-results">
      {scenes.map((scene) => <details key={scene.id} className="sakuga-scene-result">
        <summary><span>Plan {String(scene.id).padStart(2, '0')} · {scene.title || 'Phrase narrée'}</span><small>{scene.narration || scene.description || ''}</small></summary>
        <SakugabooruClipPicker scene={scene} clips={clips} selectedClipIds={selectedClipIds} onUseClip={onUseClip} disabled={disabled || busy} />
      </details>)}
    </div>}
  </section>;
}
