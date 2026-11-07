#!/usr/bin/env node
// Adds an ElevenLabs voiceover to docs/video/delegates-intro.mp4 without re-rendering frames.
// Each line is cached by voice + text, so re-runs only pay for lines that changed.
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const src = resolve(root, 'docs/video/delegates-intro.mp4');
const out = resolve(root, 'docs/video/delegates-intro-vo.mp4');
const cacheDir = process.env.VO_CACHE || `${process.env.HOME}/.cache/delegates-intro-vo`;

const voice = process.env.VO_VOICE || 'nPczCjzI2devNBz1zQrb';
const model = process.env.VO_MODEL || 'eleven_multilingual_v2';
const settings = { stability: 0.45, similarity_boost: 0.8, style: 0.35, use_speaker_boost: true, speed: 1.0 };

// at = when the line starts; by = the latest it should finish (next visual beat).
const lines = [
  { at: 0.5, by: 4.4, text: 'Ever tried planning a trip with your friends?' },
  { at: 5.6, by: 12.6, text: 'Hundreds of messages. A dozen opinions. And somebody is always busy.' },
  { at: 15.25, by: 16.7, text: 'Sound familiar?' },
  { at: 16.9, by: 21.5, text: 'Everyone has limits. And no group chat can juggle them all.' },
  { at: 21.8, by: 24.6, text: 'So what if your AIs did the arguing for you?' },
  { at: 29.9, by: 34.6, text: 'Each AI fights for its person. A clerk checks every plan. Only humans sign off.' },
  { at: 36.35, by: 37.2, text: 'Not just trips.' },
  { at: 40.15, by: 41.1, text: 'Anything.' },
  { at: 41.2, by: 44.1, text: 'Everyone in the group gets their own advocate.' },
  { at: 44.8, by: 45.6, text: 'Delegates.' },
  { at: 45.7, by: 49.0, text: 'Your AIs negotiate. You decide.' },
];

function apiKey() {
  if (process.env.ELEVENLABS_API_KEY) return process.env.ELEVENLABS_API_KEY;
  const env = resolve(root, '.env.local');
  const m = existsSync(env) && readFileSync(env, 'utf8').match(/^ELEVENLABS_API_KEY=(.+)$/m);
  if (!m) throw new Error('Set ELEVENLABS_API_KEY or add it to .env.local');
  return m[1].trim().replace(/^['"]|['"]$/g, '');
}

async function speak(line, i) {
  const key = createHash('sha1').update(JSON.stringify([voice, model, settings, line.text])).digest('hex').slice(0, 16);
  const file = resolve(cacheDir, `${key}.mp3`);
  if (!existsSync(file)) {
    const res = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${voice}?output_format=mp3_44100_128`, {
      method: 'POST',
      headers: { 'xi-api-key': apiKey(), 'content-type': 'application/json' },
      body: JSON.stringify({
        text: line.text,
        model_id: model,
        voice_settings: settings,
        previous_text: lines[i - 1]?.text,
        next_text: lines[i + 1]?.text,
      }),
    });
    if (!res.ok) throw new Error(`ElevenLabs ${res.status}: ${(await res.text()).slice(0, 300)}`);
    writeFileSync(file, Buffer.from(await res.arrayBuffer()));
  }
  return file;
}

// Trim leading/trailing silence so `at` is when the voice actually starts.
const trim = 'silenceremove=start_periods=1:start_threshold=-45dB:start_silence=0.02,areverse,silenceremove=start_periods=1:start_threshold=-45dB:start_silence=0.05,areverse';
function trimmed(mp3) {
  const wav = mp3.replace(/\.mp3$/, '.trim.wav');
  if (!existsSync(wav)) execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', mp3, '-af', trim, '-ar', '48000', '-ac', '1', wav]);
  return wav;
}
const seconds = f => Number(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', f]).toString());

mkdirSync(cacheDir, { recursive: true });
const files = [];
for (const [i, line] of lines.entries()) files.push(trimmed(await speak(line, i)));
const lengths = files.map(seconds);

lines.forEach((l, i) => {
  const end = l.at + lengths[i];
  const flag = end > l.by + 0.15 ? `  ⚠ runs ${(end - l.by).toFixed(2)}s past ${l.by}` : '';
  console.log(`${l.at.toFixed(2).padStart(6)} → ${end.toFixed(2).padStart(6)}  ${l.text}${flag}`);
});

const inputs = files.flatMap(f => ['-i', f]);
const voiceChain = files.map((_, i) =>
  `[${i + 1}:a]aformat=channel_layouts=mono,adelay=${Math.round(lines[i].at * 1000)}:all=1[v${i}]`).join(';');
const filter = [
  voiceChain,
  `${files.map((_, i) => `[v${i}]`).join('')}amix=inputs=${files.length}:normalize=0,`
    + 'highpass=f=80,equalizer=f=250:t=q:w=1:g=-2,equalizer=f=3500:t=q:w=1:g=2.5,'
    + 'acompressor=threshold=-20dB:ratio=3:attack=5:release=120:makeup=3,'
    + 'aformat=channel_layouts=stereo,apad,asplit=2[vo][key]',
  '[0:a]aresample=48000,volume=-3dB[bed]',
  '[bed][key]sidechaincompress=threshold=0.02:ratio=6:attack=40:release=450:makeup=1[ducked]',
  '[ducked][vo]amix=inputs=2:duration=first:normalize=0:weights=1 1.15,loudnorm=I=-14:TP=-1.5:LRA=11[a]',
].join(';');

// STEMS=dir also writes the ducked music and the voice alone, for checking the balance.
if (process.env.STEMS) {
  const stems = filter.replace('[ducked][vo]amix', '[ducked]asplit[d1][d2];[vo]atrim=end=50,asplit[o1][o2];[d1][o1]amix');
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', src, ...inputs, '-filter_complex', stems,
    '-map', '[d2]', resolve(process.env.STEMS, 'bed.wav'), '-map', '[o2]', resolve(process.env.STEMS, 'vo.wav'), '-map', '[a]', '-f', 'null', '-'], { stdio: 'inherit' });
}

execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', src, ...inputs, '-filter_complex', filter,
  '-map', '0:v', '-map', '[a]', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k', '-ar', '48000', '-movflags', '+faststart', out], { stdio: 'inherit' });
console.log(`Wrote ${out}`);
