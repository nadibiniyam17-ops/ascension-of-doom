// Sound effects are one packed WAV made in tools/audio (assets/sfx.wav); the theme is played from
// code (music.js). If the pack fails to load, the effects fall back to the tones synthesised below.
import { SFX_ATLAS } from './sfx-atlas.js';
import { createPlayer } from './music.js';
import { createAmbience } from './ambience.js';

// The composed theme (music.js) is off unless it is switched on in Settings.
let musicOn = false;
let ac = null;
let master = null;
let sfxBus = null;
let musicBus = null;
let windGain = null;
let noise = null;
let muted = false;
let hostMuted = false;
let player = null;
let amb = null;
let birdsTarget = 1;
let zoneStorm = 0;
let nearStorm = 0;
let clips = null;
let windFilter = null;

export function unlock() {
  if (ac) {
    if (ac.state === 'suspended') ac.resume().catch(() => {});
    return;
  }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ac = new AC();
  master = ac.createGain();
  master.connect(ac.destination);
  sfxBus = ac.createGain();
  sfxBus.gain.value = 0.5;
  sfxBus.connect(master);
  musicBus = ac.createGain();
  musicBus.gain.value = 0.45;
  musicBus.connect(master);
  noise = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
  const data = noise.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;

  const src = ac.createBufferSource();
  src.buffer = noise;
  src.loop = true;
  const f = ac.createBiquadFilter();
  f.type = 'bandpass';
  f.frequency.value = 500;
  f.Q.value = 0.6;
  windFilter = f;
  windGain = ac.createGain();
  windGain.gain.value = 0;
  src.connect(f).connect(windGain).connect(sfxBus);
  src.start();
  // A slow swell in the wind so it breathes instead of hissing.
  const lfo = ac.createOscillator();
  const lfoDepth = ac.createGain();
  lfo.frequency.value = 0.13;
  lfoDepth.gain.value = 180;
  lfo.connect(lfoDepth).connect(f.frequency);
  lfo.start();

  apply();
  musicBus.gain.value = musicOn ? 0.45 : 0;
  if (musicOn) startMusic();
  amb = createAmbience(ac, sfxBus, noise);
  amb.set(birdsTarget, Math.max(zoneStorm, nearStorm));
  let last = ac.currentTime;
  setInterval(() => {
    if (ac.state !== 'running') return;
    if (player && musicOn) player.tick();
    const now = ac.currentTime;
    const s = amb.tick(Math.min(0.5, now - last), now);
    last = now;
    if (amb.thunderDue(0.1, s)) sfx('thunder');
  }, 100);
  loadClips();
}

// Fetches the packed effects once and cuts it into one AudioBuffer per clip.
function loadClips() {
  fetch('assets/sfx.wav')
    .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error('sfx'))))
    .then((b) => ac.decodeAudioData(b))
    .then((all) => {
      const d = all.getChannelData(0);
      const out = {};
      for (const [name, [a, b]] of Object.entries(SFX_ATLAS)) {
        const i0 = Math.floor(a * all.sampleRate);
        const i1 = Math.floor(b * all.sampleRate);
        const buf = ac.createBuffer(1, i1 - i0, all.sampleRate);
        buf.copyToChannel(d.subarray(i0, i1), 0);
        out[name] = buf;
      }
      clips = out;
    })
    .catch(() => { clips = null; });
}

function clip(name, gain = 1, rate = 1, jitter = 0.05, delay = 0) {
  const buf = clips[name];
  if (!buf) return false;
  const s = ac.createBufferSource();
  s.buffer = buf;
  s.playbackRate.value = rate * (1 + (Math.random() * 2 - 1) * jitter);
  const g = ac.createGain();
  g.gain.value = gain;
  s.connect(g).connect(sfxBus);
  s.start(ac.currentTime + delay);
  return true;
}
const pick = (...names) => names[Math.floor(Math.random() * names.length)];

let volume = 1;
function apply() {
  if (master) master.gain.value = muted || hostMuted ? 0 : 0.8 * volume;
}
function startMusic() {
  if (!player) {
    player = createPlayer(ac, musicBus);
    player.setZone(zoneNow);
  }
  player.start(ac.currentTime);
}
// The theme on or off, from the settings. It fades rather than cutting off mid-note.
export function setMusic(on) {
  musicOn = !!on;
  if (!ac) return;
  musicBus.gain.setTargetAtTime(musicOn ? 0.45 : 0, ac.currentTime, 0.4);
  if (musicOn) startMusic();
}
// 0 to 1, from the settings.
export function setVolume(v) { volume = Math.max(0, Math.min(1, v)); apply(); }
export function status() { return { state: ac ? ac.state : 'none', clips: clips ? Object.keys(clips).length : 0 }; }
export function setMuted(v) { muted = v; apply(); }
export function setHostMuted(v) { hostMuted = v; apply(); }
let zoneNow = 0;
export function setZone(z) {
  zoneNow = z;
  player?.setZone(z);
  // Sunny zones have birds, the last one has the storm.
  birdsTarget = [1, 0.5, 0][Math.max(0, Math.min(2, Math.round(z)))];
  zoneStorm = [0, 0.12, 0.85][Math.max(0, Math.min(2, Math.round(z)))];
  amb?.set(birdsTarget, Math.max(zoneStorm, nearStorm));
}
// 0..1: how close the rising storm is. It darkens the sound in any zone.
export function setStorm(near) {
  nearStorm = near * 0.9;
  amb?.set(birdsTarget, Math.max(zoneStorm, nearStorm));
}
export function suspend(v) {
  if (!ac) return;
  if (v) ac.suspend().catch(() => {});
  else ac.resume().catch(() => {});
}
// How hard the wind blows right now, 0 to 1 and a bit. It sets both how loud and how high the howl is,
// so a calm is quiet and low and a slam is loud and shrill.
let windSet = -1;
let windAt = -1;
export function setWind(level) {
  if (!windGain) return;
  // Called every frame: only schedule a change when the wind has really moved, so the
  // automation list does not grow by sixty entries a second for as long as the game runs.
  if (Math.abs(level - windSet) < 0.02) return;
  const t = ac.currentTime;
  // The filter glides over 120 ms or more, so 20 updates a second sound the same and cost far less.
  if (t - windAt < 0.05) return;
  windAt = t;windSet = level;
  windGain.gain.setTargetAtTime(Math.pow(Math.min(1.4, level), 1.3) * 0.5, t, 0.12);
  if (windFilter) {
    windFilter.frequency.setTargetAtTime(380 + Math.min(1.4, level) * 1000, t, 0.15);
    windFilter.Q.setTargetAtTime(0.6 + Math.min(1, level) * 1.4, t, 0.2);
  }
}

function tone(bus, type, f0, f1, dur, vol, at) {
  const t = at ?? ac.currentTime;
  const o = ac.createOscillator();
  const g = ac.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f0, t);
  if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(bus);
  o.start(t);
  o.stop(t + dur + 0.02);
}

function burst(freq, dur, vol, type = 'lowpass') {
  const t = ac.currentTime;
  const s = ac.createBufferSource();
  s.buffer = noise;
  const f = ac.createBiquadFilter();
  f.type = type;
  f.frequency.value = freq;
  const g = ac.createGain();
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  s.connect(f).connect(g).connect(sfxBus);
  s.start(t, Math.random() * 0.4);
  s.stop(t + dur);
}

// Which recorded clips (if any) answer each in-game sound: [clip, gain, delay in seconds].
const CLIP_FOR = {
  jump: () => [['jump', 1]],
  hop: () => [['hop', 1], ['retract', 0.5, 0.03]],
  land: () => [['land', 1]],
  hook: () => [['throw', 1], ['latch', 1, 0.075]],
  release: () => [['release', 0.8], ['retract', 0.9, 0.02]],
  fling: () => [['fling', 1], ['retract', 0.6, 0.05]],
  crack: () => [['crack', 1]], crumble: () => [['crumble', 1]], snap: () => [['snap', 1]], drop: () => [['drop', 0.9]],
  hit: () => [['hit', 1]], caught: () => [['caught', 1]],
  bird: () => [[pick('birdA', 'birdB'), 0.8]], thunder: () => [['thunder', 1]], ui: () => [['ui', 1]], camp: () => [['camp', 1]], summit: () => [['summit', 1]],
};

export function sfx(name, arg) {
  if (!ac || ac.state !== 'running') return;
  const now=ac.currentTime;
  if(name==='lance'){
    tone(sfxBus,'triangle',1250,270,.19,.18,now);burst(2200,.08,.12,'bandpass');return;
  }
  if(name==='hook'||name==='rig'){
    const f=[740,990,430][arg??0]||740;
    burst(2400,.085,.17,'bandpass');
    tone(sfxBus,'triangle',f*.6,f,.09,.15,now);
    tone(sfxBus,'sine',f*2.01,f*1.96,.32,.07,now+.04);
    if(name==='hook')tone(sfxBus,'sine',f*.65,f*.4,.2,.13,now+.08);
    return;
  }
  if(name==='supply'||name==='seal'||name==='shipment'){
    const notes=name==='supply'?[660,990]:name==='seal'?[220,440,880]:[330,415,495,660,990];
    notes.forEach((f,i)=>tone(sfxBus,'sine',f,f,.55,.14,now+i*.085));return;
  }
  if(name==='gust'||name==='warning'){
    if(name==='gust')burst(640,.5,.42);
    else for(let i=0;i<3;i++)tone(sfxBus,'triangle',220,330,.22,.16,now+i*.29);
    return;
  }
  if (clips) {
    if (name === 'step') {
      // Grass underfoot, or dirt where the ground is bare.
      const kind = arg === 'dirt' ? 'stepDirt' : 'stepGrass';
      if (clip(kind + Math.floor(Math.random() * 4), 0.9, 1, 0.07)) return;
    } else if (CLIP_FOR[name]) {
      const still = name === 'camp' || name === 'summit' || name === 'caught' || name === 'thunder';
      let ok = false;
      for (const [c, g, d] of CLIP_FOR[name]()) ok = clip(c, g, 1, still ? 0 : 0.05, d || 0) || ok;
      if (ok) return;
    }
  }
  switch (name) {
    case 'jump': tone(sfxBus, 'square', 260, 520, 0.12, 0.16); break;
    case 'hop': tone(sfxBus, 'square', 340, 720, 0.14, 0.18); break;
    // Hands on the lip: a scrape of grit, then the effort of the pull, then a soft thump on top.
    case 'climb': burst(1300, 0.14, 0.32, 'bandpass'); tone(sfxBus, 'triangle', 190, 130, 0.16, 0.12); break;
    case 'climbed': burst(520, 0.1, 0.4); tone(sfxBus, 'sine', 140, 90, 0.12, 0.16); break;
    case 'land': burst(420, 0.12, 0.5); break;
    case 'hook': burst(2600, 0.05, 0.5, 'highpass'); tone(sfxBus, 'triangle', 900, 620, 0.09, 0.3); break;
    case 'release': tone(sfxBus, 'triangle', 420, 560, 0.09, 0.15); break;
    case 'fling':
      tone(sfxBus, 'triangle', 660, 1320, 0.22, 0.3);
      tone(sfxBus, 'sine', 990, 1980, 0.26, 0.16);
      break;
    case 'crack': burst(1800, 0.09, 0.45, 'bandpass'); break;
    case 'crumble': burst(300, 0.45, 0.8); break;
    case 'snap': burst(1400, 0.18, 0.7, 'bandpass'); tone(sfxBus, 'sawtooth', 220, 70, 0.25, 0.2); break;
    case 'drop': tone(sfxBus, 'sine', 700, 240, 0.35, 0.1); break;
    case 'hit': tone(sfxBus, 'sawtooth', 240, 60, 0.3, 0.35); burst(900, 0.15, 0.5); break;
    case 'caught': burst(180, 1.3, 1.1); tone(sfxBus, 'sawtooth', 130, 40, 0.9, 0.3); break;
    case 'step': burst(700 + Math.random() * 500, 0.05, 0.16); break;
    case 'bird': {
      const f = 2100 + Math.random() * 900;
      for (let i = 0; i < 3; i++) tone(sfxBus, 'sine', f, f * 1.35, 0.07, 0.05, ac.currentTime + i * 0.11);
      break;
    }
    case 'thunder': burst(130, 2.4, 0.9); burst(420, 0.5, 0.35); break;
    case 'ui': tone(sfxBus, 'triangle', 520, 640, 0.07, 0.18); break;
    // Race and relic sounds, all made in code.
    case 'ember': tone(sfxBus, 'sine', 1180, 1760, 0.09, 0.16); tone(sfxBus, 'sine', 1760, 2350, 0.1, 0.08, ac.currentTime + 0.05); break;
    case 'dash': burst(2200, 0.22, 0.55, 'highpass'); tone(sfxBus, 'sawtooth', 180, 520, 0.2, 0.12); break;
    case 'airhop': burst(1500, 0.1, 0.4, 'bandpass'); tone(sfxBus, 'square', 330, 760, 0.13, 0.15); break;
    case 'brake':
      tone(sfxBus, 'sine', 392, 392, 1.1, 0.3);
      tone(sfxBus, 'sine', 588, 588, 0.9, 0.18);
      tone(sfxBus, 'triangle', 196, 190, 1.2, 0.2);
      break;
    case 'surge': tone(sfxBus, 'triangle', 520, 1560, 0.35, 0.22); tone(sfxBus, 'sine', 1040, 2080, 0.4, 0.1, ac.currentTime + 0.05); break;
    case 'bolt': burst(3200, 0.12, 0.8, 'highpass'); tone(sfxBus, 'sawtooth', 900, 90, 0.28, 0.3); burst(220, 0.7, 0.6); break;
    case 'shock':
    case 'struck': burst(2600, 0.1, 0.7, 'bandpass'); tone(sfxBus, 'sawtooth', 300, 60, 0.4, 0.3); break;
    case 'windsave': [392, 523, 659, 784].forEach((f, i) => tone(sfxBus, 'triangle', f, f * 1.01, 0.5, 0.26, ac.currentTime + i * 0.07)); burst(500, 0.6, 0.5); break;
    case 'nobolt': tone(sfxBus, 'triangle', 300, 220, 0.12, 0.14); break;
    // A far-off firework: a soft thump and a crackle.
    case 'pop': burst(160 + Math.random() * 80, 0.22, 0.18); burst(3800, 0.35, 0.05, 'highpass'); break;
    case 'go': tone(sfxBus, 'square', 660, 990, 0.35, 0.22); tone(sfxBus, 'triangle', 330, 330, 0.5, 0.2); break;
    case 'count': tone(sfxBus, 'triangle', 440, 440, 0.16, 0.25); break;
    case 'camp':
    case 'summit': {
      const notes = name === 'summit' ? [523, 659, 784, 1047, 1319, 1568] : [523, 659, 784, 1047];
      notes.forEach((f, i) => tone(sfxBus, 'triangle', f, f, 0.45, 0.3, ac.currentTime + i * 0.11));
      break;
    }
  }
}
