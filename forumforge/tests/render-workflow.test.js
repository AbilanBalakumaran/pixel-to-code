import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const workflowPath = fileURLToPath(new URL('../../.github/workflows/forumforge-render.yml', import.meta.url));
const workflow = readFileSync(workflowPath, 'utf8');
const renderStep = workflow.split('      - name: Render scenes with FFmpeg\n')[1]?.split('      - name: Upload result and mark complete\n')[0] || '';

test('GitHub render loops the source before accelerating and caps the filtered output to the scene duration', () => {
  assert.ok(renderStep, 'the FFmpeg render step must exist');
  assert.match(renderStep, /-stream_loop -1 -i "\$file"/);
  assert.doesNotMatch(renderStep, /-stream_loop -1 -t "\$seconds" -i "\$file"/);
  assert.match(renderStep, /setpts=PTS\/\$VIDEO_PLAYBACK_RATE,trim=duration=\$cut_seconds,setpts=PTS-STARTPTS,tpad=stop_mode=clone:stop_duration=\$CUT_LEAD_SECONDS/);
  assert.match(renderStep, /-r 30 -t "\$seconds" "media\/\$index\.mp4"/);
});
