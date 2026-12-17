// A small bot that tries to make one step of the climb with the real physics.
// The endless generator asks it about every long ring chain, so no chain is ever handed out that
// nothing can make. (tools/endless-test.mjs is the heavier version of the same idea.)
import { createWorld, step, CFG, STEP } from './sim.js';

const NONE = { left: false, right: false, up: false, down: false, jumpHeld: false, jumpPressed: false, hookHeld: false, hookPressed: false, aimActive: true, aimX: 0, aimY: 0 };

const STYLES = [];
for (const offset of [0, -40, 40, -90, 90]) {
  for (const len of [3, 40, 110]) {
    for (const land of [0, -40, 40, -75]) {
      STYLES.push({ offset, len, land, hold: 2.5 });
      for (const hold of [2, 3.5, 5]) STYLES.push({ offset, len, land, hold, timed: true });
    }
  }
}
const TRY = STYLES.filter((_, i) => i % 4 === 0);   // the same sample tools/endless-test.mjs uses
const WAITS = [0, 1.2, 2.4];

function* attempt(from, to, rings, wait, style, near) {
  // The two isles and the chain's rings come first; the neighbours are there so they can get in the way, as they would in play.
  const others = near.platforms.filter((q) => q !== from && q !== to).map((q) => ({ ...q, camp: undefined }));
  const level = { platforms: [{ ...from, camp: 0 }, { ...to, camp: undefined }, ...others], anchors: [...rings, ...near.anchors.filter((r) => !rings.includes(r))].map((r) => ({ ...r })), hazards: near.hazards || [], winds: [], droppers: near.droppers || [], signs: [], route: [], top: 0 };
  delete level.platforms[1].camp;
  const w = createWorld(level);
  w.storm.active = false;
  w.storm.grace = 1e9;
  w.checkpoint = 0;
  const p = w.player;
  p.safe = 0;
  const A = () => w.platforms[0];
  const B = () => w.platforms[1];
  const first = rings.length ? w.anchors[0] : null;
  const aimX = first ? first.x : B().x + B().w / 2;
  p.x = Math.max(A().x + 4, Math.min(A().x + A().w - CFG.w - 4, aimX - CFG.w / 2 + style.offset));
  p.y = A().y - CFG.h;
  p.ground = 0;
  let ring = 0;
  let held = 0;
  const limit = 3.5 + 2.2 * rings.length;
  let n = 0;
  for (let t = 0; t < limit; t += STEP) {
    if (++n % 30 === 0) yield;     // lets the caller spread the work over frames
    const inp = { ...NONE };
    const b = B();
    const tx = b.x + b.w / 2 + style.land;
    const cx = p.x + CFG.w / 2;
    const steer = () => { if (cx < tx - 8) inp.right = true; else if (cx > tx + 8) inp.left = true; };
    if (t >= wait) {
      if (ring < rings.length) {
        const a = w.anchors[ring];
        inp.aimX = a.x;
        inp.aimY = a.y;
        inp.hookHeld = true;
        if (p.rope !== ring) {
          inp.hookPressed = true;
          if (p.rope >= 0) { inp.hookHeld = false; inp.hookPressed = false; }
          if (ring > 0 && p.rope < 0) steer();
        } else {
          held += STEP;
          inp.up = true;
          if (style.timed) { if (p.vx >= 0) inp.right = true; else inp.left = true; }
          const next = ring + 1 < rings.length ? w.anchors[ring + 1].x : tx;
          const toward = !style.timed || p.vx * Math.sign(next - cx) > 60;
          if ((p.len <= CFG.ropeMin + style.len && toward) || held > style.hold) {
            inp.jumpPressed = true;
            inp.jumpHeld = true;
            inp.hookHeld = false;
            ring++;
            held = 0;
          }
        }
      } else { inp.jumpHeld = true; steer(); }
    }
    step(w, inp);
    if (p.ground === 1) return true;
    if (p.y > A().y + 420) return false;     // fell away: no point playing on
    if (w.events.includes('caught')) return false;
  }
  return false;
}

// True if at least one timing and style gets from `from` to `to` through `rings`.
// A generator: each `yield` is a good moment to hand the thread back to the game.
export function* passableCo(from, to, rings, near = { platforms: [], anchors: [], hazards: [], droppers: [] }) {
  for (const wait of WAITS) for (const style of TRY) if (yield* attempt(from, to, rings, wait, style, near)) return true;
  return false;
}

export function passable(from, to, rings, near) {
  const co = passableCo(from, to, rings, near);
  for (;;) { const r = co.next(); if (r.done) return r.value; }
}
