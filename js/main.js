import {departure} from './departure.js';
import {routes} from './routes.js';
import {stormReady} from './tempest.js';
import * as V from './vault.js';
import {inkReady,title,choice,paper,valley} from './ink.js';
// Game shell: input, menus, HUD, saving, platform services and the frame loop.
import { buildLevel } from './level.js';
import { createEndless, BAND } from './endless.js';
import { artReady } from './art.js';
import { createWorld, respawn, step, windStrength, rangeOf, CFG, STEP } from './sim.js';
import { view, setTouchSigns, initRender, buildSprites, setEndlessView, drawWorld, updateCamera, zoneAt, emit, resetScarf } from './render.js';
import * as audio from './audio.js';
import * as G from './gear.js';
import { CIRCUIT, Race, PACES, prizeFor, sanitizeCircuit, FIELD } from './race.js';
import * as D from './ui-doom.js';
import * as T from './touch.js';

const og = window.OpenGame?.og ?? null;
const canvas = document.getElementById('game');
const ctx = initRender(canvas);
const normalLevel = buildLevel();
let level = normalLevel;
const SAVE_KEY = 'ascension-of-doom-save';
const OLD_KEY = 'skyreef-ascent-save';
const GHOST_HZ = 10;

// ---------- Save ----------
const save = { sound: true, volume: 1, quality: 'auto', run: null, best: {}, ghost: {}, height: 0,
  embers: 0, gear: G.emptyGear(), relics: {}, relic: null, circuit: sanitizeCircuit(null), pace: 'normal',
  // Screen shake starts off for people whose system asks for reduced motion.
  shake: !(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) };
try { Object.assign(save, JSON.parse(localStorage.getItem(SAVE_KEY) || localStorage.getItem(OLD_KEY)) || {}); } catch { /* fresh start */ }
// Whatever came out of storage, the gear and circuit parts are put right before anything reads them.
save.gear = G.sanitize(save.gear);
{
  const owned = {};
  for (const r of G.RELICS) owned[r.id] = Math.max(0, Math.min(3, (save.relics && save.relics[r.id]) | 0));
  save.relics = owned;
  if (!save.relic || !owned[save.relic]) save.relic = null;
}
save.embers = Math.max(0, save.embers | 0);
save.volume = [1, 0.75, 0.5, 0.25].includes(save.volume) ? save.volume : 1;
// Older or hand-edited saves: every part is checked before the game leans on it.
const isObj = (v) => v && typeof v === 'object' && !Array.isArray(v);
if (!isObj(save.best)) save.best = {};
for (const k of ['normal', 'hard']) if (!(save.best[k] > 0)) delete save.best[k];
if (!isObj(save.ghost)) save.ghost = {};
if (!isObj(save.splits)) save.splits = {};
for (const k of Object.keys(save.splits)) if (!Array.isArray(save.splits[k])) delete save.splits[k];
for (const k of Object.keys(save.ghost)) if (!Array.isArray(save.ghost[k])) delete save.ghost[k];
save.height = Math.max(0, +save.height || 0);
save.lineTap = !!save.lineTap;
save.music = !!save.music;
save.endlessBest = Math.max(0, +save.endlessBest || 0);
{
  // A saved climb has to point at a real camp of today's mountain, or it is dropped.
  const r = save.run;
  const camps = normalLevel.platforms.filter((q) => q.camp !== undefined).length;
  if (!isObj(r) || !Number.isInteger(r.camp) || r.camp < 1 || r.camp >= camps || !(r.time >= 0)) save.run = null;
  else { r.hard = false; if (!Array.isArray(r.taken)) r.taken = []; if (!Array.isArray(r.record)) r.record = []; if (!Array.isArray(r.splits)) r.splits = []; }
}
save.circuit = sanitizeCircuit(save.circuit);
// Credit completed vaults from saves made before the salvage campaign.
save.parts=Number.isInteger(save.parts)?save.parts&255:CIRCUIT.reduce((mask,d,i)=>mask|(save.circuit.results[d.id]?.time?1<<i:0),0);
if (!PACES.some((p) => p.id === save.pace)) save.pace = 'normal';
function persist() {
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch { /* storage may be blocked */ }
}

// ---------- State ----------
let world = createWorld(level);
let mode = 'title'; // title | circuit | garage | grid | play | pause | win | over | results
let page = 'main';  // title screen page: main | solo | settings
let race = null;    // the race being run, if any
let raceIndex = 0;
let boss=null;
function practiceKeeper(ready=true,seed=0){
  race=null;
  world=createWorld(normalLevel,false);
  world.cargo=[];world.rig=0;
  boss=V.encounter(world,CIRCUIT[seed-1]);
  boss.practice=true;boss.ready=ready;
  setMode('vault');
}
function stepPractice(dir){
  practiceKeeper(true,(boss.seed+dir+9)%9);
  audio.sfx('ui');
}
function toggleVaultPause(){
  if(boss.state!=='fight'||boss.ready)return;
  boss.paused=!boss.paused;
  keys.clear();T.touch.fingers.clear();mouse.down=false;
  if(!save.lineTap){boss.cast=false;boss.aim=null}
}
function vaultLine(aim=null){
  if(boss.ready||boss.paused||boss.state!=='fight')return;
  boss.aim=aim;
  if(save.lineTap)boss.cast=!boss.cast;
}
function action(){
  if(mode==='brief'){setMode(race?'grid':'play');return}
  if(mode!=='vault')return;
  if(boss.ready){boss.ready=false;return}
  if(boss.state==='fall')return;
  if(boss.state==='leaving'){
    if(boss.leave>=7.5){fadeFromScene();if(boss.practice)setMode('title');else finishRace()}
    return;
  }
  if(boss.practice&&boss.seed===8&&boss.state==='crate'){launch();return}
  if(boss.practice&&boss.state!=='fight'){
    if(boss.state==='retry')practiceKeeper(false,boss.seed);
    else setMode('title');
    return;
  }
  if(boss.paused){boss.paused=false;return;}
  if(boss.state==='retry'){fadeFromScene();if(race)startRace(raceIndex);else boss=V.encounter(world)}
  else if(boss.state==='crate'){
    boss.state='open';audio.sfx('shipment');
    if(race)save.parts|=1<<raceIndex;
    save.shipments=(save.shipments||0)+1;
    save.embers+=20+boss.count*2;persist();
  }else if(boss.state==='open'){
    if(raceIndex===7&&race&&save.parts===255)launch();
    else {fadeFromScene();if(race)finishRace();else win();}
  }
}
let outgoing=null;
function fadeFromScene(){
  const image=document.createElement('canvas');
  image.width=canvas.width;image.height=canvas.height;
  image.getContext('2d').drawImage(canvas,0,0);
  outgoing={image,t:0};
}
function launch(){
  fadeFromScene();
  boss.state='leaving';boss.leave=0;boss.vx=215;boss.vy=0;audio.sfx('shipment');
}
function switchRig(i){
  if(world.player.rope>=0&&mode==='play'){say('Release the line to change hooks',1.2);return;}
  world.rig=i;audio.sfx('rig',i);
  say(V.rigs[i]+'  ·  '+V.traits[i],1.5);
}
let sum = null;     // how the last race ended
let goT = 0;
let countStep = -1;
let selected = 0;
let hostPaused = false;
let shake = 0;
let toast = '';
let toastTime = 0;
let record = [];
let recordNext = 0;
let splits = [];    // the time each camp was reached on this climb, for comparing with the best one
let newBest = false;
let showStats = false;
let runHeight = 0;
let zoneName = -1;
const ghostPos = { x: 0, y: 0, vx: 0, vy: 0 };
const ZONE_NAMES = ['The Lower Drift', 'The Jetstream', 'The High Vault'];

// ---------- Sizing ----------
const QUALITY = [1, 0.85, 0.72, 0.6];
let qualityStep = save.quality === 'low' ? 3 : 0;
// A phone held upright shows the mountain far too small to play, so it is asked to turn sideways.
let portrait = false;
function resize() {
  const cssW = Math.max(320, window.innerWidth);
  const cssH = Math.max(240, window.innerHeight);
  portrait = window.innerHeight > window.innerWidth * 1.1 && window.innerWidth < 820;
  const dpr = window.devicePixelRatio || 1;
  // Draw a fixed budget of pixels however dense or large the screen is.
  const scale = Math.min(dpr, Math.sqrt((1600 * 900) / (cssW * cssH))) * QUALITY[qualityStep];
  canvas.width = Math.round(cssW * scale);
  canvas.height = Math.round(cssH * scale);
  const aspect = cssW / cssH;
  view.h = 720;
  view.w = 720 * aspect;
  if (view.w < 960) { view.w = 960; view.h = 960 / aspect; }
  view.k = canvas.width / view.w;
  buildSprites(world, level);
  updateCamera(world, 1, 0, true);
}
let resizeTimer = 0;
window.addEventListener('resize', () => {
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(resize, 120);
});

// ---------- Input ----------
const keys = new Set();
const mouse = { x: 0, y: 0, down: false, used: false };
const pad = { left: false, right: false, up: false, down: false, jump: false, hook: false, start: false, ability: false, back: false };
const input = { left: false, right: false, up: false, down: false, jumpHeld: false, jumpPressed: false,
  hookHeld: false, hookPressed: false, aimActive: false, aimX: 0, aimY: 0,
  grab: true };   // a person may climb a ledge; rivals' inputs never carry this
let jumpEdge = false;
let hookEdge = false;
let abilityEdge = false;

const JUMP = ['Space'];
const HOOK = ['KeyE', 'KeyJ', 'KeyK'];
const ABILITY = ['KeyQ', 'ShiftLeft', 'ShiftRight'];
const any = (list) => list.some((c) => keys.has(c));

window.addEventListener('keydown', (e) => {
  if (e.code.startsWith('Arrow') || e.code === 'Space' || e.code === 'F3') e.preventDefault();
  audio.unlock();
  T.touch.on = false;   // a keyboard is in use: the on-screen buttons step aside
  if (e.repeat) return;
  keys.add(e.code);
  if((mode==='play'||mode==='vault')&&/^Digit[123]$/.test(e.code)){switchRig(Number(e.code.at(-1))-1);return}
  if(mode==='brief'||mode==='vault'){
    if(mode==='vault'&&boss.practice&&boss.ready&&['ArrowLeft','ArrowRight'].includes(e.code)){
      stepPractice(e.code==='ArrowLeft'?-1:1);return;
    }
    if(mode==='vault'&&HOOK.includes(e.code))vaultLine();
    if(mode==='vault'&&e.code==='KeyP'){toggleVaultPause();return}
    if(e.code==='Enter'||(mode==='brief'&&e.code==='Space'))action();
    else if(e.code==='Escape'){
      if(mode==='brief'){if(race)openCircuit();else setMode('title')}
      else if(boss.practice)setMode('title');
      else toggleVaultPause();
    }
    return;
  }
  if (e.code === 'F3' || e.code === 'Backquote') { showStats = !showStats; return; }
  if (e.code === 'KeyM') { toggleSound(); return; }
  if (mode === 'play') {
    if (JUMP.includes(e.code)) jumpEdge = true;
    if (HOOK.includes(e.code)) { hookEdge = true; mouse.used = false; }
    if (ABILITY.includes(e.code)) abilityEdge = true;
    if (e.code === 'Escape' || e.code === 'KeyP') setMode('pause');
    if (e.code === 'KeyR' && !world.endless) toCamp();
  } else if (mode === 'circuit' || mode === 'garage') {
    uiKey(e.code);
  } else if (mode === 'grid') {
    if (e.code === 'Escape') { openCircuit(); }
  } else {
    const items = menuItems();
    if (!items.length) return;
    // The results buttons sit in a row, so left and right move along it as well.
    const prev = e.code === 'ArrowUp' || e.code === 'KeyW' || (mode === 'results' && (e.code === 'ArrowLeft' || e.code === 'KeyA'));
    const next = e.code === 'ArrowDown' || e.code === 'KeyS' || (mode === 'results' && (e.code === 'ArrowRight' || e.code === 'KeyD'));
    if (prev) { selected = (selected + items.length - 1) % items.length; audio.sfx('ui'); }
    else if (next) { selected = (selected + 1) % items.length; audio.sfx('ui'); }
    else if (e.code === 'Enter' || e.code === 'Space') choose(selected);
    else if (e.code === 'KeyP' && mode === 'pause') setMode('play');
    else if (e.code === 'Escape' || e.code === 'Backspace') menuBack();
  }
});
window.addEventListener('keyup', (e) => keys.delete(e.code));
// A pad that drops out mid-climb pauses the game rather than leaving the climber to fall.
function pauseForInterruption(){
  if(mode==='play')setMode('pause');
  if(mode==='vault'&&!boss.paused)toggleVaultPause();
}
window.addEventListener('gamepaddisconnected',pauseForInterruption);
window.addEventListener('blur', () => {
  keys.clear();
  mouse.down = false;
  pauseForInterruption();
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden) pauseForInterruption();
  audio.suspend(document.hidden);
});

function pointer(e) {
  const r = canvas.getBoundingClientRect();
  mouse.x = ((e.clientX - r.left) / r.width) * view.w;
  mouse.y = ((e.clientY - r.top) / r.height) * view.h;
}
const DIRS = ['left', 'right', 'up', 'down'];
let touchLayout = [];
canvas.addEventListener('pointermove', (e) => {
  const finger = T.touch.fingers.get(e.pointerId);
  if (finger !== undefined) {
    // A thumb sliding from one arrow to the next changes direction without lifting.
    pointer(e);
    if (finger === 'aim') mouse.used = true;
    else if (DIRS.includes(finger)) {
      const btn = T.buttonAt(mode==='vault'?T.combat(view):touchLayout, mouse.x, mouse.y);
      if (btn && DIRS.includes(btn.id)) T.touch.fingers.set(e.pointerId, btn.id);
    }
    return;
  }
  if (e.pointerType === 'touch') return;
  pointer(e);
  mouse.used = true;
  if (mode === 'circuit') { const r = D.hit(mouse.x, mouse.y); if (r && r.kind === 'race') D.ui.sel = r.i; }
  else if (mode === 'garage') { const r = D.hit(mouse.x, mouse.y); if (r && r.kind === 'row' && D.ui.row !== r.i) { D.ui.row = r.i; D.ui.path = 0; } }
  else if (mode !== 'play') {
    const i = hitButton();
    if (i >= 0) selected = i;
  }
});
canvas.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  if (portrait) return;
  window.focus();
  audio.unlock();
  pointer(e);
  mouse.used = true;
  if (e.button !== 0) return;
  // Keep getting this pointer's events even if it leaves the window, so a line let go outside it is let go.
  try { canvas.setPointerCapture?.(e.pointerId); } catch { /* not every pointer can be captured */ }
  if (e.pointerType === 'touch' || e.pointerType === 'pen') T.touch.on = true;
  if (mode === 'play' && T.touch.on && e.pointerType !== 'mouse') {
    touchLayout = T.layout(view, !!(race && race.relic));
    const btn = T.buttonAt(touchLayout, mouse.x, mouse.y);
    if (btn && btn.id === 'pause') { setMode('pause'); return; }
    if (btn) {
      T.touch.fingers.set(e.pointerId, btn.id);
      if (btn.id === 'jump') jumpEdge = true;
      else if (btn.id === 'hook') { hookEdge = true; mouse.used = false; }
      else if (btn.id === 'ability') abilityEdge = true;
      return;
    }
    // Anywhere else: touch a ring and hold to swing from it, like the mouse.
    T.touch.fingers.set(e.pointerId, 'aim');
    mouse.down = true;
    hookEdge = true;
    return;
  }
  if(mode==='brief'||mode==='vault'){
    if(mode==='brief'&&Math.abs(mouse.x-view.w/2+331)<=46&&Math.abs(mouse.y-view.h/2+227)<=20){
      if(race)openCircuit();else setMode('title');return;
    }
    if(mode==='vault'&&boss.practice&&boss.ready&&Math.abs(mouse.y-(view.h*.76+31))<28){
      const dx=mouse.x-view.w/2;
      if(Math.abs(dx)>175&&Math.abs(dx)<246){stepPractice(Math.sign(dx));return}
    }
    if(mode==='vault'&&boss.practice&&boss.state!=='leaving'&&Math.abs(mouse.x-view.w/2)<120&&Math.abs(mouse.y-view.h+97)<16){
      setMode('title');return;
    }
    if(mode==='vault'&&boss.state==='fight'&&!boss.paused&&!boss.ready){
      if(e.pointerType==='touch'){
        const button=T.buttonAt(T.combat(view),mouse.x,mouse.y);
        if(button){
          if(button.id==='pause'){toggleVaultPause();return}
          if(button.id==='hook')vaultLine();
          T.touch.fingers.set(e.pointerId,button.id);return;
        }
        T.touch.fingers.set(e.pointerId,'aim');
      }
      vaultLine({x:mouse.x-view.w/2,y:mouse.y-view.h*.76});
      mouse.down=true;
    }
    else action();
    return;
  }
  if (mode === 'play') {
    mouse.down = true;
    hookEdge = true;
  } else if (mode === 'circuit') applyUi(D.circuitClick(D.hit(mouse.x, mouse.y), uiEnv()));
  else if (mode === 'garage') applyUi(D.garageClick(D.hit(mouse.x, mouse.y), uiEnv()));
  else {
    const i = hitButton();
    if (i >= 0) choose(i);
  }
});
function fingerUp(e) {
  const finger = T.touch.fingers.get(e.pointerId);
  if (finger === undefined) return false;
  T.touch.fingers.delete(e.pointerId);
  if (finger === 'aim') mouse.down = false;
  return true;
}
window.addEventListener('pointerup', (e) => {
  // On phones the browser only lets sound start when a touch ends, not when it begins.
  if (e.pointerType !== 'mouse') audio.unlock();
  if (!fingerUp(e) && e.button === 0) mouse.down = false;
});
window.addEventListener('touchend', () => audio.unlock(), { passive: true });
window.addEventListener('pointercancel', (e) => { fingerUp(e); mouse.down = false; });
canvas.addEventListener('contextmenu', (e) => e.preventDefault());

function pollPad() {
  const g = navigator.getGamepads?.()[0];
  if (!g) {
    // A pad unplugged mid-press would otherwise leave its buttons held for ever.
    for (const k in pad) pad[k] = false;
    return;
  }
  const b = (i) => !!g.buttons[i]?.pressed;
  const jump = b(0);
  const hook = b(2) || b(5) || b(7);
  const start = b(9);
  const ability = b(3);
  const back = b(1);
  const left = g.axes[0] < -0.35 || b(14);
  const right = g.axes[0] > 0.35 || b(15);
  const up = g.axes[1] < -0.45 || b(12);
  const down = g.axes[1] > 0.45 || b(13);
  if((mode==='play'||mode==='vault')&&b(4)&&!pad.cycle)switchRig(((world.rig||0)+1)%3);
  pad.cycle=b(4);
  if(mode==='brief'||mode==='vault'){
    if(back&&!pad.back){
      if(mode==='brief'){if(race)openCircuit();else setMode('title')}
      else if(boss.practice)setMode('title');
      else toggleVaultPause();
    }else if(mode==='vault'&&start&&!pad.start)toggleVaultPause();
    else if(mode==='vault'&&boss.ready&&boss.practice&&((left&&!pad.left)||(right&&!pad.right)))stepPractice(left?-1:1);
    else if(jump&&!pad.jump){audio.unlock();action()}
    if(mode==='vault'&&hook&&!pad.hook)vaultLine();
    Object.assign(pad,{left,right,jump,hook,ability,start,back});return;
  }
  if (mode === 'play') {
    if (jump && !pad.jump) jumpEdge = true;
    if (hook && !pad.hook) { hookEdge = true; mouse.used = false; }
    if (start && !pad.start) setMode('pause');
    if (ability && !pad.ability) abilityEdge = true;
  } else if (mode === 'circuit' || mode === 'garage') {
    if (up && !pad.up) uiKey('ArrowUp');
    if (down && !pad.down) uiKey('ArrowDown');
    if (left && !pad.left) uiKey('ArrowLeft');
    if (right && !pad.right) uiKey('ArrowRight');
    if (jump && !pad.jump) { audio.unlock(); uiKey('Enter'); }
    if (back && !pad.back) uiKey('Escape');
    if (ability && !pad.ability) uiKey('KeyE');
  } else if (mode === 'grid') {
    if (back && !pad.back) { openCircuit(); }
  } else {
    const n = menuItems().length;
    if (n) {
      if ((up && !pad.up) || (mode === 'results' && left && !pad.left)) selected = (selected + n - 1) % n;
      if ((down && !pad.down) || (mode === 'results' && right && !pad.right)) selected = (selected + 1) % n;
      if (jump && !pad.jump) { audio.unlock(); choose(selected); }
      else if (start && !pad.start && mode === 'pause') setMode('play');
      else if (back && !pad.back) menuBack();
    }
  }
  Object.assign(pad, { left, right, up, down, jump, hook, start, ability, back });
}

function readInput() {
  const th = T.touch.fingers.size ? T.held : () => false;
  input.left = keys.has('KeyA') || keys.has('ArrowLeft') || pad.left || th('left');
  input.right = keys.has('KeyD') || keys.has('ArrowRight') || pad.right || th('right');
  input.up = keys.has('KeyW') || keys.has('ArrowUp') || pad.up || th('up');
  input.down = keys.has('KeyS') || keys.has('ArrowDown') || pad.down || th('down');
  input.jumpHeld = any(JUMP) || pad.jump || th('jump');
  input.hookHeld = mouse.down || any(HOOK) || pad.hook || th('hook');
  input.jumpPressed = jumpEdge;
  input.hookPressed = hookEdge;
  if (mode==='vault'&&save.lineTap)input.hookHeld=!!boss.cast;
  if (mode==='play'&&save.lineTap) {
    // Tap to toggle: one press throws the line and it stays on until the next press (or a leap off).
    const p = world.player;
    if (hookEdge) {
      if (p.rope >= 0) { lineLatched = false; input.hookPressed = false; }
      else lineLatched = true;
    } else if (lineLatched && p.rope < 0 && p.hookT <= 0) lineLatched = false;   // nothing caught, or let go
    input.hookHeld = lineLatched;
  }
  input.abilityPressed = abilityEdge;
  input.aimActive = mouse.used;
  input.aimX = mouse.x + view.camX;
  input.aimY = mouse.y + view.camY;
}

// ---------- Menus ----------
function menuItems() {
  const sound = `Sound: ${save.sound ? 'on' : 'off'}`;
  const gfx = `Graphics: ${save.quality === 'low' ? 'fast' : 'auto'}`;
  const shk = `Screen shake: ${save.shake ? 'on' : 'off'}`;
  if (mode === 'title') {
    if (page === 'solo') {
      const list = [];
      if (save.run) list.push({ id: 'continue', label: `Continue (camp ${save.run.camp}${save.run.hard ? ', hard' : ''})` });
      list.push({ id: 'new', label: save.run ? 'New climb' : 'Start climbing' });
      list.push({ id: 'hard', label: 'Hard climb (no camps)' });
      list.push({ id: 'endless', label: 'Endless climb' });
      list.push({ id: 'back', label: 'Back' });
      return list;
    }
    if (page === 'reset') return [{ id: 'keep', label: 'Keep my progress' }, { id: 'erase', label: 'Yes, erase everything' }];
    if (page === 'settings') return [{ id: 'sound', label: sound }, { id: 'volume', label: `Volume: ${Math.round(save.volume * 100)}%` }, { id: 'music', label: `Music: ${save.music ? 'on' : 'off'}` }, { id: 'gfx', label: gfx }, { id: 'shake', label: shk }, { id: 'line', label: `Line: ${save.lineTap ? 'tap to toggle' : 'hold'}` }, { id: 'reset', label: 'Reset all progress' }, { id: 'back', label: 'Back' }];
    return [
      { id: 'race', label: 'Supply races' },
      { id: 'garage', label: 'Gear Workshop' },
      { id: 'solo', label: 'Solo climbs' },
      { id: 'settings', label: 'Settings' },
      { id: 'practice', label: 'Vault Keeper practice' },
    ];
  }
  if (mode === 'pause') {
    return [
      { id: 'resume', label: 'Resume' },
      ...(race?[]:[{ id: 'camp', label: world.endless || world.hard ? 'Restart climb' : T.touch.on?'Back to camp':'Back to camp (R)' }]),
      { id: 'sound', label: sound },
      { id: 'gfx', label: gfx },
      { id: 'shake', label: shk },
      // Only where the browser can do it (an iPhone, for one, cannot), so the button never does nothing.
      ...(document.fullscreenEnabled || document.fullscreenElement ? [{ id: 'full', label: document.fullscreenElement ? 'Leave fullscreen' : 'Fullscreen' }] : []),
      ...(race ? [{ id: 'again', label: 'Restart the race' }] : []),
      { id: race ? 'forfeit' : 'title', label: race ? 'Leave the race' : 'Quit to title' },
    ];
  }
  if (mode === 'win') return [{ id: 'new', label: 'Climb again' }, { id: 'title', label: 'Title screen' }];
  if (mode === 'over') return [{ id: 'endless', label: 'Climb again' }, { id: 'title', label: 'Title screen' }];
  if (mode === 'results') {
    const list = [{ id: 'again', label: 'Race again' }];
    if (sum && raceIndex + 1 < CIRCUIT.length && raceIndex + 1 < save.circuit.unlocked) list.push({ id: 'next', label: 'Next race' });
    list.push({ id: 'garage', label: 'Gear workshop' }, { id: 'circuit', label: 'The circuit' });
    return list;
  }
  return [];
}

const BUTTON = { w: 340, h: 44, gap: 10 };
function buttonRect(i, n) {
  if (mode === 'results') {
    // A row along the bottom, under the results panel.
    const w = 200;
    const gap = 12;
    const total = n * w + (n - 1) * gap;
    return { x: view.w / 2 - total / 2 + i * (w + gap), y: view.h - 76, w, h: BUTTON.h };
  }
  // Long lists (settings, the race pause menu) get slimmer rows so they stay clear of the headings.
  const bh = n > 6 ? 38 : BUTTON.h;
  const gap = n > 6 ? 6 : BUTTON.gap;
  const block = n * (bh + gap);
  // The pause list starts at a fixed spot under its heading, however many rows it has.
  const base = mode === 'title' ? view.h * 0.47 : mode === 'pause' ? view.h * 0.5 - 140 : view.h * 0.5 - block / 2 + 130;
  // Reserve the controls band along the bottom.
  const bottom = 78;
  return { x: view.w * (mode==="title" ? .29 : .5) - BUTTON.w / 2, y: Math.min(base, view.h - block - bottom) + i * (bh + gap), w: BUTTON.w, h: bh };
}
const buttonTop = (i, n) => buttonRect(i, n).y;
function hitButton() {
  const n = menuItems().length;
  for (let i = 0; i < n; i++) {
    const r = buttonRect(i, n);
    if (mouse.x >= r.x && mouse.x <= r.x + r.w && mouse.y >= r.y && mouse.y <= r.y + r.h) return i;
  }
  return -1;
}

function choose(i) {
  const item = menuItems()[i];
  if (!item) return;
  audio.sfx('ui');
  switch (item.id) {
    case 'practice': practiceKeeper(); break;
    case 'race': openCircuit(); break;
    case 'garage': D.ui.from = mode === 'results' ? 'circuit' : 'title'; setMode('garage'); break;
    case 'solo': page = 'solo'; selected = 0; break;
    case 'settings': page = 'settings'; selected = 0; break;
    case 'back': page = 'main'; selected = 0; break;
    case 'reset': page = 'reset'; selected = 0; break;
    case 'keep': page = 'settings'; selected = 0; break;
    case 'erase': {
      // Everything earned goes; how the game is set up (sound, graphics, shake) stays.
      const keep = { sound: save.sound, volume: save.volume, quality: save.quality, shake: save.shake, lineTap: save.lineTap, music: save.music };
      for (const k of Object.keys(save)) delete save[k];
      Object.assign(save, { parts:0, run: null, best: {}, ghost: {}, splits: {}, height: 0, endlessBest: 0, embers: 0, gear: G.emptyGear(), relics: {}, relic: null, circuit: sanitizeCircuit(null), pace: 'normal' }, keep);
      for (const r of G.RELICS) save.relics[r.id] = 0;
      persist();
      page = 'main';
      selected = 0;
      break;
    }
    case 'again': startRace(raceIndex); break;   // from the results, or restarting from the pause menu
    case 'next': startRace(raceIndex + 1); break;
    case 'circuit': openCircuit(); break;
    case 'forfeit': race = null; openCircuit(); break;
    case 'continue': startRun(save.run.hard, save.run); break;
    case 'new': startRun(mode === 'win' && world.hard, null); break;
    case 'hard': startRun(true, null); break;
    case 'endless': startEndless(); break;
    case 'resume': setMode('play'); break;
    case 'camp':
      if (world.endless) startEndless();
      else { toCamp(); setMode('play'); }
      break;
    case 'sound': toggleSound(); break;
    case 'volume': {
      const steps = [1, 0.75, 0.5, 0.25];
      save.volume = steps[(steps.indexOf(save.volume) + 1) % steps.length];
      audio.setVolume(save.volume);
      if (!save.sound) toggleSound();
      persist();
      break;
    }
    case 'shake': save.shake = !save.shake; persist(); break;
    case 'line': save.lineTap = !save.lineTap; lineLatched = false; persist(); break;
    case 'music': save.music = !save.music; audio.setMusic(save.music); persist(); break;
    case 'full':
      if (og?.fullscreen?.request) og.fullscreen.request();
      else if (document.fullscreenElement) document.exitFullscreen?.();
      else document.documentElement.requestFullscreen?.()?.catch?.(() => {});
      break;
    case 'title': page = 'main'; setMode('title'); break;
    case 'gfx':
      save.quality = save.quality === 'low' ? 'auto' : 'low';
      qualityStep = save.quality === 'low' ? 3 : 0;
      persist();
      resize();
      break;
  }
}

// What the circuit and workshop screens draw with, and how their answers are acted on.
let envCache = null;
function uiEnv() {
  if (!envCache) envCache = { ctx, view, text, save, font: FONT, touch: false };
  envCache.touch = T.touch.on;
  return envCache;
}
function uiKey(code) {
  applyUi(mode === 'circuit' ? D.circuitKey(code, uiEnv()) : D.garageKey(code, uiEnv()));
}
function applyUi(res) {
  if (!res) return;
  if (res.sound) audio.sfx(res.sound);
  if (res.persist) persist();
  if (res.go !== undefined) startRace(res.go);
  else if (res.garage) { D.ui.from = 'circuit'; setMode('garage'); }
  else if (res.back) {
    if (mode === 'garage' && D.ui.from === 'circuit') openCircuit();
    else { page = 'main'; setMode('title'); }
  }
}

function openCircuit() {
  race = null;
  if (level !== normalLevel) {
    // A calm backdrop of the home mountain behind the menus, whatever was being played before.
    level = normalLevel;
    setEndlessView(false);
    world = createWorld(level);
    buildSprites(world, level);
    updateCamera(world, 1, 0, true);
  }
  D.ui.sel = Math.max(0, Math.min(save.circuit.unlocked, CIRCUIT.length) - 1);
  setMode('circuit');
}

function setMode(m) {
  // Keys held through the countdown carry into the race, so a runner can be leaning off the line at GO.
  const keep = m === 'play' && mode === 'grid';
  mode = m;
  selected = 0;
  if (m === 'title') race = null;
  if (!keep) { keys.clear(); T.touch.fingers.clear(); }
  if(m!=='pause'&&m!=='play')lineLatched=false;
  // On a touch screen the last tap was on a menu button, not an aim: rings are picked by facing until a ring is touched.
  if (m === 'play' && T.touch.on) mouse.used = false;
  mouse.down = false;
  jumpEdge = hookEdge = abilityEdge = false;
}

// Escape, Backspace or the pad's B: one step back from whatever menu is up.
function menuBack() {
  if (mode === 'pause') setMode('play');
  else if (mode === 'results') openCircuit();
  else if (mode === 'win' || mode === 'over') { page = 'main'; setMode('title'); }
  else if (mode === 'title' && page === 'reset') { page = 'settings'; selected = 0; }
  else if (mode === 'title' && page !== 'main') { page = 'main'; selected = 0; }
  else return;
  audio.sfx('ui');
}

function toggleSound() {
  save.sound = !save.sound;
  audio.setMuted(!save.sound);
  persist();
  if (mode === 'play') say(save.sound ? 'Sound on' : 'Sound off', 1.4);
}

// ---------- Runs ----------
function startRun(hard, resume) {
  race = null;
  if (level !== normalLevel) {
    level = normalLevel;
    setEndlessView(false);
  }
  world = createWorld(level, hard);
  V.stock(world,level.route,resume?.taken);
  buildSprites(world,level);
  record = [];
  if (resume) {
    respawn(world, resume.camp);
    world.time = resume.time;
    record = resume.record ? resume.record.slice() : [];
  } else {
    save.run = null;
    persist();
  }
  splits = resume && Array.isArray(resume.splits) ? resume.splits.slice() : [];
  recordNext = world.time;
  newBest = false;
  runHeight = 0;
  zoneName = -1;
  buildSprites(world, level);
  resetScarf(world.player.x, world.player.y);
  updateCamera(world, 1, 0, true);
  setMode(resume?'play':'brief');
}

function startEndless() {
  race = null;
  const e = createEndless((Math.random() * 1e9) >>> 0);
  level = e.level;
  setEndlessView(true);
  world = createWorld(level, false);world.rig=0;
  e.attach(world);
  record = [];
  newBest = false;
  runHeight = 0;
  zoneName = -1;
  buildSprites(world, level);
  resetScarf(world.player.x, world.player.y);
  updateCamera(world, 1, 0, true);
  setMode('play');
}

function startRace(i) {
  raceIndex = Math.max(0, Math.min(CIRCUIT.length - 1, i));
  const def = CIRCUIT[raceIndex];
  const pace = PACES.find((q) => q.id === save.pace) || PACES[1];
  race = new Race(def, save, pace.mul);
  level = race.level;
  setEndlessView(false);
  world = race.world;V.stock(world,level.route);
  record = [];
  sum = null;
  newBest = false;
  runHeight = 0;
  zoneName = -1;
  goT = 0;
  countStep = -1;
  buildSprites(world, level);
  resetScarf(world.player.x, world.player.y);
  updateCamera(world, 1, 0, true);
  setMode('brief');
}

function finishRace() {
  // Paid out once, however the race ended.
  if (race.paid) return;
  race.paid = true;
  const def = race.def;
  const dnf = !!race.dnf;
  const place = race.place || FIELD;
  const prior = save.circuit.results[def.id];
  const firstWin = !dnf && place === 1 && !(prior && prior.won);
  const prize = dnf ? 0 : prizeFor(def, place, save.circuit, save.gear);
  const embers = race.collected;
  const time = dnf ? 0 : race.playerT;
  let unlocked = '';
  const next = CIRCUIT[raceIndex + 1];
  if (!dnf && place <= 2 && next && save.circuit.unlocked < raceIndex + 2) {
    save.circuit.unlocked = raceIndex + 2;
    unlocked = next.name;
  }
  const bestTime = prior && prior.time ? prior.time : 0;
  const newBestTime = !dnf && (!bestTime || time < bestTime);
  // A race called before you reached the top is not a placing: the circuit keeps what it had.
  if (!dnf) {
    save.circuit.results[def.id] = {
      place: prior ? Math.min(prior.place, place) : place,
      time: newBestTime ? time : bestTime,
      won: !!(prior && prior.won) || place === 1,
    };
  }
  save.circuit.races++;
  if (!dnf && place === 1) save.circuit.wins++;
  save.embers += prize + embers;
  persist();
  sum = { place, prize, embers, emberBonus: race.emberMul > 1, firstWin, unlocked, newBest: newBestTime && !!bestTime, dnf };
  if (!dnf) {
    submit('race_wins', save.circuit.wins);
    if (place === 1) award(`race-${def.id}`);
  }
  track('race_finished', { race: def.id, place, dnf });
  if (!dnf && place === 1) emit(world.player.x, world.player.y - 40, 120, '#ffe27a', 480, 320, 7, 260);
  setMode('results');
  // After a good finish the next race is the likely pick, so it starts highlighted.
  const nextAt = menuItems().findIndex((it) => it.id === 'next');
  if (nextAt >= 0 && !dnf && place <= 2) selected = nextAt;
}

function endlessOver() {
  runHeight = Math.max(runHeight, height());
  newBest = runHeight > (save.endlessBest || 0);
  if (newBest) save.endlessBest = runHeight;
  persist();
  if (runHeight > 5) submit('endless_height', runHeight);
  track('endless_over', { height: runHeight });
  shake = 14;
  setMode('over');
}

function toCamp() {
  if(race)return;
  respawn(world, world.hard ? 0 : world.checkpoint);
  if (world.hard) { world.time = 0; record = []; recordNext = 0; splits = []; }
  resetScarf(world.player.x, world.player.y);
  updateCamera(world, 1, 0, true);
}

function say(text, seconds = 2.6) {
  toast = text;
  toastTime = seconds;
}

const height = () => Math.max(0, Math.round((world.platforms[world.camps[0]].y - (world.player.y + CFG.h)) / 10));

function submit(board, value) {
  if (!og) return;
  try { og.leaderboard(board).submit(value)?.catch?.(() => {}); } catch { /* offline */ }
}
function award(id) {
  try { og?.achievements?.unlock?.(id)?.catch?.(() => {}); } catch { /* offline */ }
}
function track(name, props) {
  try { og?.track?.(name, props); } catch { /* offline */ }
}

function reportHeight() {
  if (runHeight > save.height) {
    save.height = runHeight;
    persist();
  }
  if (runHeight > 5) submit('height', runHeight);
}

// A short buzz on phones for the hard knocks, if screen shake is on (the same "feel it" switch).
const BUZZ = { hit: 40, struck: 50, shock: 50, caught: 90, thud: 25, windsave: [30, 40, 30] };
function buzz(ev) {
  if (!T.touch.on || !save.shake || !BUZZ[ev]) return;
  try { navigator.vibrate?.(BUZZ[ev]); } catch { /* not every browser allows it */ }
}

function handle(ev) {
  buzz(ev);
  const p = world.player;
  const x = p.x + CFG.w / 2;
  const y = p.y + CFG.h;
  audio.sfx(ev,ev==='hook'?world.rig:undefined);
  switch (ev) {
    case 'ember': emit(x, p.y + 10, 5, '#ffcf6b', 120, -60, 3.5); break;
    case 'dash': emit(x - p.face * 14, p.y + 18, 16, '#d8f6ff', 240, 0, 4); break;
    case 'airhop': emit(x, y, 14, '#bff0ff', 160, 120, 4.5); break;
    case 'brake': emit(x, p.y + 10, 40, '#ffe9b0', 360, 0, 5); shake = Math.max(shake, 4); say('The storm is driven back', 2.2); break;
    case 'surge': emit(x, p.y + 6, 24, '#8ff0ff', 220, 0, 4); break;
    case 'bolt': emit(x, p.y - 6, 20, '#fff2a8', 300, 0, 4); break;
    case 'windsave': emit(x, p.y + 10, 60, '#7be0a6', 380, 200, 6, 160); shake = 10; say('Second wind! The storm is thrown back', 3); break;
    case 'shock':
    case 'struck': emit(x, p.y + 12, 18, '#fff2a8', 260, 300, 4); shake = Math.max(shake, 9); break;
    case 'jump': emit(x, y, 6, '#fff', 90, 200, 4); break;
    case 'climb': emit(x + p.face * 8, p.y + 4, 7, '#cfa877', 90, 260, 3); break;
    case 'climbed': emit(x, y, 10, '#fdf1cf', 120, 300, 4); break;
    case 'land': emit(x, y, 9, '#fdf1cf', 130, 300, 4); break;
    case 'thud': emit(x, y, 20, '#fdf1cf', 210, 380, 5); shake = Math.max(shake, 5); audio.sfx('land'); break;
    case 'hook': {
      // The line can be gone again by the end of the same step (the ring snapped, a hit, the storm).
      const a = world.anchors[p.rope] || world.anchors[p.lastRope];
      if (a) emit(a.x, a.y, 10, '#ffe27a', 200, 0, 4);
      break;
    }
    case 'fling': emit(x, p.y + 18, 18, '#8ff0ff', 260, 0, 5); break;
    case 'crumble': emit(x, y + 10, 16, '#cfa877', 170, 900, 6); break;
    case 'snap': emit(x, p.y - 20, 14, '#ff9a70', 200, 800, 5); break;
    case 'hit': emit(x, p.y + 16, 16, '#ff6b8a', 250, 600, 5); shake = 9; break;
    case 'eliminated': audio.sfx('caught');break;
    case 'caught':
      shake = 14;
      say(world.hard ? 'The storm took you. Back to the start.' : 'Back to camp. Try again!');
      if (world.hard) { world.time = 0; record = []; recordNext = 0; splits = []; }
      resetScarf(p.x, p.y);
      updateCamera(world, 1, 0, true);
      if (!race) reportHeight();
      break;
    case 'camp':
      emit(x, y - 30, 50, '#ffd166', 320, 500, 6, 220);
      // Only a normal solo climb saves at a camp; a race or a hard climb just passes it.
      if (race) say('Camp reached: the storm is held back', 3);
      else {
        // Solo: the split against your best climb, if there is one.
        const key = world.hard ? 'hard' : 'normal';
        splits[world.checkpoint] = world.time;
        const best = save.splits[key] && save.splits[key][world.checkpoint];
        const diff = best ? world.time - best : null;
        const vs = diff === null ? '' : `   ${diff <= 0 ? '−' : '+'}${Math.abs(diff).toFixed(1)}s`;
        say(`${world.hard ? 'Camp passed' : 'Camp reached: progress saved'}   ${fmt(world.time)}${vs}`, 3.2);
      }
      if (!world.hard && !race) {
        save.run = { taken: world.cargo?.filter(c=>c.taken).map(c=>c.id), camp: world.checkpoint, time: world.time, hard: false, record: record.slice(), splits: splits.slice() };
        persist();
      }
      if (!race) {
        award(`camp-${world.checkpoint}`);
        track('camp_reached', { level: world.checkpoint });
        reportHeight();
      }
      break;
    case 'over': endlessOver(); break;
    case 'summit':
      if(race)race.playerFinished();
      boss=V.encounter(world,race?.def);
      boss.entry=1;
      boss.previous=document.createElement('canvas');
      boss.previous.width=canvas.width;boss.previous.height=canvas.height;
      boss.previous.getContext('2d').drawImage(canvas,0,0);
      setMode('vault');
      break;
  }
}

function win() {
  const key = world.hard ? 'hard' : 'normal';
  const ms = Math.round(world.time * 1000);
  newBest = !save.best[key] || ms < save.best[key];
  if (newBest) {
    save.best[key] = ms;
    save.ghost[key] = record.slice();
    save.splits[key] = splits.slice();
  }
  save.run = null;
  runHeight = height();
  persist();
  reportHeight();
  submit(world.hard ? 'summit_time_hard' : 'summit_time', ms);
  award('summit');
  if (world.hard) award('summit-hard');
  track('run_complete', { duration_ms: ms, mode: key });
  emit(world.player.x, world.player.y - 40, 160, '#ffe27a', 520, 320, 7, 260);
  setMode('win');
}

// ---------- Drawing UI (in view units) ----------
function fmt(s) {
  const tenths = Math.round(s * 10);
  return `${Math.floor(tenths / 600)}:${((tenths % 600) / 10).toFixed(1).padStart(4, '0')}`;
}
const FONT = 'Georgia, serif';

function text(str, x, y, size, color = '#fff', align = 'center', shadow = true) {
  ctx.font = `bold ${size}px Georgia,serif`;
  ctx.textAlign = align;
  const tones={'#8ff0ff':'#196864','#7be0a6':'#196844','#f5bf56':'#8c431b','#fff':'#153f35','#ffd166':'#984619','#cdd3ff':'#365945','#ffe9b0':'#713c16','#fdf1cf':'#365945','#ffe27a':'#764120','#ffb4b4':'#a33923','#9dff9d':'#215736','#ff8f8f':'#ad361b'};
  color=tones[color]||color;
  if (shadow && !['circuit','garage','results'].includes(mode)) {
    ctx.save();ctx.strokeStyle='#fffbeb';ctx.lineWidth=Math.max(3,size*.13);ctx.lineJoin='round';ctx.strokeText(str,x,y);ctx.restore();
  }

  ctx.fillStyle = color;
  ctx.fillText(str, x, y);
}

function drawButtons() {
  const items = menuItems();
  items.forEach((item, i) => {
    const r = buttonRect(i, items.length);
    const on = i === selected;
    choice(ctx,r,item.label,on,world.clock);
  });
}

function drawHud() {
  if (reachFlash > 0) {
    const p = world.player;
    const r = rangeOf(world);
    ctx.save();
    ctx.globalAlpha = Math.min(1, reachFlash * 3) * 0.5;
    ctx.strokeStyle = '#fff6d8';
    ctx.lineWidth = 2;
    ctx.setLineDash([8, 10]);
    ctx.beginPath();
    ctx.arc(p.x + CFG.w / 2 - view.camX, p.y + CFG.h / 2 - view.camY, r * (1.04 - reachFlash * 0.1), 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
  const h = height();
  paper(ctx,10,10,race?224:166,world.storm.active?153:world.endless||save.best[world.hard?'hard':'normal']?102:76,18,'#fffbeaeb');
  text(`${h} m`, 24, 44, 32, '#fff', 'left');
  text(fmt(world.time), 24, 72, 19, '#fff', 'left');
  const best = save.best[world.hard ? 'hard' : 'normal'];
  if (race) text(race.def.name, 24, 96, 15, '#ffe9b0', 'left');
  else if (world.endless) text(`best ${save.endlessBest || 0} m`, 24, 96, 15, '#ffe9b0', 'left');
  else if (best) text(`${world.hard ? 'hard climb, ' : ''}best ${fmt(best / 1000)}`, 24, 96, 15, '#ffe9b0', 'left');
  else if (world.hard) text('hard climb: no camps', 24, 96, 15, '#ffe9b0', 'left');
  if (world.storm.active) {
    const gap = Math.max(0, Math.round((world.storm.y - world.player.y - CFG.h) / 10));
    text(`storm ${gap} m below`, 24, 122, 16, gap < 18 ? '#ff8f8f' : '#cdd3ff', 'left');
  }
  if(!world.endless){
    const y=race?200:100;
    const summit=Math.round((world.platforms[world.camps[0]].y-level.top)/10);
    paper(ctx,view.w-198,y-34,184,30,9,'#172e46');
    text((race?routes[race.def.seed-1][0]:'Vault Keeper')+'  ·  '+summit+' m',view.w-106,y-14,14,'#fff4cd','center',false);
  }
  if (!world.endless && !race) {
    // Route bar.
    const total = world.platforms[world.camps[0]].y - level.top;
    // With the on-screen buttons up, the bar stops short of the jump button.
    const x = view.w - 30;
    const y0 = T.touch.on ? view.h - 220 : view.h - 60;
    const len = y0 - 100;
    ctx.fillStyle = 'rgba(25,18,45,0.55)';
    ctx.fillRect(x - 3, y0 - len, 6, len);
    for (let c = 1; c < world.camps.length; c++) {
      const f = (world.platforms[world.camps[0]].y - world.platforms[world.camps[c]].y) / total;
      ctx.fillStyle = '#ffd166';
      ctx.fillRect(x - 9, y0 - len * f - 2, 18, 4);
    }
    const me = Math.max(0, Math.min(1, (h * 10) / total));
    ctx.fillStyle = '#fff';
    ctx.fillRect(x - 8, y0 - len * me - 5, 16, 10);
  }
  if (T.touch.on) {
    touchLayout = T.layout(view, !!(race && race.relic));
    T.draw(ctx, touchLayout, FONT);
    if (world.time < 10) {
      // A first tip, on a dark band so it reads over grass and sky alike.
      const tip = save.lineTap ? 'Touch a ring to grab it, and again to let go on the way up.' : 'Touch a ring and hold to swing. Let go on the way up.';
      ctx.font = `800 19px ${FONT}`;
      const tw = ctx.measureText(tip).width;
      ctx.globalAlpha = Math.min(1, (10 - world.time) / 0.6);
      ctx.fillStyle = 'rgba(25,18,45,0.72)';
      ctx.fillRect(view.w / 2 - tw / 2 - 14, view.h - 196, tw + 28, 34);
      text(tip, view.w / 2, view.h - 172, 19, '#fdf1cf', 'center', false);
      ctx.globalAlpha = 1;
    }
  } else if (world.time < 12) text(world.endless ? 'Esc / P  pause     M  sound' : race ? 'Esc  pause     No checkpoints     '+(race.relic?'Q  relic':'M  sound') : 'Esc / P  pause     R  camp     M  sound', view.w / 2, view.h - 20, 15);
  if (toastTime > 0) text(toast, view.w / 2, 70, 22, '#ffe9b0');
  if (race) {
    D.drawRaceHud(uiEnv(), race);
    if (goT > 0) {
      ctx.globalAlpha = Math.min(1, goT * 2);
      text('GO!', view.w / 2, view.h * 0.36, 110 + (0.8 - goT) * 30, '#9dff9d');
      ctx.globalAlpha = 1;
    }
  }
}

function drawOverlay() {
  const cx = view.w / 2;
  if (mode === 'title') {
    const records=[save.best.normal&&'Solo '+fmt(save.best.normal/1000),
      save.best.hard&&'Hard '+fmt(save.best.hard/1000),save.endlessBest&&'Endless '+save.endlessBest+' m'].filter(Boolean);
    const champion=CIRCUIT.every(d=>save.circuit.results[d.id]?.won);
    const details=page==='main'?(champion?'♛  Circuit champion   ·   ':'')+save.circuit.wins+' wins   ·   '+
      (save.parts.toString(2).split('1').length-1)+' / 8 parts installed':
      page==='solo'?records.join('   ·   ')||(save.height?'Highest climb   '+save.height+' m':'Lean toward a ledge to catch it'):
      page==='reset'?'Records, parts and gear will be lost permanently.':'';
    const count=menuItems().length;
    const last=buttonRect(count-1,count);
    title(ctx,view.w,view.h,world.clock,page==='solo'?'SOLO CLIMBS':page==='settings'?'SETTINGS':page==='reset'?'ERASE ALL PROGRESS?':'',
      save.embers+' EMBERS   ·   GEAR POWER '+G.power(save.gear,G.equippedRelic(save)),T.touch.on,save.lineTap,details,last.y+last.h+20);
    drawButtons();
  } else if (mode === 'circuit') {
    D.drawCircuit(uiEnv());
  } else if (mode === 'garage') {
    D.drawGarage(uiEnv());
  } else if (mode === 'grid') {
    D.drawCountdown(uiEnv(), race);
    if (!T.touch.on) text('Esc  leave', cx, view.h - 20, 15, '#cdd3ff');
  } else if (mode === 'results') {
    D.drawResults(uiEnv(), race, sum);
    drawButtons();
  } else if (mode === 'pause') {
    ctx.fillStyle = '#fff6d9ba';
    ctx.fillRect(0, 0, view.w, view.h);
    text('PAUSED', cx, buttonTop(0, menuItems().length) - 30, 46);
    drawButtons();
  } else if (mode === 'over') {
    ctx.fillStyle = '#fff6d9ba';
    ctx.fillRect(0, 0, view.w, view.h);
    text('THE STORM GOT YOU', cx, view.h * 0.26, 46, '#ffb4b4');
    text(`You climbed ${runHeight} m`, cx, view.h * 0.26 + 54, 30);
    text(newBest ? 'New best!' : `Best ${save.endlessBest || 0} m`, cx, view.h * 0.26 + 90, 19, '#fdf1cf');
    drawButtons();
  } else if (mode === 'win') {
    ctx.fillStyle = 'rgba(18,34,57,.24)';
    ctx.fillRect(0,0,view.w,view.h);
    paper(ctx,cx-338,view.h*.26-57,676,166,14);
    text('SHIPMENT DELIVERED', cx, view.h * 0.26, 44, '#ffe27a');
    text(`Time ${fmt(world.time)}${world.hard ? '  (hard)' : ''}`, cx, view.h * 0.26 + 52, 28);
    text(newBest ? 'New best! Your ghost will run with you next time.' : `Best ${fmt(save.best[world.hard ? 'hard' : 'normal'] / 1000)}`, cx, view.h * 0.26 + 88, 18, '#fdf1cf');
    drawButtons();
  }
}

// ---------- Frame loop ----------
let last = performance.now();
let acc = 0;
const frames = new Float32Array(240);
let frameAt = 0;
let frameCount = 0;
let windowSum = 0;
let windowN = 0;
let slowWindows = 0;
let readySent = false;
let stepTime = 0;
let fireworkT = 0;
let reachFlash = 0;
let lineLatched = false;   // the line is on in tap-to-toggle mode

function ghostAt(time) {
  const g = save.ghost[world.hard ? 'hard' : 'normal'];
  if (world.endless || race || !g || mode !== 'play') return null;
  const f = time * GHOST_HZ;
  const i = Math.floor(f);
  if (i * 2 + 3 >= g.length) return null;
  const u = f - i;
  ghostPos.x = g[i * 2] + (g[i * 2 + 2] - g[i * 2]) * u;
  ghostPos.y = g[i * 2 + 1] + (g[i * 2 + 3] - g[i * 2 + 1]) * u;
  // How it is moving, so the ghost can take the right pose.
  ghostPos.vx = (g[i * 2 + 2] - g[i * 2]) * GHOST_HZ;
  ghostPos.vy = (g[i * 2 + 3] - g[i * 2 + 1]) * GHOST_HZ;
  return ghostPos;
}

function adapt(ms) {
  if (mode !== 'play' || save.quality !== 'auto' || ms > 250) return;
  windowSum += ms;
  if (++windowN < 90) return;
  slowWindows = windowSum / windowN > 21 ? slowWindows + 1 : 0;
  windowSum = windowN = 0;
  if (slowWindows >= 3 && qualityStep < QUALITY.length - 1) {
    qualityStep++;
    slowWindows = 0;
    resize();
    say('Lowered resolution to keep things smooth');
  }
}

function frame(now) {
  requestAnimationFrame(frame);
  const ms = now - last;
  last = now;
  frames[frameAt] = ms;
  frameAt = (frameAt + 1) % frames.length;
  frameCount++;
  const dt = Math.min(0.1, Math.max(0, ms / 1000));
  pollPad();

  const frozen = hostPaused || document.hidden;
  let alpha = 1;
  if(mode==='vault'&&!frozen&&!boss.paused&&boss.state==='leaving'){
    const last=boss.leave;
    boss.leave+=dt;
    if(last<2&&boss.leave>=2)audio.sfx('gust');
    if(last<6&&boss.leave>=6)audio.sfx('shipment');
  }else if(mode==='vault'&&!frozen&&!boss.paused&&!boss.ready){
    readInput();
    const steps=Math.max(1,Math.ceil(dt/STEP));
    for(let i=0;i<steps;i++)V.advance(boss,dt/steps,+input.right-input.left,input.jumpHeld,input.hookHeld,world.rig,keys.has('KeyF')||pad.ability||T.held('fire'),(save.lineTap||mouse.down)?boss.aim:null);
  }
  if (mode === 'play' && !frozen) {
    acc += dt;
    while (acc >= STEP && mode === 'play') {
      readInput();
      // Throwing the line with no ring in reach shows how far it would have gone.
      if (input.hookPressed && world.player.rope < 0 && world.target < 0) reachFlash = 0.45;
      step(world, input);
      const item=V.collect(world);
      if(item)say(item+' recovered',1.25);
      jumpEdge = hookEdge = abilityEdge = false;
      if (race) race.tick(world.events);
      for (let i = 0; i < world.events.length; i++) {
        // One event going wrong must not lose the rest of the step (a camp, the summit).
        try { handle(world.events[i]); } catch (err) { console.error('event', world.events[i], err); }
      }
      if (race && mode === 'play' && race.over()) finishRace();
      // The run is recorded for the solo ghost; races and the endless climb have none.
      if (!world.endless && !race && world.time >= recordNext) {
        record.push(Math.round(world.player.x), Math.round(world.player.y));
        recordNext += 1 / GHOST_HZ;
      }
      acc -= STEP;
    }
    alpha = acc / STEP;
    // The rivals think between steps, a few milliseconds a frame at most.
    if (race && mode === 'play') race.work(performance.now() + 2.5);
    goT = Math.max(0, goT - dt);
    const was = runHeight;
    runHeight = Math.max(runHeight, height());
    // Passing your endless record gets a cheer, once a run.
    if (world.endless && save.endlessBest > 20 && was <= save.endlessBest && runHeight > save.endlessBest) {
      say('New best height!', 2.4);
      emit(world.player.x + CFG.w / 2, world.player.y, 40, '#ffe27a', 300, 400, 5, 200);
    }
    const hero = world.player;
    stepTime -= dt;
    if (hero.ground >= 0 && Math.abs(hero.vx) > 90 && stepTime <= 0) {
      stepTime = 0.27;
      const ground = world.platforms[hero.ground];
      const bare = ground && (ground.kind === 'crumble' || ground.zone === 2);
      audio.sfx('step', bare ? 'dirt' : 'grass');
      emit(hero.x + CFG.w / 2 - hero.face * 6, hero.y + CFG.h, 3, 'rgba(255,240,210,0.8)', 50, 160, 3.5);
    }
    if (Math.hypot(hero.vx, hero.vy) > 620 && hero.ground < 0) {
      emit(hero.x + CFG.w / 2, hero.y + 8 + Math.random() * 20, 1, 'rgba(255,255,255,0.8)', 14, 0, 4);
    }
    adapt(ms);
  } else {
    acc = 0;
    // Keep the world gently alive behind the menus.
    if ((mode === 'title' || mode === 'circuit' || mode === 'garage' || mode === 'grid' || mode === 'results') && !frozen) world.clock += dt;
    if (mode === 'grid' && !frozen) {
      race.countdown -= dt;
      const n = Math.ceil(race.countdown - 0.6);
      if (n !== countStep && n >= 1) { countStep = n; audio.sfx('count'); }
      if (race.countdown <= 0.6) {
        race.start();
        goT = 0.8;
        audio.sfx('go');
        setMode('play');
      }
    }
    D.frame(dt);
  }

  // Fireworks over the summit while the win sinks in.
  if (!frozen && (mode === 'win' || (mode === 'results' && sum && sum.place === 1 && !sum.dnf))) {
    fireworkT -= dt;
    if (fireworkT <= 0) {
      fireworkT = 0.35 + Math.random() * 0.5;
      const colors = ['#ffe27a', '#ff8fa3', '#8ff0ff', '#9dff9d', '#c9a2ff'];
      // Beside the results panel, or anywhere over the summit.
      const side = Math.random() < 0.5 ? 0.04 + Math.random() * 0.2 : 0.76 + Math.random() * 0.2;
      const fx = view.camX + view.w * (mode === 'results' ? side : 0.15 + Math.random() * 0.7);
      const fy = view.camY + view.h * (0.12 + Math.random() * 0.35);
      emit(fx, fy, 40, colors[Math.floor(Math.random() * colors.length)], 280 + Math.random() * 140, 120, 6.5);
      emit(fx, fy, 12, '#fffbe8', 100, 60, 4.5);
      audio.sfx('pop');
    }
  }
  shake = Math.max(0, shake - dt * 30);
  reachFlash = Math.max(0, reachFlash - dt);
  toastTime = Math.max(0, toastTime - dt);
  if (mode === 'play') updateCamera(world, alpha, dt, false);

  let wind = 0;
  for (const w of world.winds) {
    const p = world.player;
    if (p.y > w.y - 200 && p.y < w.y + w.h + 200) wind = Math.max(wind, Math.abs(windStrength(world, w, 0.25)));
  }
  audio.setWind(mode === 'play' ? wind : 0);
  const zone = Math.round(zoneAt(world.player.y));
  audio.setZone(zone);
  audio.setStorm(mode==='vault'&&boss.state==='fight'&&!boss.paused&&!boss.ready ? .65:mode === 'play' && world.storm.active ? Math.max(0, Math.min(1, 1 - (world.storm.y - world.player.y) / 700)) : 0);
  // Name each new stretch of the mountain the first time it is reached. Falling back to a camp
  // lower down says nothing, so the camp message stays up.
  const reached = world.endless ? Math.floor(Math.max(0, -world.player.y) / BAND) * 3 + zone : zone;
  if (mode === 'play' && reached > zoneName) {
    zoneName = reached;
    say(ZONE_NAMES[zone]);
  }

  setTouchSigns(T.touch.on, save.lineTap);
  // On the title screen, push the climber below the menu.
  const lift = mode === 'title' ? view.h * 0.27 : 0;
  view.camY -= lift;
  if(!["title","garage","circuit","brief","vault"].includes(mode)) drawWorld(world, level, alpha, mode === 'pause' || frozen ? 0 : dt, ghostAt(world.time), mode === 'play' && save.shake ? shake : 0, mode === 'play', race);
  view.camY += lift;
  ctx.setTransform(view.k, 0, 0, view.k, 0, 0);
  if (race && (mode === 'play' || mode === 'pause')) D.drawFx(uiEnv(), race);
  if(mode==='garage'||mode==='circuit')valley(ctx,view.w,view.h,world.clock,0,0,mode==='garage'?1:0);
  if(mode==='brief')V.briefing(ctx,view.w,view.h,world.clock,race,T.touch.on,save.lineTap);
  else if(mode==='vault'){
    if(boss.state==='leaving')departure(ctx,view.w,view.h,boss);
    else V.arena(ctx,view.w,view.h,boss,world.rig,T.touch.on,save.lineTap);
    if(T.touch.on&&boss.state==='fight'&&!boss.ready&&!boss.paused)T.draw(ctx,T.combat(view),FONT);
    if(boss.previous){
      ctx.save();ctx.globalAlpha=Math.max(0,(boss.entry-.35)/.65);
      ctx.drawImage(boss.previous,0,0,view.w,view.h);ctx.restore();
      if(boss.entry<.35)boss.previous=null;
    }
    if(boss.paused)text(T.touch.on?'Paused   ·   Tap to resume':'Paused   ·   Enter to resume',view.w/2,view.h/2,32);
  }
  else if (mode === 'play'){drawHud();V.counter(ctx,world,view.w);}
  else drawOverlay();
  if(outgoing){
    outgoing.t=Math.min(1,outgoing.t+dt/.64);
    ctx.save();ctx.globalAlpha=1-outgoing.t*outgoing.t*(3-2*outgoing.t);
    ctx.drawImage(outgoing.image,0,0,view.w,view.h);ctx.restore();
    if(outgoing.t>=1)outgoing=null;
  }
  if (showStats) drawStats();
  if (portrait) {
    if (mode === 'play') setMode('pause');
    drawTurnSideways();
  }

  if (!readySent) {
    readySent = true;
    og?.ready?.();
  }
}

function drawTurnSideways() {
  ctx.fillStyle = 'rgba(15,10,35,0.96)';
  ctx.fillRect(0, 0, view.w, view.h);
  const cx = view.w / 2;
  const cy = view.h / 2;
  // A phone turning a quarter of the way round.
  const a = -Math.min(1, ((performance.now() / 1000) % 2.4) / 1.2) * Math.PI / 2;
  ctx.save();
  ctx.translate(cx, cy - 150);
  ctx.rotate(a);
  ctx.strokeStyle = '#ffd166';
  ctx.lineWidth = 10;
  ctx.strokeRect(-70, -120, 140, 240);
  ctx.fillStyle = '#ffd166';
  ctx.fillRect(-16, 96, 32, 8);
  ctx.restore();
  text('Turn your device sideways', cx, cy + 60, 52, '#fff');
  text('The climb is played in landscape.', cx, cy + 124, 32, '#fdf1cf');
}

function stats() {
  const n = Math.min(frameCount, frames.length);
  const sorted = Array.from(frames.subarray(0, n)).sort((a, b) => a - b);
  const median = sorted[n >> 1] || 0;
  return {
    fps: median ? 1000 / median : 0,
    median,
    p99: sorted[Math.floor(n * 0.99)] || 0,
    width: canvas.width,
    height: canvas.height,
    quality: qualityStep,
  };
}
function drawStats() {
  const s = stats();
  text(`${s.fps.toFixed(0)} fps  median ${s.median.toFixed(1)} ms  p99 ${s.p99.toFixed(1)} ms  ${s.width}x${s.height}`,
    view.w / 2, view.h - 44, 14, s.fps >= 55 ? '#9dff9d' : '#ffe27a');
}

// Readouts for testing. Teleporting exists only on a local machine.
window.__skyreef = {
  stats,
  get state() { return { mode, x: world.player.x, y: world.player.y, height: height(), camp: world.checkpoint, time: world.time }; },
};
if (location.hostname === '127.0.0.1' || location.hostname === 'localhost') {
  Object.defineProperties(window.__skyreef, {
    level: { get: () => level },
    save: { get: () => save },
    race: { get: () => race },
    world: { get: () => world },
  });
  Object.assign(window.__skyreef, {
    view,
    startRace(i) { startRace(i); },
    solo(hard = false) { startRun(hard, null); },
    openCircuit() { openCircuit(); },
    freeze(v) { hostPaused = !!v; },
    uiKey(code) { uiKey(code); },
    endless() { startEndless(); },
    audioStatus: () => audio.status(),
    jumpTo(i) {
      const q = world.platforms[i];
      const p = world.player;
      p.x = p.px = q.x + q.w / 2 - CFG.w / 2;
      p.y = p.py = q.y - CFG.h - 4;
      p.vx = p.vy = 0;
      p.rope = -1;
      world.storm.y = p.y + 600;
      world.storm.grace = 6;
      resetScarf(p.x, p.y);
      updateCamera(world, 1, 0, true);
    },
  });
}

// ---------- Boot ----------
audio.setMuted(!save.sound);
audio.setVolume(save.volume);
audio.setMusic(save.music);
// The Blender pictures load first (never longer than 4 s on a slow line), so the first frame is already final.
Promise.race([Promise.all([artReady, inkReady, stormReady,V.suppliesReady]), new Promise((done) => setTimeout(done, 4000))]).then(() => {
  resize();
  const practice=new URLSearchParams(location.search).get('keeper');
  if(practice!==null)practiceKeeper(true,/^[1-8]$/.test(practice)?Number(practice):0);
  if(new URLSearchParams(location.search).has('flight')){
    practiceKeeper(false,8);launch();
  }
  requestAnimationFrame(frame);
  document.getElementById('boot')?.remove();
});
if (og) {
  og.init().then(() => {
    og.onPause?.((paused) => {
      hostPaused = paused;
      audio.suspend(paused);
      if (paused && mode === 'play') setMode('pause');
    });
    og.audio?.onHostMute?.((m) => audio.setHostMuted(m));
  }).catch(() => {});
}
