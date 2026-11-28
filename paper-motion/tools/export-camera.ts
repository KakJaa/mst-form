// Exports the per-frame camera pose (shared with the renderer) for audio perspective/panning.
import {writeFileSync} from 'fs';
import {cameraAt} from '../src/scene/camera';
import {SAMPLE_FRAMES} from '../src/timeline';
const rows = Array.from({length: SAMPLE_FRAMES}, (_, f) => {
  const c = cameraAt(f);
  return {f, pos: [c.pos.x, c.pos.y, c.pos.z], look: [c.look.x, c.look.y, c.look.z]};
});
writeFileSync('audio_tools/camera_path.json', JSON.stringify(rows));
console.log('wrote', rows.length, 'frames');
