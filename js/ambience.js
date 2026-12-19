// The world's own sounds, in place of a music track: birds in the sunny zones, wind that breathes,
// and a storm bed (rain, howling wind, far rumbles) that comes up in the Storm Crown and as the storm closes in.
// Everything is made live from oscillators and filtered noise, so nothing has to be downloaded.

const rand = (a, b) => a + Math.random() * (b - a);

export function createAmbience(ac, dest, noiseBuf) {
  // ---- Buses
  const bus = ac.createGain();
  bus.gain.value = 1;
  bus.connect(dest);
  const loop = (filters, gain) => {
    const s = ac.createBufferSource();
    s.buffer = noiseBuf;
    s.loop = true;
    s.loopStart = Math.random() * 0.5;
    let node = s;
    for (const f of filters) { node.connect(f); node = f; }
    const g = ac.createGain();
    g.gain.value = gain;
    node.connect(g).connect(bus);
    s.start();
    return g;
  };
  const filt = (type, f, q = 0.7) => { const b = ac.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; return b; };
  const lfo = (target, rate, depth) => {
    const o = ac.createOscillator();
    const d = ac.createGain();
    o.frequency.value = rate;
    d.gain.value = depth;
    o.connect(d).connect(target);
    o.start();
  };

  // ---- Storm bed
  // Rain: a hiss with a patter band, steady, with slow swells.
  const rainFilterHi = filt('highpass', 1100);
  const rainFilterBand = filt('bandpass', 3200, 1.1);
  const rain = loop([rainFilterHi, rainFilterBand], 0);
  const rainSoft = loop([filt('highpass', 5500)], 0);
  lfo(rain.gain, 0.17, 0.0);
  // Howling wind: a narrow band that wanders, plus a wide gusting body.
  const howlBand = filt('bandpass', 420, 7);
  lfo(howlBand.frequency, 0.11, 140);
  lfo(howlBand.frequency, 0.37, 50);
  const howl = loop([howlBand], 0);
  const gustBand = filt('lowpass', 700, 0.5);
  lfo(gustBand.frequency, 0.23, 320);
  const gust = loop([gustBand], 0);
  // Rumble: sub-bass noise, felt more than heard.
  const rumble = loop([filt('lowpass', 95, 0.8)], 0);

  // ---- Birds
  const birdBus = ac.createGain();
  birdBus.gain.value = 1;
  const birdTone = filt('lowpass', 9000, 0.5);
  birdBus.connect(birdTone).connect(bus);
  // A little air around each call, so they sit in the sky and not on the speaker.
  const echo = ac.createDelay(1);
  echo.delayTime.value = 0.23;
  const echoG = ac.createGain();
  echoG.gain.value = 0.22;
  const echoLp = filt('lowpass', 4200);
  birdTone.connect(echo);
  echo.connect(echoLp).connect(echoG).connect(bus);
  echoG.connect(echo);

  // One note: a sine following a frequency contour [[time, hz], ...], shaped by a soft envelope.
  function note(t, pts, vol, pan, { vibrato = 0, vibRate = 38, harm = 0.15 } = {}) {
    const dur = pts[pts.length - 1][0];
    const o = ac.createOscillator();
    const o2 = ac.createOscillator();
    const g = ac.createGain();
    const g2 = ac.createGain();
    o.type = 'sine';
    o2.type = 'sine';
    o.frequency.setValueAtTime(pts[0][1], t);
    o2.frequency.setValueAtTime(pts[0][1] * 2, t);
    for (const [dt, f] of pts.slice(1)) {
      o.frequency.linearRampToValueAtTime(f, t + dt);
      o2.frequency.linearRampToValueAtTime(f * 2, t + dt);
    }
    if (vibrato) {
      const v = ac.createOscillator();
      const vd = ac.createGain();
      v.frequency.value = vibRate;
      vd.gain.value = vibrato;
      v.connect(vd);
      vd.connect(o.frequency);
      v.start(t);
      v.stop(t + dur + 0.05);
    }
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol, t + Math.min(0.02, dur * 0.3));
    g.gain.linearRampToValueAtTime(vol * 0.7, t + dur * 0.6);
    g.gain.linearRampToValueAtTime(0.0001, t + dur);
    g2.gain.value = harm;
    const p = ac.createStereoPanner ? ac.createStereoPanner() : null;
    if (p) p.pan.value = pan;
    o.connect(g);
    o2.connect(g2).connect(g);
    (p ? g.connect(p).connect(birdBus) : g.connect(birdBus));
    o.start(t);
    o2.start(t);
    o.stop(t + dur + 0.05);
    o2.stop(t + dur + 0.05);
  }

  // Four kinds of call, each a little different every time.
  const calls = {
    // Two or three falling whistles, a cardinal's swoop.
    whistle(t, vol, pan) {
      const f = rand(2300, 3000);
      const n = 2 + (Math.random() < 0.5 ? 1 : 0);
      for (let i = 0; i < n; i++) {
        const s = t + i * rand(0.2, 0.27);
        note(s, [[0, f * 1.45], [0.04, f * 1.5], [0.16, f * 0.8]], vol, pan, { harm: 0.1 });
      }
      return 0.8;
    },
    // A quick run of short chirps, like a sparrow.
    chirps(t, vol, pan) {
      const f = rand(3200, 4200);
      const n = 3 + Math.floor(Math.random() * 4);
      let s = t;
      for (let i = 0; i < n; i++) {
        const k = rand(0.9, 1.15);
        note(s, [[0, f * k], [0.025, f * k * 1.3], [0.06, f * k * 1.05]], vol * rand(0.7, 1), pan);
        s += rand(0.09, 0.15);
      }
      return s - t + 0.1;
    },
    // A trill: the same note repeated fast.
    trill(t, vol, pan) {
      const f = rand(3500, 4800);
      const n = 8 + Math.floor(Math.random() * 8);
      const rate = rand(0.045, 0.065);
      for (let i = 0; i < n; i++) note(t + i * rate, [[0, f], [rate * 0.45, f * 1.12], [rate * 0.85, f * 0.96]], vol * (0.6 + 0.4 * Math.sin((Math.PI * i) / n)), pan, { harm: 0.05 });
      return n * rate + 0.1;
    },
    // A warbling song: a slow glide with vibrato, rising then settling.
    warble(t, vol, pan) {
      const f = rand(2600, 3400);
      note(t, [[0, f], [0.18, f * 1.3], [0.34, f * 1.1], [0.5, f * 1.4]], vol, pan, { vibrato: f * 0.04, vibRate: rand(28, 44), harm: 0.2 });
      note(t + 0.6, [[0, f * 1.35], [0.22, f * 0.9]], vol * 0.8, pan, { vibrato: f * 0.03, vibRate: 32 });
      return 1.0;
    },
  };
  const names = Object.keys(calls);
  let birdTimer = 0;

  // ---- Control
  let target = { birds: 0, storm: 0, wind: 0 };
  let level = { storm: 0 };
  let thunderTimer = 6;
  let setClock = 0;

  function tick(dt, now) {
    // Ease the storm bed toward where it should be.
    level.storm += (target.storm - level.storm) * Math.min(1, dt * 0.6);
    const s = level.storm;
    // The beds ease over 0.4 s or more, so they only need a fresh target 20 times a second.
    setClock += dt;
    if (setClock >= 0.05) {
      setClock = 0;
      const set = (param, v, tc = 0.4) => param.setTargetAtTime(v, now, tc);
      set(rain.gain, 0.15 * s * s + 0.03 * s);
      set(rainSoft.gain, 0.09 * s * s);
      set(howl.gain, 0.12 * s);
      set(gust.gain, 0.04 + 0.26 * s);
      set(rumble.gain, 0.22 * s * s);
      set(rainFilterBand.frequency, 2600 + 1400 * s, 1.5);
    }

    // Birds sing in the daylight zones and fall silent as the weather turns.
    birdTimer -= dt;
    if (target.birds > 0.05 && s < 0.35 && birdTimer <= 0) {
      const kind = names[Math.floor(Math.random() * names.length)];
      const far = Math.random() < 0.55;
      const vol = (far ? 0.07 : 0.15) * target.birds * (1 - s * 2);
      const when = now + 0.05;
      const len = calls[kind](when, vol, rand(-0.8, 0.8));
      birdTone.frequency.setTargetAtTime(far ? 4800 : 9000, now, 0.01);
      // Sometimes another bird answers.
      if (Math.random() < 0.35) calls[names[Math.floor(Math.random() * names.length)]](when + len + rand(0.25, 0.7), vol * 0.7, rand(-0.8, 0.8));
      birdTimer = rand(2.2, 6.5) / Math.max(0.35, target.birds);
    }
    return s;
  }

  return {
    // birds 0..1 how much birdsong, storm 0..1 how stormy
    set(birds, storm) { target = { birds, storm }; },
    tick,
    thunderDue(dt, s) {
      thunderTimer -= dt;
      if (thunderTimer <= 0) {
        thunderTimer = rand(9, 20) / Math.max(0.25, s);
        return s > 0.4;
      }
      return false;
    },
  };
}
