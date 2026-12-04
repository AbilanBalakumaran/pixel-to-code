import React, { useEffect, useMemo, useState } from 'react';
import { rankSakugabooruClips, sakugabooruMediaProxyUrl } from './sakugabooru-clips.js';

const formatBytes = (value) => {
  const bytes = Number(value) || 0;
  return bytes >= 1_000_000 ? `${(bytes / 1_000_000).toFixed(1)} Mo` : `${Math.max(1, Math.round(bytes / 1_000))} Ko`;
};

export default function SakugabooruClipPicker({ scene, clips, selectedClipIds = [], onUseClip, disabled = false }) {
  const [confirmed, setConfirmed] = useState(new Set());
  const [rotatedIds, setRotatedIds] = useState([]);
  useEffect(() => setRotatedIds([]), [scene.id, clips]);

  const otherSceneIds = selectedClipIds.filter((id) => String(id) !== String(scene.videoClipId));
  const excludedIds = [...new Set([
    ...otherSceneIds.map(String),
    ...rotatedIds.filter((id) => String(id) !== String(scene.videoClipId)).map(String),
  ])];
  const candidates = useMemo(() => rankSakugabooruClips(clips, scene, { excludeIds: excludedIds, limit: 3 }), [clips, scene, excludedIds.join('|')]);
  const moreAvailable = rankSakugabooruClips(clips, scene, {
    excludeIds: [...excludedIds, ...candidates.map((clip) => String(clip.id))],
    limit: 1,
  }).length > 0;

  if (!clips.length) return null;
  return <div className="sakuga-candidates" aria-label={`Candidats Sakugabooru calmes pour le plan ${scene.id}`}>
    <div className="sakuga-candidates-heading">
      <strong>Suggestions calmes pour {scene.title || `le plan ${scene.id}`}</strong>
      <small>Les tags de combat et d’action intense sont écartés. Les propositions affichées couvrent des ambiances différentes ; les tags ne garantissent pas le contenu visuel.</small>
    </div>
    {candidates.length === 0 && <p className="sakuga-no-calm-candidates">Aucun extrait calme suffisamment distinctif n’a été trouvé pour ce plan. Il reste volontairement sans clip plutôt que de proposer un combat.</p>}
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
          <small>Ambiance : {clip.category}</small>
          <small>Tags de scène correspondants : {clip.matchedTags?.length ? clip.matchedTags.join(', ') : 'aucun'}</small>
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
    {moreAvailable && <button type="button" className="sakuga-use-clip sakuga-more-clips" disabled={disabled} onClick={() => setRotatedIds((current) => [...new Set([
      ...current.map(String),
      ...candidates.map((clip) => String(clip.id)).filter((id) => id !== String(scene.videoClipId || '')),
    ])])}>Autres suggestions calmes</button>}
  </div>;
}
