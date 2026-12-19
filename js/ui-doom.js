import {paper} from './ink.js';
// Screens and HUD for the race and the gear system: the circuit list, the gear workshop, the race
// HUD, the countdown and the results. Drawing only; main.js owns the state and the rules.
import * as G from './gear.js';
import { CIRCUIT, PACES, PLACE_NAMES, CLOSE_AFTER, rivalGear, prizeFor } from './race.js';

export const ui = {
  sel: 0,          // circuit: highlighted race
  row: 0,          // workshop: highlighted row (six pieces, then the relics)
  path: 0,         // workshop: 0 = path A, 1 = path B when choosing
  relicSel: 0,
  msg: '',
  msgT: 0,
  regions: [],     // clickable boxes from the last draw: { x, y, w, h, kind, i }
  from: 'title',   // where the workshop was opened from
};

const GOLD = '#f5bf56';
const PANEL = '#fffcf0f7';
const SOFT = '#e4ebcf';

export function flash(text) {
  ui.msg = text;
  ui.msgT = 3;
}

export function hit(x, y) {
  for (let i = ui.regions.length - 1; i >= 0; i--) {
    const r = ui.regions[i];
    if (x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h) return r;
  }
  return null;
}

function region(x, y, w, h, kind, i) {
  ui.regions.push({ x, y, w, h, kind, i });
}

// A Back button in the top corner, so a mouse or a phone can leave the screen without a keyboard.
function backButton(env, x, y) {
  rect(env.ctx, x, y, 96, 34, '#3a3560');
  env.text('◀ Back', x + 48, y + 23, 16, '#fff', 'center', false);
  region(x, y, 96, 34, 'back', 0);
}

function rect(ctx,x,y,w,h,fill,r=12) {
  paper(ctx,x,y,w,h,r,fill);
}

function wrap(ctx, font, str, maxW) {
  ctx.font = font;
  const words = str.split(' ');
  const lines = [];
  let line = '';
  for (const w of words) {
    const t = line ? `${line} ${w}` : w;
    if (ctx.measureText(t).width > maxW && line) { lines.push(line); line = w; } else line = t;
  }
  if (line) lines.push(line);
  return lines;
}

function fit(ctx, font, str, maxW) {
  ctx.font = font;
  if (ctx.measureText(str).width <= maxW) return str;
  let s = str;
  while (s.length > 1 && ctx.measureText(`${s}…`).width > maxW) s = s.slice(0, -1);
  return `${s.trimEnd()}…`;
}

function pips(ctx, x, y, n, max, color = GOLD, size = 10, gap = 4) {
  for (let i = 0; i < max; i++) {
    ctx.fillStyle = i < n ? color : '#d3dac0';
    ctx.fillRect(x + i * (size + gap), y, size, size);
  }
}

function icon(ctx, kind, cx, cy, s, color) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = Math.max(2, s * 0.14);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  switch (kind) {
    case 'hook': ctx.arc(0, -s * 0.1, s * 0.34, Math.PI * 0.1, Math.PI * 1.25, true); ctx.moveTo(s * 0.33, -s * 0.2); ctx.lineTo(s * 0.33, -s * 0.46); ctx.stroke(); break;
    case 'boots': ctx.moveTo(-s * 0.25, -s * 0.4); ctx.lineTo(-s * 0.25, s * 0.2); ctx.lineTo(s * 0.4, s * 0.2); ctx.lineTo(s * 0.4, s * 0.02); ctx.lineTo(s * 0.05, -s * 0.05); ctx.lineTo(s * 0.05, -s * 0.4); ctx.closePath(); ctx.fill(); break;
    case 'gloves': ctx.arc(0, s * 0.1, s * 0.28, 0, Math.PI * 2); ctx.fill(); for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.arc(-s * 0.24 + i * s * 0.16, -s * 0.22, s * 0.09, 0, Math.PI * 2); ctx.fill(); } break;
    case 'cloak': ctx.moveTo(0, -s * 0.42); ctx.lineTo(s * 0.4, s * 0.4); ctx.lineTo(-s * 0.4, s * 0.4); ctx.closePath(); ctx.fill(); break;
    case 'lantern': ctx.rect(-s * 0.2, -s * 0.22, s * 0.4, s * 0.5); ctx.stroke(); ctx.beginPath(); ctx.arc(0, s * 0.03, s * 0.09, 0, Math.PI * 2); ctx.fill(); ctx.beginPath(); ctx.moveTo(-s * 0.12, -s * 0.22); ctx.lineTo(0, -s * 0.4); ctx.lineTo(s * 0.12, -s * 0.22); ctx.stroke(); break;
    case 'charm': ctx.moveTo(0, -s * 0.42); ctx.lineTo(s * 0.3, 0); ctx.lineTo(0, s * 0.42); ctx.lineTo(-s * 0.3, 0); ctx.closePath(); ctx.fill(); break;
    case 'relic': ctx.moveTo(s * 0.1, -s * 0.44); ctx.lineTo(-s * 0.26, s * 0.06); ctx.lineTo(-s * 0.02, s * 0.06); ctx.lineTo(-s * 0.1, s * 0.44); ctx.lineTo(s * 0.26, -s * 0.08); ctx.lineTo(s * 0.02, -s * 0.08); ctx.closePath(); ctx.fill(); break;
    default: ctx.arc(0, 0, s * 0.3, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}

const SLOT_COLOR = { hook: '#8ff0ff', boots: '#f2cc8f', gloves: '#ff9a8b', cloak: '#b9a2ff', lantern: '#ffe27a', charm: '#7be0a6' };

export function frame(dt) {
  ui.msgT = Math.max(0, ui.msgT - dt);
}

// ---------- The circuit ----------
export function drawCircuit(env) {
  const { ctx, view, text, save, font } = env;
  ui.regions.length = 0;
  ctx.fillStyle = '#fff4c742';
  ctx.fillRect(0, 0, view.w, view.h);
  const W = 900;
  const H = 610;
  const x0 = (view.w - W) / 2;
  const y0 = Math.max(14, (view.h - H) / 2);
  paper(ctx,x0-20,y0-14,W+40,H+32,28,'#f7f2dff2');
  text('THE DOOM CIRCUIT', view.w / 2, y0 + 34, 38, GOLD);
  backButton(env, x0, y0 + 10);
  // Every race won: the circuit says so.
  if (CIRCUIT.every((d) => save.circuit.results[d.id] && save.circuit.results[d.id].won)) {
    text('♛ CHAMPION', x0 + 112, y0 + 33, 17, GOLD, 'left');
  }
  const power = G.power(save.gear, G.equippedRelic(save));
  text(`${save.embers} embers`, x0 + W, y0 + 22, 18, GOLD, 'right');
  text(`gear power ${power}`, x0 + W, y0 + 44, 14, '#cdd3ff', 'right');

  const lx = x0;
  const ly = y0 + 66;
  const rowH = 59;
  const unlocked = save.circuit.unlocked;
  CIRCUIT.forEach((def, i) => {
    const y = ly + i * rowH;
    const locked = i >= unlocked;
    const on = i === ui.sel;
    rect(ctx, lx, y, 372, rowH - 6, on ? GOLD : PANEL);
    const res = save.circuit.results[def.id];
    text(`${i + 1}`, lx + 22, y + 34, 24, on ? '#234837' : locked ? '#546853' : '#fff', 'center', false);
    text(def.name, lx + 44, y + 27, 18, on ? '#234837' : locked ? '#546853' : '#fff', 'left', false);
    const who = def.rivals.map((r) => r.name).join(', ');
    ctx.font = `700 12px ${font}`;
    text(locked ? 'Locked: finish top two in the race before' : who, lx + 44, y + 44, 12, on ? '#63452d' : '#586950', 'left', false);
    if (res) text(PLACE_NAMES[res.place - 1], lx + 356, y + 32, 20, res.place === 1 ? (on ? '#7a4a00' : GOLD) : (on ? '#234837' : '#cdd3ff'), 'right', false);
    region(lx, y, 372, rowH - 6, 'race', i);
  });

  // Details.
  const def = CIRCUIT[ui.sel];
  const dx = x0 + 392;
  const dw = W - 392;
  rect(ctx, dx, ly, dw, rowH * CIRCUIT.length - 6, PANEL);
  text(def.name, dx + 20, ly + 34, 26, '#fff', 'left');
  let y = ly + 58;
  for (const line of wrap(ctx, `600 15px ${font}`, def.blurb, dw - 40)) { text(line, dx + 20, y, 15, '#cdd3ff', 'left', false); y += 20; }
  y += 8;
  text((save.parts&(1<<ui.sel)?'Installed   ·   ':'Recover   ·   ')+def.cargo+'     /     '+(save.parts.toString(2).split('1').length-1)+' of 8',dx+20,y,15,GOLD,'left',false);
  y += 8;
  for (const r of def.rivals) {
    y += 26;
    ctx.fillStyle = r.color;
    ctx.beginPath();
    ctx.arc(dx + 30, y - 6, 7, 0, Math.PI * 2);
    ctx.fill();
    text(r.name, dx + 46, y, 17, '#fff', 'left', false);
    const pw = G.power(rivalGear(r), r.relic ? { id: r.relic.id, lv: r.relic.lv } : null);
    text(`power ${pw}${r.relic ? '  ⚡ spike' : ''}${r.boss ? '  BOSS' : ''}`, dx + dw - 20, y, 14, '#cdd3ff', 'right', false);
  }
  y += 22;
  text('PURSE', dx + 20, y, 13, '#566e51', 'left', false);
  y += 24;
  const cs = save.circuit;
  PLACE_NAMES.forEach((n, i) => {
    const amt = prizeFor(def, i + 1, cs, save.gear);
    text(n, dx + 30 + i * 96, y, 15, '#fff', 'left', false);
    text(`${amt}`, dx + 30 + i * 96, y + 20, 15, GOLD, 'left', false);
  });
  y += 48;
  const res = save.circuit.results[def.id];
  if (res && res.time) {
    text(`Your best: ${PLACE_NAMES[res.place - 1]}, ${fmtT(res.time)}`, dx + 20, y - 4, 15, res.won ? GOLD : '#fff', 'left', false);
    y += 24;
  }
  const need = def.power;
  const ok = power >= need - 15;
  text(`Recommended power ${need}`, dx + 20, y, 15, '#cdd3ff', 'left', false);
  text(`yours ${power}`, dx + dw - 20, y, 15, ok ? '#9dff9d' : '#a8402b', 'right', false);
  y += 26;
  const pace = PACES.find((p) => p.id === save.pace) || PACES[1];
  text(`Rival pace  ◀ ${pace.name} ▶`, dx + 20, y, 15, '#fff', 'left', false);
  region(dx + 20, y - 18, 220, 26, 'pace', 0);

  // Buttons.
  const locked = ui.sel >= unlocked;
  const by = ly + rowH * CIRCUIT.length - 6 - 52;
  rect(ctx, dx + 20, by, 200, 40, locked ? '#d6d6bd' : GOLD);
  text(locked ? 'Locked' : 'Race!', dx + 120, by + 27, 19, locked ? '#566e51' : '#234837', 'center', false);
  region(dx + 20, by, 200, 40, 'go', ui.sel);
  rect(ctx, dx + 236, by, dw - 256, 40, '#cee3c0');
  text('Gear workshop (G)', dx + 236 + (dw - 256) / 2, by + 27, 17, '#fff', 'center', false);
  // A gold dot when there is something you can afford in the workshop.
  const cheapest = Math.min(...G.SLOTS.map((sl) => { const up = G.nextUpgrade(save.gear, sl.id); return up.maxed ? Infinity : up.cost; }));
  if (save.embers >= cheapest) {
    ctx.fillStyle = GOLD;
    ctx.beginPath();
    ctx.arc(dx + dw - 30, by + 10, 6, 0, Math.PI * 2);
    ctx.fill();
  }
  region(dx + 236, by, dw - 256, 40, 'garage', 0);
  text(env.touch ? 'Tap a race to see it, and tap it again to race' : '↑ ↓ choose    Enter race    G gear    ◀ ▶ rival pace    Esc back', view.w / 2, y0 + H + 14, 14, '#cdd3ff');
  if (ui.msgT > 0) text(ui.msg, view.w / 2, y0 + H - 6, 17, '#ffd166');
}

// Returns an action for main.js to take: { go: raceIndex } | { garage: true } | { back: true } | null.
export function circuitKey(code, env) {
  const { save } = env;
  const n = CIRCUIT.length;
  if (code === 'ArrowUp' || code === 'KeyW') { ui.sel = (ui.sel + n - 1) % n; return { sound: 'ui' }; }
  if (code === 'ArrowDown' || code === 'KeyS') { ui.sel = (ui.sel + 1) % n; return { sound: 'ui' }; }
  if (code === 'ArrowLeft' || code === 'KeyA' || code === 'ArrowRight' || code === 'KeyD') {
    const dir = code === 'ArrowLeft' || code === 'KeyA' ? -1 : 1;
    const i = Math.max(0, PACES.findIndex((p) => p.id === save.pace));
    save.pace = PACES[(i + dir + PACES.length) % PACES.length].id;
    return { persist: true, sound: 'ui' };
  }
  if (code === 'Enter' || code === 'Space') {
    if (ui.sel >= save.circuit.unlocked) { flash('Place in the top two of the race before it to unlock this one.'); return { sound: 'ui' }; }
    return { go: ui.sel };
  }
  if (code === 'KeyG') return { garage: true };
  if (code === 'Escape' || code === 'Backspace') return { back: true };
  return null;
}

export function circuitClick(r, env) {
  if (!r) return null;
  if (r.kind === 'race') {
    if (ui.sel === r.i) return circuitKey('Enter', env);
    ui.sel = r.i;
    return { sound: 'ui' };
  }
  if (r.kind === 'go') return circuitKey('Enter', env);
  if (r.kind === 'garage') return { garage: true };
  if (r.kind === 'back') return { back: true, sound: 'ui' };
  if (r.kind === 'pace') return circuitKey('ArrowRight', env);
  return null;
}

// ---------- The workshop ----------
function effectRows(slot, lv, spec) {
  return lv > 0 ? G.describe(slot, lv, spec) : [];
}

export function drawGarage(env) {
  const { ctx, view, text, save, font } = env;
  ui.regions.length = 0;
  ctx.fillStyle = '#fff4c742';
  ctx.fillRect(0, 0, view.w, view.h);
  const W = 900;
  const H = 610;
  const x0 = (view.w - W) / 2;
  const y0 = Math.max(14, (view.h - H) / 2);
  paper(ctx,x0-20,y0-14,W+40,H+32,28,'#f7f2dff2');
  text('GEAR WORKSHOP', view.w / 2, y0 + 34, 38, GOLD);
  backButton(env, x0, y0 + 10);
  text(`${save.embers} embers`, x0 + W, y0 + 22, 18, GOLD, 'right');
  const relic = G.equippedRelic(save);
  text(`gear power ${G.power(save.gear, relic)}`, x0 + W, y0 + 44, 14, '#cdd3ff', 'right');

  const lx = x0;
  const ly = y0 + 66;
  const rowH = 64;
  const rows = [...G.SLOTS.map((s) => ({ slot: s })), { relic: true }];
  rows.forEach((row, i) => {
    const y = ly + i * rowH;
    const on = i === ui.row;
    rect(ctx, lx, y, 330, rowH - 6, on ? GOLD : PANEL);
    if (row.slot) {
      const e = save.gear[row.slot.id];
      rect(ctx, lx + 8, y + 8, 44, 44, on ? '#234837' : '#315843');
      icon(ctx, row.slot.icon, lx + 30, y + 30, 36, on ? GOLD : SLOT_COLOR[row.slot.id]);
      text(row.slot.name, lx + 64, y + 26, 18, on ? '#234837' : '#fff', 'left', false);
      const path = e.spec ? row.slot[e.spec].name : '';
      text(path || fit(ctx, `800 12px ${font}`, row.slot.blurb, 160), lx + 64, y + 46, 12, on ? '#63452d' : '#586950', 'left', false);
      pips(ctx, lx + 232, y + 12, e.lv, G.MAX_LEVEL, on ? '#234837' : GOLD, 8, 3);
      const up = G.nextUpgrade(save.gear, row.slot.id);
      text(up.maxed ? 'MAX' : `${up.cost}`, lx + 318, y + 42, 15, up.maxed ? (on ? '#234837' : '#9dff9d') : (save.embers >= up.cost ? (on ? '#234837' : GOLD) : '#a8402b'), 'right', false);
    } else {
      rect(ctx, lx + 8, y + 8, 44, 44, on ? '#234837' : '#315843');
      icon(ctx, 'relic', lx + 30, y + 30, 36, on ? GOLD : '#ffb86b');
      text('Relic', lx + 64, y + 26, 18, on ? '#234837' : '#fff', 'left', false);
      const eq = relic ? G.relicById(relic.id).name : 'none carried';
      text(eq, lx + 64, y + 46, 12, on ? '#63452d' : '#586950', 'left', false);
      if (relic) pips(ctx, lx + 232, y + 12, relic.lv, 3, on ? '#234837' : GOLD, 8, 3);
    }
    region(lx, y, 330, rowH - 6, 'row', i);
  });

  const dx = x0 + 350;
  const dw = W - 350;
  const dh = rowH * rows.length - 6;
  rect(ctx, dx, ly, dw, dh, PANEL);
  const row = rows[ui.row];
  if (row.slot) drawSlotDetail(env, row.slot, dx, ly, dw, dh);
  else drawRelics(env, dx, ly, dw, dh);

  text(env.touch ? 'Tap a piece to see it, then tap Upgrade' : '↑ ↓ piece    Enter upgrade    ◀ ▶ choose a path    R switch path (150)    E equip relic    Esc back', view.w / 2, y0 + H + 14, 14, '#cdd3ff');
  if (ui.msgT > 0) text(ui.msg, view.w / 2, y0 + H - 6, 17, '#ffd166');
}

function drawSlotDetail(env, slot, dx, dy, dw, dh) {
  const { ctx, text, save, font } = env;
  const e = save.gear[slot.id];
  const up = G.nextUpgrade(save.gear, slot.id);
  paper(ctx,dx+14,dy+14,52,52,16,'#285441');
  icon(ctx, slot.icon, dx + 40, dy + 40, 52, SLOT_COLOR[slot.id]);
  text(slot.name, dx + 80, dy + 38, 28, '#fff', 'left');
  text(`level ${e.lv} of ${G.MAX_LEVEL}${e.spec ? '  ·  ' + slot[e.spec].name : ''}`, dx + 80, dy + 60, 15, '#cdd3ff', 'left', false);
  let y = dy + 88;
  for (const line of wrap(ctx, `600 14px ${font}`, slot.blurb, dw - 40)) { text(line, dx + 20, y, 14, '#586950', 'left', false); y += 18; }
  y += 6;

  const cols = 2;
  const colW = (dw - 60) / cols;
  text('NOW', dx + 20, y, 12, '#566e51', 'left', false);
  const nowRows = effectRows(slot, e.lv, e.spec);
  const nextSpec = e.spec || (up.needsSpec ? (ui.path === 0 ? 'a' : 'b') : null);
  const nextRows = up.maxed ? [] : G.describe(slot, up.to, nextSpec);
  y += 18;
  const top = y;
  if (!nowRows.length) text('nothing yet', dx + 20, y + 6, 14, '#546853', 'left', false);
  nowRows.forEach(([a, b], i) => {
    text(a, dx + 20, y + 6 + i * 20, 14, '#fff', 'left', false);
    text(b, dx + 20 + colW - 10, y + 6 + i * 20, 14, '#9dff9d', 'right', false);
  });
  if (!up.maxed) {
    text('NEXT', dx + 40 + colW, top - 18, 12, '#566e51', 'left', false);
    nextRows.forEach(([a, b], i) => {
      const before = nowRows.find((r) => r[0] === a);
      text(a, dx + 40 + colW, top + 6 + i * 20, 14, '#fff', 'left', false);
      text(b, dx + 40 + colW * 2 - 20, top + 6 + i * 20, 14, before && before[1] === b ? '#586950' : GOLD, 'right', false);
    });
  }
  y = top + Math.max(nowRows.length, nextRows.length, 1) * 20 + 22;

  // Choosing a path.
  if (up.needsSpec) {
    text('CHOOSE A PATH FOR LEVEL 3', dx + 20, y, 12, '#566e51', 'left', false);
    y += 10;
    ['a', 'b'].forEach((k, i) => {
      const x = dx + 20 + i * ((dw - 50) / 2 + 10);
      const w = (dw - 50) / 2;
      const chosen = ui.path === i;
      rect(ctx, x, y, w, 106, chosen ? 'rgba(255,209,102,0.2)' : SOFT);
      if (chosen) { ctx.strokeStyle = GOLD; ctx.lineWidth = 2; ctx.strokeRect(x, y, w, 106); }
      text(`${k.toUpperCase()}  ${slot[k].name}`, x + 12, y + 24, 17, chosen ? GOLD : '#fff', 'left', false);
      let ty = y + 44;
      for (const line of wrap(ctx, `600 13px ${font}`, slot[k].blurb, w - 24)) { text(line, x + 12, ty, 13, '#cdd3ff', 'left', false); ty += 16; }
      region(x, y, w, 106, 'path', i);
    });
    y += 120;
  } else if (e.lv >= G.SPEC_LEVEL) {
    const p = slot[e.spec];
    text(`PATH: ${p.name.toUpperCase()}`, dx + 20, y, 12, '#566e51', 'left', false);
    // The other path is a click away too, not only on the R key.
    const other = slot[e.spec === 'a' ? 'b' : 'a'].name;
    const bw = 210;
    const can = save.embers >= G.RESPEC_COST;
    rect(ctx, dx + dw - 20 - bw, y - 20, bw, 28, can ? '#3a3560' : '#2a2640');
    text(`Switch to ${other}  ${G.RESPEC_COST}`, dx + dw - 20 - bw / 2, y - 1, 13, can ? '#fff' : '#566e51', 'center', false);
    region(dx + dw - 20 - bw, y - 20, bw, 28, 'respec', 0);
    for (const line of wrap(ctx, `600 14px ${font}`, p.blurb, dw - 40)) { y += 18; text(line, dx + 20, y, 14, '#cdd3ff', 'left', false); }
    y += 12;
  }

  // The upgrade button.
  const by = dy + dh - 58;
  if (up.maxed) {
    rect(ctx, dx + 20, by, dw - 40, 42, '#cee3c0');
    text('Fully upgraded', dx + dw / 2, by + 28, 18, '#9dff9d', 'center', false);
  } else {
    const can = save.embers >= up.cost;
    rect(ctx, dx + 20, by, dw - 40, 42, can ? GOLD : '#d6d6bd');
    text(`Upgrade to level ${up.to}   ${up.cost} embers`, dx + dw / 2, by + 28, 18, can ? '#234837' : '#566e51', 'center', false);
    region(dx + 20, by, dw - 40, 42, 'buy', 0);
  }
  // Sets.
  let sx = dx + 20;
  for (const set of G.SETS) {
    const on = set.test(save.gear);
    ctx.font = `700 12px ${font}`;
    text(`${on ? '✔' : '○'} ${set.name}`, sx, by - 10, 12, on ? '#9dff9d' : '#546853', 'left', false);
    sx += ctx.measureText(`${on ? '✔' : '○'} ${set.name}`).width + 22;
  }
}

function drawRelics(env, dx, dy, dw, dh) {
  const { ctx, text, save, font } = env;
  text('RELICS', dx + 20, dy + 34, 26, '#fff', 'left');
  text('One relic is carried into a race. Press Q, Shift or the gamepad Y to use it.', dx + 20, dy + 56, 13, '#586950', 'left', false);
  const cardW = (dw - 40 - 4 * 8) / 5;
  G.RELICS.forEach((r, i) => {
    const x = dx + 20 + i * (cardW + 8);
    const y = dy + 74;
    const lv = G.relicLevel(save, r.id);
    const on = ui.relicSel === i;
    rect(ctx, x, y, cardW, 78, on ? 'rgba(255,209,102,0.22)' : SOFT);
    if (on) { ctx.strokeStyle = GOLD; ctx.lineWidth = 2; ctx.strokeRect(x, y, cardW, 78); }
    icon(ctx, 'relic', x + cardW / 2, y + 26, 30, lv ? '#ffb86b' : '#546853');
    ctx.font = `800 12px ${font}`;
    text(r.name, x + cardW / 2, y + 56, 12, lv ? '#fff' : '#566e51', 'center', false);
    pips(ctx, x + cardW / 2 - 21, y + 64, lv, 3, GOLD, 8, 3);
    if (save.relic === r.id) text('carried', x + cardW / 2, y + 12, 10, '#9dff9d', 'center', false);
    region(x, y, cardW, 78, 'relic', i);
  });
  const r = G.RELICS[ui.relicSel];
  const lv = G.relicLevel(save, r.id);
  let y = dy + 180;
  text(r.name, dx + 20, y, 24, '#fff', 'left');
  y += 10;
  for (const line of wrap(ctx, `600 15px ${font}`, r.blurb, dw - 40)) { y += 20; text(line, dx + 20, y, 15, '#cdd3ff', 'left', false); }
  y += 30;
  text('NOW', dx + 20, y, 12, '#566e51', 'left', false);
  text(lv ? r.line(r.lv[lv - 1]) : 'not owned', dx + 20, y + 22, 15, lv ? '#9dff9d' : '#546853', 'left', false);
  y += 52;
  if (lv < 3) {
    text(`NEXT  level ${lv + 1}`, dx + 20, y, 12, '#566e51', 'left', false);
    text(r.line(r.lv[lv]), dx + 20, y + 22, 15, GOLD, 'left', false);
  }
  const by = dy + dh - 58;
  if (lv >= 3) {
    rect(ctx, dx + 20, by, dw - 40, 42, '#cee3c0');
    text('Fully upgraded', dx + dw / 2, by + 28, 18, '#9dff9d', 'center', false);
  } else {
    const can = save.embers >= r.cost[lv];
    rect(ctx, dx + 20, by, (dw - 50) * 0.6, 42, can ? GOLD : '#d6d6bd');
    text(lv ? `Upgrade  ${r.cost[lv]}` : `Buy  ${r.cost[lv]}`, dx + 20 + (dw - 50) * 0.3, by + 28, 18, can ? '#234837' : '#566e51', 'center', false);
    region(dx + 20, by, (dw - 50) * 0.6, 42, 'buy', 0);
  }
  if (lv > 0 && save.relic !== r.id) {
    const w = (dw - 50) * 0.4;
    rect(ctx, dx + dw - 20 - w, by, w, 42, '#cee3c0');
    text('Carry (E)', dx + dw - 20 - w / 2, by + 28, 17, '#fff', 'center', false);
    region(dx + dw - 20 - w, by, w, 42, 'equip', 0);
  }
}

// Returns { back, sound, persist, bought } for main.js.
export function garageKey(code, env) {
  const { save } = env;
  const rows = G.SLOTS.length + 1;
  const onRelic = ui.row === G.SLOTS.length;
  if (code === 'ArrowUp' || code === 'KeyW') { ui.row = (ui.row + rows - 1) % rows; ui.path = 0; return { sound: 'ui' }; }
  if (code === 'ArrowDown' || code === 'KeyS') { ui.row = (ui.row + 1) % rows; ui.path = 0; return { sound: 'ui' }; }
  if (code === 'ArrowLeft' || code === 'KeyA' || code === 'ArrowRight' || code === 'KeyD') {
    const dir = code === 'ArrowLeft' || code === 'KeyA' ? -1 : 1;
    if (onRelic) ui.relicSel = (ui.relicSel + dir + G.RELICS.length) % G.RELICS.length;
    else ui.path = ui.path ? 0 : 1;
    return { sound: 'ui' };
  }
  if (code === 'Enter' || code === 'Space') return buy(env);
  if (code === 'KeyR' && !onRelic) {
    const slot = G.SLOTS[ui.row];
    const paid = G.respec(save, slot.id);
    if (paid) { flash(`${slot.name} switched to ${slot[save.gear[slot.id].spec].name}`); return { persist: true, sound: 'camp' }; }
    flash(save.gear[slot.id].lv < G.SPEC_LEVEL ? 'Reach level 3 to have a path.' : `Switching a path costs ${G.RESPEC_COST} embers.`);
    return { sound: 'ui' };
  }
  if (code === 'KeyE' && onRelic) {
    const r = G.RELICS[ui.relicSel];
    if (G.relicLevel(save, r.id) > 0) { G.equipRelic(save, r.id); flash(`${r.name} is now carried.`); return { persist: true, sound: 'ui' }; }
    return null;
  }
  if (code === 'Escape' || code === 'Backspace') return { back: true };
  return null;
}

function buy(env) {
  const { save } = env;
  if (ui.row === G.SLOTS.length) {
    const r = G.RELICS[ui.relicSel];
    const lv = G.relicLevel(save, r.id);
    if (lv >= 3) return null;
    const paid = G.buyRelic(save, r.id);
    if (!paid) { flash(`${r.name} costs ${r.cost[lv]} embers.`); return { sound: 'ui' }; }
    flash(`${r.name} ${lv ? 'upgraded to level ' + (lv + 1) : 'bought and carried'}.`);
    return { persist: true, sound: 'camp' };
  }
  const slot = G.SLOTS[ui.row];
  const up = G.nextUpgrade(save.gear, slot.id);
  if (up.maxed) return null;
  const paid = G.buy(save, slot.id, up.needsSpec ? (ui.path === 0 ? 'a' : 'b') : null);
  if (!paid) { flash(`${slot.name} level ${up.to} costs ${up.cost} embers.`); return { sound: 'ui' }; }
  flash(`${slot.name} is now level ${up.to}${up.needsSpec ? ' (' + slot[save.gear[slot.id].spec].name + ')' : ''}.`);
  return { persist: true, sound: 'camp' };
}

export function garageClick(r, env) {
  if (!r) return null;
  if (r.kind === 'row') { ui.row = r.i; ui.path = 0; return { sound: 'ui' }; }
  if (r.kind === 'path') { ui.path = r.i; return { sound: 'ui' }; }
  if (r.kind === 'relic') { ui.relicSel = r.i; return { sound: 'ui' }; }
  if (r.kind === 'buy') return buy(env);
  if (r.kind === 'equip') return garageKey('KeyE', env);
  if (r.kind === 'respec') return garageKey('KeyR', env);
  if (r.kind === 'back') return { back: true, sound: 'ui' };
  return null;
}

// ---------- In a race ----------
const CFG_HALF = 11;   // half a climber's width
const fmtT = (s) => `${Math.floor(s / 60)}:${(s % 60).toFixed(1).padStart(4, '0')}`;

export function drawRaceHud(env, race) {
  const { ctx, view, text } = env;
  const world = race.world;
  // Embers.
  ctx.fillStyle = '#ffb347';
  ctx.beginPath();
  ctx.moveTo(32, 128);
  ctx.lineTo(39, 139);
  ctx.lineTo(32, 150);
  ctx.lineTo(25, 139);
  ctx.closePath();
  ctx.fill();
  text(`${race.collected}`, 48, 146, 20, '#f5bf56', 'left');

  // Standings.
  const rows = race.standings();
  const summitM = (world.platforms[world.camps[0]].y - race.level.top) / 10;
  const x = view.w - 232;
  rect(ctx, x, 14, 218, 26 + rows.length * 25, '#fffcf0f7');
  text('RACE', x + 12, 32, 12, '#566e51', 'left', false);
  const lead = rows[0];
  rows.forEach((r, i) => {
    const y = 58 + i * 25;
    const me = r.who === -1;
    if (me) { ctx.fillStyle = 'rgba(255,209,102,0.2)'; ctx.fillRect(x + 4, y - 17, 210, 23); }
    text(`${i + 1}`, x + 16, y, 15, me ? GOLD : '#fff', 'center', false);
    ctx.fillStyle = r.color;
    ctx.beginPath();
    ctx.arc(x + 36, y - 5, 6, 0, Math.PI * 2);
    ctx.fill();
    text(r.name, x + 50, y, 15, me ? GOLD : '#fff', 'left', false);
    let gap;
    if(r.out)gap='OUT';
    else if (r.finished) gap = fmtT(r.t);
    else if (i === 0) gap = '';
    // Behind a climber still on the way: the gap to them. Behind a finisher: what is left to the summit.
    else gap = `-${Math.max(1, Math.round((lead.finished ? summitM : lead.height) - r.height))} m`;
    text(gap, x + 208, y, 14, '#cdd3ff', 'right', false);
  });

  // Once someone is up, the race closes after a while: count it down.
  if (race.firstT !== null && !race.playerT) {
    const left = Math.max(0, Math.ceil(CLOSE_AFTER - (race.clock - race.firstT)));
    text(`Race closes in ${left}s`, x + 109, 26 + rows.length * 25 + 34, 15, left <= 15 ? '#ff8f8f' : '#ffe9b0', 'center', true);
  }

  // Route bar with everyone on it.
  const total = world.platforms[world.camps[0]].y - race.level.top;
  const bx = view.w - 30;
  const y0 = env.touch ? view.h - 220 : view.h - 60;
  const len = y0 - 200;
  ctx.fillStyle = 'rgba(25,18,45,0.55)';
  ctx.fillRect(bx - 3, y0 - len, 6, len);
  for (let c = 1; c < world.camps.length; c++) {
    const f = (world.platforms[world.camps[0]].y - world.platforms[world.camps[c]].y) / total;
    ctx.fillStyle = '#f5bf56';
    ctx.fillRect(bx - 9, y0 - len * f - 2, 18, 4);
  }
  const mark = (h, color, big) => {
    const f = Math.max(0, Math.min(1, (h * 10) / total));
    ctx.fillStyle = color;
    const s = big ? 9 : 6;
    ctx.fillRect(bx - s, y0 - len * f - s / 2, s * 2, s);
  };
  for (const r of race.racers) if(!r.out)mark(r.finished ? total / 10 : r.height(), r.persona.color, false);
  mark(race.heightOf(world), '#fff', true);

  // Where the rivals are when they are off the screen. Markers that would land on top of each other
  // are nudged apart sideways, so every name stays readable.
  const screenH = view.h;
  const placed = [];
  const off = race.racers
    .filter((r) => !r.out && !r.finished)
    .map((r) => ({ r, sy: r.p.y - view.camY, sx: r.p.x + CFG_HALF - view.camX }))
    .filter((o) => o.sy <= 40 || o.sy >= screenH - 40)
    .sort((a, b) => a.sx - b.sx);
  for (const o of off) {
    const { r, sy } = o;
    const up = sy <= 40;
    const ay = up ? 74 : screenH - (env.touch ? 230 : 74);
    // Metres from you, the same measure the standings use.
    const d = Math.max(1, Math.round(Math.abs(world.player.y - r.p.y) / 10));
    const label = `${r.persona.name} ${d} m`;
    ctx.font = `800 12px ${env.font}`;
    const lw = ctx.measureText(label).width;
    let ax = Math.max(270, Math.min(view.w - 270, o.sx));
    for (const q of placed) {
      const gap = (q.w + lw) / 2 + 14;
      if (q.up === up && Math.abs(q.x - ax) < gap) ax = q.x + gap;
    }
    r.markX=r.markX==null?ax:r.markX+(ax-r.markX)*.2; ax=r.markX;
    placed.push({ x: ax, up, w: lw });
    ctx.fillStyle = r.persona.color;
    ctx.beginPath();
    if (up) { ctx.moveTo(ax, ay - 10); ctx.lineTo(ax - 10, ay + 7); ctx.lineTo(ax + 10, ay + 7); } else { ctx.moveTo(ax, ay + 10); ctx.lineTo(ax - 10, ay - 7); ctx.lineTo(ax + 10, ay - 7); }
    ctx.fill();
    text(label, ax, up ? ay + 24 : ay - 14, 12, r.persona.color, 'center', true);
  }

  // The relic.
  const relic = race.relic;
  if (relic) {
    const info = G.relicById(relic.id);
    const p = world.player;
    const full = info.lv[relic.lv - 1].cd;
    const left = p.abilityCd;
    const ready = left <= 0;
    // Bottom left, or under the ember count when the thumb buttons are there.
    const rx = 24;
    const ry = env.touch ? 166 : view.h - 78;
    rect(ctx, rx, ry, 232, 54, 'rgba(25,18,45,0.68)');
    icon(ctx, 'relic', rx + 28, ry + 27, 30, ready ? '#ffb86b' : '#6e6a85');
    text(info.name, rx + 54, ry + 22, 15, ready ? '#fff' : '#a9a4c4', 'left', false);
    ctx.fillStyle = 'rgba(255,255,255,0.15)';
    ctx.fillRect(rx + 54, ry + 33, 160, 8);
    ctx.fillStyle = ready ? '#9dff9d' : GOLD;
    ctx.fillRect(rx + 54, ry + 33, 160 * (ready ? 1 : 1 - left / full), 8);
    text(ready ? (env.touch ? 'ready' : 'Q  ready') : `${left.toFixed(1)}s`, rx + 218, ry + 22, 13, ready ? '#9dff9d' : '#cdd3ff', 'right', false);
    if (p.surgeT > 0) text(`reach ${p.surgeT.toFixed(1)}s`, rx + 54, ry - 6, 13, '#8ff0ff', 'left', true);
  }

  // Race messages.
  race.feed.forEach((f, i) => {
    ctx.globalAlpha = Math.min(1, f.t * 2);
    text(f.text, view.w / 2, 168 + i * 24, 18, f.color);
  });
  ctx.globalAlpha = 1;
  if (race.world.cfg.windSaves > 0 || race.world.saves > 0) {
    const wy = env.touch ? 166 + (relic ? 72 : 10) : view.h - 92 - (relic ? 40 : 0);
    text(`second wind x${race.world.saves}`, 24, wy, 13, '#7be0a6', 'left', true);
  }
}

// Lightning from one climber to another, drawn in screen units.
export function drawFx(env, race) {
  const { ctx, view } = env;
  for (const f of race.fx) {
    if (f.kind === 'num') {
      const u = 1 - f.t / 0.9;
      ctx.globalAlpha = Math.min(1, f.t * 3);
      env.text(f.text, f.x - view.camX, f.y - view.camY - u * 34, f.gold ? 22 : 17, f.gold ? '#fff2a8' : '#ffd166');
      ctx.globalAlpha = 1;
      continue;
    }
    if (f.kind !== 'bolt') continue;
    const a = Math.min(1, f.t / 0.2);
    const x0 = f.fx - view.camX;
    const y0 = f.fy - view.camY;
    const x1 = f.tx - view.camX;
    const y1 = f.ty - view.camY;
    ctx.globalAlpha = a;
    for (const [w, c] of [[8, 'rgba(255,255,255,0.25)'], [3, f.color], [1.4, '#fff']]) {
      ctx.strokeStyle = c;
      ctx.lineWidth = w;
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      const n = 9;
      for (let i = 1; i < n; i++) {
        const u = i / n;
        const j = Math.sin(f.t * 90 + i * 12.9) * 16 * (1 - Math.abs(u - 0.5) * 1.4);
        ctx.lineTo(x0 + (x1 - x0) * u + j, y0 + (y1 - y0) * u + Math.cos(f.t * 70 + i * 7.1) * 10);
      }
      ctx.lineTo(x1, y1);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }
}

export function drawCountdown(env, race) {
  const { view, text } = env;
  const left = race.countdown;
  const n = Math.ceil(left - 0.6);
  const cx = view.w / 2;
  text(race.def.name, cx, view.h * 0.2, 34, '#fff');
  const names = race.racers.map((r) => r.persona.name).join('   ·   ');
  text(`vs  ${names}`, cx, view.h * 0.2 + 32, 18, '#cdd3ff');
  text(race.relic ? 'Reach the summit first. Embers pay for gear.   Q  relic' : 'Reach the summit first. Embers pay for gear.', cx, view.h - 60, 17, '#fdf1cf');
  if (left > 0.6) {
    const frac = 1 - ((left - 0.6) % 1);
    text(`${Math.max(1, n)}`, cx, view.h * 0.42, 110 + frac * 20, GOLD);
  } else text('GO!', cx, view.h * 0.42, 120, '#9dff9d');
}

// ---------- After the race ----------
export function drawResults(env, race, sum) {
  const { ctx, view, text, save } = env;
  const cx = view.w / 2;
  const W = 620;
  const x0 = cx - W / 2;
  const y0 = Math.max(16, view.h * 0.5 - 330);
  // A lighter veil after a win, so the fireworks show around the panel.
  ctx.fillStyle = sum.place === 1 && !race.dnf ? 'rgba(12,8,30,0.38)' : 'rgba(12,8,30,0.7)';
  ctx.fillRect(0, 0, view.w, view.h);
  rect(ctx, x0, y0, W, 470, PANEL);
  const head = race.lost?'STORM CAUGHT YOU':race.dnf ? 'RACE CALLED' : sum.place === 1 ? 'YOU WON!' : `${PLACE_NAMES[sum.place - 1]} PLACE`;
  text(head, cx, y0 + 56, 46, sum.place === 1 && !race.dnf ? GOLD : '#fff');
  text(race.def.name, cx, y0 + 84, 18, '#cdd3ff');
  const rows = race.results();
  rows.forEach((r, i) => {
    const y = y0 + 128 + i * 32;
    const me = r.who === -1;
    if (me) { ctx.fillStyle = 'rgba(255,209,102,0.2)'; ctx.fillRect(x0 + 16, y - 22, W - 32, 30); }
    text(`${i + 1}`, x0 + 40, y, 20, me ? GOLD : '#fff', 'center', false);
    ctx.fillStyle = r.color;
    ctx.beginPath();
    ctx.arc(x0 + 72, y - 7, 8, 0, Math.PI * 2);
    ctx.fill();
    text(r.name, x0 + 92, y, 20, me ? GOLD : '#fff', 'left', false);
    text(r.out?'OUT':r.finished ? fmtT(r.t) : `${Math.round(r.height)} m`, x0 + W - 36, y, 18, '#cdd3ff', 'right', false);
  });
  let y = y0 + 128 + rows.length * 32 + 22;
  text('PURSE', x0 + 40, y, 14, '#566e51', 'left', false);
  text(`${sum.prize}`, x0 + W - 40, y, 18, '#fff', 'right', false);
  y += 28;
  text(`EMBERS COLLECTED${sum.emberBonus ? ' (with bonus)' : ''}`, x0 + 40, y, 14, '#566e51', 'left', false);
  text(`${sum.embers}`, x0 + W - 40, y, 18, '#fff', 'right', false);
  y += 32;
  text('EARNED', x0 + 40, y, 15, GOLD, 'left', false);
  text(`${sum.prize + sum.embers} embers`, x0 + W - 40, y, 22, GOLD, 'right', false);
  y += 30;
  const notes = [];
  if (sum.firstWin) notes.push(['First win on this course: purse x1.5', '#9dff9d']);
  if (sum.unlocked) notes.push([`New race unlocked: ${sum.unlocked}`, '#9dff9d']);
  if (sum.newBest) notes.push(['New best time!', GOLD]);
  if (race.dnf) notes.push(['The race was called before you reached the summit.', '#ffb4a2']);
  notes.forEach(([str, color], i) => text(str, cx, y + i * 22, 15, color));
  text(`${save.embers} embers to spend`, cx, y0 + 500, 15, '#cdd3ff');
}
