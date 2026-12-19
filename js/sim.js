// The Ascension of Doom: simulation. No DOM here, so the route test can run it in Node.
// y grows downward; climbing means y goes negative.

export const STEP = 1 / 120;
export const WORLD_W = 1600;

export const CFG = {
  gravity: 1900,
  run: 290,
  accelGround: 3800,
  accelAir: 2000,
  fallGravity: 1.38,
  apexGravity: 0.62,
  maxFall: 920,
  hookBuffer: 0.18,
  ledge: 9,
  jump: 690,
  coyote: 0.11,
  buffer: 0.13,
  ropeRange: 300,
  ropeMin: 42,
  reel: 340,
  pump: 980,
  maxSpeed: 1300,
  w: 22,
  h: 34,
};

// Gear and race rules change the numbers a world plays by. Every tunable is read from world.cfg,
// which starts as a copy of CFG, so a rival with other gear can be simulated beside the player.
export const CFG_EXTRA = {
  stormMul: 1,        // how fast the storm climbs
  stunMul: 1,         // how long a hit stuns
  safeMul: 1,         // how long the grace after a hit lasts
  hopMul: 1,          // the jump off a rope
  flingBoost: 1,      // the extra speed of letting go on the way up
  campGrace: 0,       // extra seconds of calm at a camp
  windSaves: 0,       // storm catches turned into a shove back
  relic: null,        // { id, cd, power, dur, push } the equipped active ability
  climbT: 1,          // seconds a ledge climb takes; 0 turns climbing off
};

export function createWorld(level, hard = false, mods = null) {
  const world = {
    hard,
    cfg: { ...CFG, ...CFG_EXTRA, ...(mods || {}) },
    saves: 0,
    stormAlways: false,
    time: 0,
    clock: 0,
    events: [],
    platforms: level.platforms.map((p) => ({
      ...p, ox: p.x, oy: p.y, dx: 0, dy: 0, timer: 0, gone: false, fall: 0,
    })),
    anchors: level.anchors.map((a) => ({ ...a, ox: a.x, oy: a.y, broken: false, timer: 0, fall: 0 })),
    hazards: level.hazards,
    winds: level.winds,
    droppers: level.droppers.map((d) => ({ ...d, t: d.phase })),
    rocks: Array.from({ length: 24 }, () => ({ x: 0, y: 0, vy: 0, on: false })),
    camps: [],
    checkpoint: 0,
    finished: false,
    target: -1,
    storm: { y: 900, active: false, grace: 6 },
    player: {
      x: 0, y: 0, px: 0, py: 0, vx: 0, vy: 0, face: 1,
      ground: -1, coyote: 0, buffer: 0, stun: 0, safe: 0, drop: 0,
      rope: -1, len: 0, ropeAt: 0, lastRope: -1, lastRopeT: 0, jumping: false,
      hookT: 0, reelT: 0, abilityCd: 0, surgeT: 0,
      climb: null, climbCd: 0, leftId: -1, leftT: 0,
    },
  };
  world.platforms.forEach((p, i) => { if (p.camp !== undefined) world.camps[p.camp] = i; });
  world.saves = world.cfg.windSaves;
  respawn(world, 0);
  return world;
}

export function respawn(world, camp) {
  world.checkpoint = camp;
  const c = world.platforms[world.camps[camp]];
  const p = world.player;
  p.x = p.px = c.x + c.w * 0.5 - CFG.w / 2;
  p.y = p.py = c.y - CFG.h;
  p.vx = p.vy = 0;
  p.rope = -1;
  p.ground = world.camps[camp];
  p.stun = 0;
  p.safe = 1;
  p.drop = 0;
  p.jumping = false;
  p.climb = null;
  p.climbCd = 0;
  p.hookT = p.reelT = 0;
  world.storm.y = c.y + 620;
  world.storm.grace = 6;
  world.storm.active = world.hard || camp >= 1 || world.stormAlways;
  for (const q of world.platforms) { q.gone = false; q.timer = 0; q.fall = 0; }
  for (const a of world.anchors) { a.broken = false; a.timer = 0; a.fall = 0; }
  for (const r of world.rocks) r.on = false;
}

export function rangeOf(world) {
  return world.cfg.ropeRange * (world.rig===0 ? 1.24 : 1) * (world.player.surgeT > 0 ? 1.5 : 1);
}

export function pickTarget(world, input) {
  const p = world.player;
  const cx = p.x + CFG.w / 2;
  const cy = p.y + CFG.h / 2;
  const range = rangeOf(world);
  let best = -1;
  let bestScore = Infinity;
  let aimAng = 0;
  if (input.aimActive) aimAng = Math.atan2(input.aimY - cy, input.aimX - cx);
  for (let i = 0; i < world.anchors.length; i++) {
    const a = world.anchors[i];
    if (a.broken) continue;
    const dx = a.x - cx;
    const dy = a.y - cy;
    if (dy > range || dy < -range || dx > range || dx < -range) continue;
    const d = Math.sqrt(dx * dx + dy * dy);
    if (d > range) continue;
    let score;
    if (input.aimActive) {
      const mx = a.x - input.aimX;
      const my = a.y - input.aimY;
      const near = Math.sqrt(mx * mx + my * my);
      let diff = Math.abs(Math.atan2(dy, dx) - aimAng);
      if (diff > Math.PI) diff = 2 * Math.PI - diff;
      if (near > 110 && diff > 0.6) continue;
      score = Math.min(near * 2, diff * 500 + d * 0.15);
    } else {
      // No mouse: prefer anchors overhead and in the facing direction.
      score = d + (dy > -20 ? 500 : 0) - Math.min(0, dy) * -0.6 - (dx * p.face > 0 ? 60 : 0);
      if (i === p.lastRope && p.lastRopeT > 0) score += 600;
    }
    if (score < bestScore) { bestScore = score; best = i; }
  }
  return best;
}

function release(world) {
  const p = world.player;
  p.lastRope = p.rope;
  p.lastRopeT = 0.6;
  p.rope = -1;
}

function updateMovers(world, dt) {
  const t = world.clock;
  for (const q of world.platforms) {
    q.dx = 0;
    q.dy = 0;
    if (q.move) {
      const m = q.move;
      const s = (t / m.period + m.phase) * Math.PI * 2;
      const nx = q.ox + (m.orbit ? Math.cos(s) * m.orbit : Math.sin(s) * m.ax);
      const ny = q.oy + (m.orbit ? Math.sin(s) * m.orbit : Math.sin(s) * m.ay);
      q.dx = nx - q.x;
      q.dy = ny - q.y;
      q.x = nx;
      q.y = ny;
    }
    if (q.kind === 'crumble' && q.timer > 0) {
      q.timer += dt;
      if (!q.gone && q.timer > 0.65) { q.gone = true; world.events.push('crumble'); }
      if (q.gone) q.fall += dt;
      if (q.timer > 3.6) { q.gone = false; q.timer = 0; q.fall = 0; }
    } else if (q.gone) {
      q.fall += dt;
    }
  }
  const p = world.player;
  for (let i = 0; i < world.anchors.length; i++) {
    const a = world.anchors[i];
    if (a.move) {
      const s = (t / a.move.period + a.move.phase) * Math.PI * 2;
      const nx = a.ox + Math.sin(s) * a.move.ax;
      const ny = a.oy + Math.sin(s) * a.move.ay;
      a.dx = nx - a.x;
      a.dy = ny - a.y;
      a.x = nx;
      a.y = ny;
    }
    if (a.kind === 'ring') continue;
    // Break-away and loose anchors give way after being held.
    if (p.rope === i || a.timer > 0) a.timer += dt;
    const limit = a.kind === 'break' ? 1.3 : 0.55;
    if (!a.broken && a.timer > limit) {
      a.broken = true;
      world.events.push('snap');
      if (p.rope === i) release(world);
      if (a.link !== undefined) world.platforms[a.link].gone = true;
    }
    if (a.broken) {
      a.fall += dt;
      if (a.kind === 'break' && a.timer > 4.5) { a.broken = false; a.timer = 0; a.fall = 0; }
    }
  }
}

function hit(world, vx, vy) {
  const p = world.player;
  if (p.safe > 0) return;
  if (p.rope >= 0) release(world);
  p.vx = vx;
  p.vy = vy;
  p.stun = 0.35 * world.cfg.stunMul;
  p.safe = 1.1 * world.cfg.safeMul;
  p.ground = -1;
  p.jumping = false;
  p.climb = null;
  p.climbCd = 0.5;
  world.events.push('hit');
}

function updateRocks(world, dt) {
  const p = world.player;
  for (const d of world.droppers) {
    if (Math.abs(d.y - p.y) > 1000) continue;
    d.t += dt;
    if (d.t >= d.period) {
      d.t -= d.period;
      for (const r of world.rocks) {
        if (r.on) continue;
        r.on = true;
        r.x = d.x;
        r.y = d.y;
        r.vy = 60;
        world.events.push('drop');
        break;
      }
    }
  }
  for (const r of world.rocks) {
    if (!r.on) continue;
    r.vy = Math.min(r.vy + 700 * dt, 520);
    r.y += r.vy * dt;
    if (r.y > p.y + 800) r.on = false;
    if (r.x + 14 > p.x && r.x - 14 < p.x + CFG.w && r.y + 14 > p.y && r.y - 14 < p.y + CFG.h) {
      r.on = false;
      hit(world, p.x + CFG.w / 2 < r.x ? -220 : 220, 260);
    }
  }
}

export function step(world, input, dt = STEP) {
  const p = world.player;
  const C = world.cfg;
  world.events.length = 0;
  if (world.extend) world.extend(world);
  world.clock += dt;
  if (!world.finished) world.time += dt;
  p.px = p.x;
  p.py = p.y;

  updateMovers(world, dt);

  // Ride the platform underfoot.
  if (p.ground >= 0) {
    const g = world.platforms[p.ground];
    if (g.gone) p.ground = -1;
    else { p.x += g.dx; p.y += g.dy; }
  }

  p.stun = Math.max(0, p.stun - dt);
  p.safe = Math.max(0, p.safe - dt);
  p.drop = Math.max(0, p.drop - dt);
  p.lastRopeT = Math.max(0, p.lastRopeT - dt);
  p.coyote = p.ground >= 0 ? C.coyote : Math.max(0, p.coyote - dt);
  p.buffer = input.jumpPressed ? C.buffer : Math.max(0, p.buffer - dt);

  const stunned = p.stun > 0;
  const dir = stunned ? 0 : (input.right ? 1 : 0) - (input.left ? 1 : 0);
  if (dir) p.face = dir;

  p.climbCd = Math.max(0, p.climbCd - dt);
  p.leftT = Math.max(0, p.leftT - dt);
  if (p.climb && climbing(world, input, dt, stunned)) {
    finishStep(world, dt);
    return;
  }

  world.target = p.rope >= 0 ? p.rope : pickTarget(world, input);

  p.hookT = input.hookPressed ? C.hookBuffer : Math.max(0, p.hookT - dt);
  const wantHook = input.hookPressed || (p.hookT > 0 && input.hookHeld);
  if (wantHook && p.rope < 0 && world.target >= 0 && !stunned) {
    p.hookT = 0;
    p.reelT = 0;
    const a = world.anchors[world.target];
    const dx = p.x + CFG.w / 2 - a.x;
    const dy = p.y + CFG.h / 2 - a.y;
    p.rope = world.target;
    p.ropeAt = world.clock;
    p.len = Math.max(C.ropeMin, Math.sqrt(dx * dx + dy * dy));
    p.jumping = false;
    if (p.ground >= 0) { p.vy = -240; p.ground = -1; p.coyote = 0; }
    world.events.push('hook');
  } else if (p.rope >= 0 && !input.hookHeld) {
    const speed = Math.sqrt(p.vx * p.vx + p.vy * p.vy);
    // The fling bonus is for a real swing: a line thrown and dropped at once, again and again,
    // would otherwise multiply the speed with every tap.
    if (p.vy < -150 && world.clock - p.ropeAt > 0.15) {
      p.vx *= 1 + 0.12 * C.flingBoost;
      p.vy = p.vy * (1 + 0.08 * C.flingBoost) - 90 * C.flingBoost;
    }
    release(world);
    world.events.push(speed > 520 && p.vy < 0 ? 'fling' : 'release');
  }

  if (p.buffer > 0 && !stunned) {
    if (p.rope >= 0) {
      p.vy = Math.min(p.vy, 0) * 0.5 - 610 * C.hopMul;
      p.vx += dir * 90;
      release(world);
      p.buffer = 0;
      world.events.push('hop');
    } else if (p.coyote > 0) {
      if (input.down && p.ground >= 0 && !world.platforms[p.ground].solid) {
        p.drop = 0.22;
      } else {
        p.vy = -C.jump;
        p.jumping = true;
        world.events.push('jump');
      }
      p.ground = -1;
      p.coyote = 0;
      p.buffer = 0;
    }
  }
  p.abilityCd = Math.max(0, p.abilityCd - dt);
  p.surgeT = Math.max(0, p.surgeT - dt);
  if (input.abilityPressed && C.relic && p.abilityCd <= 0 && !stunned) useRelic(world, dir);

  // Short hops when the button is let go early.
  if (p.jumping && !input.jumpHeld && p.vy < -260) p.vy = -260;
  if (p.vy >= 0) p.jumping = false;

  const onMoss = p.ground >= 0 && world.platforms[p.ground].kind === 'moss';
  if (p.rope < 0) {
    if (p.ground >= 0) {
      const rate = onMoss ? (dir ? 900 : 260) : C.accelGround;
      const want = dir * C.run;
      if (p.vx < want) p.vx = Math.min(want, p.vx + rate * dt);
      else p.vx = Math.max(want, p.vx - rate * dt);
    } else if (dir) {
      // Keep flung momentum: only accelerate up to run speed.
      if (p.vx * dir < C.run) p.vx += dir * C.accelAir * (p.vx * dir < 0 ? 1.35 : 1) * dt;
    } else if (!stunned) {
      p.vx *= 1 - 0.9 * dt;
    }
  }

  let gravity = C.gravity;
  if (p.rope < 0 && p.ground < 0) {
    if (input.jumpHeld && !stunned && Math.abs(p.vy) < 110) gravity *= C.apexGravity;
    else if (p.vy > 0) gravity *= C.fallGravity;
  }
  p.vy += gravity * dt;
  if (p.rope < 0 && p.vy > C.maxFall) p.vy = C.maxFall;

  for (const w of world.winds) {
    if (p.x + CFG.w < w.x || p.x > w.x + w.w || p.y + CFG.h < w.y || p.y > w.y + w.h) continue;
    const s = windStrength(world, w);
    if (s === 0) continue;
    const push = w.force * s * WIND_GAIN * (world.rig===2 && p.rope>=0 ? .18 : 1);
    p.vx += push * dt * (p.ground >= 0 ? 0.55 : 1);
    if (p.ground >= 0) p.x += push * 0.05 * dt;
  }

  const speed = Math.sqrt(p.vx * p.vx + p.vy * p.vy);
  if (speed > C.maxSpeed) { p.vx *= C.maxSpeed / speed; p.vy *= C.maxSpeed / speed; }

  p.x += p.vx * dt;
  for (const q of world.platforms) {
    if (!q.solid || q.gone || !overlaps(p, q)) continue;
    if (p.x + CFG.w / 2 < q.x + q.w / 2) p.x = q.x - CFG.w;
    else p.x = q.x + q.w;
    p.vx = 0;
  }
  if (p.x < 0) { p.x = 0; p.vx = 0; }
  if (p.x > WORLD_W - CFG.w) { p.x = WORLD_W - CFG.w; p.vx = 0; }

  const prevBottom = p.y + CFG.h;
  p.y += p.vy * dt;
  const wasGround = p.ground;
  const fallSpeed = p.vy;
  p.ground = -1;
  for (let i = 0; i < world.platforms.length; i++) {
    const q = world.platforms[i];
    if (q.gone || p.x + CFG.w <= q.x || p.x >= q.x + q.w) continue;
    if (q.solid) {
      if (!overlaps(p, q)) continue;
      if (p.vy > 0 && prevBottom <= q.y + Math.abs(q.dy) + 6) { p.y = q.y - CFG.h; p.vy = 0; p.ground = i; }
      else if (p.vy < 0) { p.y = q.y + q.h; p.vy = 0; }
    } else if (p.drop <= 0 && p.vy >= 0 && prevBottom <= q.y + Math.abs(q.dy) + 3 && p.y + CFG.h >= q.y) {
      p.y = q.y - CFG.h;
      p.vy = 0;
      p.ground = i;
    }
  }

  if (p.ground < 0 && p.rope < 0 && p.vy >= 0 && p.drop <= 0 && !stunned && dir) {
    for (let i = 0; i < world.platforms.length; i++) {
      const q = world.platforms[i];
      if (q.gone || q.solid) continue;
      // Gap between the body and the near edge, on the side being steered toward.
      const gap = dir > 0 ? q.x - (p.x + CFG.w) : p.x - (q.x + q.w);
      const sink = p.y + CFG.h - q.y;
      if (gap > C.ledge || gap < -CFG.w || sink <= 0 || sink > C.ledge + 3) continue;
      if (gap >= 0) p.x += dir * (gap + 2);
      p.y = q.y - CFG.h;
      p.vy = 0;
      p.ground = i;
      break;
    }
  }

  if (wasGround >= 0 && p.ground < 0) { p.leftId = wasGround; p.leftT = 0.3; }
  if (input.grab && C.climbT > 0 && !stunned && p.ground < 0 && p.rope < 0 && p.drop <= 0 && p.climbCd <= 0 && p.vy > -140) {
    startClimb(world, input, dir);
  }

  if (p.rope >= 0) {
    const a = world.anchors[p.rope];
    const reeling = input.up && !stunned;
    // The winch spins up instead of starting at full speed.
    p.reelT = reeling ? Math.min(1, p.reelT + dt * 4) : 0;
    const reelSpeed = C.reel * (world.rig===1 ? 1.55 : 1) * (0.65 + 0.55 * p.reelT);
    if (reeling) p.len = Math.max(C.ropeMin, p.len - reelSpeed * dt);
    if (input.down) p.len = Math.min(rangeOf(world), p.len + C.reel * dt);
    const dx = p.x + CFG.w / 2 - a.x;
    const dy = p.y + CFG.h / 2 - a.y;
    const d = Math.sqrt(dx * dx + dy * dy) || 1;
    const nx = dx / d;
    const ny = dy / d;
    if (dir) {
      // Pump along the tangent of the swing.
      const side = -ny * dir > 0 ? 1 : -1;
      // Extra help getting a swing started from a dead hang.
      // Only near the bottom, so it can never hold you up out to the side.
      const boost = ny > 0.9 ? Math.max(1, 1.9 - Math.hypot(p.vx, p.vy) / 400) : 1;
      const s = (ny > 0.2 ? C.pump : C.pump * 0.35) * boost;
      p.vx += -ny * side * s * dt;
      p.vy += nx * side * s * dt;
    }
    if (d > p.len) {
      p.x = a.x + nx * p.len - CFG.w / 2;
      p.y = a.y + ny * p.len - CFG.h / 2;
      let vr = p.vx * nx + p.vy * ny;
      const target = reeling && p.len > C.ropeMin ? -reelSpeed : 0;
      if (vr > target) {
        p.vx -= (vr - target) * nx;
        p.vy -= (vr - target) * ny;
      }
      p.ground = -1;
    }
    p.vx *= 1 - 0.07 * dt;
    p.vy *= 1 - 0.07 * dt;
    // Settle when hanging short and idle so it does not wobble forever.
    if (!dir && p.len <= C.ropeMin + 1) { p.vx *= 1 - 3 * dt; }
  }

  if (p.ground >= 0) {
    const g = world.platforms[p.ground];
    if (wasGround < 0 && fallSpeed > 260) {
      world.events.push(fallSpeed > 870 ? 'thud' : 'land');
    }
    if (g.kind === 'crumble' && g.timer === 0) { g.timer = 1e-6; world.events.push('crack'); }
    if (g.camp !== undefined && g.camp > world.checkpoint) {
      world.checkpoint = g.camp;
      world.storm.y = g.y + 620;
      world.storm.grace = 7 + C.campGrace;
      world.storm.active = true;
      world.events.push('camp');
    }
    if (g.summit && !world.finished) { world.finished = true; world.events.push('summit'); }
  }

  finishStep(world, dt);
}

// What happens to the climber whatever they are doing: thorns, falling rock, and the storm.
function finishStep(world, dt) {
  const p = world.player;
  const C = world.cfg;
  for (const z of world.hazards) {
    if (p.x + CFG.w > z.x && p.x < z.x + z.w && p.y + CFG.h > z.y && p.y < z.y + z.h) {
      hit(world, p.x + CFG.w / 2 < z.x + z.w / 2 ? -300 : 300, -470);
    }
  }

  updateRocks(world, dt);

  const storm = world.storm;
  if (storm.active && !world.finished) {
    if (storm.grace > 0) storm.grace -= dt;
    else {
      let rate = (world.hard ? 30 : 20) + world.checkpoint * (world.hard ? 8 : 6);
      // Circuit rivals sample the same storm as the courier.
      if (world.raceRate) rate = world.raceRate;
      if (world.endless) {
        // The storm speeds up with every metre climbed, until it outpaces anyone.
        world.peak = Math.min(world.peak, p.y);
        rate = Math.min(66, 21 + (world.platforms[0].y - world.peak) / 420);
      }
      storm.y -= rate * C.stormMul * dt;
    }
    // Never let it trail so far behind that it stops mattering.
    if (!world.raceRate && storm.y > p.y + 760) storm.y = p.y + 760;
  }
  const camp = world.platforms[world.camps[world.checkpoint]];
  const caught = storm.active && p.y + CFG.h * 0.5 > storm.y;
  if(world.raceRate){
    if(!caught&&!world.finished&&world.saves>0&&storm.y-p.y<65){
      world.saves--;storm.y+=360;world.events.push('windsave');
    }
    if(caught&&!world.finished){
      world.finished=true;world.events.push('eliminated');
    }
  }else if (world.endless) {
    // Endless: the storm ends the run, there is no camp to fall back to.
    if (!world.finished && caught) {
      world.finished = true;
      world.events.push('over');
    }
  } else if (!world.finished && (caught || p.y > camp.y + 520)) {
    if (caught && world.saves > 0 && p.y <= camp.y + 520) {
      // A second wind: the storm is thrown back instead of taking the climber.
      world.saves--;
      storm.y = p.y + CFG.h + 420;
      storm.grace = Math.max(storm.grace, 3);
      p.safe = Math.max(p.safe, 1.5);
      world.events.push('windsave');
    } else {
      world.events.push('caught');
      respawn(world, world.hard ? 0 : world.checkpoint);
    }
  }
}

// Ledge climbing. Falling or hanging by the side of an isle with the hands near its lip, steering
// toward it (or holding up in a dead drop) grabs the edge: a second of scrambling pulls the climber
// up onto the top. Only a person's input carries `grab`, so rivals and the route checker never do it.
const CLIMB_REACH = 14;   // how far from the lip the body may be
const CLIMB_ABOVE = 16;   // the body's top may be this far above the lip...
const CLIMB_BELOW = 8;    // ...or this far below it
// When each part of a climb ends, as a share of it: hanging on the lip, the haul up, the knee over.
export const CLIMB_KEYS = [0.18, 0.52, 0.76];

function startClimb(world, input, dir) {
  const p = world.player;
  const pc = p.x + CFG.w / 2;
  let best = -1;
  let bestGap = 1e9;
  for (let i = 0; i < world.platforms.length; i++) {
    const q = world.platforms[i];
    if (q.gone || q.solid || q.w < CFG.w + 10) continue;
    if (i === p.leftId && p.leftT > 0) continue;
    let gap;
    let inward;
    if (pc < q.x) { gap = q.x - (p.x + CFG.w); inward = 1; }
    else if (pc > q.x + q.w) { gap = p.x - (q.x + q.w); inward = -1; }
    else continue;
    if (gap > CLIMB_REACH) continue;
    if (!(dir === inward || (input.up && dir === 0))) continue;
    const dy = p.y - q.y;
    if (dy < -CLIMB_ABOVE || dy > CLIMB_BELOW) continue;
    // Never up onto thorns.
    const ex = inward > 0 ? q.x + 3 : q.x + q.w - CFG.w - 3;
    const ey = q.y - CFG.h;
    let blocked = false;
    for (const z of world.hazards) {
      if (ex + CFG.w > z.x && ex < z.x + z.w && ey + CFG.h > z.y && ey < z.y + z.h) { blocked = true; break; }
    }
    if (blocked || gap >= bestGap) continue;
    bestGap = gap;
    best = i;
  }
  if (best < 0) return;
  const q = world.platforms[best];
  const inward = pc < q.x ? 1 : -1;
  p.climb = { i: best, inward, t: 0, u: 0, rx: p.x - q.x, ry: p.y - q.y };
  p.vx = 0;
  p.vy = 0;
  p.jumping = false;
  p.face = inward;
  world.events.push('climb');
}

// One tick of the climb. True while the climber is still on the wall; false if they let go.
function climbing(world, input, dt, stunned) {
  const p = world.player;
  const c = p.climb;
  const q = world.platforms[c.i];
  // Pushing away from the wall while still hanging lets go, as does down or throwing the line.
  const away = c.u < CLIMB_KEYS[1] && (c.inward > 0 ? input.left && !input.right : input.right && !input.left);
  if (!q || q.gone || stunned || away || input.down || input.hookPressed) {
    p.climb = null;
    p.climbCd = 0.5;
    return false;
  }
  c.t += dt;
  const u = Math.min(1, c.t / world.cfg.climbT);
  // Hanging, the body is pressed to the rock face just under the lip.
  const hangX = c.inward > 0 ? q.x - CFG.w + 7 : q.x + q.w - 7;
  const endX = c.inward > 0 ? q.x + 3 : q.x + q.w - CFG.w - 3;
  // Catch the lip and drop onto straight arms, haul the chest up to it, roll a knee over the edge,
  // stand. Each leg eases in and out so the effort shows; the renderer reads the same CLIMB_KEYS.
  const K = [
    [0, q.x + c.rx, q.y + c.ry],
    [CLIMB_KEYS[0], hangX, q.y + 11],
    [CLIMB_KEYS[1], hangX, q.y - 14],
    [CLIMB_KEYS[2], hangX + (endX - hangX) * 0.45, q.y - 27],
    [1, endX, q.y - CFG.h],
  ];
  let k = 1;
  while (k < K.length - 1 && u > K[k][0]) k++;
  const a = K[k - 1];
  const b = K[k];
  let f = Math.max(0, Math.min(1, (u - a[0]) / (b[0] - a[0])));
  f = f * f * (3 - 2 * f);
  p.x = a[1] + (b[1] - a[1]) * f;
  p.y = a[2] + (b[2] - a[2]) * f;
  c.u = u;
  p.vx = 0;
  p.vy = 0;
  p.face = c.inward;
  if (u >= 1) {
    p.ground = c.i;
    p.climb = null;
    world.events.push('climbed');
  }
  return true;
}

// Lightning, or anything else that stops a climber where they are. False if they were in the clear.
export function shock(world, seconds) {
  const p = world.player;
  if (p.safe > 0 || world.finished) return false;
  if (p.rope >= 0) release(world);
  p.stun = seconds * world.cfg.stunMul;
  p.safe = 0.9;
  p.vx *= 0.3;
  p.jumping = false;
  p.climb = null;
  p.climbCd = 0.5;
  world.events.push('shock');
  return true;
}

// The equipped relic: one press, then it has to recharge.
function useRelic(world, dir) {
  const C = world.cfg;
  const p = world.player;
  const r = C.relic;
  const way = dir || p.face;
  switch (r.id) {
    case 'dash': {
      const base = Math.max(Math.abs(p.vx), C.run * 0.8);
      p.vx = way * (base + r.power);
      if (p.vy > 0) p.vy *= 0.35;
      if (p.rope >= 0) { p.vx += way * r.power * 0.35; }
      world.events.push('dash');
      break;
    }
    case 'airhop':
      if (p.ground >= 0 || p.rope >= 0) return;
      p.vy = -C.jump * r.power;
      p.vx += way * 90;
      p.jumping = false;
      world.events.push('airhop');
      break;
    case 'brake':
      world.storm.y += r.push;
      world.storm.grace = Math.max(world.storm.grace, 0) + r.dur;
      world.events.push('brake');
      break;
    case 'surge':
      p.surgeT = r.dur;
      world.events.push('surge');
      break;
    case 'bolt':
      world.events.push('bolt');
      break;
    default: return;
  }
  p.abilityCd = r.cd;
}

// Gusts. Each zone breathes between calm and a hard blow: three slow waves of different lengths are
// added and sharpened, so a gust never comes the same way twice. There are calms, steady breezes
// and the odd slam, and now and then the wind turns and comes back the other way, weaker.
// Returns a signed multiplier of the zone's force (negative when it has turned). `ahead` looks into
// the future by that many seconds, which is how the streaks warn of a gust before it lands.
const TAU = Math.PI * 2;
const WIND_GAIN = 1.35;
export function windStrength(world, w, ahead = 0) {
  const t = world.clock + ahead;
  const ph = w.phase;
  const a = Math.sin((t / w.period + ph) * TAU);
  const b = Math.sin((t / (w.period * 0.57) + ph * 2.3 + 0.2) * TAU);
  const c = Math.sin((t / (w.period * 2.9) + ph * 0.7 + 0.35) * TAU);
  // Calm about a third of the time, the odd slam over 1, and a flutter on top.
  let e = (0.5 * a + 0.28 * b + 0.5 * c + 0.3) * 1.3;
  if (e <= 0) return 0;
  e = Math.pow(e, 1.15) * (1 + 0.1 * Math.sin(t * 6.1 + ph * 9));
  const turn = Math.sin((t / (w.period * 4.1) + ph * 3.1) * TAU);
  const dir = turn > 0.62 ? 1 - Math.min(1, (turn - 0.62) / 0.25) * 1.5 : 1;
  return Math.min(1.8, e) * dir;
}

export function windOn(world, w) {
  return Math.abs(windStrength(world, w)) > 0.12;
}

function overlaps(p, q) {
  return p.x < q.x + q.w && p.x + CFG.w > q.x && p.y < q.y + q.h && p.y + CFG.h > q.y;
}
