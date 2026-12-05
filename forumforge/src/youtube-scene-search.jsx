import React, { useState } from 'react';

export default function YoutubeSceneSearch({ scene, anime, disabled = false, onChoose }) {
  const [videos, setVideos] = useState([]);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  async function search() {
    setBusy(true);
    setError('');
    setMessage('Recherche de vidéos liées à cette phrase…');
    try {
      const response = await fetch('/api/video-clip-search', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sentence: scene.narration || scene.description || '', anime }),
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(body.error || `Recherche impossible (${response.status}).`);
      setVideos(Array.isArray(body.videos) ? body.videos : []);
      setMessage(body.videos?.length ? `Résultats pour : ${body.query || scene.narration}` : body.error || 'Aucune vidéo trouvée.');
    } catch (e) {
      setVideos([]);
      setMessage('');
      setError(e.message || 'Recherche YouTube impossible.');
    } finally { setBusy(false); }
  }

  return <div className="youtube-scene-search">
    <button type="button" className="secondary-action youtube-scene-action" onClick={() => void search()} disabled={disabled || busy || !(scene.narration || scene.description)}>
      {busy ? 'Recherche YouTube…' : videos.length ? 'Rechercher d’autres vidéos YouTube' : 'Chercher une vidéo YouTube liée à cette phrase'}
    </button>
    {message && <small className="youtube-search-message">{message}</small>}
    {error && <small className="youtube-search-error" role="alert">{error}</small>}
    {videos.length > 0 && <div className="youtube-scene-results">{videos.map((video) => <article className="youtube-scene-result" key={video.id}>
      {video.thumbnail && <a href={video.url} target="_blank" rel="noreferrer"><img src={video.thumbnail} alt="" loading="lazy" /></a>}
      <div><b>{video.title}</b><small>{video.channel}</small><a href={video.url} target="_blank" rel="noreferrer">Voir sur YouTube</a>
        <button type="button" className="secondary-action" onClick={() => onChoose(video.url)} disabled={disabled}>Choisir cette vidéo pour le plan</button>
      </div>
    </article>)}</div>}
    <small className="youtube-search-note">La recherche est basée sur la phrase narrée, pas sur des images d’anime génériques. Vérifiez le passage et ses droits avant extraction.</small>
  </div>;
}
