// The gear system: six pieces of kit, each with five levels and a choice of two paths from level 3,
// one relic (an ability on a key) and set bonuses. Nothing here touches the page, so the shop, the
// rivals and the balance tests all read the same numbers.
//
// A gear object looks like { hook: { lv: 2, spec: null }, boots: { lv: 4, spec: 'b' }, ... }.
// Everything a piece does is a short list of effects: [config key, 'add' | 'mul', amount per level, label, unit].
// 'add' adds amount x level. 'mul' multiplies by 1 + amount x level. Level 1 and 2 use the core effects.
// From level 3 the chosen path adds its own effects, once for each level past 2.
import { CFG, CFG_EXTRA } from './sim.js';

const BASE = { ...CFG, ...CFG_EXTRA };

export const MAX_LEVEL = 5;
export const SPEC_LEVEL = 3;                 // the level at which a path has to be chosen
export const COSTS = [90, 150, 240, 360, 540];
export const RESPEC_COST = 150;

export const SLOTS = [
  {
    id: 'hook', name: 'Grapnel', icon: 'hook', blurb: 'The hook at the end of your line.',
    core: [['ropeRange', 'add', 6, 'Reach', 'px'], ['reel', 'mul', 0.04, 'Reel speed', '%']],
    a: { name: 'Longshot', blurb: 'Throws far. Rings across the gap come into play.', fx: [['ropeRange', 'add', 10, 'Reach', 'px']] },
    b: { name: 'Winch', blurb: 'Hauls fast and springs you higher off the line.', fx: [['reel', 'mul', 0.06, 'Reel speed', '%'], ['hopMul', 'add', 0.03, 'Rope hop', '%']] },
  },
  {
    id: 'boots', name: 'Boots', icon: 'boots', blurb: 'What you stand, run and leap on.',
    core: [['jump', 'mul', 0.012, 'Jump', '%'], ['run', 'mul', 0.024, 'Run speed', '%']],
    a: { name: 'Springheel', blurb: 'A harder push-off and a longer grace at the edge.', fx: [['jump', 'mul', 0.016, 'Jump', '%'], ['coyote', 'add', 0.012, 'Edge grace', 's']] },
    b: { name: 'Sprinter', blurb: 'Faster on the flat, quicker off the mark.', fx: [['run', 'mul', 0.035, 'Run speed', '%'], ['accelGround', 'mul', 0.06, 'Start-up', '%']] },
  },
  {
    id: 'gloves', name: 'Gloves', icon: 'gloves', blurb: 'Grip for the swing and the let-go.',
    core: [['pump', 'mul', 0.035, 'Swing power', '%'], ['flingBoost', 'add', 0.08, 'Fling bonus', '%']],
    a: { name: 'Swinger', blurb: 'Swings build speed fast.', fx: [['pump', 'mul', 0.04, 'Swing power', '%']] },
    b: { name: 'Slingshot', blurb: 'Letting go on the way up throws you far.', fx: [['flingBoost', 'add', 0.18, 'Fling bonus', '%'], ['hopMul', 'add', 0.025, 'Rope hop', '%']] },
  },
  {
    id: 'cloak', name: 'Cloak', icon: 'cloak', blurb: 'Softens the falls and the knocks.',
    core: [['maxFall', 'mul', -0.03, 'Fall speed', '%'], ['apexGravity', 'mul', -0.02, 'Hang time', '%'], ['stunMul', 'mul', -0.06, 'Stun time', '%']],
    a: { name: 'Glider', blurb: 'Drops slowly and floats at the top of a jump.', fx: [['maxFall', 'mul', -0.06, 'Fall speed', '%'], ['fallGravity', 'mul', -0.03, 'Fall pull', '%']] },
    b: { name: 'Bulwark', blurb: 'Shrugs off hits and recovers fast.', fx: [['stunMul', 'mul', -0.08, 'Stun time', '%'], ['safeMul', 'mul', 0.1, 'Grace after a hit', '%']] },
  },
  {
    id: 'lantern', name: 'Lantern', icon: 'lantern', blurb: 'Holds the storm back.',
    core: [['stormMul', 'mul', -0.04, 'Storm speed', '%']],
    a: { name: 'Dawnlight', blurb: 'The storm crawls.', fx: [['stormMul', 'mul', -0.05, 'Storm speed', '%']] },
    b: { name: 'Beacon', blurb: 'Camps burn longer, with a calm to rest in.', fx: [['campGrace', 'add', 2.5, 'Camp calm', 's'], ['stormMul', 'mul', -0.02, 'Storm speed', '%']] },
  },
  {
    id: 'charm', name: 'Charm', icon: 'charm', blurb: 'Luck, and a pull on loose embers.',
    core: [['embers', 'add', 0.06, 'Ember haul', '%'], ['magnet', 'add', 10, 'Ember pull', 'px']],
    a: { name: 'Fortune', blurb: 'Every ember, every prize, a little more.', fx: [['embers', 'add', 0.1, 'Ember haul', '%'], ['prize', 'add', 0.04, 'Prize money', '%']] },
    b: { name: 'Second Wind', blurb: 'The storm is thrown back instead of taking you.', fx: [['windSaves', 'save', 1, 'Second winds', '']] },
  },
];

// Matching kit pays off.
export const SETS = [
  { id: 'kit', name: "Climber's Kit", need: 'every piece at level 1', test: (g) => SLOTS.every((s) => g[s.id].lv >= 1), fx: [['reel', 'mul', 0.03, 'Reel speed', '%']] },
  { id: 'vet', name: 'Veteran', need: 'every piece at level 3', test: (g) => SLOTS.every((s) => g[s.id].lv >= 3), fx: [['pump', 'mul', 0.03, 'Swing power', '%'], ['stunMul', 'mul', -0.05, 'Stun time', '%']] },
  { id: 'doom', name: 'Doomforged', need: 'every piece at level 5', test: (g) => SLOTS.every((s) => g[s.id].lv >= 5), fx: [['run', 'mul', 0.03, 'Run speed', '%'], ['jump', 'mul', 0.02, 'Jump', '%'], ['stormMul', 'mul', -0.03, 'Storm speed', '%']] },
];

// Relics: one is carried at a time and fired with Q, Shift or the gamepad's Y. Three levels each.
export const RELICS = [
  { id: 'dash', name: 'Gale Sash', blurb: 'A burst of speed the way you are facing. Works on the rope too.',
    cost: [420, 620, 900], lv: [{ power: 380, cd: 7 }, { power: 470, cd: 6 }, { power: 560, cd: 5 }], line: (l) => `+${l.power} speed, ${l.cd}s recharge` },
  { id: 'airhop', name: 'Windstep', blurb: 'One more leap in mid-air. Saves a fall, or reaches a ring.',
    cost: [420, 620, 900], lv: [{ power: 0.85, cd: 6 }, { power: 0.95, cd: 5 }, { power: 1.05, cd: 4 }], line: (l) => `${Math.round(l.power * 100)}% jump, ${l.cd}s recharge` },
  { id: 'brake', name: 'Stormbell', blurb: 'Rings out and shoves the storm back down the mountain.',
    cost: [480, 700, 1000], lv: [{ push: 150, dur: 2, cd: 32 }, { push: 210, dur: 3, cd: 27 }, { push: 280, dur: 4, cd: 22 }], line: (l) => `storm back ${l.push / 10} m, calm ${l.dur}s, ${l.cd}s recharge` },
  { id: 'surge', name: 'Eagle Eye', blurb: 'For a few seconds your line reaches half again as far.',
    cost: [480, 700, 1000], lv: [{ dur: 4, cd: 24 }, { dur: 5.5, cd: 20 }, { dur: 7, cd: 16 }], line: (l) => `+50% reach for ${l.dur}s, ${l.cd}s recharge` },
  { id: 'bolt', name: 'Thunder Spike', blurb: 'Calls lightning down on the rival nearest ahead of you.',
    cost: [540, 780, 1100], lv: [{ dur: 1.6, cd: 20 }, { dur: 2.2, cd: 16 }, { dur: 2.8, cd: 13 }], line: (l) => `${l.dur}s stun, ${l.cd}s recharge` },
];

export const relicById = (id) => RELICS.find((r) => r.id === id) || null;

export function emptyGear() {
  const g = {};
  for (const s of SLOTS) g[s.id] = { lv: 0, spec: null };
  return g;
}

// Gear from a plain list of levels, e.g. for a rival: levels in slot order, paths as 'a' or 'b'.
export function gearFrom(levels, paths = 'aaaaaa') {
  const g = emptyGear();
  SLOTS.forEach((s, i) => {
    const lv = Math.max(0, Math.min(MAX_LEVEL, levels[i] || 0));
    g[s.id] = { lv, spec: lv >= SPEC_LEVEL ? (paths[i] === 'b' ? 'b' : 'a') : null };
  });
  return g;
}

export function sanitize(g) {
  const out = emptyGear();
  if (!g || typeof g !== 'object') return out;
  for (const s of SLOTS) {
    const e = g[s.id];
    if (!e) continue;
    const lv = Math.max(0, Math.min(MAX_LEVEL, e.lv | 0));
    out[s.id] = { lv, spec: lv >= SPEC_LEVEL ? (e.spec === 'b' ? 'b' : 'a') : null };
  }
  return out;
}

function applyFx(m, list, n) {
  for (const [key, mode, per] of list) {
    if (mode === 'save') continue;
    const cur = m[key] ?? BASE[key] ?? (key === 'embers' || key === 'prize' || key === 'magnet' ? 0 : 1);
    m[key] = mode === 'add' ? cur + per * n : cur * (1 + per * n);
  }
}

// What a piece adds at this level and path, as a list of [label, text] for the shop.
export function describe(slot, lv, spec) {
  const totals = new Map();
  const note = (list, n) => {
    for (const [key, mode, per, label, unit] of list) {
      const e = totals.get(key) || { label, unit, mode, amount: 0, key };
      if (mode === 'mul') e.amount += per * n;
      else e.amount += per * n;
      totals.set(key, e);
    }
  };
  note(slot.core, lv);
  if (lv > 2 && spec) note(slot[spec].fx, lv - 2);
  const rows = [];
  for (const e of totals.values()) {
    if (e.mode === 'save') continue;
    const v = e.amount;
    let text;
    if (e.unit === '%') text = `${v >= 0 ? '+' : ''}${Math.round(v * 100)}%`;
    else if (e.unit === 's') text = `+${v < 1 ? v.toFixed(2) : v.toFixed(1)}s`;
    else text = `+${Math.round(v)} ${e.unit}`;
    rows.push([e.label, text]);
  }
  const saves = windSaves(slot.id, lv, spec);
  if (saves) rows.push(['Second winds', `${saves} per race`]);
  return rows;
}

function windSaves(slotId, lv, spec) {
  if (slotId !== 'charm' || spec !== 'b' || lv < 3) return 0;
  return Math.floor((lv - 2 + 1) / 2);
}

export function activeSets(g) {
  return SETS.filter((s) => s.test(g));
}

// The numbers a world plays by when this gear is worn. Pass a world's race rules in `extra`.
export function mods(g, relic = null, extra = null) {
  const m = {};
  let embers = 0;
  let prize = 0;
  let magnet = 0;
  for (const s of SLOTS) {
    const { lv, spec } = g[s.id];
    if (!lv) continue;
    applyFx(m, s.core, lv);
    if (lv > 2 && spec) applyFx(m, s[spec].fx, lv - 2);
  }
  for (const set of activeSets(g)) applyFx(m, set.fx, 1);
  const charm = g.charm;
  embers = (m.embers || 0);
  prize = (m.prize || 0);
  magnet = (m.magnet || 0);
  delete m.embers; delete m.prize; delete m.magnet;
  m.windSaves = windSaves('charm', charm.lv, charm.spec);
  m.emberMul = 1 + embers;
  m.prizeMul = 1 + prize;
  m.magnetR = 34 + magnet;
  // Sane floors: gear should make things easier, never break the physics.
  if (m.stormMul !== undefined) m.stormMul = Math.max(0.5, m.stormMul);
  if (m.stunMul !== undefined) m.stunMul = Math.max(0.35, m.stunMul);
  if (m.apexGravity !== undefined) m.apexGravity = Math.max(0.4, m.apexGravity);
  if (m.maxFall !== undefined) m.maxFall = Math.max(560, m.maxFall);
  if (relic && relic.id && relic.lv > 0) {
    const r = relicById(relic.id);
    m.relic = { id: r.id, ...r.lv[relic.lv - 1] };
  }
  if (extra) {
    for (const k of Object.keys(extra)) {
      if (k === 'stormMul') m.stormMul = (m.stormMul ?? 1) * extra.stormMul;
      else m[k] = extra[k];
    }
  }
  return m;
}

// One number for "how strong is this kit", for the circuit's recommendations. Roughly 0 to 360.
export function power(g, relic = null) {
  let p = 0;
  for (const s of SLOTS) p += g[s.id].lv * 10;
  p += activeSets(g).length * 10;
  if (relic && relic.id) p += relic.lv * 10;
  return p;
}

// What the next upgrade of a piece would cost and need.
export function nextUpgrade(g, slotId) {
  const e = g[slotId];
  if (e.lv >= MAX_LEVEL) return { maxed: true };
  const to = e.lv + 1;
  return { maxed: false, to, cost: COSTS[e.lv], needsSpec: to === SPEC_LEVEL && !e.spec };
}

// Returns the cost paid, or 0 when it could not be done.
export function buy(save, slotId, spec = null) {
  const g = save.gear;
  const up = nextUpgrade(g, slotId);
  if (up.maxed || save.embers < up.cost) return 0;
  if (up.needsSpec && spec !== 'a' && spec !== 'b') return 0;
  save.embers -= up.cost;
  g[slotId].lv = up.to;
  if (up.needsSpec) g[slotId].spec = spec;
  return up.cost;
}

export function respec(save, slotId) {
  const e = save.gear[slotId];
  if (e.lv < SPEC_LEVEL || save.embers < RESPEC_COST) return 0;
  save.embers -= RESPEC_COST;
  e.spec = e.spec === 'a' ? 'b' : 'a';
  return RESPEC_COST;
}

export function relicLevel(save, id) {
  return save.relics[id] || 0;
}

export function buyRelic(save, id) {
  const r = relicById(id);
  const lv = relicLevel(save, id);
  if (!r || lv >= 3 || save.embers < r.cost[lv]) return 0;
  const cost = r.cost[lv];
  save.embers -= cost;
  save.relics[id] = lv + 1;
  if (!save.relic) save.relic = id;
  return cost;
}

export function equipRelic(save, id) {
  if (relicLevel(save, id) > 0) save.relic = id;
}

export function equippedRelic(save) {
  return save.relic && relicLevel(save, save.relic) > 0 ? { id: save.relic, lv: relicLevel(save, save.relic) } : null;
}
