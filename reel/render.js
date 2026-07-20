#!/usr/bin/env node
/*
 * Renders reel.html frame-by-frame with headless Chromium and encodes
 * a 1080x1920 H.264 MP4 with a soft generated ambient pad (no TTS).
 *
 *   node render.js [--fps 30] [--crf 17] [--out fusspflege-minut-reel.mp4]
 *
 * Requires: playwright (global install ok), an ffmpeg with libx264+aac
 * (path via $FFMPEG_PATH or resolvable @ffmpeg-installer/ffmpeg).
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
const OUT = path.resolve(__dirname, args.out || 'fusspflege-minut-reel.mp4');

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
  const framesDir = fs.mkdtempSync(path.join(os.tmpdir(), 'reel-frames-'));

  console.log(`Rendering ${FRAMES} frames @ ${FPS} fps -> ${framesDir}`);
  const browser = await chromium.launch({
    args: ['--force-color-profile=srgb', '--disable-lcd-text', '--hide-scrollbars'],
  });
  const page = await browser.newPage({ viewport: { width: 1080, height: 1920 }, deviceScaleFactor: 1 });
  await page.goto('file://' + path.join(__dirname, 'reel.html') + '#render');
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(300);

  const stage = page.locator('#stage');
  const t0 = Date.now();
  for (let f = 0; f < FRAMES; f++) {
    await page.evaluate(t => window.seek(t), f / FPS);
    await stage.screenshot({
      path: path.join(framesDir, `f${String(f).padStart(4, '0')}.jpg`),
      type: 'jpeg', quality: 95,
    });
    if (f % 60 === 0) {
      const el = ((Date.now() - t0) / 1000).toFixed(0);
      console.log(`  frame ${f}/${FRAMES} (${el}s elapsed)`);
    }
  }
  await browser.close();
  console.log('Frames done, encoding...');

  // Soft ambient pad: open-fifth drone in A with slow amplitude LFOs,
  // slightly detuned right channel for width, plus quiet pink-noise "air".
  const padL =
    '0.050*sin(2*PI*110*t)*(0.80+0.20*sin(2*PI*0.047*t))' +
    '+0.040*sin(2*PI*164.81*t)*(0.80+0.20*sin(2*PI*0.073*t+1.1))' +
    '+0.036*sin(2*PI*220*t)*(0.80+0.20*sin(2*PI*0.059*t+2.2))' +
    '+0.018*sin(2*PI*277.18*t)*(0.75+0.25*sin(2*PI*0.031*t+0.4))' +
    '+0.026*sin(2*PI*329.63*t)*(0.75+0.25*sin(2*PI*0.041*t+0.7))' +
    '+0.016*sin(2*PI*440*t)*(0.70+0.30*sin(2*PI*0.089*t+1.9))';
  const padR =
    '0.050*sin(2*PI*110.35*t)*(0.80+0.20*sin(2*PI*0.051*t+0.9))' +
    '+0.040*sin(2*PI*165.15*t)*(0.80+0.20*sin(2*PI*0.067*t+2.0))' +
    '+0.036*sin(2*PI*220.45*t)*(0.80+0.20*sin(2*PI*0.055*t+0.3))' +
    '+0.018*sin(2*PI*277.6*t)*(0.75+0.25*sin(2*PI*0.037*t+1.6))' +
    '+0.026*sin(2*PI*330.1*t)*(0.75+0.25*sin(2*PI*0.045*t+2.5))' +
    '+0.016*sin(2*PI*440.7*t)*(0.70+0.30*sin(2*PI*0.083*t+0.6))';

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
  const mb = (fs.statSync(OUT).size / 1e6).toFixed(1);
  console.log(`Done: ${OUT} (${mb} MB)`);
})().catch(e => { console.error(e); process.exit(1); });
