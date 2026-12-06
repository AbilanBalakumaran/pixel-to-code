import React, { useState } from 'react';
import { sakugabooruMediaProxyUrl } from './sakugabooru-clips.js';

const formatBytes = (value) => {
  const bytes = Number(value) || 0;
  return bytes >= 1_000_000 ? `${(bytes / 1_000_000).toFixed(1)} Mo` : `${Math.max(1, Math.round(bytes / 1_000))} Ko`;
};

export default function SakugabooruClipPicker({ scene, candidates = [], selectedClipIds = [], onUseClip, onMoreSuggestions, moreAvailable = false, disabled = false }) {
  const [finishedPreviews, setFinishedPreviews] = useState(new Set());
  const narrationText = String(scene.narration || scene.description || '').trim();
  const narrationPanel = <aside className="sakuga-narration-panel" aria-label={`Texte de la voix off du plan ${scene.id}`}>
    <span>VOIX OFF · PLAN {String(scene.id).padStart(2, '0')}</span>
    <p>{narrationText || 'Texte de voix off non disponible pour ce plan.'}</p>
  </aside>;

  if (!candidates.length) return <div className="sakuga-candidates" aria-label={`Candidats Sakugabooru calmes pour le plan ${scene.id}`}>
    {narrationPanel}
    <strong>Suggestions calmes pour {scene.title || `le plan ${scene.id}`}</strong>
    <p className="sakuga-no-calm-candidates">Aucun extrait calme distinct et libre n’est attribué à ce plan pour le moment. Il reste sans clip plutôt que de réutiliser le même extrait qu’un autre plan.</p>
  </div>;

  return <div className="sakuga-candidates" aria-label={`Candidats Sakugabooru calmes pour le plan ${scene.id}`}>
    <div className="sakuga-candidates-heading">
      <strong>Suggestions vidéo calmes pour {scene.title || `le plan ${scene.id}`}</strong>
      <small>Chaque clip proposé est réservé à ce plan et ne se répète pas dans les suggestions des autres plans. Les tags n’identifient pas sûrement le personnage.</small>
    </div>
    {narrationPanel}
    {candidates.map((clip) => {
      const key = `${scene.id}:${clip.id}`;
      const selected = String(scene.videoClipId || '') === String(clip.id);
      const alreadyUsed = selectedClipIds.some((id) => String(id) === String(clip.id)) && !selected;
      const previewFinished = finishedPreviews.has(key);
      let previewUrl = '';
      try { previewUrl = sakugabooruMediaProxyUrl(clip.videoUrl); } catch { /* API data is validated again before assignment. */ }
      return <article className={`sakuga-candidate ${selected ? 'selected' : ''}`} key={clip.id}>
        {previewUrl && (previewFinished
          ? <div className="sakuga-preview-ended"><span>Extrait terminé</span><button type="button" onClick={() => setFinishedPreviews((current) => { const next = new Set(current); next.delete(key); return next; })}>Rejouer l’aperçu</button></div>
          : <video controls muted playsInline preload="none" src={previewUrl} onEnded={() => setFinishedPreviews((current) => new Set(current).add(key))} aria-label={`Aperçu muet Sakugabooru ${clip.id}`} />)}
        <div className="sakuga-candidate-info">
          <b>{clip.name || `Cut Sakugabooru #${clip.id}`}</b>
          <small>{clip.source || 'Épisode non indiqué'} · {clip.width}×{clip.height} · {formatBytes(clip.fileSize)} · score {clip.score}</small>
          <small>{Number(clip.durationSeconds) > 0 ? `Durée source ${Number(clip.durationSeconds).toFixed(2)} s · phrase ${Number(scene.seconds || 0).toFixed(2)} s · écart ${Math.abs(Number(clip.durationSeconds) - Number(scene.seconds || 0)).toFixed(2)} s` : `Durée source non mesurée · phrase ${Number(scene.seconds || 0).toFixed(2)} s`}</small>
          <small>Ambiance : {clip.category}</small>
          <small>Tags de scène correspondants : {clip.matchedTags?.length ? clip.matchedTags.join(', ') : 'aucun'}</small>
          {clip.searchTag && <small>Recherche multi-anime · catégorie : {clip.searchTag} · tags source : {(clip.tags || []).slice(0, 10).join(', ') || 'non renseignés'} (identification non garantie)</small>}
          <a href={clip.pageUrl} target="_blank" rel="noreferrer">Voir la source Sakugabooru · droits non vérifiés</a>
          <button type="button" className="sakuga-use-clip" disabled={disabled || alreadyUsed || selected} onClick={() => onUseClip(scene.id, clip)}>
            {selected ? 'Clip utilisé pour ce plan' : alreadyUsed ? 'Déjà utilisé dans un autre plan' : 'Utiliser ce clip'}
          </button>
        </div>
      </article>;
    })}
    {moreAvailable && <button type="button" className="sakuga-use-clip sakuga-more-clips" disabled={disabled} onClick={onMoreSuggestions}>Autres suggestions calmes</button>}
  </div>;
}
