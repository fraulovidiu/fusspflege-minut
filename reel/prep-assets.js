#!/usr/bin/env node
/*
 * Turns assets/src/<scene>.mp4|jpg into per-scene 30fps frame sequences
 * (1080x1920 cover-crop, warm grade, gentle slow-motion) and writes
 * assets/manifest.js for reel2.html.
 *
 *   node prep-assets.js [--slow 1.6]
 */
const { spawnSync, execFileSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const args = Object.fromEntries(
  process.argv.slice(2).map((a, i, all) => a.startsWith('--') ? [a.slice(2), all[i + 1]] : null).filter(Boolean)
);
const SLOW = parseFloat(args.slow || '1.6');   // 1.6x slower = dreamy
const FPS = 30, FADE = 0.85;
const BOUNDS = [0, 3.8, 7.8, 12.6, 17.4, 22.2, 25.8, 30];
const IDS = ['s1', 's2', 's3', 's4', 's5', 's6', 's7'];

function ffmpegPath() {
  if (process.env.FFMPEG_PATH) return process.env.FFMPEG_PATH;
  for (const base of [__dirname, process.cwd()]) {
    try { return require(require.resolve('@ffmpeg-installer/ffmpeg', { paths: [base] })).path; } catch {}
  }
  return 'ffmpeg';
}
const FF = ffmpegPath();

const manifest = {};
IDS.forEach((id, i) => {
  const start = i === 0 ? 0 : BOUNDS[i] - FADE;
  const dur = BOUNDS[i + 1] - start;
  const frames = Math.ceil(dur * FPS) + 2;
  const mp4 = path.join(__dirname, 'assets/src', `${id}.mp4`);
  const jpg = path.join(__dirname, 'assets/src', `${id}.jpg`);
  const seqDir = path.join(__dirname, 'assets/seq', id);

  if (fs.existsSync(mp4)) {
    fs.rmSync(seqDir, { recursive: true, force: true });
    fs.mkdirSync(seqDir, { recursive: true });
    const vf = `setpts=${SLOW}*PTS,fps=${FPS},` +
      'scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,' +
      'eq=saturation=0.93:gamma=1.02:brightness=0.01';
    const res = spawnSync(FF, ['-y', '-i', mp4, '-vf', vf, '-frames:v', String(frames),
      '-q:v', '3', '-start_number', '0', path.join(seqDir, 'f%04d.jpg')], { stdio: ['ignore', 'ignore', 'pipe'] });
    if (res.status !== 0) { console.error(`${id}: ffmpeg failed`); console.error(res.stderr.toString().slice(-800)); return; }
    // pad with the last frame if the (slowed) clip is shorter than the scene
    let have = fs.readdirSync(seqDir).filter(f => f.endsWith('.jpg')).length;
    if (have === 0) { console.error(`${id}: no frames produced`); return; }
    const lastName = `f${String(have - 1).padStart(4, '0')}.jpg`;
    for (let f = have; f < frames; f++) {
      fs.copyFileSync(path.join(seqDir, lastName), path.join(seqDir, `f${String(f).padStart(4, '0')}.jpg`));
    }
    manifest[id] = { type: 'seq', dir: `assets/seq/${id}`, frames };
    console.log(`${id}: seq ${frames} frames (${have} real, ${frames - have} padded)`);
  } else if (fs.existsSync(jpg)) {
    manifest[id] = { type: 'img', src: `assets/src/${id}.jpg` };
    console.log(`${id}: still image (Ken Burns)`);
  } else {
    console.log(`${id}: no asset -> painted fallback`);
  }
});

fs.writeFileSync(path.join(__dirname, 'assets/manifest.js'),
  'window.REEL_ASSETS = ' + JSON.stringify(manifest, null, 2) + ';\n');
console.log('Wrote assets/manifest.js');
