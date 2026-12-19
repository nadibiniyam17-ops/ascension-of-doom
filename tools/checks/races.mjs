// Runs every circuit race to the end in Node, with you standing still at the start:
// The shared storm eliminates an idle courier without a checkpoint respawn.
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

  if (!race.over() || !race.lost || !race.dnf || race.world.camps.length!==1) bad++;
  // Also run the field with a lead courier above the storm, so we check
  // the rivals all the way up, including elimination on missed jumps.
  const field = new Race(CIRCUIT[i], {gear:G.emptyGear(),relics:{},relic:null},1);
  field.start();
  for(let t=0;t<120*180 && field.racers.some(r=>!r.finished&&!r.out);t++){
    field.world.player.y=field.level.top-200;
    field.world.player.vy=0;
    step(field.world,idle);
    field.tick(field.world.events);
    field.work(performance.now()+4);
    if(field.racers.some(r=>!r.finished&&!r.out&&r.world.storm.y!==field.world.storm.y))throw Error('storm mismatch');
  }
  const finished=field.racers.filter(r=>r.finished).length;
  const out=field.racers.filter(r=>r.out).length;
  if(!finished||finished+out!==field.racers.length)bad++;
  console.log(CIRCUIT[i].name, 'idle catch', (ticks*STEP).toFixed(1), 'finished', finished, 'out',out);
}
process.exit(bad ? 1 : 0);
