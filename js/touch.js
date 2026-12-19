// On-screen controls for phones and tablets. They appear the first time the screen is touched and
// go away again when a key is pressed. Each finger is tracked on its own, so running and jumping
// (or holding the line and reeling) work at the same time.
const TAU = Math.PI * 2;

export const touch = {
  on: false,                 // show the controls
  fingers: new Map(),        // pointerId -> button id, or 'aim' for a finger aiming the line
};

// Where the buttons are, in view units. Rebuilt for the current view size.
export function layout(view, withRelic) {
  const s = Math.min(1.15, Math.max(0.85, view.h / 720));
  const b = (id, cx, cy, r, label) => ({ id, cx, cy, r: r * s, label });
  const bottom = view.h - 92 * s;
  const list = [
    b('left', 74 * s, bottom, 56, '◀'),
    b('down', 172 * s, bottom + 18 * s, 32, '▼'),
    b('right', 270 * s, bottom, 56, '▶'),
    b('up', 172 * s, bottom - 88 * s, 44, '▲'),
    b('jump', view.w - 96 * s, bottom, 66, 'JUMP'),
    b('hook', view.w - 236 * s, bottom + 12 * s, 54, 'LINE'),
    // Top right, just left of where the race standings sit.
    b('pause', view.w - 268, 40, 26, 'II'),
  ];
  if (withRelic) list.push(b('ability', view.w - 104 * s, bottom - 140 * s, 44, 'RELIC'));
  return list;
}

export function buttonAt(list, x, y) {
  let best = null;
  let bestD = Infinity;
  for (const btn of list) {
    // A little forgiveness around each button: thumbs land wide.
    const d = Math.hypot(x - btn.cx, y - btn.cy);
    if (d < btn.r * 1.25 && d < bestD) { bestD = d; best = btn; }
  }
  return best;
}

export function held(id) {
  for (const v of touch.fingers.values()) if (v === id) return true;
  return false;
}

export function draw(ctx, list, font) {
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (const btn of list) {
    const on = held(btn.id);
    ctx.globalAlpha = on ? 0.85 : 0.5;
    ctx.fillStyle = on ? '#ffd166' : 'rgba(25,18,45,0.72)';
    ctx.beginPath();
    ctx.arc(btn.cx, btn.cy, btn.r, 0, TAU);
    ctx.fill();
    ctx.globalAlpha = on ? 1 : 0.75;
    ctx.strokeStyle = on ? '#fff6d8' : 'rgba(255,255,255,0.55)';
    ctx.lineWidth = 2.5;
    ctx.stroke();
    ctx.fillStyle = on ? '#2b2140' : '#fff';
    const size = btn.label.length > 2 ? Math.round(btn.r * 0.36) : Math.round(btn.r * 0.62);
    ctx.font = `800 ${size}px ${font}`;
    ctx.fillText(btn.label, btn.cx, btn.cy + 1);
  }
  ctx.restore();
}

export function combat(view){
  const y=view.h-75;
  const buttons=[['left',65,'◀'],['right',177,'▶'],['jump',view.w-65,'STRIKE'],['fire',view.w-177,'FIRE'],['hook',view.w-289,'LINE']]
    .map(([id,cx,label])=>({id,cx,cy:y,r:48,label}));
  buttons.push({id:'pause',cx:view.w-41,cy:117,r:27,label:'II'});
  return buttons;
}
