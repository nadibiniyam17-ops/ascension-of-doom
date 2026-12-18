// Runs every circuit race to the end in Node, with you standing still at the start:
// every rival should reach the summit (or the race be called), and nothing should throw.
//   node tools/checks/races.mjs            all eight races
//   node tools/checks/races.mjs 0,7        just these
import { CIRCUIT, Race } from '../../js/race.js';
import { step, STEP } from '../../js/sim.js';
import * as G from '../../js/gear.js';

const which = (process.argv[2] || CIRCUIT.map((_, i) => i).join(',')).split(',').map(Number);
const idle = { left: false, right: false, up: false, down: false, jumpHeld: false, jumpPressed: false, hookHeld: false, hookPressed: false, aimActive: false, aimX: 0, aimY: 0 };
let bad = 0;
for (const i of which) {
  const race = new Race(CIRCUIT[i], { gear: G.emptyGear(), relics: {}, relic: null }, 1);
  race.start();
  let ticks = 0;
  while (!race.over() && ticks < 120 * 1200) {
    step(race.world, idle);
    race.tick(race.world.events);
    race.work(performance.now() + 4);
    ticks++;
  }
  const finished = race.racers.filter((r) => r.finished).length;
  if (!race.over() || finished === 0) bad++;
  console.log(`${CIRCUIT[i].name.padEnd(24)} ${race.over() ? 'called' : 'STILL RUNNING'} after ${(ticks * STEP).toFixed(0)}s, ${finished}/${race.racers.length} rivals finished`);
}
process.exit(bad ? 1 : 0);
