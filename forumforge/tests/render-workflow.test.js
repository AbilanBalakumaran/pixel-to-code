import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const workflowPath = fileURLToPath(new URL('../../.github/workflows/forumforge-render.yml', import.meta.url));
const workflow = readFileSync(workflowPath, 'utf8');
const logoOverlayPath = fileURLToPath(new URL('../../forumforge/public/branding/suki-logo-overlay.png', import.meta.url));
const bannerOverlayPath = fileURLToPath(new URL('../../forumforge/public/branding/suki-banner-overlay.png', import.meta.url));
const logoOverlay = readFileSync(logoOverlayPath);
const bannerOverlay = readFileSync(bannerOverlayPath);
const renderStep = workflow.split('      - name: Render scenes with FFmpeg\n')[1]?.split('      - name: Verify exact output frame count\n')[0] || '';
const verifyStep = workflow.split('      - name: Verify exact output frame count\n')[1]?.split('      - name: Upload result and mark complete\n')[0] || '';

test('the GitHub branding overlays are transparent PNG assets with explicit sizes', () => {
  for (const asset of [logoOverlay, bannerOverlay]) {
    assert.deepEqual([...asset.subarray(0, 8)], [137, 80, 78, 71, 13, 10, 26, 10]);
    assert.equal(asset[25], 6, 'PNG must use RGBA color type');
  }
  assert.equal(logoOverlay.readUInt32BE(16), 239);
  assert.equal(logoOverlay.readUInt32BE(20), 112);
  assert.equal(bannerOverlay.readUInt32BE(16), 1280);
  assert.equal(bannerOverlay.readUInt32BE(20), 43);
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
  assert.match(renderStep, /OVERLAY_LOGO="\$PWD\/forumforge\/public\/branding\/suki-logo-overlay\.png"/);
  assert.match(renderStep, /OVERLAY_BANNER="\$PWD\/forumforge\/public\/branding\/suki-banner-overlay\.png"/);
  assert.match(renderStep, /overlay=main_w-overlay_w-12:0/);
  assert.match(renderStep, /overlay=0:main_h-overlay_h:format=auto/);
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
  assert.match(renderStep, /-preset medium -crf "\$VIDEO_QUALITY_CRF"/);
  assert.match(renderStep, /-b:a 192k -movflags \+faststart/);
  assert.match(renderStep, /-video_track_timescale "\$SCENE_VIDEO_FPS" "\$output_file"/);
  assert.match(renderStep, /-t "\$OUTPUT_DURATION" -frames:v "\$TOTAL_FRAME_COUNT" render\.mp4/);
  assert.match(renderStep, /aresample=48000,apad,atrim=duration=\$OUTPUT_DURATION/);
  assert.match(renderStep, /scene_frame_count=\$\(ffprobe .*nb_read_frames/);
});

test('GitHub render refuses an incomplete or non-CFR encoded output before upload', () => {
  assert.ok(verifyStep, 'the output frame-count verification step must exist');
  assert.match(verifyStep, /ffprobe .*nb_read_frames/);
  assert.match(verifyStep, /actual_fps=\$\(ffprobe .*avg_frame_rate/);
  assert.match(verifyStep, /actual_frames.*expected_frames/);
  assert.match(verifyStep, /expected_fps\/1/);
});
