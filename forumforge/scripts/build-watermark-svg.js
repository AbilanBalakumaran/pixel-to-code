import { buildSukiWatermarkSvg } from '../src/suki-watermark.js';

const width = 2048;
const height = 1152;
const artwork = buildSukiWatermarkSvg(width, height);
if (!artwork) throw new Error('Impossible de générer le watermark SukiAMV.');
process.stdout.write(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">${artwork}</svg>\n`);
