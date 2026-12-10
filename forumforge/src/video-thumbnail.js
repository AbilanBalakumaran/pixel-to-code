import { buildSukiWatermarkSvg, drawSukiWatermark } from './suki-watermark.js';

const THUMBNAIL_COLOR_GRADE = 'brightness(0.78) contrast(1.18) saturate(1.20) sepia(0.05)';
export const THUMBNAIL_COLOR_GRADE_VERSION = 'deep-color-grade-v2';
export function thumbnailColorGradeStorageKey(projectId) {
  return `forumforge-thumbnail-color-grade:${encodeURIComponent(String(projectId || 'draft'))}`;
}
const escapeXml = (value) => String(value || '').replace(/[<>&"']/g, (character) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&apos;' })[character]);

const TITLE_AREAS = [
  { id: 'bottom-left', x: 0.04, y: 0.57, width: 0.44, height: 0.39 },
  { id: 'top-left', x: 0.04, y: 0.04, width: 0.44, height: 0.39 },
  { id: 'bottom-right', x: 0.52, y: 0.57, width: 0.44, height: 0.39 },
  { id: 'top-right', x: 0.52, y: 0.04, width: 0.44, height: 0.39 },
];

export function chooseThumbnailTitleAreaFromPixels(data, width, height) {
  if (!data || !Number.isInteger(width) || !Number.isInteger(height) || data.length < width * height * 4) return 'bottom-left';
  let bestArea = TITLE_AREAS[0];
  let bestScore = Infinity;
  for (const area of TITLE_AREAS) {
    const left = Math.max(1, Math.floor(area.x * width));
    const right = Math.min(width - 1, Math.ceil((area.x + area.width) * width));
    const top = Math.max(1, Math.floor(area.y * height));
    const bottom = Math.min(height - 1, Math.ceil((area.y + area.height) * height));
    let edgeTotal = 0;
    let samples = 0;
    const grayAt = (x, y) => {
      const offset = (y * width + x) * 4;
      return (data[offset] * 0.299) + (data[offset + 1] * 0.587) + (data[offset + 2] * 0.114);
    };
    for (let y = top; y < bottom; y += 2) {
      for (let x = left; x < right; x += 2) {
        edgeTotal += Math.abs(grayAt(x, y) - grayAt(x + 1, y));
        edgeTotal += Math.abs(grayAt(x, y) - grayAt(x, y + 1));
        samples += 2;
      }
    }
    const score = samples ? edgeTotal / samples : Infinity;
    if (score < bestScore) {
      bestScore = score;
      bestArea = area;
    }
  }
  return bestArea.id;
}

export function chooseYoutubeThumbnailTitleAreaFromImage(image) {
  if (typeof document === 'undefined' || !image) return 'bottom-left';
  const canvas = document.createElement('canvas');
  canvas.width = 160;
  canvas.height = 90;
  const context = canvas.getContext('2d', { willReadFrequently: true });
  if (!context) return 'bottom-left';
  try {
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    return chooseThumbnailTitleAreaFromPixels(context.getImageData(0, 0, canvas.width, canvas.height).data, canvas.width, canvas.height);
  } catch {
    return 'bottom-left';
  }
}

export async function chooseYoutubeThumbnailTitleArea(frameDataUrl) {
  if (typeof document === 'undefined' || typeof Image === 'undefined') return 'bottom-left';
  const image = new Image();
  const loaded = new Promise((resolve, reject) => {
    image.onload = resolve;
    image.onerror = () => reject(new Error('Impossible d’analyser l’image de la miniature.'));
  });
  image.src = String(frameDataUrl || '');
  if (image.complete && image.naturalWidth > 0) await Promise.resolve();
  else await loaded;
  return chooseYoutubeThumbnailTitleAreaFromImage(image);
}

function hasBlackBars(data, width, height) {
  if (!data || width < 20 || height < 20) return false;
  const luminance = (x, y) => {
    const offset = (y * width + x) * 4;
    return (data[offset] * 0.299) + (data[offset + 1] * 0.587) + (data[offset + 2] * 0.114);
  };
  const strip = (length) => Math.max(4, Math.floor(length * 0.035));
  const darkRatio = (xStart, yStart, sampleWidth, sampleHeight) => {
    let dark = 0;
    let samples = 0;
    const stepX = Math.max(1, Math.floor(sampleWidth / 32));
    const stepY = Math.max(1, Math.floor(sampleHeight / 8));
    for (let y = yStart; y < yStart + sampleHeight; y += stepY) {
      for (let x = xStart; x < xStart + sampleWidth; x += stepX) {
        if (luminance(Math.min(width - 1, x), Math.min(height - 1, y)) <= 18) dark += 1;
        samples += 1;
      }
    }
    return samples ? dark / samples : 0;
  };
  const verticalBar = darkRatio(0, 0, width, strip(height)) > 0.92 && darkRatio(0, height - strip(height), width, strip(height)) > 0.92;
  const horizontalBar = darkRatio(0, 0, strip(width), height) > 0.92 && darkRatio(width - strip(width), 0, strip(width), height) > 0.92;
  return verticalBar || horizontalBar;
}

function thumbnailTitleLayout(title, measure = (text, fontSize) => text.length * fontSize * 0.54) {
  const titleText = (String(title || 'Your Moment Is Here').trim().slice(0, 200) || 'Your Moment Is Here').toLowerCase();
  const words = titleText.split(/\s+/).filter(Boolean);
  if (words.length > 4) throw new RangeError('L’accroche de miniature doit être reformulée en quatre mots maximum.');
  for (let fontSize = 88; fontSize >= 46; fontSize -= 2) {
    const lines = [];
    let line = '';
    for (const word of words) {
      const next = line ? `${line} ${word}` : word;
      if (line && measure(next, fontSize) > 1126) { lines.push(line); line = word; }
      else line = next;
    }
    if (line) lines.push(line);
    if (lines.length <= 4) return { titleText, lines, fontSize, lineHeight: Math.round(fontSize * 1.12) };
  }
  return { titleText, lines: words, fontSize: 46, lineHeight: 52 };
}

export function buildYoutubeThumbnailSvg(frameDataUrl, { title = '' } = {}) {
  const image = String(frameDataUrl || '');
  if (!/^data:image\/(?:jpeg|jpg|png|webp);base64,[a-z\d+/=]+$/i.test(image)) {
    throw new TypeError('La miniature doit utiliser une image intégrée localement.');
  }
  const layout = thumbnailTitleLayout(title);
  const titleMarkup = layout.lines.map((text, index) => `<text x="640" y="${360 + (index - (layout.lines.length - 1) / 2) * layout.lineHeight}" class="headline">${escapeXml(text)}</text>`).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1280" height="720" viewBox="0 0 1280 720" role="img" aria-label="${escapeXml(layout.titleText)}">
<defs>
  <filter id="shadow" x="-20%" y="-30%" width="140%" height="170%"><feGaussianBlur in="SourceAlpha" stdDeviation="3"/><feOffset dy="2"/><feComponentTransfer><feFuncA type="linear" slope=".75"/></feComponentTransfer><feMerge><feMergeNode/><feMergeNode in="SourceGraphic"/></feMerge></filter>
  <filter id="cinematic-grade"><feColorMatrix type="saturate" values="1.20"/><feComponentTransfer><feFuncR type="gamma" amplitude=".80" exponent="1.08" offset=".004"/><feFuncG type="gamma" amplitude=".80" exponent="1.08" offset=".004"/><feFuncB type="gamma" amplitude=".80" exponent="1.08" offset=".004"/></feComponentTransfer></filter>
</defs>
<image href="${image}" x="0" y="0" width="1280" height="720" preserveAspectRatio="xMidYMid slice" filter="url(#cinematic-grade)"/>
<g filter="url(#shadow)">${titleMarkup}</g>
${buildSukiWatermarkSvg(1280, 720)}
<style>.headline{font-family:Georgia,'Times New Roman',serif;font-size:${layout.fontSize}px;font-weight:400;fill:#fffdf8;stroke:#10131b;stroke-width:2px;stroke-opacity:.48;paint-order:stroke fill;text-anchor:middle;dominant-baseline:middle}</style>
</svg>`;
}

function gradeThumbnailPixels(context, width, height) {
  if (typeof context.getImageData !== 'function' || typeof context.putImageData !== 'function') return false;
  try {
    const imageData = context.getImageData(0, 0, width, height);
    const pixels = imageData.data;
    for (let index = 0; index + 3 < pixels.length; index += 4) {
      const red = pixels[index] / 255 * 0.78;
      const green = pixels[index + 1] / 255 * 0.78;
      const blue = pixels[index + 2] / 255 * 0.78;
      const luminance = red * 0.2126 + green * 0.7152 + blue * 0.0722;
      const grade = (channel, warmth) => Math.max(0, Math.min(1, (luminance + (channel - luminance) * 1.20 - 0.5) * 1.18 + 0.5 + warmth));
      pixels[index] = Math.round(grade(red, 0.008) * 255);
      pixels[index + 1] = Math.round(grade(green, 0.002) * 255);
      pixels[index + 2] = Math.round(grade(blue, -0.004) * 255);
    }
    context.putImageData(imageData, 0, 0);
    return true;
  } catch {
    return false;
  }
}

export function drawYoutubeThumbnailCanvas(context, image, { title = '' } = {}) {
  const width = 1280;
  const height = 720;
  const sourceWidth = Number(image?.naturalWidth || image?.width);
  const sourceHeight = Number(image?.naturalHeight || image?.height);
  if (!context || typeof context.drawImage !== 'function' || typeof context.fillText !== 'function') {
    throw new TypeError('Canvas de miniature indisponible.');
  }
  if (!sourceWidth || !sourceHeight) throw new Error('L’image source de la miniature n’est pas chargée.');

  const scale = Math.max(width / sourceWidth, height / sourceHeight);
  const drawWidth = sourceWidth * scale;
  const drawHeight = sourceHeight * scale;
  const drawX = (width - drawWidth) / 2;
  const drawY = (height - drawHeight) / 2;
  context.fillStyle = '#090909';
  context.fillRect(0, 0, width, height);
  if ('filter' in context) {
    const previousFilter = context.filter || 'none';
    try {
      context.filter = THUMBNAIL_COLOR_GRADE;
      context.drawImage(image, drawX, drawY, drawWidth, drawHeight);
    } finally {
      context.filter = previousFilter;
    }
  } else {
    context.drawImage(image, drawX, drawY, drawWidth, drawHeight);
    gradeThumbnailPixels(context, width, height);
  }
  const layout = thumbnailTitleLayout(title, (text, fontSize) => {
    context.font = `400 ${fontSize}px Georgia, 'Times New Roman', serif`;
    return typeof context.measureText === 'function' ? context.measureText(text).width : text.length * fontSize * 0.54;
  });
  context.font = `400 ${layout.fontSize}px Georgia, 'Times New Roman', serif`;
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.lineJoin = 'round';
  context.lineWidth = 2;
  context.strokeStyle = 'rgba(16,19,27,0.48)';
  context.fillStyle = '#fffdf8';
  context.shadowColor = 'rgba(0,0,0,0.75)';
  context.shadowBlur = 5;
  context.shadowOffsetY = 2;
  layout.lines.forEach((text, index) => {
    const y = height / 2 + (index - (layout.lines.length - 1) / 2) * layout.lineHeight;
    context.strokeText(text, width / 2, y);
    context.fillText(text, width / 2, y);
  });
  drawSukiWatermark(context, width, height);
  return { width, height, titleAlignment: 'center', fontSize: layout.fontSize, lines: layout.lines };
}

export async function fetchYoutubeThumbnailHook({ title, angle = '', script = '', signal } = {}) {
  const response = await fetch('/api/thumbnail-title', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ title, angle, script: String(script || '').slice(0, 4000) }),
    signal,
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(result?.error || 'Impossible de reformuler le titre de la miniature.');
  const hook = String(result?.hook || '').trim();
  if (!hook || hook.split(/\s+/).filter(Boolean).length > 4) {
    throw new Error('L’accroche proposée ne respecte pas la limite de quatre mots.');
  }
  return hook;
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
    if (hasBlackBars(context.getImageData(0, 0, canvas.width, canvas.height).data, canvas.width, canvas.height)) {
      throw new Error('Frame ignorée : bandes noires détectées.');
    }
    return canvas.toDataURL('image/jpeg', 0.92);
  } finally {
    video.pause();
    video.removeAttribute('src');
    video.load();
  }
}

export function sakugabooruPreviewImageUrl(previewUrl) {
  let target;
  try { target = new URL(String(previewUrl || '')); }
  catch { throw new TypeError('URL d’image d’aperçu Sakugabooru invalide.'); }
  if (target.protocol !== 'https:' || target.hostname !== 'www.sakugabooru.com' || target.port || target.username || target.password || target.search || target.hash || !/^\/data\/preview\/[a-f0-9]{32}\.(?:jpe?g|png|webp)$/i.test(target.pathname)) {
    throw new TypeError('Une image d’aperçu Sakugabooru vérifiée est requise.');
  }
  return `/api/anime-clip-preview?url=${encodeURIComponent(target.href)}`;
}

export async function fetchSakugabooruPreviewImage(previewUrl) {
  const proxyUrl = sakugabooruPreviewImageUrl(previewUrl);
  const response = await fetch(proxyUrl, { credentials: 'same-origin' });
  if (!response.ok) throw new Error((await response.text().catch(() => '')) || 'Image d’aperçu Sakugabooru indisponible.');
  const contentType = String(response.headers.get('content-type') || '').split(';')[0].toLowerCase();
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(contentType)) throw new Error('Le serveur n’a pas renvoyé une image d’aperçu.');
  const blob = await response.blob();
  if (!blob.size || blob.size > 4 * 1024 * 1024) throw new Error('La taille de l’image d’aperçu est invalide.');
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Impossible de lire l’image d’aperçu.'));
    reader.readAsDataURL(blob);
  });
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
        const frameData = context.getImageData(0, 0, canvas.width, canvas.height).data;
        if (!hasBlackBars(frameData, canvas.width, canvas.height)) frames.push(canvas.toDataURL('image/jpeg', 0.9));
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
