import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { isPublicYoutubeUrl } from './video-clip-analyzer.js';

const execFileAsync = promisify(execFile);
const MAX_CLIP_SECONDS = 8;
const MIN_CLIP_SECONDS = 2;

function validTime(value) {
  const number = Number(value);
  return Number.isFinite(number) && number >= 0;
}

export function validateDownloadRequest({ videoUrl, start, end, rightsConfirmed }) {
  const duration = Number(end) - Number(start);
  if (!isPublicYoutubeUrl(videoUrl)) throw new Error('Une URL YouTube publique valide est requise.');
  if (!rightsConfirmed) throw new Error('Confirmez que vous avez le droit de réutiliser cette vidéo.');
  if (!validTime(start) || !validTime(end) || duration < MIN_CLIP_SECONDS || duration > MAX_CLIP_SECONDS) {
    throw new Error('La durée du passage doit être comprise entre 2 et 8 secondes.');
  }
  return { start: Number(start), end: Number(end) };
}

export async function downloadYoutubeClip({ videoUrl, start, end, rightsConfirmed, env = {}, tempRoot = os.tmpdir() }) {
  const range = validateDownloadRequest({ videoUrl, start, end, rightsConfirmed });
  const workdir = await fs.mkdtemp(path.join(tempRoot, 'forumforge-youtube-'));
  const output = path.join(workdir, 'clip.%(ext)s');
  const ytDlp = env.YT_DLP_BIN || 'yt-dlp';

  try {
    await execFileAsync(ytDlp, [
      '--no-playlist',
      '--no-progress',
      '--restrict-filenames',
      '--format', 'bv*[ext=webm]+ba[ext=webm]/b[ext=webm]/best',
      '--download-sections', `*${range.start}-${range.end}`,
      '--force-keyframes-at-cuts',
      '--merge-output-format', 'webm',
      '--recode-video', 'webm',
      '--output', output,
      '--', videoUrl,
    ], { timeout: Number(env.YT_DLP_TIMEOUT_MS || 120000), maxBuffer: 2 * 1024 * 1024 });

    const files = await fs.readdir(workdir);
    const filename = files.find((file) => file.toLowerCase().endsWith('.webm'));
    if (!filename) throw new Error('yt-dlp n’a pas produit de fichier WebM.');
    const filePath = path.join(workdir, filename);
    const bytes = await fs.readFile(filePath);
    return { bytes, filename: 'forumforge-youtube-clip.webm', contentType: 'video/webm' };
  } catch (error) {
    const detail = String(error?.stderr || error?.message || error).replace(/\s+/g, ' ').slice(0, 300);
    throw new Error(`Téléchargement du passage impossible${detail ? ` : ${detail}` : '.'}`);
  } finally {
    await fs.rm(workdir, { recursive: true, force: true }).catch(() => {});
  }
}

export { MAX_CLIP_SECONDS, MIN_CLIP_SECONDS };
