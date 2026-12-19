// A skilled bot climbs every course (the solo climb and the eight race courses) in the real
// simulation, and a few long endless climbs. Exits non-zero if any of them cannot be finished.
//   node tools/checks/courses.mjs
import { buildLevel, seeded } from '../../js/level.js';
import { createEndless } from '../../js/endless.js';
import { Racer } from '../../js/racer.js';

function climb(level, seed, limitS) {
  const r = new Racer(level, { name: 'bot', color: '#fff', skill: 1, think: 0.1 }, null, seeded(seed), { grace: 1e9 });
  r.world.stormAlways = false;
  r.world.storm.active = false;
  let t = 0;
  while (!r.finished && t < 120 * limitS) { r.tick(); r.work(performance.now() + 6); t++; }
  return { r, t: t / 120 };
}

let bad = 0;
for (let seed = 1; seed <= 8; seed++) {
  const { r, t } = climb(buildLevel(seed), seed, 900);
  if (!r.finished) bad++;
  console.log(`course ${seed}: ${r.finished ? 'climbed' : 'NOT CLIMBED'} in ${t.toFixed(0)}s, ${r.falls} falls`);
}
for (const seed of [3, 41]) {
  const e = createEndless(seed);
  for (let i = 0; i < 80; i++) e.step();
  // The endless climb has no summit: the bot should reach the last step that was built.
  const level = e.level;
  const last = level.route[level.route.length - 1].to;
  level.platforms[last].summit = true;
  const { r, t } = climb(level, seed, 1200);
  if (!r.finished) bad++;
  console.log(`endless ${seed}: ${r.finished ? 'climbed' : 'NOT CLIMBED'} ${level.route.length} steps in ${t.toFixed(0)}s, ${r.falls} falls`);
}
process.exit(bad ? 1 : 0);
