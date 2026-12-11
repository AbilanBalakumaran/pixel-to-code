import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildSukiWatermarkSvg, SUKI_RED } from '../src/suki-watermark.js';

const width = 2048;
const height = 1152;
const sourceWebp = fileURLToPath(new URL('../public/branding/framewatermarksukiamv.webp', import.meta.url));
const temporaryDirectory = mkdtempSync(join(tmpdir(), 'suki-watermark-check-'));
const vectorSvg = join(temporaryDirectory, 'watermark.svg');
const expectedRed = [0xE6, 0x39, 0x46];

function decodeRgb(input, frameWidth, frameHeight) {
  const result = spawnSync('ffmpeg', [
    '-nostdin', '-v', 'error', '-i', input,
    '-frames:v', '1', '-f', 'rawvideo', '-pix_fmt', 'rgb24', 'pipe:1',
  ], { encoding: null, maxBuffer: 32 * 1024 * 1024 });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(result.stderr?.toString() || `FFmpeg a échoué pour ${input}`);
  const expectedBytes = frameWidth * frameHeight * 3;
  if (result.stdout.length !== expectedBytes) {
    throw new Error(`Frame décodée inattendue : ${result.stdout.length} octets, ${expectedBytes} attendus.`);
  }
  return result.stdout;
}

function pixel(frame, frameWidth, x, y) {
  const offset = (y * frameWidth + x) * 3;
  return [frame[offset], frame[offset + 1], frame[offset + 2]];
}

function closeToSourceRed(actual, location, tolerance) {
  const maximumDifference = Math.max(...actual.map((channel, index) => Math.abs(channel - expectedRed[index])));
  assert.ok(
    maximumDifference <= tolerance,
    `${location}: rouge décodé ${actual.map((value) => value.toString(16).padStart(2, '0')).join('')}, attendu #${SUKI_RED.slice(1)} ±${tolerance} (écart ${maximumDifference}).`,
  );
}

try {
  writeFileSync(vectorSvg, `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">${buildSukiWatermarkSvg(width, height)}</svg>`);
  const source = decodeRgb(sourceWebp, width, height);
  const vector = decodeRgb(vectorSvg, width, height);

  // Compare white-ink coverage within the interior of the badge; normalizing
  // against its exact red isolates the glyph shapes from source compression.
  let absoluteError = 0;
  let sourceInk = 0;
  let vectorInk = 0;
  let intersection = 0;
  let union = 0;
  let sampleCount = 0;
  for (let y = 88; y < 132; y += 1) {
    for (let x = 1720; x < 1960; x += 1) {
      const sourceCoverage = Math.max(0, Math.min(1, (pixel(source, width, x, y)[1] - 57) / 198));
      const vectorCoverage = Math.max(0, Math.min(1, (pixel(vector, width, x, y)[1] - 57) / 198));
      const sourceIsInk = sourceCoverage >= 0.5;
      const vectorIsInk = vectorCoverage >= 0.5;
      absoluteError += Math.abs(sourceCoverage - vectorCoverage);
      sampleCount += 1;
      if (sourceIsInk) sourceInk += 1;
      if (vectorIsInk) vectorInk += 1;
      if (sourceIsInk && vectorIsInk) intersection += 1;
      if (sourceIsInk || vectorIsInk) union += 1;
    }
  }
  const meanCoverageError = absoluteError / sampleCount;
  const glyphIou = intersection / union;
  assert.ok(meanCoverageError <= 0.07, `Écart moyen de couverture des glyphes trop élevé : ${meanCoverageError.toFixed(4)}.`);
  assert.ok(glyphIou >= 0.86, `Contours des glyphes trop différents du WebP : IoU=${glyphIou.toFixed(4)}.`);

  closeToSourceRed(pixel(vector, width, 1710, 80), 'Aplat rouge du badge rasterisé', 0);
  closeToSourceRed(pixel(vector, width, 1000, 1110), 'Aplat rouge du bandeau rasterisé', 0);
  console.log(`Watermark vectoriel comparé au WebP : erreur moyenne ${meanCoverageError.toFixed(4)}, IoU ${glyphIou.toFixed(4)}, badge et bandeau #${SUKI_RED.slice(1)}.`);

  const videoPath = process.argv[2] === '--video' ? process.argv[3] : null;
  if (videoPath) {
    const decodedVideo = decodeRgb(videoPath, 1280, 720);
    // H.264 yuv420p is lossy and chroma-subsampled, so validate a small
    // tolerance rather than promising byte-identical RGB after download.
    closeToSourceRed(pixel(decodedVideo, 1280, 1070, 65), 'Badge MP4 décodé', 5);
    closeToSourceRed(pixel(decodedVideo, 1280, 640, 705), 'Bandeau MP4 décodé', 5);
    console.log('Contrôle MP4 décodé réussi : les deux aplats restent à ±5 niveaux RGB du rouge source.');
  }
} finally {
  rmSync(temporaryDirectory, { recursive: true, force: true });
}
