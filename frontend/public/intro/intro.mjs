import { avatarMarkup, setAvatarState } from '../avatars.mjs';

const gsap = window.gsap;
const $ = s => document.querySelector(s);
const sounds = [];
const cue = (t, kind, extra = {}) => sounds.push({ t: +t.toFixed(3), kind, ...extra });
const tl = gsap.timeline({ paused: true });

function scene(id, at, out) {
  tl.set(id, { visibility: 'visible' }, at).fromTo(id, { opacity: 0 }, { opacity: 1, duration: .35, ease: 'power1.out' }, at);
  if (out !== undefined) tl.to(id, { opacity: 0, duration: .3, ease: 'power1.in' }, out).set(id, { visibility: 'hidden' }, out + .3);
}

function type(el, at, { cps = 18, voice = 'clerk', caret = true } = {}) {
  const node = typeof el === 'string' ? $(el) : el;
  const text = node.dataset.text ?? node.textContent;
  const dur = text.length / cps;
  const state = { n: 0 };
  node.textContent = '';
  if (caret) tl.set(node, { '--caret': 1 }, at);
  tl.to(state, { n: text.length, duration: dur, ease: 'none', onUpdate: () => { node.textContent = text.slice(0, Math.round(state.n)); } }, at);
  if (caret) tl.set(node, { '--caret': 0 }, at + dur + .5);
  for (let i = 0; i < text.length; i += 2) if (/\S/.test(text[i])) cue(at + i / cps, 'blip', { voice });
  return at + dur;
}

function pop(el, at, sound = 'pop', from = { y: 30, scale: .92 }) {
  tl.fromTo(el, { opacity: 0, ...from }, { opacity: 1, y: 0, x: 0, scale: 1, rotation: 0, duration: .45, ease: 'back.out(1.6)' }, at);
  if (sound) cue(at, sound);
}

function stamp(el, at, sound) {
  tl.fromTo(el, { opacity: 0, scale: 2.2, rotation: -8 }, { opacity: 1, scale: 1, rotation: -3, duration: .32, ease: 'power4.in' }, at)
    .fromTo('#stage', { x: 0 }, { x: 14, duration: .05, yoyo: true, repeat: 5, ease: 'none' }, at + .3)
    .set('#stage', { x: 0 }, at + .62);
  cue(at + .3, sound);
}

const avatar = (host, kind, side) => { $(host).innerHTML = avatarMarkup(kind, side); return $(host).firstElementChild; };
const mood = (el, state, at) => tl.call(() => setAvatarState(el, state), null, at);

// 1 · Hook (0 to 4.4)
scene('#s-hook', 0, 4.3);
const h1end = type('#hook-1', .35, { cps: 17 });
type('#hook-2', h1end + .25, { cps: 15, voice: 'creator' });

// 2 · Group chat chaos (4.6 to 13)
scene('#s-chat', 4.6, 12.75);
tl.fromTo('.phone', { y: 120, scale: .92 }, { y: 0, scale: 1, duration: .6, ease: 'power3.out' }, 4.6);
const chat = [
  ['Daksh', 'trip this weekend??'], ['Harshil', "can't, work till 6", 1], ['Priya', 'next weekend then'],
  ['Daksh', 'my DBMS assignment is due monday :('], ['Sam', 'budget??'], ['Harshil', '8k max', 1],
  ['Priya', 'overnight bus to manali?'], ['Daksh', 'NO buses'], ['Sam', 'goa?'], ['Harshil', 'i have no leave', 1],
  ['Priya', 'ok what about friday'], ['Daksh', 'friday is the deadline'], ['Sam', 'guys'], ['Priya', 'hello??'],
  ['Harshil', 'let\'s just call', 1], ['Sam', 'can\'t, in class'],
];
const feed = $('#feed');
let t = 5.1, gap = .62;
const unread = { n: 0 };
chat.forEach(([who, text, me], i) => {
  const m = document.createElement('div');
  m.className = `msg${me ? ' me' : ''}`;
  m.innerHTML = `<b>${who}</b>${text}`;
  feed.append(m);
  tl.fromTo(m, { opacity: 0, y: 26, scale: .96 }, { opacity: 1, y: 0, scale: 1, duration: .22, ease: 'back.out(2)' }, t);
  cue(t, i % 3 === 2 ? 'buzz' : 'pop', { pitch: 1 + (i % 4) * .08 });
  t += gap;
  gap = Math.max(.16, gap * .86);
});
const feedEnd = t;
tl.to(unread, { n: 47, duration: feedEnd - 5.1, ease: 'power2.in', onUpdate: () => { $('#unread').textContent = Math.round(unread.n); } }, 5.1)
  .to(unread, { n: 312, duration: 12.6 - feedEnd, ease: 'power3.in', onUpdate: () => { $('#unread').textContent = Math.round(unread.n); } }, feedEnd);
const toastText = [['Priya', 'is anyone booking??'], ['Sam', 'wait which dates'], ['Daksh', 'not sunday evening pls'], ['Harshil', 'too expensive'], ['Priya', 'vote: hills or beach'], ['Sam', '???'], ['Daksh', 'ok forget it'], ['Harshil', 'let\'s plan later'], ['Priya', 'guys pls'], ['Sam', 'missed call'], ['Daksh', 'seen ✓✓'], ['Priya', '(312 unread)']];
const spots = [[80, 120], [1400, 90], [120, 640], [1380, 560], [260, 380], [1260, 330], [60, 880], [1440, 820], [330, 120], [1180, 760], [190, 520], [1330, 180]];
toastText.forEach(([who, text], i) => {
  const box = document.createElement('div');
  box.className = 'toast';
  box.innerHTML = `<b>${who}</b>${text}`;
  box.style.left = `${spots[i][0]}px`;
  box.style.top = `${spots[i][1]}px`;
  $('#toasts').append(box);
  const at = feedEnd - .3 + i * Math.max(.09, .3 - i * .02);
  tl.fromTo(box, { opacity: 0, scale: .6, rotation: (i % 2 ? 6 : -6) }, { opacity: 1, scale: 1, rotation: (i % 2 ? 2 : -2), duration: .2, ease: 'back.out(2)' }, at);
  cue(at, i % 2 ? 'buzz' : 'pop', { pitch: 1.1 + (i % 3) * .1 });
});
tl.to('#s-chat', { filter: 'blur(0px)', duration: .01 }, 4.6)
  .fromTo('.phone', { rotation: 0 }, { rotation: 1.2, x: 8, duration: .07, yoyo: true, repeat: 13, ease: 'none' }, 11.5)
  .to('#s-chat', { filter: 'blur(6px)', duration: .4 }, 12.3)
  .fromTo('#flash', { opacity: .0 }, { opacity: .55, duration: .06, yoyo: true, repeat: 1 }, 12.72);
for (let s = 5; s < 12.6; s += .5) cue(s, 'tick');

// 3 · 312 messages, 0 plans (12.9 to 16.7)
scene('#s-count', 12.9, 16.6);
const counter = { n: 0 };
tl.fromTo('.count-line:first-child', { y: 40, opacity: 0 }, { y: 0, opacity: 1, duration: .4 }, 12.95)
  .to(counter, { n: 312, duration: .9, ease: 'power2.out', onUpdate: () => { $('#count-num').textContent = Math.round(counter.n); } }, 12.95);
for (let s = 12.95; s < 13.85; s += .07) cue(s, 'blip', { voice: 'clerk' });
stamp('#zero', 14.25, 'thud');
tl.fromTo('#familiar', { opacity: 0, y: 14 }, { opacity: 1, y: 0, duration: .5 }, 15.2);
cue(15.2, 'whoosh');

// 4 · Everyone has limits (16.8 to 21.5)
scene('#s-limits', 16.8, 21.4);
tl.fromTo('#limits-title', { opacity: 0, y: 30 }, { opacity: 1, y: 0, duration: .5 }, 16.9);
document.querySelectorAll('.chip').forEach((chip, i) => pop(chip, 17.6 + i * .42, 'lock', { x: i % 2 ? 60 : -60, scale: .9 }));
tl.fromTo('#limits-sub', { opacity: 0 }, { opacity: 1, duration: .5 }, 19.7);

// 5 · The turn: AIs do the arguing (21.6 to 29.7)
scene('#s-turn', 21.6, 29.6);
const gpt = avatar('#av-gpt', 'gpt', 'left');
const claude = avatar('#av-claude', 'claude', 'right');
tl.fromTo('#turn-title', { opacity: 0, y: 30 }, { opacity: 1, y: 0, duration: .5 }, 21.7);
cue(21.7, 'rise');
pop('#gpt', 22.4, 'whoosh', { x: -400, scale: 1 });
pop('#claude', 22.7, 'whoosh', { x: 400, scale: 1 });
pop('#clerk', 23.0, 'pop', { y: -60, scale: .8 });
mood(gpt, 'speaking', 23.9); pop('#b1', 23.85, null, { y: 20, scale: .96 });
for (let s = 23.9; s < 25.2; s += .11) cue(s, 'blip', { voice: 'lead' });
mood(gpt, 'idle', 25.3); mood(claude, 'objecting', 25.6);
stamp('#st1', 25.55, 'error');
tl.to(['#b1', '#st1'], { opacity: 0, duration: .25 }, 26.45);
mood(claude, 'speaking', 26.6); pop('#b2', 26.55, null, { y: 20, scale: .96 });
for (let s = 26.6; s < 27.8; s += .11) cue(s, 'blip', { voice: 'creator' });
mood(claude, 'idle', 28.0);
stamp('#st2', 28.25, 'ding');
mood(gpt, 'pleased', 28.6); mood(claude, 'pleased', 28.6);

// 6 · The rules and the lock (29.8 to 36.1)
scene('#s-rules', 29.8, 36.0);
['#r1', '#r2', '#r3'].forEach((id, i) => { tl.fromTo(id, { opacity: 0, x: -60 }, { opacity: 1, x: 0, duration: .5, ease: 'power3.out' }, 30.0 + i * .9); cue(30.0 + i * .9, 'whoosh'); });
pop('#ok1', 32.9, 'ding', { y: 20 });
pop('#ok2', 33.4, 'ding', { y: 20 });
stamp('#locked', 34.15, 'gavel');
tl.fromTo('#flash', { opacity: 0 }, { opacity: .35, duration: .05, yoyo: true, repeat: 1 }, 34.45);

// 7 · Not just trips (36.2 to 44.1)
scene('#s-any', 36.2, 44.0);
tl.fromTo('#any-title', { opacity: 0, y: 30 }, { opacity: 1, y: 0, duration: .5 }, 36.3);
cue(36.3, 'whoosh');
tl.fromTo('.slot-line', { opacity: 0 }, { opacity: 1, duration: .3 }, 37.0);
const words = [...document.querySelectorAll('.word')];
words.forEach((w, i) => {
  const at = 37.1 + i * .62;
  tl.fromTo(w, { opacity: 0, y: 50 }, { opacity: 1, y: 0, duration: .22, ease: 'power3.out' }, at);
  if (i < words.length - 1) tl.to(w, { opacity: 0, y: -50, duration: .2, ease: 'power3.in' }, at + .45);
  cue(at, i === words.length - 1 ? 'ding' : 'tick2');
});
const crew = [['gpt', 'You', 'GPT'], ['claude', 'Priya', 'Claude'], ['gpt', 'Sam', 'GPT', 140], ['claude', 'Arjun', 'Claude', 200], ['gpt', 'Zoe', 'GPT', 280]];
crew.forEach(([kind, name, model, hue], i) => {
  const m = document.createElement('div');
  m.className = 'member';
  m.innerHTML = `<div class="av"></div><b>${name}</b><span>${model} advocate</span>`;
  $('#crew').append(m);
  m.querySelector('.av').innerHTML = avatarMarkup(kind, i % 2 ? 'right' : 'left');
  if (hue) m.querySelector('.av').style.filter = `hue-rotate(${hue}deg)`;
  pop(m, 41.0 + i * .2, 'pop', { y: 60, scale: .7 });
  mood(m.querySelector('.advocate-avatar'), 'speaking', 41.3 + i * .2);
  mood(m.querySelector('.advocate-avatar'), 'pleased', 42.6);
});
tl.fromTo('#any-sub', { opacity: 0 }, { opacity: 1, duration: .5 }, 42.3);

// 8 · Title (44.2 to 50)
scene('#s-title', 44.2);
pop('.seal', 44.35, 'gavel', { scale: 0, rotation: -90 });
tl.fromTo('.title', { opacity: 0, letterSpacing: '20px' }, { opacity: 1, letterSpacing: '-9px', duration: .9, ease: 'power3.out' }, 44.7);
cue(44.7, 'rise');
tl.fromTo('.tagline', { opacity: 0, y: 20 }, { opacity: 1, y: 0, duration: .6 }, 45.6)
  .fromTo('.built', { opacity: 0 }, { opacity: 1, duration: .6 }, 46.5)
  .to('#stage', { opacity: 0, duration: .8 }, 49.2)
  .set({}, {}, 50);

// Frame-exact rendering: CSS animations (avatar bobs, mood changes) follow the seek clock too.
const born = new WeakMap();
let clock = 0;
function syncCss() {
  for (const a of document.getAnimations()) {
    if (a instanceof CSSAnimation || a instanceof CSSTransition) {
      if (!born.has(a)) born.set(a, clock);
      a.pause();
      a.currentTime = Math.max(0, (clock - born.get(a)) * 1000);
    }
  }
}
window.introDuration = tl.duration();
window.introSounds = sounds.sort((a, b) => a.t - b.t);
window.seek = time => { clock = time; tl.seek(time, false); syncCss(); };
window.introReady = document.fonts.ready.then(() => true);
if (!new URLSearchParams(location.search).has('render')) {
  document.fonts.ready.then(() => tl.play(0));
}
