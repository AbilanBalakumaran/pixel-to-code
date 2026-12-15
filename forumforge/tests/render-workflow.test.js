import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { buildSukiWatermarkSvg, getSukiWatermarkLayout, SUKI_GLYPH_PATH, SUKI_RED } from '../src/suki-watermark.js';
import { assertRedWithinTolerance } from '../scripts/watermark-red-assertions.js';

const workflowPath = fileURLToPath(new URL('../../.github/workflows/forumforge-render.yml', import.meta.url));
const workflow = readFileSync(workflowPath, 'utf8');
const appPath = fileURLToPath(new URL('../../forumforge/src/main.jsx', import.meta.url));
const app = readFileSync(appPath, 'utf8');
const watermarkScriptPath = fileURLToPath(new URL('../scripts/build-watermark-svg.js', import.meta.url));
const watermarkScript = readFileSync(watermarkScriptPath, 'utf8');
const rasterCheckPath = fileURLToPath(new URL('../scripts/verify-watermark-render.js', import.meta.url));
const rasterCheck = readFileSync(rasterCheckPath, 'utf8');
const compatibleRoutePath = fileURLToPath(new URL('../functions/api/render/jobs/[id]/compat.js', import.meta.url));
const compatibleRoute = readFileSync(compatibleRoutePath, 'utf8');
const watermarkPath = fileURLToPath(new URL('../../forumforge/public/branding/framewatermarksukiamv.webp', import.meta.url));
const watermark = readFileSync(watermarkPath);
const renderStep = workflow.split('      - name: Render scenes with FFmpeg\n')[1]?.split('      - name: Verify exact output frame count\n')[0] || '';
const verifyStep = workflow.split('      - name: Verify exact output frame count\n')[1]?.split('      - name: Upload result and mark complete\n')[0] || '';
const compatibleStep = renderStep;

test('the original transparent WebP remains available as the 2048x1152 comparison reference', () => {
  assert.equal(watermark.subarray(0, 4).toString('ascii'), 'RIFF');
  assert.equal(watermark.subarray(8, 12).toString('ascii'), 'WEBP');
  assert.equal(watermark.subarray(12, 16).toString('ascii'), 'VP8X');
  const width = 1 + watermark[24] + (watermark[25] << 8) + (watermark[26] << 16);
  const height = 1 + watermark[27] + (watermark[28] << 8) + (watermark[29] << 16);
  assert.equal(width, 2048);
  assert.equal(height, 1152);
  assert.ok(watermark[20] & 0x10, 'WebP extended header must preserve alpha transparency');
});

test('vector watermark reuses traced glyph contours, the measured WebP layout, and exact source red', () => {
  const master = getSukiWatermarkLayout(2048, 1152);
  assert.deepEqual(
    [master.x, master.y, master.badgeWidth, master.badgeHeight, master.badgeRadius, master.textX, master.textBaselineY, master.barY, master.barHeight],
    [1697, 68.5, 282, 82, 21, 1730, 126, 1104, 48],
  );
  assert.equal(SUKI_RED, '#E63946');
  assert.equal((SUKI_GLYPH_PATH.match(/M/g) || []).length, 9, 'the traced glyphs and A counters must remain explicit vector contours');
  const svg = buildSukiWatermarkSvg(2048, 1152);
  assert.match(svg, /x="1697" y="68\.5" width="282" height="82" rx="21" fill="#E63946"/);
  assert.match(svg, /class="suki-watermark-label" d="M1750 125\.22[^"]+" transform="scale\(1\)" fill="#FFFFFF" fill-rule="evenodd"/);
  assert.doesNotMatch(svg, /<text|font-family|Obelix/);
  assert.match(svg, /class="suki-watermark-bar" x="0" y="1104" width="2048" height="48" fill="#E63946"/);
  assert.match(watermarkScript, /buildSukiWatermarkSvg\(width, height\)/);
});

test('decoded watermark RGB allows one quantization level without loosening exact vector red', () => {
  assert.doesNotThrow(() => assertRedWithinTolerance([0xE5, 0x39, 0x45], 'frame décodée', 1));
  assert.throws(() => assertRedWithinTolerance([0xE5, 0x39, 0x45], 'frame décodée', 0), /écart 1/);
  assert.doesNotThrow(() => assertRedWithinTolerance([0xE6, 0x39, 0x46], 'SVG vectoriel', 0));
  assert.match(rasterCheck, /assertRedWithinTolerance\(pixel\(vector, width, 1710, 80\).*?, 0\)/);
  assert.match(rasterCheck, /assertRedWithinTolerance\(pixel\(decodedVideo, 1280, 1070, 65\).*?, 1\)/);
});

test('local video export uses the same high-resolution watermark master with high-quality image smoothing', () => {
  assert.match(app, /import \{ drawSukiWatermark \} from '\.\/suki-watermark\.js'/);
  assert.match(app, /imageSmoothingQuality = 'high'/);
  assert.match(app, /drawSukiWatermark\(context, canvas\.width, canvas\.height\)/);
  assert.doesNotMatch(app, /watermarkImage\.src/);
  assert.match(app, /'video\/mp4;codecs=avc1,mp4a',\s*'video\/mp4',\s*'video\/webm;codecs=vp9,opus'/);
  assert.match(app, /new MediaStream\(\[\.\.\.canvasStream\.getVideoTracks\(\), \.\.\.audioDestination\.stream\.getAudioTracks\(\)\]\)/);
  assert.match(app, /mimeType: blob\.type \|\| mimeType/);
  assert.match(app, /resolvedMimeType = version\.mimeType \|\| 'video\/webm'/);
  assert.match(workflow, /node forumforge\/scripts\/build-watermark-svg\.js > "\$WATERMARK_SVG"/);
});

test('server downloads prefer the compatible MP4 while keeping the original WebM explicitly available', () => {
  assert.match(app, /setRenderedVideo\(blob, '', 'github', saved\.versionId \|\| ''\)/);
  assert.match(app, /const compatibleMp4Ready = videoRenderKind === 'github'/);
  assert.match(app, /compatibleMp4Ready \? void downloadCompatibleMp4\(\)/);
  assert.match(app, /Enregistrer le WebM master original/);
  assert.match(app, /Ce navigateur a exporté le rendu local en WebM\/Opus/);
});

test('GitHub preview streams the AAC-compatible copy while retaining the WebM master and falls back cleanly', () => {
  assert.match(app, /\[compatiblePreviewUrl, setCompatiblePreviewUrl\]/);
  assert.match(app, /\/compat\?token=\$\{encodeURIComponent\(saved\.token\)\}&preview=1/);
  assert.match(app, /src=\{compatiblePreviewUrl \|\| videoUrl\}/);
  assert.match(app, /onError=\{\(\) => \{ if \(compatiblePreviewUrl\) setCompatiblePreviewUrl\(''\); \}\}/);
  assert.match(app, /setCompatiblePreviewUrl\(''\)/);
  assert.match(compatibleRoute, /preview \? 'inline' : 'attachment'/);
  assert.match(app, /setHistoryVideoUrls\(\(current\) => \(\{ \.\.\.current, \[saved\.versionId \|\| saved\.generationId\]: renderedVideoUrl \}\)\)/);
});

test('completed server results stop polling after the WebM is recovered, even if local archiving fails', () => {
  const resultFetch = app.indexOf('const result = await fetch(`/api/render/jobs/${encodeURIComponent(saved.id)}/result');
  const blobRead = app.indexOf('const blob = await result.blob();', resultFetch);
  const stopPolling = app.indexOf('window.clearInterval(timer);', blobRead);
  const setVideo = app.indexOf("setRenderedVideo(blob, '', 'github'", blobRead);
  const archive = app.indexOf('await saveVideoArchive(saved.versionId', setVideo);
  assert.ok(resultFetch >= 0 && blobRead > resultFetch && stopPolling > blobRead);
  assert.ok(setVideo > stopPolling && archive > setVideo);
  assert.match(app, /copie d’historique n’a pas pu être enregistrée localement/);
});

test('GitHub render plays each video source once, pads its last frame, and writes exact CFR frame counts', () => {
  assert.ok(renderStep, 'the FFmpeg render step must exist');
  assert.match(renderStep, /ffmpeg -nostdin .* -loop 1/);
  const videoRenderCommand = renderStep.split('\n').find((line) => line.includes('-i "$input_file"') && line.includes('fps=$SCENE_VIDEO_FPS')) || '';
  assert.ok(videoRenderCommand, 'the video input must have a dedicated FFmpeg scene command');
  assert.doesNotMatch(videoRenderCommand, /-stream_loop/);
  assert.match(renderStep, /ffmpeg -nostdin .* -f concat/);
  assert.match(workflow, /\.manifest\.scenes\[\] \| \[\.seconds, \.frameCount, \.videoUrl, \.motion\] \| @tsv/);
  assert.match(renderStep, /while IFS=\$'\\t' read -r seconds frame_count video_url motion/);
  assert.doesNotMatch(renderStep, /int\(seconds \* fps \+ 0\.999999\)/);
  assert.match(renderStep, /-frames:v "\$frame_count"/);
  assert.match(workflow, /music_volume=\$\(jq -r '\.manifest\.musicVolume \/\/ 0' job\.json\)/);
  assert.match(workflow, /MUSIC_VOLUME=\$music_volume/);
  assert.match(workflow, /forumforge-ambient-bed\.mp3/);
  assert.doesNotMatch(workflow, /fontconfig|fc-cache|ObelixProB-cyr-fr/);
  assert.match(renderStep, /node forumforge\/scripts\/build-watermark-svg\.js > "\$WATERMARK_SVG"/);
  assert.match(renderStep, /ffmpeg -nostdin -y -loglevel error -i "\$WATERMARK_SVG" -frames:v 1 -c:v png -pix_fmt rgba "\$OVERLAY_FILE"/);
  assert.match(renderStep, /OVERLAY_FILE="\$RUNNER_TEMP\/framewatermarksukiamv\.png"/);
  assert.match(renderStep, /\[3:v\]scale=1280:720:flags=lanczos,format=rgba\[wm\];\[base\]\[wm\]overlay=0:0:format=auto/);
  assert.match(renderStep, /\[2:v\]scale=1280:720:flags=lanczos,format=rgba\[wm\];\[base\]\[wm\]overlay=0:0:format=auto/);
  assert.match(renderStep, /tpad=stop_mode=clone:stop_duration=\$seconds,trim=duration=\$cut_seconds/);
  assert.match(renderStep, /tpad=stop_mode=clone:stop_duration=\$CUT_LEAD_SECONDS/);
  assert.match(renderStep, /-stream_loop -1 -i ambient\.mp3/);
  assert.match(renderStep, /amix=inputs=2:duration=first/);
  assert.match(renderStep, /volume=\$MUSIC_VOLUME,atrim=duration=\$OUTPUT_DURATION/);
  assert.match(renderStep, /atrim=duration=\$OUTPUT_DURATION,afade=t=in:st=0:d=0\.65/);
  assert.match(renderStep, /afade=t=out:st=\$fade_out_start:d=\$fade_out_duration/);
  assert.match(renderStep, /zoom_expression="1\.05\+0\.09\*\$motion_ease"/);
  assert.match(renderStep, /zoom-out\) zoom_expression="1\.14-0\.09\*\$motion_ease"/);
  assert.match(renderStep, /pan-left\) zoom_expression=1\.1/);
  assert.match(renderStep, /drift-down\) zoom_expression=1\.1/);
  assert.match(renderStep, /motion_filter="zoompan=z='\$zoom_expression'/);
  assert.match(renderStep, /trim=end_frame=\$frame_count,setpts=N\/\(\$SCENE_VIDEO_FPS\*TB\),format=yuv420p/);
  assert.match(renderStep, /-fps_mode cfr/);
  assert.match(renderStep, /\*\.jpg\|\*\.jpeg\).*ext=jpg/);
  assert.match(renderStep, /fps=\$SCENE_VIDEO_FPS,setpts=N\/\(\$SCENE_VIDEO_FPS\*\$VIDEO_PLAYBACK_RATE\)\/TB,tpad=stop_mode=clone:stop_duration=\$seconds,trim=duration=\$cut_seconds,setpts=PTS-STARTPTS,tpad=stop_mode=clone:stop_duration=\$CUT_LEAD_SECONDS/);
  assert.match(renderStep, /VIDEO_OUTPUT_ARGS=\(-c:v libvpx-vp9 -deadline good -cpu-used 6 -row-mt 1 -crf "\$VIDEO_QUALITY_CRF" -b:v 0 -pix_fmt yuv444p\)/);
  assert.match(renderStep, /-progress pipe:1 -nostats .* \| report_encode_progress/);
  assert.match(renderStep, /value = 85 \+ int\(time_us \/ \(duration \* 1000000\) \* 10\)/);
  assert.match(renderStep, /AUDIO_OUTPUT_ARGS=\(-c:a libopus -b:a 160k\)/);
  assert.match(renderStep, /\[0:v\]format=yuv444p\[base\]/);
  assert.match(renderStep, /\[base\]\[wm\]overlay=0:0:format=auto,split=2\[vwebm\]\[vmp4\];\[aout\]asplit=2\[awebm\]\[amp4\]/);
  assert.match(renderStep, /L’encodage H\.264 a échoué; le WebM maître reste prioritaire/);
  assert.match(renderStep, /-video_track_timescale "\$SCENE_VIDEO_FPS" "\$output_file"/);
  assert.match(renderStep, /-t "\$OUTPUT_DURATION" -frames:v "\$TOTAL_FRAME_COUNT" render\.webm/);
  assert.match(workflow, /Content-Type: video\/webm.*--data-binary @render\.webm/);
  assert.match(renderStep, /aresample=48000,apad,atrim=duration=\$OUTPUT_DURATION/);
  assert.match(renderStep, /-i "\$AUDIO_INPUT_FILE"/);
  assert.match(workflow, /audio\/mpeg\|audio\/mp3\) audio_extension=mp3/);
  assert.match(renderStep, /scene_frame_count=\$\(ffprobe .*nb_read_frames/);
});

test('GitHub render refuses an incomplete or non-CFR encoded output before upload', () => {
  assert.ok(verifyStep, 'the output frame-count verification step must exist');
  assert.match(verifyStep, /ffprobe .*nb_read_frames/);
  assert.match(verifyStep, /actual_fps=\$\(ffprobe .*avg_frame_rate/);
  assert.match(verifyStep, /actual_frames.*expected_frames/);
  assert.match(verifyStep, /expected_fps\/1/);
  assert.match(verifyStep, /node forumforge\/scripts\/verify-watermark-render\.js --video render\.webm/);
  assert.match(rasterCheck, /meanCoverageError/);
  assert.match(rasterCheck, /glyphIou/);
  assert.match(rasterCheck, /--video/);
  assert.match(verifyStep, /webm_audio_codec.*opus/);
  assert.match(verifyStep, /compat_audio_codec.*aac/);
  assert.match(verifyStep, /ffmpeg -nostdin -v error -xerror -i render\.webm -map 0:a:0 -f null -/);
  assert.match(verifyStep, /ffmpeg -nostdin -v error -xerror -i compatible\.mp4 -map 0:a:0 -f null -/);
  assert.match(rasterCheck, /'-an'/);
});

test('cancelled or failed GitHub Actions runs release the server render job', () => {
  assert.match(workflow, /if: \$\{\{ failure\(\) \|\| cancelled\(\) \}\}/);
  assert.match(workflow, /Le rendu GitHub Actions a échoué ou a été annulé\./);
  assert.match(app, /isRenderJobActive\(asyncRenderJob\)/);
  assert.match(app, /isRenderJobStale\(status\)/);
  assert.match(app, /response\.status === 404/);
  assert.match(app, /removeItem\('forumforge-async-render-job'\)/);
});

test('compatible MP4 is independently encoded from the shared filter graph and never replaces the WebM master', () => {
  assert.match(compatibleStep, /COMPAT_VIDEO_ARGS=\(-c:v libx264 -profile:v baseline -level:v 3\.1 -preset fast -b:v 4M .* -pix_fmt yuv420p/);
  assert.match(compatibleStep, /COMPAT_AUDIO_ARGS=\(-c:a aac -b:a 128k -ar 48000 -ac 2 -movflags \+faststart\)/);
  assert.doesNotMatch(compatibleStep, /-i render\.webm/);
  assert.match(compatibleStep, /-map "\[vmp4\]" -map "\[amp4\]"/);
  assert.match(compatibleStep, /compatible\.mp4/);
  assert.match(verifyStep, /compat_frames.*expected_frames/);
  assert.match(verifyStep, /compat_codec.*h264,yuv420p/);
  assert.match(verifyStep, /if \[ -s compatible\.mp4 \]; then/);
  assert.match(verifyStep, /rm -f compatible\.mp4/);
  assert.match(workflow, /Content-Type: video\/mp4.*--data-binary @compatible\.mp4.*\/compat/);
  assert.match(workflow, /Content-Type: video\/webm.*--data-binary @render\.webm.*\/result/);
  assert.ok(workflow.indexOf('--data-binary @compatible.mp4') < workflow.indexOf('--data-binary @render.webm'));
  assert.match(workflow, /-pix_fmt yuv444p/);
});
