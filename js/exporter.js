// Standalone Exports: .svg, .html player, .png frame, .webm video, .json project

import { parseCssText, parseViewBox } from './svgParser.js';
import { formatSingleAnimation, serializeParsedCss } from './cssGenerator.js';

export function serializeCleanSvg(svgEl) {
  const clone = svgEl.cloneNode(true);
  clone.removeAttribute('data-studio-active');
  const serializer = new XMLSerializer();
  let xml = serializer.serializeToString(clone);
  if (!xml.startsWith('<?xml')) {
    xml = '<?xml version="1.0" encoding="UTF-8"?>\n' + xml;
  }
  return xml;
}

/**
 * Freeze a cloned SVG's CSS animations at exact timestamp `t` (seconds)
 * by shifting every animation's delay by (delay - t) and setting animation-play-state: paused.
 */
export function buildFrozenSvgString(svgEl, t) {
  const clone = svgEl.cloneNode(true);
  const styleEl = clone.querySelector('style');
  if (styleEl) {
    const parsed = parseCssText(styleEl.textContent || '');
    for (const rule of parsed.rules) {
      if (rule.animations && rule.animations.length > 0) {
        const shifted = rule.animations.map(a => ({
          ...a,
          delay: (a.delay || 0) - t
        }));
        rule.animations = shifted;
        rule.declarations.animation = shifted.map(formatSingleAnimation).join(', ');
        rule.declarations['animation-play-state'] = 'paused';
      }
    }
    styleEl.textContent = serializeParsedCss(parsed);
  }
  const vb = parseViewBox(clone);
  clone.setAttribute('width', String(vb.width));
  clone.setAttribute('height', String(vb.height));
  return new XMLSerializer().serializeToString(clone);
}

export function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export function exportSvgFile(svgEl, filename = 'animation.svg') {
  const xml = serializeCleanSvg(svgEl);
  downloadBlob(new Blob([xml], { type: 'image/svg+xml;charset=utf-8' }), filename);
}

export function exportHtmlPlayer(svgEl, duration = 9, filename = 'animation-player.html') {
  const clone = svgEl.cloneNode(true);
  const svgMarkup = new XMLSerializer().serializeToString(clone);
  const html = `<!DOCTYPE html>
<html lang="fr">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Animation SVG Autonome</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      background: #141210;
      min-height: 100vh;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      font-family: system-ui, -apple-system, sans-serif;
      color: #f5ebd9;
      padding: 16px;
    }
    .stage {
      width: 100%;
      max-width: 1280px;
      aspect-ratio: 16 / 9;
      box-shadow: 0 24px 64px rgba(0,0,0,0.55);
      border-radius: 10px;
      overflow: hidden;
      background: #e6d5b8;
    }
    .stage svg { width: 100%; height: 100%; display: block; }
    .controls {
      margin-top: 14px;
      display: flex;
      align-items: center;
      gap: 10px;
      background: rgba(30,27,24,0.92);
      padding: 8px 14px;
      border-radius: 999px;
      border: 1px solid rgba(255,255,255,0.12);
    }
    button {
      background: #b84a27;
      color: #fff;
      border: none;
      padding: 6px 14px;
      border-radius: 999px;
      cursor: pointer;
      font-weight: 600;
      font-size: 13px;
    }
    button:hover { filter: brightness(1.1); }
    input[type="range"] { width: 220px; accent-color: #d4a84f; }
    span { font-size: 12px; font-variant-numeric: tabular-nums; min-width: 78px; text-align: right; }
  </style>
</head>
<body>
  <div class="stage" id="stage">${svgMarkup}</div>
  <div class="controls">
    <button id="toggle">Pause</button>
    <button id="replay">Rejouer</button>
    <input id="scrub" type="range" min="0" max="${duration}" step="0.01" value="0" />
    <span id="time">0.00s</span>
  </div>
  <script>
    const svg = document.querySelector('#stage svg');
    const toggleBtn = document.getElementById('toggle');
    const replayBtn = document.getElementById('replay');
    const scrub = document.getElementById('scrub');
    const timeLabel = document.getElementById('time');
    const duration = ${duration};
    let playing = true;
    let t = 0;
    let last = performance.now();

    function sync(sec) {
      const ms = sec * 1000;
      for (const a of svg.getAnimations({ subtree: true })) {
        a.currentTime = ms;
        playing ? a.play() : a.pause();
      }
      scrub.value = sec.toFixed(2);
      timeLabel.textContent = sec.toFixed(2) + 's / ' + duration.toFixed(1) + 's';
    }

    function loop(now) {
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      if (playing) {
        t += dt;
        if (t > duration) t = 0;
        sync(t);
      }
      requestAnimationFrame(loop);
    }
    toggleBtn.onclick = () => {
      playing = !playing;
      toggleBtn.textContent = playing ? 'Pause' : 'Lecture';
      sync(t);
    };
    replayBtn.onclick = () => { t = 0; playing = true; toggleBtn.textContent = 'Pause'; sync(0); };
    scrub.oninput = () => { playing = false; toggleBtn.textContent = 'Lecture'; t = parseFloat(scrub.value); sync(t); };
    requestAnimationFrame(loop);
  </script>
</body>
</html>`;
  downloadBlob(new Blob([html], { type: 'text/html;charset=utf-8' }), filename);
}

export async function renderSvgFrameToCanvas(svgEl, t, width, height) {
  const vb = parseViewBox(svgEl);
  const w = width || vb.width || 1920;
  const h = height || vb.height || 1080;
  const svgStr = buildFrozenSvgString(svgEl, t);
  const blob = new Blob([svgStr], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(blob);

  try {
    const img = await new Promise((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = (err) => reject(err);
      image.src = url;
    });
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(img, 0, 0, w, h);
    return canvas;
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function exportPngFrame(svgEl, t, filename = 'frame.png') {
  const canvas = await renderSvgFrameToCanvas(svgEl, t);
  const blob = await new Promise(res => canvas.toBlob(res, 'image/png'));
  if (blob) downloadBlob(blob, filename);
}

export async function exportWebmVideo(svgEl, duration, fps = 24, onProgress) {
  const vb = parseViewBox(svgEl);
  const width = Math.min(1920, vb.width || 1280);
  const height = Math.round(width * ((vb.height || 1080) / (vb.width || 1920)));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');

  const stream = canvas.captureStream(fps);
  const mime = MediaRecorder.isTypeSupported('video/webm;codecs=vp9')
    ? 'video/webm;codecs=vp9'
    : 'video/webm';
  const recorder = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 6000000 });
  const chunks = [];
  recorder.ondataavailable = (e) => { if (e.data.size > 0) chunks.push(e.data); };

  const totalFrames = Math.max(1, Math.round(duration * fps));
  recorder.start();

  for (let f = 0; f <= totalFrames; f++) {
    const t = (f / fps);
    const frameCanvas = await renderSvgFrameToCanvas(svgEl, t, width, height);
    ctx.clearRect(0, 0, width, height);
    ctx.drawImage(frameCanvas, 0, 0, width, height);
    if (onProgress) onProgress(f / totalFrames, t);
    await new Promise(r => setTimeout(r, Math.max(16, Math.round(1000 / fps))));
  }

  const blob = await new Promise(resolve => {
    recorder.onstop = () => resolve(new Blob(chunks, { type: 'video/webm' }));
    recorder.stop();
  });
  downloadBlob(blob, 'animation.webm');
}
