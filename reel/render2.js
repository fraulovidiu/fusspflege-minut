#!/usr/bin/env node
/*
 * Renders reel2.html (marketing edit) frame-by-frame and encodes a
 * 1080x1920 H.264 MP4 with a soft evolving ambient pad (no TTS).
 *
 *   node render2.js [--fps 30] [--crf 17] [--out fusspflege-minut-marketing-reel.mp4]
 */
const { execFileSync, spawnSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const args = Object.fromEntries(
  process.argv.slice(2).map((a, i, all) => a.startsWith('--') ? [a.slice(2), all[i + 1]] : null).filter(Boolean)
);
const FPS = parseInt(args.fps || '30', 10);
const CRF = args.crf || '17';
const DUR = 30;
const FRAMES = FPS * DUR;
const OUT = path.resolve(__dirname, args.out || 'fusspflege-minut-marketing-reel.mp4');

function resolveFfmpeg() {
  if (process.env.FFMPEG_PATH) return process.env.FFMPEG_PATH;
  for (const base of [__dirname, process.cwd()]) {
    try { return require(require.resolve('@ffmpeg-installer/ffmpeg', { paths: [base] })).path; } catch {}
  }
  return 'ffmpeg';
}
function resolvePlaywright() {
  try { return require('playwright'); } catch {}
  const globalRoot = execFileSync('npm', ['root', '-g']).toString().trim();
  return require(path.join(globalRoot, 'playwright'));
}

(async () => {
  const ffmpeg = resolveFfmpeg();
  const { chromium } = resolvePlaywright();
  const framesDir = fs.mkdtempSync(path.join(os.tmpdir(), 'reel2-frames-'));

  console.log(`Rendering ${FRAMES} frames @ ${FPS} fps -> ${framesDir}`);
  const browser = await chromium.launch({
    args: ['--force-color-profile=srgb', '--disable-lcd-text', '--hide-scrollbars'],
  });
  const page = await browser.newPage({ viewport: { width: 1080, height: 1920 }, deviceScaleFactor: 1 });
  await page.goto('file://' + path.join(__dirname, 'reel2.html') + '#render');
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(300);

  const stage = page.locator('#stage');
  const t0 = Date.now();
  for (let f = 0; f < FRAMES; f++) {
    await page.evaluate(t => window.seekAsync(t), f / FPS);
    await stage.screenshot({
      path: path.join(framesDir, `f${String(f).padStart(4, '0')}.jpg`),
      type: 'jpeg', quality: 95,
    });
    if (f % 60 === 0) console.log(`  frame ${f}/${FRAMES} (${((Date.now() - t0) / 1000).toFixed(0)}s)`);
  }
  await browser.close();
  console.log('Frames done, encoding...');

  // Evolving ambient pad: A-major drone easing into D-major at ~15s,
  // right channel slightly detuned for width, plus quiet pink "air".
  const envA = 'max(0\\,min(1\\,(16-t)/3))';
  const envD = 'max(0\\,min(1\\,(t-13)/3))';
  const chord = (fs2, env) => fs2.map(([f, a], k) =>
    `${a}*sin(2*PI*${f}*t)*(0.8+0.2*sin(2*PI*${(0.041 + k * 0.013).toFixed(3)}*t+${k}))*${env}`
  ).join('+');
  const A = [[110, 0.05], [164.81, 0.04], [220, 0.036], [277.18, 0.018], [329.63, 0.026]];
  const D = [[110, 0.04], [146.83, 0.045], [220, 0.034], [293.66, 0.022], [369.99, 0.02]];
  const det = fs2 => fs2.map(([f, a]) => [f + 0.4, a]);
  const padL = chord(A, envA) + '+' + chord(D, envD);
  const padR = chord(det(A), envA) + '+' + chord(det(D), envD);

  const ff = [
    '-y',
    '-framerate', String(FPS), '-i', path.join(framesDir, 'f%04d.jpg'),
    '-f', 'lavfi', '-i', `aevalsrc=exprs='${padL}|${padR}':s=44100:d=${DUR}`,
    '-f', 'lavfi', '-i', `anoisesrc=colour=pink:amplitude=0.012:seed=7:d=${DUR}`,
    '-filter_complex',
    '[1:a]lowpass=f=950[pad];' +
    '[2:a]lowpass=f=500,volume=0.5[air];' +
    `[pad][air]amix=inputs=2:duration=first,afade=t=in:d=2.2,afade=t=out:st=${DUR - 3}:d=3[a]`,
    '-map', '0:v', '-map', '[a]',
    '-c:v', 'libx264', '-preset', 'slow', '-crf', CRF,
    '-pix_fmt', 'yuv420p', '-profile:v', 'high', '-level', '4.2',
    '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709',
    '-c:a', 'aac', '-b:a', '160k',
    '-movflags', '+faststart',
    '-r', String(FPS), '-t', String(DUR),
    OUT,
  ];
  const res = spawnSync(ffmpeg, ff, { stdio: ['ignore', 'inherit', 'pipe'] });
  if (res.status !== 0) {
    console.error(res.stderr.toString().split('\n').slice(-25).join('\n'));
    process.exit(1);
  }
  fs.rmSync(framesDir, { recursive: true, force: true });
  console.log(`Done: ${OUT} (${(fs.statSync(OUT).size / 1e6).toFixed(1)} MB)`);
})().catch(e => { console.error(e); process.exit(1); });
