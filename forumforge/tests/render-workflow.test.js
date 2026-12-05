import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const workflowPath = fileURLToPath(new URL('../../.github/workflows/forumforge-render.yml', import.meta.url));
const workflow = readFileSync(workflowPath, 'utf8');
const renderStep = workflow.split('      - name: Render scenes with FFmpeg\n')[1]?.split('      - name: Upload result and mark complete\n')[0] || '';

test('GitHub render bounds looped sources, pads each cut and writes exact contiguous CFR frame counts', () => {
  assert.ok(renderStep, 'the FFmpeg render step must exist');
  assert.match(renderStep, /ffmpeg -nostdin .* -loop 1/);
  assert.match(renderStep, /-stream_loop -1 -t "\$source_seconds" -i "\$input_file"/);
  assert.match(renderStep, /ffmpeg -nostdin .* -f concat/);
  assert.match(renderStep, /frame_count=.*int\(seconds \* fps \+ 0\.999999\)/);
  assert.match(renderStep, /-frames:v "\$frame_count"/);
  assert.match(workflow, /\.manifest\.scenes\[\] \| \[\.seconds, \.videoUrl, \.motion\] \| @tsv/);
  assert.match(renderStep, /while IFS=\$'\\t' read -r seconds video_url motion/);
  assert.match(renderStep, /source_seconds=.*cut \* rate \+ lead/);
  assert.match(renderStep, /tpad=stop_mode=clone:stop_duration=\$CUT_LEAD_SECONDS/);
  assert.match(renderStep, /zoom_expression="1\.05\+0\.09\*\$motion_ease"/);
  assert.match(renderStep, /zoom-out\) zoom_expression="1\.14-0\.09\*\$motion_ease"/);
  assert.match(renderStep, /pan-left\) zoom_expression=1\.1/);
  assert.match(renderStep, /drift-down\) zoom_expression=1\.1/);
  assert.match(renderStep, /motion_filter="zoompan=z='\$zoom_expression'/);
  assert.match(renderStep, /trim=end_frame=\$frame_count,setpts=N\/\(\$SCENE_VIDEO_FPS\*TB\),format=yuv420p/);
  assert.match(renderStep, /-fps_mode cfr/);
  assert.match(renderStep, /\*\.jpg\|\*\.jpeg\).*ext=jpg/);
  assert.match(renderStep, /fps=\$SCENE_VIDEO_FPS,setpts=N\/\(\$SCENE_VIDEO_FPS\*\$VIDEO_PLAYBACK_RATE\)\/TB,trim=duration=\$cut_seconds,setpts=PTS-STARTPTS,tpad=stop_mode=clone:stop_duration=\$CUT_LEAD_SECONDS/);
  assert.match(renderStep, /-preset medium -crf "\$VIDEO_QUALITY_CRF"/);
  assert.match(renderStep, /-b:a 192k -movflags \+faststart/);
  assert.match(renderStep, /-video_track_timescale "\$SCENE_VIDEO_FPS" "\$output_file"/);
});
