export function buildYoutubeSearchQuery(sentence, anime = '') {
  return [String(anime || '').trim(), String(sentence || '').trim(), 'b-roll footage'].filter(Boolean).join(' ').slice(0, 240);
}

export async function searchYoutubeVideos({ sentence, anime, apiKey, fetchImpl = fetch }) {
  if (!apiKey) return { status: 'unavailable', videos: [], error: 'YOUTUBE_API_KEY non configurée.' };
  const query = buildYoutubeSearchQuery(sentence, anime);
  const params = new URLSearchParams({
    part: 'snippet',
    type: 'video',
    q: query,
    maxResults: '5',
    order: 'relevance',
    videoEmbeddable: 'true',
    videoSyndicated: 'true',
    videoDuration: 'short',
    key: apiKey,
  });
  const response = await fetchImpl(`https://www.googleapis.com/youtube/v3/search?${params}`);
  if (!response.ok) throw new Error(`YouTube API ${response.status}`);
  const data = await response.json();
  return {
    status: 'success',
    query,
    videos: (data.items || []).map((item) => ({
      id: item.id?.videoId || '',
      title: String(item.snippet?.title || '').replace(/<[^>]+>/g, ''),
      channel: String(item.snippet?.channelTitle || ''),
      thumbnail: item.snippet?.thumbnails?.medium?.url || item.snippet?.thumbnails?.default?.url || '',
      url: item.id?.videoId ? `https://www.youtube.com/watch?v=${item.id.videoId}` : '',
    })).filter((item) => item.id && item.url),
  };
}
