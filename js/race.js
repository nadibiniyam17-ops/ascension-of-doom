// The Doom Circuit: eight races up the mountain against rival climbers, a purse for the placings and
// embers lying along the way. No page code here: main.js draws it, the tests run it in Node.
import { buildLevel, seeded } from './level.js';
import { createWorld, shock, STEP, CFG } from './sim.js';
import { Racer } from './racer.js';
import * as G from './gear.js';

// A rival: skill is how well they pick their line, think is how long they dither on each isle
// (more is slower), gear is their levels in slot order, paths are 'a' or 'b' for each piece.
export const CIRCUIT = [
  { id: 'dust', name: 'Dustwalker Dash', seed: 1, storm: 0.9, prize: 100, power: 0,
    blurb: 'A friendly scramble up the Morning Reef. Nobody here has any real kit.',
    rivals: [
      { name: 'Pip', color: '#e07a5f', skill: 0.45, think: 3.25, gear: [0, 0, 0, 0, 0, 0] },
      { name: 'Moss', color: '#81b29a', skill: 0.50, think: 2.70, gear: [1, 0, 0, 0, 0, 0] },
      { name: 'Wren', color: '#6aa7e8', skill: 0.55, think: 2.25, gear: [1, 1, 0, 0, 0, 0] },
    ] },
  { id: 'fern', name: 'Fernbreak Run', seed: 2, storm: 0.95, prize: 130, power: 20,
    blurb: 'Same mountain, sharper rivals. Kestrel has found a better hook.',
    rivals: [
      { name: 'Moss', color: '#81b29a', skill: 0.55, think: 2.53, gear: [1, 1, 1, 0, 0, 0] },
      { name: 'Kestrel', color: '#f2cc8f', skill: 0.60, think: 2.10, gear: [2, 1, 1, 0, 0, 0] },
      { name: 'Brindle', color: '#b08968', skill: 0.65, think: 1.75, gear: [2, 2, 1, 1, 0, 0] },
    ] },
  { id: 'gaunt', name: "Kestrel's Gauntlet", seed: 3, storm: 1.0, prize: 170, power: 45,
    blurb: 'The gardens are slippery and the rivals are not.',
    rivals: [
      { name: 'Brindle', color: '#b08968', skill: 0.65, think: 1.98, gear: [2, 2, 2, 1, 1, 0], paths: 'abaaaa' },
      { name: 'Kestrel', color: '#f2cc8f', skill: 0.70, think: 1.64, gear: [3, 2, 2, 1, 1, 0], paths: 'aaaaaa' },
      { name: 'Sable', color: '#4a4e69', skill: 0.75, think: 1.37, gear: [3, 3, 2, 2, 1, 1], paths: 'abaabb' },
    ] },
  { id: 'ember', name: 'Ember Ladder', seed: 4, storm: 1.05, prize: 220, power: 75,
    blurb: 'Rivals carry relics now. Keep an eye on the sky.',
    rivals: [
      { name: 'Sable', color: '#4a4e69', skill: 0.72, think: 1.62, gear: [3, 3, 3, 2, 2, 1], paths: 'abaabb' },
      { name: 'Vex', color: '#c9184a', skill: 0.77, think: 1.35, gear: [3, 3, 3, 3, 2, 2], paths: 'bbaaab', relic: { id: 'bolt', lv: 1 } },
      { name: 'Odalys', color: '#9d4edd', skill: 0.82, think: 1.12, gear: [4, 3, 3, 3, 2, 2], paths: 'aababa' },
    ] },
  { id: 'thorn', name: 'The Thornroad', seed: 5, storm: 1.1, prize: 280, power: 110,
    blurb: 'Fast and hungry. The storm is quicker too.',
    rivals: [
      { name: 'Vex', color: '#c9184a', skill: 0.78, think: 1.31, gear: [4, 3, 3, 3, 3, 2], paths: 'bbaaab', relic: { id: 'bolt', lv: 1 } },
      { name: 'Odalys', color: '#9d4edd', skill: 0.83, think: 1.08, gear: [4, 4, 3, 3, 3, 3], paths: 'aababa' },
      { name: 'Torque', color: '#f77f00', skill: 0.88, think: 0.90, gear: [4, 4, 4, 3, 3, 3], paths: 'abbabb' },
    ] },
  { id: 'cup', name: 'Stormwalker Cup', seed: 6, storm: 1.15, prize: 350, power: 150,
    blurb: 'The best of the circuit, all on the same rope.',
    rivals: [
      { name: 'Torque', color: '#f77f00', skill: 0.83, think: 1.08, gear: [4, 4, 4, 4, 3, 3], paths: 'abbabb', relic: { id: 'bolt', lv: 1 } },
      { name: 'Nyx', color: '#48cae4', skill: 0.88, think: 0.89, gear: [5, 4, 4, 4, 4, 3], paths: 'aabbab' },
      { name: 'Ashgrave', color: '#adb5bd', skill: 0.93, think: 0.74, gear: [5, 5, 4, 4, 4, 4], paths: 'bbabab', relic: { id: 'bolt', lv: 2 } },
    ] },
  { id: 'crown', name: 'Crown Sprint', seed: 7, storm: 1.2, prize: 440, power: 200,
    blurb: 'Almost no one finishes this without a second wind.',
    rivals: [
      { name: 'Nyx', color: '#48cae4', skill: 0.87, think: 0.90, gear: [5, 5, 4, 4, 4, 4], paths: 'aabbab', relic: { id: 'bolt', lv: 2 } },
      { name: 'Ashgrave', color: '#adb5bd', skill: 0.92, think: 0.75, gear: [5, 5, 5, 5, 4, 4], paths: 'bbabab', relic: { id: 'bolt', lv: 2 } },
      { name: 'Torque', color: '#f77f00', skill: 0.97, think: 0.62, gear: [5, 5, 5, 5, 5, 4], paths: 'abbabb' },
    ] },
  { id: 'doom', name: 'The Ascension of Doom', seed: 8, storm: 1.3, prize: 600, power: 260,
    blurb: 'The Warden has never lost a race up this mountain.',
    rivals: [
      { name: 'Ashgrave', color: '#adb5bd', skill: 0.90, think: 0.74, gear: [5, 5, 5, 5, 5, 4], paths: 'bbabab', relic: { id: 'bolt', lv: 2 } },
      { name: 'Nyx', color: '#48cae4', skill: 0.95, think: 0.62, gear: [5, 5, 5, 5, 5, 5], paths: 'aabbab', relic: { id: 'bolt', lv: 3 } },
      { name: 'The Warden', color: '#7b2cbf', skill: 1.00, think: 0.51, gear: [5, 5, 5, 5, 5, 5], paths: 'aabaab', relic: { id: 'bolt', lv: 3 }, boss: true },
    ] },
];

export const PLACE_PRIZE = [1, 0.6, 0.35, 0.15];
export const PLACE_NAMES = ['1st', '2nd', '3rd', '4th'];
export const FIELD = 4;
export const EMBER_R = 26;
export const COUNTDOWN = 3.6;
export const CLOSE_AFTER = 70;       // seconds after the first finisher, then the race is called
export const RACE_LIMIT = 900;       // a race nobody can finish is called after this long

export const PACES = [
  { id: 'relaxed', name: 'Relaxed', mul: 1.45 },
  { id: 'normal', name: 'Normal', mul: 1 },
  { id: 'fierce', name: 'Fierce', mul: 0.75 },
];

export function newCircuitSave() {
  return { unlocked: 1, results: {}, races: 0, wins: 0 };
}

export function sanitizeCircuit(c) {
  const out = newCircuitSave();
  if (!c || typeof c !== 'object') return out;
  out.unlocked = Math.max(1, Math.min(CIRCUIT.length, c.unlocked | 0 || 1));
  out.races = c.races | 0;
  out.wins = c.wins | 0;
  if (c.results && typeof c.results === 'object') {
    for (const r of CIRCUIT) {
      const e = c.results[r.id];
      if (e && typeof e === 'object') out.results[r.id] = { place: Math.max(1, Math.min(FIELD, e.place | 0 || FIELD)), time: +e.time || 0, won: !!e.won };
    }
  }
  return out;
}

export function rivalGear(r) {
  return G.gearFrom(r.gear, r.paths || 'aaaaaa');
}

// How many embers there are, and where: one over the middle of each step, and a gold one every sixth.
export function placeEmbers(level, seed) {
  const rng = seeded(seed * 7919 + 13);
  const out = [];
  level.route.forEach((st, n) => {
    const A = level.platforms[st.from];
    const B = level.platforms[st.to];
    const ax = A.x + A.w / 2;
    const bx = B.x + B.w / 2;
    const top = Math.min(A.y, B.y);
    const gold = n % 6 === 5;
    let y = top - 58 - rng() * 30;
    let x = (ax + bx) / 2 + (rng() - 0.5) * 50;
    if (st.rings.length) {
      const a = level.anchors[st.rings[0]];
      x = (x + a.x) / 2;
      y = Math.min(y, a.y + 60);
    }
    out.push({ x: Math.round(x), y: Math.round(y), v: gold ? 14 : 4, gold, by: -2, a: 0 });
  });
  return out;
}

// The purse for a finish. Repeat wins pay less than the first.
export function prizeFor(def, place, circuit, gear) {
  const base = def.prize * (PLACE_PRIZE[place - 1] || 0);
  const best = circuit.results[def.id];
  const first = !best || !best.won;
  const mul = place === 1 ? (first ? 1.5 : 0.6) : (best && best.place <= place ? 0.5 : 0.8);
  return Math.round(base * mul * G.mods(gear).prizeMul);
}

export class Race {
  // save: the player's save (gear, relic). pace: a PACES multiplier on rivals' dithering.
  constructor(def, save, paceMul = 1, salt = 0) {
    this.def = def;
    this.level = buildLevel(def.seed);
    this.rng = seeded(def.seed * 31337 + 7);
    const gear = save.gear;
    this.relic = G.equippedRelic(save);
    this.mods = G.mods(gear, this.relic, { stormMul: def.storm });
    this.world = createWorld(this.level, false, this.mods);
    this.world.stormAlways = true;
    this.world.storm.active = true;
    this.world.storm.grace = 20;
    this.racers = def.rivals.map((r, i) => {
      const gearR = rivalGear(r);
      const mods = G.mods(gearR, null, { stormMul: def.storm });
      const rac = new Racer(this.level, { name: r.name, color: r.color, skill: r.skill, think: r.think * paceMul, relic: r.relic || null }, mods, seeded(def.seed * 977 + i * 131 + 5 + salt * 7919), { grace: 20 });
      rac.id = i;
      rac.p.x += [-170, -85, 90, 170][i % 4];
      rac.p.px = rac.p.x;
      rac.cdBolt = r.relic ? 14 + i * 4 : 1e9;
      return rac;
    });
    this.embers = placeEmbers(this.level, def.seed);
    this.emberMul = this.mods.emberMul;
    this.magnetR = this.mods.magnetR;
    this.clock = 0;               // race time; the countdown is before zero
    this.countdown = COUNTDOWN;
    this.phase = 'grid';          // grid | run | done
    this.finishers = [];          // { who: -1 (you) | rival index, t }
    this.firstT = null;
    this.collected = 0;           // embers you picked up, after your bonus
    this.rivalCollected = 0;
    this.feed = [];               // { text, color, t } short messages for the HUD
    this.fx = [];                 // lightning and such for the renderer
    this.place = 0;
    this.playerT = 0;
    this.lastRank = 1;
    this.passes = 0;
    this.bolts = 0;
  }

  say(text, color = '#fff') {
    this.feed.push({ text, color, t: 3.2 });
    if (this.feed.length > 4) this.feed.shift();
  }

  start() {
    this.phase = 'run';
    this.clock = 0;
    // The player's world kept time through the countdown (the scenery moves behind the grid).
    // Every rival's world starts on the same beat, so moving isles, gusts and falling rock are
    // where the player sees them, and a rival riding a moving isle is drawn standing on it.
    for (const r of this.racers) r.world.clock = this.world.clock;
  }

  heightOf(world) {
    return Math.max(0, (world.platforms[world.camps[0]].y - (world.player.y + CFG.h)) / 10);
  }

  // Advance rivals, embers and abilities by one simulation tick, after the player's world stepped.
  tick(events) {
    if (this.phase !== 'run') return;
    this.clock += STEP;
    const w = this.world;
    const me = w.player;

    for (const r of this.racers) {
      r.tick();
      if (r.finished && !this.finishers.some((f) => f.who === r.id)) {
        this.finishers.push({ who: r.id, t: r.finishT });
        if (this.firstT === null) this.firstT = this.clock;
        this.say(`${r.persona.name} reached the summit`, r.persona.color);
        r.finishedAt = this.clock;
      }
      if (r.persona.relic && !r.finished) this.rivalBolt(r);
    }
    for (const ev of events) if (ev === 'bolt') this.playerBolt();

    // Embers.
    const px = me.x + CFG.w / 2;
    const py = me.y + CFG.h / 2;
    for (const e of this.embers) {
      if (e.by !== -2) continue;
      const dx = e.x - px;
      const dy = e.y - py;
      const d2 = dx * dx + dy * dy;
      if (d2 < this.magnetR * this.magnetR && d2 > 100) {
        // Drawn toward you once close enough.
        const d = Math.sqrt(d2);
        const pull = Math.min(d, 300 * STEP);
        e.x -= (dx / d) * pull;
        e.y -= (dy / d) * pull;
      }
      if (d2 < EMBER_R * EMBER_R) {
        e.by = -1;
        const gain = Math.max(1, Math.round(e.v * this.emberMul));
        this.collected += gain;
        e.a = gain;
        events.push('ember');
        // A little number floats up from where it was picked up.
        this.fx.push({ kind: 'num', x: e.x, y: e.y - 8, text: `+${gain}`, gold: e.gold, t: 0.9 });
        continue;
      }
      for (const r of this.racers) {
        const rp = r.p;
        const ddx = e.x - (rp.x + CFG.w / 2);
        const ddy = e.y - (rp.y + CFG.h / 2);
        if (ddx * ddx + ddy * ddy < EMBER_R * EMBER_R) { e.by = r.id; this.rivalCollected += e.v; break; }
      }
    }

    // Who is ahead, and a short word when it changes.
    const rank = this.rankOf(-1);
    if (rank < this.lastRank) { this.passes += this.lastRank - rank; this.say(rank === 1 ? 'You lead the climb!' : 'You moved up', '#ffd166'); }
    else if (rank > this.lastRank && this.clock > 8) this.say('Passed by a rival', '#ff9a8b');
    this.lastRank = rank;

    for (const f of this.feed) f.t -= STEP;
    while (this.feed.length && this.feed[0].t <= 0) this.feed.shift();
    for (let i = this.fx.length - 1; i >= 0; i--) { this.fx[i].t -= STEP; if (this.fx[i].t <= 0) this.fx.splice(i, 1); }

    if (this.firstT !== null && this.clock - this.firstT > CLOSE_AFTER && !this.over()) this.call();
    else if (this.clock > RACE_LIMIT && !this.over()) this.call();
  }

  // The rival with a Thunder Spike strikes you when it is behind and close.
  rivalBolt(r) {
    r.cdBolt -= STEP;
    if (r.cdBolt > 0) return;
    const me = this.world.player;
    const rp = r.p;
    const behind = rp.y - me.y;
    if (behind < 60 || behind > 760 || this.world.finished || me.safe > 0 || me.stun > 0) return;
    const lv = G.relicById('bolt').lv[(r.persona.relic.lv || 1) - 1];
    if (shock(this.world, lv.dur * 0.55)) {
      r.cdBolt = lv.cd + 6;
      this.fx.push({ kind: 'bolt', fx: rp.x + CFG.w / 2, fy: rp.y, tx: me.x + CFG.w / 2, ty: me.y + CFG.h / 2, t: 0.45, color: r.persona.color });
      this.say(`${r.persona.name} struck you!`, r.persona.color);
      this.world.events.push('struck');
    } else r.cdBolt = 1;
  }

  // Your Thunder Spike: the nearest rival ahead, else the nearest one at all.
  playerBolt() {
    const me = this.world.player;
    const lv = this.relic && this.relic.id === 'bolt' ? G.relicById('bolt').lv[this.relic.lv - 1] : null;
    let best = null;
    let bestD = Infinity;
    for (const r of this.racers) {
      if (r.finished) continue;
      const ahead = me.y - r.p.y;     // positive when the rival is higher
      const d = Math.abs(ahead) + (ahead > -80 ? 0 : 400);
      if (Math.abs(ahead) < 1100 && d < bestD) { bestD = d; best = r; }
    }
    if (!best || !lv || !best.shock(lv.dur)) {
      me.abilityCd = 0.8;           // nobody to hit: no penalty
      // A fizzle, not a thunderclap: the strike's own sound and sparks are swapped for a dud.
      const ev = this.world.events;
      const at = ev.indexOf('bolt');
      if (at >= 0) ev[at] = 'nobolt'; else ev.push('nobolt');
      return;
    }
    this.bolts++;
    this.fx.push({ kind: 'bolt', fx: me.x + CFG.w / 2, fy: me.y, tx: best.p.x + CFG.w / 2, ty: best.p.y + CFG.h / 2, t: 0.45, color: '#fff2a8' });
    this.say(`You struck ${best.persona.name}!`, '#fff2a8');
  }

  // 1 for the leader. Finished climbers count by time, the rest by height.
  rankOf(who) {
    const list = this.standings();
    const i = list.findIndex((s) => s.who === who);
    return i + 1;
  }

  standings() {
    const w = this.world;
    const me = { who: -1, name: 'You', color: '#ffd166', height: this.heightOf(w), finished: this.playerT > 0, t: this.playerT };
    const rows = [me];
    for (const r of this.racers) {
      rows.push({ who: r.id, name: r.persona.name, color: r.persona.color, height: r.finished ? 9999 : r.height(), finished: r.finished, t: r.finishT, falls: r.falls });
    }
    rows.sort((a, b) => {
      if (a.finished && b.finished) return a.t - b.t;
      if (a.finished) return -1;
      if (b.finished) return 1;
      return b.height - a.height;
    });
    return rows;
  }

  playerFinished() {
    if (this.playerT > 0) return;
    this.playerT = this.world.time;
    this.finishers.push({ who: -1, t: this.playerT });
    if (this.firstT === null) this.firstT = this.clock;
    this.place = this.rankOf(-1);
    this.phase = 'done';
  }

  over() { return this.phase === 'done'; }

  // The race is called with you still climbing.
  call() {
    this.place = this.rankOf(-1);
    this.dnf = true;
    this.phase = 'done';
  }

  // How the field stands in the end, for the results screen.
  results() {
    return this.standings();
  }

  work(deadline) {
    if (this.phase !== 'run') return;
    for (const r of this.racers) {
      if (performance.now() > deadline) break;
      r.work(deadline);
    }
  }
}
