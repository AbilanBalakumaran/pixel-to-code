import { allocateUniqueSakugabooruSuggestions, rankSakugabooruClips } from './sakugabooru-clips.js';

self.onmessage = ({ data }) => {
  const { requestId, operation, scenes, clips, scene, options } = data || {};
  try {
    const result = operation === 'allocate'
      ? allocateUniqueSakugabooruSuggestions(scenes || [], clips || [], options || {})
      : operation === 'rank'
        ? rankSakugabooruClips(clips || [], scene || {}, options || {})
        : null;
    if (result === null) throw new Error('Opération de classement Sakugabooru inconnue.');
    self.postMessage({ requestId, result });
  } catch (error) {
    self.postMessage({ requestId, error: String(error?.message || error) });
  }
};
