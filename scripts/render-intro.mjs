// Renders frontend/public/intro/intro.html to docs/video/delegates-intro.mp4:
// every frame is seeked on the GSAP timeline (no dropped frames), and the
// soundtrack is synthesised from the timeline's cue list (original tones, no samples).
// Usage: QA_MODULES=/path/to/package.json node scripts/render-intro.mjs [fps]
import { createRequire } from 'node:module';
import { spawn, execFileSync } from 'node:child_process';
import { writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createFrontendServer } from '../frontend/server.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
const fps = Number(process.argv[2] || 30);
const outDir = resolve(root, 'docs/video');
const wavPath = resolve(outDir, 'delegates-intro.wav');
const mp4Path = resolve(outDir, 'delegates-intro.mp4');
const moduleRoots = [process.env.QA_MODULES, `${process.env.HOME}/.cache/delegates-render/package.json`, '/tmp/opencode/delegates-qa/package.json'].filter(Boolean);
function loadChromium() {
  for (const root of moduleRoots) for (const name of ['playwright', 'playwright-core']) {
    try { return createRequire(root)(name).chromium; } catch {}
  }
  throw new Error('Playwright not found. Install it: mkdir -p ~/.cache/delegates-render && cd ~/.cache/delegates-render && npm init -y && npm i playwright-core');
}
const chromium = loadChromium();

// ── Sound synthesis ─────────────────────────────────────────────
const RATE = 48000;

// Sound bank: earshot renders each effect once; the mixer places its loudest
// sample on the cue. Without earshot the code-synth fallbacks below are used.
const bankIds = {
  key_lead: 'pro_typing_key/blip', key_creator: 'pro_typing_key/glass', key_clerk: 'pro_typing_key/soft', key_owner: 'typing_key/light',
  pop: 'pro_pop_in/round', pop2: 'pro_pop/bloop', tick: 'pro_hover_tick/soft', tick2: 'pro_tap/knock',
  hit: 'pro_impact/short', deep: 'pro_impact/deep', wood: 'knock/wood', air: 'pro_impact/air', ding: 'pro_notify/ding_2045',
  chime: 'mallet/up4', latch: 'toggle/latch', whoosh: 'whoosh_fast/crisp', swish: 'swish/soft', riser: 'pro_riser/air_gate',
  tension: 'riser/tension', sting: 'logo_sting/soft_bloom', punch: 'cut_hit/punch', glitch: 'pro_glitch/standard',
};
function loadBank() {
  const dir = resolve(process.env.SFX_DIR || `${process.env.HOME}/.cache/delegates-intro-sfx`);
  mkdirSync(dir, { recursive: true });
  const bank = {};
  for (const [key, id] of Object.entries(bankIds)) {
    const wav = resolve(dir, `${id.replace('/', '_')}.wav`);
    try {
      if (!existsSync(wav)) execFileSync('earshot', ['sfx', 'render', id, '-o', wav, '--peak', '-1'], { stdio: 'ignore' });
      const raw = execFileSync('ffmpeg', ['-loglevel', 'error', '-i', wav, '-f', 'f32le', '-ac', '1', '-ar', String(RATE), '-'], { maxBuffer: 1 << 28 });
      const data = new Float32Array(raw.buffer, raw.byteOffset, raw.length / 4);
      let peakAt = 0; for (let i = 1; i < data.length; i++) if (Math.abs(data[i]) > Math.abs(data[peakAt])) peakAt = i;
      bank[key] = { data, peakAt };
    } catch { /* fall back to synthesis for this sound */ }
  }
  console.log(`Sound bank: ${Object.keys(bank).length}/${Object.keys(bankIds).length} effects loaded`);
  return bank;
}
function synth(duration, cues, bank = {}) {
  const n = Math.ceil((duration + 1) * RATE);
  const L = new Float32Array(n), R = new Float32Array(n);
  const add = (t0, len, fn, gain = 1, pan = 0) => {
    const s0 = Math.floor(t0 * RATE), count = Math.floor(len * RATE);
    for (let i = 0; i < count && s0 + i < n; i++) {
      if (s0 + i < 0) continue;
      const v = fn(i / RATE) * gain;
      L[s0 + i] += v * (1 - Math.max(0, pan)); R[s0 + i] += v * (1 + Math.min(0, pan));
    }
  };
  const sq = x => (Math.sin(x) >= 0 ? 1 : -1);
  const tri = x => 2 / Math.PI * Math.asin(Math.sin(x));
  const saw = x => 2 * ((x / (2 * Math.PI)) % 1) - 1;
  let seed = 7; const noise = () => { seed = (seed * 16807) % 2147483647; return seed / 1073741823.5 - 1; };
  const env = (t, a, d) => (t < a ? t / a : Math.exp(-(t - a) / d));
  const voices = { lead: [520, sq], creator: [640, sq], clerk: [260, Math.sin], vale: [300, tri], owner: [460, saw] };
  const fx = {
    blip: c => { const [f, w] = voices[c.voice] ?? voices.clerk; const fr = f * (0.94 + ((c.t * 997) % 1) * .12); add(c.t, .07, t => w(2 * Math.PI * fr * t) * env(t, .006, .03), .09); },
    pop: c => { const p = c.pitch ?? 1; add(c.t, .12, t => Math.sin(2 * Math.PI * (880 + 2600 * t) * p * t) * env(t, .004, .04), .22); },
    buzz: c => { for (const o of [0, .13]) add(c.t + o, .1, t => sq(2 * Math.PI * 165 * t) * Math.sin(2 * Math.PI * 30 * t) ** 2 * env(t, .01, .05), .1); },
    tick: c => add(c.t, .02, t => noise() * env(t, .001, .004), .12, -.3),
    tick2: c => add(c.t, .08, t => Math.sin(2 * Math.PI * 900 * t) * env(t, .002, .02), .25),
    thud: c => { add(c.t, .7, t => Math.sin(2 * Math.PI * (40 + 60 * Math.exp(-t * 18)) * t) * env(t, .003, .18), .9); add(c.t, .08, t => noise() * env(t, .001, .02), .35); },
    gavel: c => { fx.thud(c); add(c.t, .05, t => (Math.sin(2 * Math.PI * 1250 * t) + noise() * .6) * env(t, .001, .012), .45); },
    error: c => { add(c.t, .17, t => sq(2 * Math.PI * 220 * t) * env(t, .005, .09), .12); add(c.t + .17, .22, t => sq(2 * Math.PI * 175 * t) * env(t, .005, .11), .12); fx.thud({ t: c.t }); },
    ding: c => add(c.t, 1.2, t => (Math.sin(2 * Math.PI * 1046.5 * t) + .6 * Math.sin(2 * Math.PI * 1568 * t) + .25 * Math.sin(2 * Math.PI * 2093 * t)) * env(t, .003, .28), .16),
    lock: c => { add(c.t, .05, t => noise() * env(t, .001, .01), .25); add(c.t + .04, .08, t => Math.sin(2 * Math.PI * 700 * t) * env(t, .002, .03), .25); },
    whoosh: c => { let lp = 0; add(c.t, .5, t => { const k = .02 + .25 * Math.sin(Math.PI * t / .5); lp += k * (noise() - lp); return lp * Math.sin(Math.PI * t / .5); }, .55); },
    rise: c => add(c.t, .7, t => Math.sin(2 * Math.PI * (220 + 440 * t / .7) * t) * Math.sin(Math.PI * t / .7), .08),
  };
  const place = (key, t, gain = 1, pan = 0) => {
    const b = bank[key]; if (!b) return false;
    const s0 = Math.round(t * RATE) - b.peakAt;
    for (let i = 0; i < b.data.length; i++) { const j = s0 + i; if (j < 0 || j >= n) continue; const v = b.data[i] * gain; L[j] += v * (1 - Math.max(0, pan)); R[j] += v * (1 + Math.min(0, pan)); }
    return true;
  };
  const keyFor = { lead: 'key_lead', creator: 'key_creator', clerk: 'key_clerk', vale: 'key_clerk', owner: 'key_owner' };
  const real = {
    blip: c => place(keyFor[c.voice] ?? 'key_clerk', c.t, .55, c.voice === 'lead' ? -.25 : c.voice === 'creator' ? .25 : 0),
    pop: c => place((c.pitch ?? 1) > 1.1 ? 'pop2' : 'pop', c.t, .8, ((c.t * 7) % 1) - .5),
    buzz: c => { fx.buzz(c); return place('pop2', c.t, .5); },
    tick: c => place('tick', c.t, .35, -.3),
    tick2: c => place('tick2', c.t, .9),
    thud: c => { place('tension', c.t, .55); place('hit', c.t, 1); return place('punch', c.t, .8); },
    gavel: c => { place('wood', c.t, 1); return place('deep', c.t, .9); },
    error: c => { fx.error(c); return place('glitch', c.t + .05, .45); },
    ding: c => { place('chime', c.t, .5); return place('ding', c.t, .8); },
    lock: c => place('latch', c.t, .9),
    whoosh: c => place('whoosh', c.t, .7),
    rise: c => place('riser', c.t + .1, .6),
  };
  for (const c of cues) if (!real[c.kind]?.(c)) fx[c.kind]?.(c);
  place('swish', 4.6, .6); place('whoosh', 12.9, .6); place('swish', 16.8, .5); place('whoosh', 21.6, .5);
  place('swish', 29.8, .5); place('whoosh', 36.2, .5); place('sting', 44.5, .9); place('air', 34.45, .6);

  // Bed: a tense pulse under the chaos, then warm chords once the delegates arrive.
  for (let t = 4.6; t < 12.7; t += .5) add(t, .4, x => (Math.sin(2 * Math.PI * 110 * x) + .5 * Math.sin(2 * Math.PI * 220 * x) + .25 * tri(2 * Math.PI * 330 * x)) * env(x, .01, .12), .22 + (t - 4.6) * .02);
  add(4.6, 8.1, x => Math.sin(2 * Math.PI * 110 * x) * (0.2 + 0.2 * Math.sin(2 * Math.PI * (2 + x) * x)) * Math.min(1, x / 3), .05);
  const midi = m => 440 * 2 ** ((m - 69) / 12);
  // Opening: a soft pad that swells into the group-chat chaos.
  add(0, 4.8, x => [57, 64, 67, 72].reduce((s, m) => s + Math.sin(2 * Math.PI * midi(m) * x) + .25 * tri(2 * Math.PI * midi(m + 12) * x), 0) * Math.min(1, x / 1.2) * Math.min(1, (4.8 - x) / .3) * (0.6 + 0.4 * x / 4.8), .03);
  const chords = [[57, 60, 64], [53, 57, 60], [48, 52, 55], [55, 59, 62]];
  for (let t = 16.8, i = 0; t < 50; t += 2.4, i++) {
    const ch = chords[i % 4];
    add(t, 2.6, x => ch.reduce((s, m) => s + Math.sin(2 * Math.PI * midi(m) * x) + .3 * Math.sin(2 * Math.PI * midi(m + 12) * x), 0) * Math.min(1, x / .5) * Math.min(1, (2.6 - x) / .4), .022);
    add(t, 2.4, x => (Math.sin(2 * Math.PI * midi(ch[0] - 12) * x) + .4 * Math.sin(2 * Math.PI * midi(ch[0]) * x)) * env(x, .02, .9), .14);
    if (t >= 21.6) for (let k = 0; k < 8; k++) { const m = ch[k % 3] + (k > 3 ? 12 : 0); add(t + k * .3, .3, x => tri(2 * Math.PI * midi(m) * x) * env(x, .004, .09), .05, k % 2 ? .3 : -.3); }
  }
  // Fade out with the picture.
  for (let i = Math.floor(49.2 * RATE); i < n; i++) { const g = Math.max(0, 1 - (i / RATE - 49.2) / .8); L[i] *= g; R[i] *= g; }
  let peak = 0; for (let i = 0; i < n; i++) peak = Math.max(peak, Math.abs(L[i]), Math.abs(R[i]));
  const buf = Buffer.alloc(44 + n * 4);
  buf.write('RIFF', 0); buf.writeUInt32LE(36 + n * 4, 4); buf.write('WAVEfmt ', 8); buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(2, 22);
  buf.writeUInt32LE(RATE, 24); buf.writeUInt32LE(RATE * 4, 28); buf.writeUInt16LE(4, 32); buf.writeUInt16LE(16, 34); buf.write('data', 36); buf.writeUInt32LE(n * 4, 40);
  const g = .89 / (peak || 1);
  for (let i = 0; i < n; i++) { buf.writeInt16LE(Math.round(Math.tanh(L[i] * g) * 32767), 44 + i * 4); buf.writeInt16LE(Math.round(Math.tanh(R[i] * g) * 32767), 46 + i * 4); }
  return buf;
}

// ── Render ──────────────────────────────────────────────────────
mkdirSync(outDir, { recursive: true });
const server = createFrontendServer().listen(0, '127.0.0.1');
await new Promise(r => server.once('listening', r));
const base = `http://127.0.0.1:${server.address().port}`;
const home = process.env.HOME;
const candidates = [process.env.CHROMIUM_EXECUTABLE, `${home}/.cache/ms-playwright/chromium-1248/chrome-linux64/chrome`, `${home}/.cache/ms-playwright/chromium-1234/chrome-linux64/chrome`, '/usr/bin/google-chrome'].filter(Boolean);
const executablePath = candidates.find(p => existsSync(p));
const browser = await chromium.launch({ executablePath });
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
await page.goto(`${base}/intro/intro.html?render=1`);
await page.waitForFunction(() => window.introReady && window.seek);
await page.evaluate(() => window.introReady);
const { duration, cues } = await page.evaluate(() => ({ duration: window.introDuration, cues: window.introSounds }));
if (process.env.STILLS) {
  const times = process.env.STILLS.split(',').map(Number);
  const dir = process.env.STILLS_DIR || outDir;
  let f = 0;
  for (const target of times) {
    for (; f / fps <= target; f++) await page.evaluate(t => window.seek(t), f / fps);
    await page.screenshot({ path: resolve(dir, `still-${String(target).padStart(5, '0')}.jpg`), type: 'jpeg', quality: 80 });
  }
  await browser.close(); server.close();
  console.log(`Stills written to ${dir}`);
  process.exit(0);
}
writeFileSync(wavPath, synth(duration, cues, loadBank()));
console.log(`Timeline ${duration.toFixed(2)}s, ${cues.length} sound cues → ${wavPath}`);

const frames = Math.round(duration * fps);
const ff = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(fps), '-i', '-', '-i', wavPath,
  '-c:v', 'libx264', '-preset', 'medium', '-crf', '17', '-pix_fmt', 'yuv420p', '-af', 'highpass=f=45,loudnorm=I=-14:TP=-1.5:LRA=11', '-ar', '48000', '-c:a', 'aac', '-b:a', '192k', '-shortest', '-movflags', '+faststart', mp4Path], { stdio: ['pipe', 'inherit', 'inherit'] });
const done = new Promise((ok, fail) => ff.on('close', code => (code === 0 ? ok() : fail(new Error(`ffmpeg exited ${code}`)))));
for (let f = 0; f < frames; f++) {
  await page.evaluate(t => window.seek(t), f / fps);
  const jpg = await page.screenshot({ type: 'jpeg', quality: 93 });
  if (!ff.stdin.write(jpg)) await new Promise(r => ff.stdin.once('drain', r));
  if (f % 150 === 0) console.log(`frame ${f}/${frames}`);
}
ff.stdin.end();
await done;
await browser.close();
server.close();
console.log(`Wrote ${mp4Path}`);
