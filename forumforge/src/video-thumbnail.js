import { buildSukiWatermarkSvg } from './suki-watermark.js';

const escapeXml = (value) => String(value || '').replace(/[<>&"']/g, (character) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&apos;' })[character]);

export function buildYoutubeThumbnailSvg(frameDataUrl, { title = '', brand = 'SukiAMV' } = {}) {
  const image = String(frameDataUrl || '');
  if (!/^data:image\/(?:jpeg|jpg|png|webp);base64,[a-z\d+/=]+$/i.test(image)) {
    throw new TypeError('La miniature doit utiliser une image intégrée localement.');
  }
  const titleText = String(title || 'A story worth remembering').trim().slice(0, 100);
  const words = titleText.split(/\s+/).filter(Boolean);
  const lines = [];
  let line = '';
  for (const word of words) {
    const next = line ? `${line} ${word}` : word;
    if (line && next.length > 26) { lines.push(line); line = word; }
    else line = next;
  }
  if (line) lines.push(line);
  const displayLines = lines.slice(0, 3);
  const fontSize = displayLines.length > 2 ? 62 : displayLines.some((item) => item.length > 23) ? 72 : 86;
  const startY = 360 - ((displayLines.length - 1) * fontSize * 0.56);
  const titleMarkup = displayLines.map((text, index) => `<text x="640" y="${Math.round(startY + index * fontSize * 1.1)}" text-anchor="middle" class="headline">${escapeXml(text)}</text>`).join('');
  const brandText = escapeXml(String(brand || 'SukiAMV').slice(0, 32));
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1280" height="720" viewBox="0 0 1280 720" role="img" aria-label="${escapeXml(titleText)}">
<defs>
  <linearGradient id="shade" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#07101c" stop-opacity=".12"/><stop offset=".42" stop-color="#07101c" stop-opacity=".08"/><stop offset="1" stop-color="#07101c" stop-opacity=".64"/></linearGradient>
  <linearGradient id="tint" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#e56b47" stop-opacity=".16"/><stop offset=".55" stop-color="#102747" stop-opacity=".03"/><stop offset="1" stop-color="#091a33" stop-opacity=".34"/></linearGradient>
  <filter id="shadow" x="-20%" y="-30%" width="140%" height="170%"><feGaussianBlur in="SourceAlpha" stdDeviation="5"/><feOffset dy="3"/><feComponentTransfer><feFuncA type="linear" slope=".55"/></feComponentTransfer><feMerge><feMergeNode/><feMergeNode in="SourceGraphic"/></feMerge></filter>
</defs>
<image href="${image}" x="0" y="0" width="1280" height="720" preserveAspectRatio="xMidYMid slice"/>
<rect width="1280" height="720" fill="url(#tint)"/><rect width="1280" height="720" fill="url(#shade)"/>
<g filter="url(#shadow)"><text x="640" y="94" text-anchor="middle" class="brand">${brandText}</text>${titleMarkup}</g>
<style>.headline{font-family:Georgia,'Times New Roman',serif;font-size:${fontSize}px;font-weight:700;fill:#fffdf8;letter-spacing:-2px;paint-order:stroke;stroke:#10131b;stroke-width:2px;stroke-opacity:.35}.brand{font-family:Arial,Helvetica,sans-serif;font-size:22px;font-weight:700;letter-spacing:5px;fill:#fffdf8;opacity:.92}</style>
${buildSukiWatermarkSvg(1280, 720)}
</svg>`;
}

export async function extractSakugabooruFrame(sourceUrl, { timeRatio = 0.42 } = {}) {
  const target = new URL(String(sourceUrl || ''), window.location.origin);
  if (target.origin !== window.location.origin || target.pathname !== '/api/anime-clip-media') {
    throw new TypeError('La miniature doit provenir d’un extrait Sakugabooru via le proxy ForumForge.');
  }
  const video = document.createElement('video');
  video.preload = 'auto';
  video.muted = true;
  video.playsInline = true;
  const waitFor = (eventName, timeout = 15000) => new Promise((resolve, reject) => {
    const timer = setTimeout(() => { cleanup(); reject(new Error('Délai d’extraction de l’image Sakugabooru dépassé.')); }, timeout);
    const cleanup = () => { clearTimeout(timer); video.removeEventListener(eventName, onEvent); video.removeEventListener('error', onError); };
    const onEvent = () => { cleanup(); resolve(); };
    const onError = () => { cleanup(); reject(new Error('L’extrait Sakugabooru est indisponible pour la miniature.')); };
    video.addEventListener(eventName, onEvent, { once: true });
    video.addEventListener('error', onError, { once: true });
  });

  try {
    const metadataReady = waitFor('loadedmetadata');
    video.src = target.href;
    video.load();
    await metadataReady;
    if (!Number.isFinite(video.duration) || video.duration <= 0 || !video.videoWidth || !video.videoHeight) {
      throw new Error('Les dimensions de l’extrait Sakugabooru sont indisponibles.');
    }
    const ratio = Math.min(0.88, Math.max(0.08, Number(timeRatio) || 0.42));
    const seekTime = Math.min(video.duration * ratio, Math.max(0, video.duration - 0.05));
    if (seekTime > 0 && Math.abs(video.currentTime - seekTime) > 0.02) {
      const seeked = waitFor('seeked');
      video.currentTime = seekTime;
      await seeked;
    }
    const canvas = document.createElement('canvas');
    canvas.width = 1280;
    canvas.height = 720;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Canvas miniature indisponible.');
    const scale = Math.max(canvas.width / video.videoWidth, canvas.height / video.videoHeight);
    const width = video.videoWidth * scale;
    const height = video.videoHeight * scale;
    context.drawImage(video, (canvas.width - width) / 2, (canvas.height - height) / 2, width, height);
    return canvas.toDataURL('image/jpeg', 0.92);
  } finally {
    video.pause();
    video.removeAttribute('src');
    video.load();
  }
}

export async function extractVideoFrames(blob, { count = 3 } = {}) {
  if (!(blob instanceof Blob) || !blob.size) throw new TypeError('Le fichier vidéo est vide.');
  const objectUrl = URL.createObjectURL(blob);
  const video = document.createElement('video');
  video.preload = 'auto';
  video.muted = true;
  video.playsInline = true;
  const waitFor = (eventName, timeout = 15000) => new Promise((resolve, reject) => {
    const timer = setTimeout(() => { cleanup(); reject(new Error('Délai de lecture de la vidéo dépassé.')); }, timeout);
    const cleanup = () => { clearTimeout(timer); video.removeEventListener(eventName, onEvent); video.removeEventListener('error', onError); };
    const onEvent = () => { cleanup(); resolve(); };
    const onError = () => { cleanup(); reject(new Error('Impossible de lire le rendu vidéo pour créer sa miniature.')); };
    video.addEventListener(eventName, onEvent, { once: true });
    video.addEventListener('error', onError, { once: true });
  });

  try {
    const metadataReady = waitFor('loadedmetadata');
    video.src = objectUrl;
    video.load();
    await metadataReady;
    if (!Number.isFinite(video.duration) || video.duration <= 0) throw new Error('Durée de vidéo indisponible.');
    const times = Array.from({ length: Math.max(1, Math.min(5, count)) }, (_, index) => Math.min(video.duration * 0.88, Math.max(0.05, video.duration * (0.18 + index * 0.24))));
    const frames = [];
    const canvas = document.createElement('canvas');
    canvas.width = 1280;
    canvas.height = 720;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Canvas miniature indisponible.');
    for (const time of times) {
      try {
        if (Math.abs(video.currentTime - time) > 0.02) {
          const seeked = waitFor('seeked');
          video.currentTime = time;
          await seeked;
        }
        context.clearRect(0, 0, canvas.width, canvas.height);
        const scale = Math.max(canvas.width / video.videoWidth, canvas.height / video.videoHeight);
        const width = video.videoWidth * scale;
        const height = video.videoHeight * scale;
        context.drawImage(video, (canvas.width - width) / 2, (canvas.height - height) / 2, width, height);
        frames.push(canvas.toDataURL('image/jpeg', 0.9));
      } catch (error) {
        if (!frames.length && time === times.at(-1)) throw error;
      }
    }
    if (!frames.length) throw new Error('Aucune image exploitable pour la miniature.');
    return frames;
  } finally {
    video.pause();
    video.removeAttribute('src');
    video.load();
    URL.revokeObjectURL(objectUrl);
  }
}
