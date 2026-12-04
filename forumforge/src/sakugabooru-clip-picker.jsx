import React, { useMemo, useState } from 'react';
import { rankSakugabooruClips, sakugabooruMediaProxyUrl } from './sakugabooru-clips.js';

const formatBytes = (value) => {
  const bytes = Number(value) || 0;
  return bytes >= 1_000_000 ? `${(bytes / 1_000_000).toFixed(1)} Mo` : `${Math.max(1, Math.round(bytes / 1_000))} Ko`;
};

export default function SakugabooruClipPicker({ scene, clips, selectedClipIds = [], onUseClip, disabled = false }) {
  const [confirmed, setConfirmed] = useState(new Set());
  const candidates = useMemo(() => rankSakugabooruClips(clips, scene, { excludeIds: selectedClipIds.filter((id) => String(id) !== String(scene.videoClipId)), limit: 3 }), [clips, scene, selectedClipIds]);

  if (!clips.length || !candidates.length) return null;
  return <div className="sakuga-candidates" aria-label={`Candidats Sakugabooru pour le plan ${scene.id}`}>
    <div className="sakuga-candidates-heading">
      <strong>Extraits de {scene.title || `la scène ${scene.id}`}</strong>
      <small>Classement indicatif par action/tags et score du site ; le personnage n’est pas identifié automatiquement.</small>
    </div>
    {candidates.map((clip) => {
      const key = `${scene.id}:${clip.id}`;
      const isConfirmed = confirmed.has(key);
      const selected = String(scene.videoClipId || '') === String(clip.id);
      const alreadyUsed = selectedClipIds.some((id) => String(id) === String(clip.id)) && !selected;
      let previewUrl = '';
      try { previewUrl = sakugabooruMediaProxyUrl(clip.videoUrl); } catch { /* API data is validated again before assignment. */ }
      return <article className={`sakuga-candidate ${selected ? 'selected' : ''}`} key={clip.id}>
        {previewUrl && <video controls muted playsInline preload="none" src={previewUrl} aria-label={`Aperçu muet Sakugabooru ${clip.id}`} />}
        <div className="sakuga-candidate-info">
          <b>{clip.name || `Cut Sakugabooru #${clip.id}`}</b>
          <small>{clip.source || 'Épisode non indiqué'} · {clip.width}×{clip.height} · {formatBytes(clip.fileSize)} · score {clip.score}</small>
          <small>Tags correspondants : {clip.matchedTags?.length ? clip.matchedTags.join(', ') : 'aucun tag d’action détecté'}</small>
          <a href={clip.pageUrl} target="_blank" rel="noreferrer">Voir la source Sakugabooru · droits non vérifiés</a>
          <label className="sakuga-rights-confirm">
            <input type="checkbox" checked={isConfirmed} onChange={(event) => setConfirmed((current) => {
              const next = new Set(current);
              if (event.target.checked) next.add(key); else next.delete(key);
              return next;
            })} disabled={disabled || alreadyUsed || selected} />
            J’ai vérifié moi-même que je peux réutiliser cet extrait.
          </label>
          <button type="button" className="sakuga-use-clip" disabled={disabled || alreadyUsed || (!isConfirmed && !selected)} onClick={() => onUseClip(scene.id, clip)}>
            {selected ? 'Clip utilisé pour ce plan' : alreadyUsed ? 'Déjà utilisé dans un autre plan' : 'Utiliser ce clip'}
          </button>
        </div>
      </article>;
    })}
  </div>;
}
