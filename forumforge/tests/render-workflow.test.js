import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const workflowPath = fileURLToPath(new URL('../../.github/workflows/forumforge-render.yml', import.meta.url));
const workflow = readFileSync(workflowPath, 'utf8');
const renderStep = workflow.split('      - name: Render scenes with FFmpeg\n')[1]?.split('      - name: Upload result and mark complete\n')[0] || '';

test('GitHub render is non-interactive, loops sources before accelerating and caps each output', () => {
  assert.ok(renderStep, 'the FFmpeg render step must exist');
  assert.match(renderStep, /ffmpeg -nostdin .* -loop 1/);
  assert.match(renderStep, /ffmpeg -nostdin .* -stream_loop -1 -i "\$input_file"/);
  assert.match(renderStep, /ffmpeg -nostdin .* -f concat/);
  assert.match(renderStep, /fps=30,format=yuv420p/);
  assert.match(renderStep, /-fps_mode cfr/);
  assert.match(renderStep, /\*\.jpg\|\*\.jpeg\).*ext=jpg/);
  assert.match(renderStep, /fps=30,setpts=N\/\(30\*\$VIDEO_PLAYBACK_RATE\)\/TB,trim=duration=\$cut_seconds,setpts=PTS-STARTPTS,tpad=stop_mode=clone:stop_duration=\$CUT_LEAD_SECONDS/);
  assert.match(renderStep, /-t "\$seconds" -fps_mode cfr .* -video_track_timescale 30 "\$output_file"/);
});
