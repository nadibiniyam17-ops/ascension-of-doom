// The theme. One engine plays a different piece in each zone: bright and open over the Reef,
// warm and wistful in the Gardens, dark and driving under the Storm Crown.
// Everything is scheduled from code, so there is no music file to download.
// Each part sends some of its sound to a shared reverb and an echo, which is what makes it feel like a room.

const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);
const chord = (root, iv) => iv.map((i) => root + i);

const ZONES = [
  { // Morning Reef: C major, open and hopeful
    bpm: 100, swing: 0,
    chords: [chord(48, [0, 4, 7, 11, 14]), chord(45, [0, 3, 7, 10, 14]), chord(41, [0, 4, 7, 11, 14]), chord(43, [0, 4, 7, 9, 14])],
    arp: [0, 2, 4, 2, 3, 2, 4, 2], arpOct: 12, arpGain: 0.075, arpEvery: 2,
    padCut: 1500, padGain: 0.05, lead: 'flute', leadGain: 0.14,
    melody: [
      [[0, 67, 6], [8, 72, 4], [12, 71, 4]], [[0, 69, 6], [8, 72, 4], [12, 76, 4]],
      [[0, 77, 6], [8, 76, 4], [12, 72, 4]], [[0, 74, 8], [8, 71, 4], [12, 67, 4]],
      [[0, 76, 4], [4, 79, 4], [8, 76, 4], [12, 72, 4]], [[0, 76, 6], [8, 74, 4], [12, 72, 4]],
      [[0, 72, 4], [4, 77, 4], [8, 76, 8]], [[0, 71, 8], [8, 67, 8]],
    ],
    kick: [], shaker: 'sixteenth', rim: [4, 12], bass: 'root',
  },
  { // Sunset Gardens: A minor, warm and a little wistful
    bpm: 88, swing: 0.06,
    chords: [chord(45, [0, 3, 7, 10, 14]), chord(41, [0, 4, 7, 11, 14]), chord(50, [0, 3, 7, 10, 14]), chord(40, [0, 5, 7, 10, 14])],
    arp: [0, 2, 4, 3, 1, 3, 4, 2], arpOct: 12, arpGain: 0.08, arpEvery: 1,
    padCut: 1100, padGain: 0.055, lead: 'kalimba', leadGain: 0.17,
    melody: [
      [[0, 76, 4], [6, 72, 4], [10, 69, 6]], [[0, 72, 4], [6, 69, 4], [10, 65, 6]],
      [[0, 74, 4], [6, 72, 4], [10, 69, 6]], [[0, 71, 6], [8, 68, 4], [12, 76, 4]],
      [[0, 81, 6], [8, 79, 4], [12, 76, 4]], [[0, 77, 6], [8, 76, 4], [12, 72, 4]],
      [[0, 74, 4], [4, 77, 4], [8, 81, 8]], [[0, 80, 8], [8, 76, 8]],
    ],
    kick: [0, 8], shaker: 'eighth', rim: [12], bass: 'walk',
  },
  { // Storm Crown: D minor, dark and driving
    bpm: 76, swing: 0,
    chords: [chord(50, [0, 3, 7, 10]), chord(46, [0, 4, 7, 11]), chord(43, [0, 3, 7, 10]), chord(45, [0, 4, 7, 10, 13])],
    arp: [0, 1, 2, 1], arpOct: 0, arpGain: 0.06, arpEvery: 4,
    padCut: 700, padGain: 0.07, lead: 'horn', leadGain: 0.1,
    melody: [
      [[0, 74, 8], [8, 77, 8]], [[0, 74, 8], [8, 70, 8]], [[0, 70, 6], [6, 74, 6], [12, 79, 4]], [[0, 76, 8], [8, 73, 8]],
      [[0, 81, 8], [8, 77, 8]], [[0, 82, 8], [8, 77, 8]], [[0, 79, 6], [8, 74, 4], [12, 70, 4]], [[0, 73, 8], [8, 76, 8]],
    ],
    kick: [0, 6, 8], shaker: 'none', rim: [], bass: 'drive',
  },
];
export const ZONE_COUNT = ZONES.length;
export const barSeconds = (z) => (60 / ZONES[z].bpm) * 4;

// A reverb impulse: noise that fades and darkens, like a large soft room.
function impulse(ac, sec = 2.2) {
  const n = Math.floor(ac.sampleRate * sec);
  const buf = ac.createBuffer(2, n, ac.sampleRate);
  for (let c = 0; c < 2; c++) {
    const d = buf.getChannelData(c);
    let lp = 0;
    for (let i = 0; i < n; i++) {
      const t = i / n;
      lp += ((Math.random() * 2 - 1) - lp) * (0.55 - 0.45 * t);
      d[i] = lp * Math.pow(1 - t, 2.6) * (i < 400 ? i / 400 : 1);
    }
  }
  return buf;
}

// Buses every part plays into. `dest` receives the finished mix.
export function createMusicGraph(ac, dest) {
  const comp = ac.createDynamicsCompressor();
  comp.threshold.value = -20; comp.ratio.value = 3; comp.attack.value = 0.02; comp.release.value = 0.3;
  comp.connect(dest);
  const dry = ac.createGain(); dry.connect(comp);
  const rev = ac.createConvolver(); rev.buffer = impulse(ac);
  const revOut = ac.createGain(); revOut.gain.value = 0.55;
  rev.connect(revOut).connect(comp);
  const revIn = ac.createGain(); revIn.connect(rev);
  const echo = ac.createDelay(2); echo.delayTime.value = 0.4;
  const echoTone = ac.createBiquadFilter(); echoTone.type = 'lowpass'; echoTone.frequency.value = 2600;
  const echoFb = ac.createGain(); echoFb.gain.value = 0.36;
  const echoIn = ac.createGain();
  echoIn.connect(echo); echo.connect(echoTone); echoTone.connect(echoFb); echoFb.connect(echo);
  echoTone.connect(comp); echoTone.connect(revIn);
  const noise = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
  const nd = noise.getChannelData(0);
  for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
  return { ac, dry, revIn, echoIn, echo, noise };
}

function voice(g, type, freq, t, dur, vol, { attack = 0.01, rel = 0.1, send = 0.3, echoSend = 0, detune = 0, filter = 0, sweep = 0 } = {}) {
  const { ac } = g;
  const o = ac.createOscillator(), a = ac.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t); o.detune.value = detune;
  if (sweep) o.frequency.exponentialRampToValueAtTime(Math.max(20, freq * sweep), t + dur);
  a.gain.setValueAtTime(0.0001, t);
  a.gain.linearRampToValueAtTime(vol, t + attack);
  a.gain.setTargetAtTime(0.0001, t + Math.max(attack, dur - rel), rel / 3);
  let node = o;
  if (filter) { const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = filter; f.Q.value = 0.5; o.connect(f); node = f; }
  node.connect(a);
  a.connect(g.dry);
  if (send) { const s = ac.createGain(); s.gain.value = send; a.connect(s).connect(g.revIn); }
  if (echoSend) { const s = ac.createGain(); s.gain.value = echoSend; a.connect(s).connect(g.echoIn); }
  o.start(t); o.stop(t + dur + rel + 0.1);
}

function drumNoise(g, t, freq, dur, vol, type = 'highpass') {
  const { ac } = g;
  const s = ac.createBufferSource(); s.buffer = g.noise;
  const f = ac.createBiquadFilter(); f.type = type; f.frequency.value = freq;
  const a = ac.createGain(); a.gain.setValueAtTime(vol, t); a.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  s.connect(f).connect(a); a.connect(g.dry);
  const r = ac.createGain(); r.gain.value = 0.3; a.connect(r).connect(g.revIn);
  s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.02);
}

function lead(g, kind, midi, t, dur, vol) {
  const f = mtof(midi);
  if (kind === 'flute') {
    voice(g, 'sine', f, t, dur, vol, { attack: 0.05, rel: 0.25, send: 0.45, echoSend: 0.35 });
    voice(g, 'sine', f * 2, t, dur, vol * 0.18, { attack: 0.08, rel: 0.2, send: 0.4 });
    voice(g, 'triangle', f, t + 0.12, dur, vol * 0.12, { attack: 0.1, rel: 0.2, send: 0.4, detune: 6 });
  } else if (kind === 'kalimba') {
    voice(g, 'sine', f, t, 0.9, vol, { attack: 0.004, rel: 0.7, send: 0.4, echoSend: 0.4 });
    voice(g, 'sine', f * 3.01, t, 0.25, vol * 0.3, { attack: 0.002, rel: 0.2, send: 0.3 });
    voice(g, 'triangle', f * 2, t, 0.3, vol * 0.2, { attack: 0.002, rel: 0.25, send: 0.3 });
  } else { // horn: a slow, dark swell
    voice(g, 'sawtooth', f, t, dur, vol * 0.7, { attack: 0.3, rel: 0.5, send: 0.5, filter: 1100, detune: -6 });
    voice(g, 'sawtooth', f, t, dur, vol * 0.7, { attack: 0.3, rel: 0.5, send: 0.5, filter: 1100, detune: 6 });
    voice(g, 'sine', f / 2, t, dur, vol * 0.5, { attack: 0.3, rel: 0.5, send: 0.3 });
  }
}

// Schedules one bar of zone `z` (bar number `bar`, counted from 0) starting at time t0.
export function scheduleBar(g, z, bar, t0) {
  const Z = ZONES[z];
  const spb = 60 / Z.bpm, s16 = spb / 4;
  const ch = Z.chords[bar % 4];
  const root = ch[0];
  const at = (step) => t0 + step * s16 + (step % 2 === 1 ? Z.swing * s16 : 0);

  // Pad: two soft saws per note, rising in slowly and fading across the bar line.
  const barLen = spb * 4;
  for (const m of ch.slice(1, 4)) {
    for (const d of [-7, 7]) voice(g, 'sawtooth', mtof(m + 12), t0, barLen + 0.2, Z.padGain / 2, { attack: 0.7, rel: 1.1, send: 0.6, filter: Z.padCut, detune: d });
  }
  voice(g, 'sine', mtof(root + 12), t0, barLen, Z.padGain * 0.6, { attack: 0.5, rel: 1.0, send: 0.4 });

  // Bass
  if (Z.bass === 'root') {
    voice(g, 'sine', mtof(root), t0, spb * 2.6, 0.34, { attack: 0.02, rel: 0.4, send: 0.1 });
    voice(g, 'triangle', mtof(root), t0, spb * 1.2, 0.1, { attack: 0.02, rel: 0.2, send: 0.1 });
    voice(g, 'sine', mtof(root + 7), at(10), spb * 1.4, 0.2, { attack: 0.02, rel: 0.3, send: 0.1 });
  } else if (Z.bass === 'walk') {
    for (const [s, n, len] of [[0, 0, 2.2], [6, 7, 0.8], [8, 0, 1.2], [14, 10, 0.8]]) {
      voice(g, 'sine', mtof(root + n), at(s), spb * len, 0.3, { attack: 0.015, rel: 0.25, send: 0.1 });
      voice(g, 'triangle', mtof(root + n), at(s), spb * len * 0.6, 0.08, { attack: 0.015, rel: 0.15, send: 0.1 });
    }
  } else { // drive: pulsing eighths, the storm's heartbeat
    for (let s = 0; s < 16; s += 2) {
      const v = s % 8 === 0 ? 0.34 : 0.22;
      voice(g, 'sawtooth', mtof(root - 12 + (s === 12 ? 7 : 0)), at(s), s16 * 1.7, v, { attack: 0.01, rel: 0.12, send: 0.08, filter: 420 });
    }
  }

  // Arpeggio: plucked bells, echoing off the walls.
  const pat = Z.arp;
  for (let s = 0; s < 16; s += Z.arpEvery) {
    const k = pat[(s / Z.arpEvery) % pat.length];
    const m = ch[k % ch.length] + Z.arpOct + 12 * Math.floor(k / ch.length);
    const accent = s % 4 === 0 ? 1 : 0.7;
    voice(g, 'triangle', mtof(m), at(s), s16 * 3, Z.arpGain * accent, { attack: 0.004, rel: 0.35, send: 0.4, echoSend: 0.4 });
    voice(g, 'sine', mtof(m) * 2, at(s), s16 * 2, Z.arpGain * accent * 0.25, { attack: 0.003, rel: 0.2, send: 0.3 });
  }

  // Melody: eight bars, then round again.
  for (const [s, m, len] of Z.melody[bar % 8]) lead(g, Z.lead, m, at(s), s16 * len, Z.leadGain);

  // Percussion
  for (const s of Z.kick) {
    const t = at(s), o = g.ac.createOscillator(), a = g.ac.createGain();
    o.frequency.setValueAtTime(z === 2 ? 95 : 130, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.14);
    a.gain.setValueAtTime(z === 2 ? 0.5 : 0.34, t); a.gain.exponentialRampToValueAtTime(0.0001, t + (z === 2 ? 0.42 : 0.22));
    o.connect(a); a.connect(g.dry);
    const r = g.ac.createGain(); r.gain.value = z === 2 ? 0.35 : 0.15; a.connect(r).connect(g.revIn);
    o.start(t); o.stop(t + 0.5);
    if (z === 2) drumNoise(g, t, 900, 0.18, 0.08, 'lowpass');
  }
  if (Z.shaker !== 'none') {
    for (let s = 0; s < 16; s += Z.shaker === 'sixteenth' ? 1 : 2) drumNoise(g, at(s), 7000, 0.035, s % 4 === 0 ? 0.05 : 0.026);
  }
  for (const s of Z.rim) drumNoise(g, at(s), 1800, 0.05, 0.09, 'bandpass');
  if (z === 2 && bar % 4 === 3) drumNoise(g, at(12), 600, 1.0, 0.05, 'bandpass');   // a sweep of wind into the turn
}

// ---- Live playback ----
export function createPlayer(ac, dest) {
  const g = createMusicGraph(ac, dest);
  let zone = 0, bar = 0, next = 0;
  return {
    start(now) { next = now + 0.1; },
    setZone(z) { zone = Math.max(0, Math.min(ZONES.length - 1, Math.round(z))); },
    // Call often; it queues whole bars a little ahead of time.
    tick() {
      if (next < ac.currentTime) next = ac.currentTime + 0.05;
      while (next < ac.currentTime + 1.4) {
        scheduleBar(g, zone, bar, next);
        next += barSeconds(zone);
        bar++;
      }
    },
  };
}
