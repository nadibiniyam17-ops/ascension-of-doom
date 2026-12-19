import {routes,skyLight} from './routes.js';
import {net,guardian,stormFront,bolt,glow} from './tempest.js';
﻿import {island,paper,pilgrim,valley} from './ink.js';
import {sfx} from './audio.js';
export const rigs=['Lance','Winch','Anchor'];
export const traits=['Long cast','Fast reel','Wind grip'];
const types=['Water','Seed','Copper'];
const colors=['#55dfff','#aeda65','#ff995b'];
const supplies=new Image();
supplies.src='assets/provisions.png';
export const suppliesReady=supplies.decode().catch(()=>{});
function material(g,i,x,y,size){
  if(!supplies.naturalWidth){label(g,types[i],x,y,13);return}
  const cell=supplies.naturalWidth/3;
  g.drawImage(supplies,i*cell,0,cell,supplies.naturalHeight,x-size/2,y-size/2,size,size);
}
const ink='#162c43';
export function stock(w,route,taken=[]){
  w.rig=0;
  w.cargo=[];
  route.forEach(({to},i)=>{
    if(i%4===0&&!w.platforms[to].summit){
      w.cargo.push({id:to,kind:Math.floor(i/4)%3,taken:taken.includes(to)});
    }
  });
}
export function collect(w){
  const p=w.player;
  if(!w.cargo)return;
  for(const c of w.cargo){
    if(c.taken)continue;
    const q=w.platforms[c.id];
    if(q.gone||Math.abs(p.x+11-q.x-q.w/2)>34||Math.abs(p.y+19-q.y+27)>34)continue;
    c.taken=true;
    sfx('supply');return types[c.kind];
  }
}
function label(g,str,x,y,size=18,color=ink){
  g.save();g.fillStyle=color;g.font='bold '+size+'px Georgia';g.textAlign='center';g.fillText(str,x,y,712);g.restore();
}
export function crate(g,x,y,open=false){
  g.save();g.translate(x,y);
  g.fillStyle='#17284077';g.beginPath();g.ellipse(0,0,121,6,0,0,Math.PI*2);g.fill();
  if(!open&&net.naturalWidth){
    g.drawImage(net,-133,-108,266,109);g.restore();return;
  }
  for(let j=0;j<3;j++){
    const n=5-j;
    for(let i=0;i<n;i++){
      g.save();g.translate((i-(n-1)/2)*44,-14-j*26);
      g.fillStyle=ink;g.fillRect(-23,-14,46,29);
      g.fillStyle=['#96572f','#bc703e','#874625'][(i+j)%3];g.fillRect(-21,-12,42,24);
      g.fillStyle='#db994f';
      for(let k=-10;k<11;k+=8)g.fillRect(-20,k,40,5);
      g.fillStyle='#333d47';for(const v of [-17,13])g.fillRect(v,-12,4,24);
      g.fillStyle=colors[(i+j)%3];g.fillRect(-7,-6,14,12);
      g.fillStyle=ink;g.fillRect(-4,-1,8,2);g.fillRect(-1,-4,2,8);
      if(open&&j===2){material(g,i,0,-24,34);g.rotate(-.24);g.fillStyle='#754323';g.fillRect(-19,-30,42,5)}
      g.restore();
    }
  }
  g.restore();
}
export function freight(g,w,t,top,bot){
  for(const c of w.cargo||[]){
    const q=w.platforms[c.id];
    if(c.taken||q.gone||q.y<top||q.y>bot)continue;
    g.save();g.translate(q.x+q.w/2,q.y-27+3*Math.sin(t*3+c.id));
    glow(g,0,0,29,'#fff2a9b5');
    g.imageSmoothingQuality='high';
    material(g,c.kind,0,0,40);
    g.restore();
  }
}
export function counter(g,w,width){
  const x=width/2;
  paper(g,x-168,10,336,38,12);
  label(g,'1–3   '+rigs[w.rig??0],x-108,35,16);
  for(let i=0;i<3;i++){
    const at=x-31+i*69;
    material(g,i,at,29,28);
    label(g,String((w.cargo||[]).filter(c=>c.kind===i&&c.taken).length),at+26,35,17);
  }
}
export function briefing(g,w,h,t,race,touch=false,tap=false){
  valley(g,w,h,t,0,0,0);skyLight(g,w,h,race?.def.seed);
  g.save();g.translate(w/2,h/2);
  paper(g,-397,-264,794,528,20);
  paper(g,-377,-247,92,40,8,ink);
  label(g,'‹  Back',-331,-220,17,'#fff5ce');
  label(g,'DISPATCH   /   '+(race?race.def.name.toUpperCase():'SOLO FLIGHT'),0,-216,16,'#995227');
  label(g,race?.def.chapter||'The last shipment',0,-157,43);
  const lines=[
    race?.def.blurb||'The wells below have run dry. Our last pump burned through its copper coil.',
    race?.def.dispatch||'Above the storm, an old freight station still holds water filters and seed stock.',
    race?'No checkpoints. Finish top two and defeat '+routes[race.def.seed-1][0]+' for the '+race.def.cargo.toLowerCase()+'.':'The lift is failing. Get to the summit and free the shipment before the storm hits.',
    'Gather water, seed and copper on the way. Every three packs add 15 health.',
    touch?'Use LINE to swing, FIRE to shoot and STRIKE when the core glows blue.':
      (tap?'Tap':'Hold')+' E to swing and hold F to fire. Press Space near the blue core.'
  ];
  lines.forEach((s,i)=>label(g,s,0,-105+i*31,17));
  for(let i=0;i<3;i++){
    const x=(i-1)*228;
    label(g,(i+1)+'   '+rigs[i],x,85,21,'#965021');
    label(g,traits[i],x,111,16);
  }
  label(g,touch?(tap?'Tap LINE to grab or release.':'Hold LINE to swing.')+' Reel with ▲ / ▼ and jump to release.':
    (tap?'Tap E or click again to release.':'Hold E or the mouse to cast.')+' Reel with W / S. Jump to release.',0,158,17);
  paper(g,-160,185,320,48,9,ink);
  label(g,touch?'Tap to depart':'Enter  /  Click to depart',0,216,19,'#fff4d1');g.restore();
}
// Keep the original per-boss height offsets for the upper and side rings.
const rings=[-1,1].flatMap(side=>[[105,-417],[285,-390],[416,-281]]
  .map(([x,y],i)=>({x:x*side,y,phase:i*4+(side>0?20:0)})));
const clamp=(v,l,r)=>Math.min(r,Math.max(l,v));
const tau=Math.PI*2;
const drift=b=>b.gx;
const altitude=b=>b.gy;
function flight(b,dt){
  const s=b.seed,c=b.cycle,t=b.t,side=b.turn%2?-1:1;
  // Steer toward the next attack position, then commit to the telegraphed shot.
  const lane=side*[135,112,162,246,196,209,185,156,236][s];
  let x=lane,y=-246;
  switch(s){
    case 1:x=lane*.65;y=-250+66*Math.sin(Math.PI*c)**6;break;
    case 2:x=lane*Math.cos(c*3.1);y=-225-42*Math.sin(t*2.5);break;
    case 3:x=lane*Math.tanh((c-.34)*9);y=-276+91*Math.exp(-90*(c-.36)**2);break;
    case 4:x=190*Math.sin(t*1.8);y=-234+41*Math.sin(t*3.6);break;
    case 5:x=side*205*(1-1.7*Math.min(1,c*1.6));y=-270+83*Math.sin(c*Math.PI)**8;break;
    case 6:x=183*Math.sin(2.35*t);y=-232+39*Math.cos(2.35*t);break;
    case 7:x=lane*(1-c*.62);y=-262+49*Math.cos(5*t);break;
    case 8:x=lane*Math.cos(c*4.6);y=-265+76*Math.sin(c*5)**4;break;
    default:x=153*Math.sin(t*1.35);y=-240+44*Math.sin(t*2.7);
  }
  if(c>.68){x=b.lockX;y=b.lockY-14*Math.sin((c-.68)*9.8)}
  const spring=s===1?32:72;
  b.gvx+=((x-b.gx)*spring-13*b.gvx)*dt;
  b.gvy+=((y-b.gy)*spring-13*b.gvy)*dt;
  b.gx+=b.gvx*dt;b.gy+=b.gvy*dt;
  b.bank=clamp(b.gvx*.00034,-.2,.2);
  b.beat=Math.sin(t*(s===3?7.6:4.2))*.12+.32*Math.sin(Math.max(0,c-.68)*9.8)-b.recoil;
}
const distance=(b,x,y)=>Math.hypot(b.x-x,b.y-25-y);
export function encounter(w,def){
  const count=w.cargo.filter(c=>c.taken).length,max=100+15*Math.floor(count/3);
  const seed=def?.seed||0,total=seed?75+seed*10:120;
  const hooks=rings.map(a=>({x:a.x,y:a.y+(seed?Math.sin(seed+a.phase)*20:0)}));
  return {gx:0,gy:-244,gvx:0,gvy:0,beat:0,bank:0,entry:0,fall:0,seed,total,hooks,paths:[],def,count,max,life:max,hp:total,state:'fight',x:-205,y:0,vx:0,vy:0,t:0,stride:0,facing:1,
    anchor:null,rope:0,shots:[],blades:[],cooldown:0,flash:0,recoil:0,turn:0,cycle:0,
    strike:0,dash:0,rest:0,target:0,angle:0,pressed:false,exposed:false};
}
function hurt(b,n){
  if(b.flash||b.dash)return;
  b.life=Math.max(0,b.life-n);b.flash=.82;sfx('shock');
  if(!b.life){b.state='retry';sfx('caught')}
}
function hit(b,n){
  b.hp=Math.max(0,b.hp-n);b.recoil=.24;sfx(n>5?'seal':'supply');
  if(!b.hp){
    b.state='fall';b.fall=0;b.blades=[];b.shots=[];b.anchor=null;b.dash=0;
    b.vx*=.25;b.vy=-90;sfx('seal');
  }
}
function choose(b,dir,aim){
  let best=Infinity,pick;
  for(const a of b.hooks){
    const dx=a.x-b.x;
    const score=aim?Math.hypot(a.x-aim.x,a.y-aim.y):
      Math.abs(dx-dir*180)+.85*(a.y+420)+Math.max(0,a.y-b.y+60)*3;
    if(score<best){best=score;pick=a}
  }
  return pick;
}
function move(b,dt,dir,jump,cast,rig,aim){
  const tap=jump&&!b.pressed;b.pressed=jump;
  if(!cast)b.anchor=null;
  if(cast&&!b.anchor&&!b.dash){
    const a=b.anchor=choose(b,dir,aim);
    b.rope=distance(b,a.x,a.y);
    b.vx+=Math.sign(a.x-b.x)*115;b.vy=Math.min(-230,b.vy);
    sfx('hook',rig);
  }
  const dx=drift(b)-b.x,dy=altitude(b)-58-(b.y-25),d=Math.hypot(dx,dy);
  b.exposed=!!b.anchor&&d<185&&Math.hypot(b.vx,b.vy)>165&&!b.rest&&b.y<-55;
  if(tap&&b.exposed){
    b.dash=.22;b.rest=2.45;b.anchor=null;b.exposed=false;
    b.vx=dx/.16;b.vy=dy/.16;b.cut=false;sfx('gust');
  }else if(tap&&!b.y)b.vy=-480;
  if(b.dash){
    b.x+=b.vx*dt;b.y+=b.vy*dt;
    if(!b.cut&&d<44){b.cut=true;hit(b,30)}
    b.dash=Math.max(0,b.dash-dt);
    if(!b.dash){b.vx*=.28;b.vy=-105}
  }else{
    if(b.anchor){
      b.vx+=(dir*980-b.vx*.47)*dt;
      b.rope=Math.max(Math.min(b.rope,Math.min(-b.anchor.y-83,rig===1?108:132)),b.rope-dt*(rig===1?525:350));
    }else b.vx+=(dir*370-b.vx)*(1-Math.exp(-(b.y?4:22)*dt));
    b.vy+=1090*dt;b.vx=clamp(b.vx,-710,710);
    b.x+=b.vx*dt;b.y+=b.vy*dt;
    if(b.anchor){
      // Constrain the rope while preserving tangential momentum.
      const a=b.anchor,r=distance(b,a.x,a.y);
      if(r>b.rope){
        const nx=(b.x-a.x)/r,ny=(b.y-25-a.y)/r;
        b.x-=nx*(r-b.rope);b.y-=ny*(r-b.rope);
        const out=Math.max(0,nx*b.vx+ny*b.vy);
        b.vx-=out*nx;b.vy-=out*ny;
      }
    }
  }
  if(Math.abs(b.x)>429){b.x=clamp(b.x,-429,429);b.vx*=-.4}
  if(b.y<-396){b.y=-396;b.vy=Math.abs(b.vy)*.45}
  if(b.y>=0){b.y=0;b.vy=0;b.stride+=Math.abs(b.vx)*dt*.045}
  b.facing=Math.sign(dir||dx)||1;
}
// 0 column, 1 aimed fan, 2 floor, 3 twin columns, 4 radial burst,
// 5 crossing bands, 6 canopy, 7 pincer, 8 rain of shards.
const patterns=[[0,1,2],[2,0,2,1],[7,1,3],[1,8,4],[8,2,1,4],[5,3,6],[3,0,3,2],[6,7,1,8],[4,5,3,8,7,2]];
const warnings=['Dodge the lightning','Evade the blades','Swing above the storm','Dodge twin bolts','Slip between rays','Escape the cross','Drop below the crown','Evade both wings','Weave through shards'];
function zones(b){
  const x=b.target,y=b.targetY;
  switch(b.kind){
    case 0:return [[x-75,-460,150,460]];
    case 2:return [[-460,-155,920,155]];
    case 3:return [[x-54,-460,108,460],[x+(x>0?-300:300)-54,-460,108,460]];
    case 5:return [[x-49,-460,98,460],[-460,y-38,920,76]];
    case 6:return [[-460,-460,920,218]];
    default:return [];
  }
}
function plan(b,x,y){
  b.lockX=x;b.lockY=y+58;b.target=b.x;b.targetY=b.y-25;b.paths=[];
  const aim=(px,py)=>Math.atan2(b.targetY-py,b.x-px);
  function ray(px,py,a,speed=360){
    b.paths.push({x:px,y:py,vx:speed*Math.cos(a),vy:speed*Math.sin(a)});
  }
  if(b.kind===1)for(let i=-2;i<=2;i++)ray(x,y,aim(x,y)+i*.39,405);
  if(b.kind===4)for(let i=0;i<12;i++)ray(x,y,aim(x,y)+i*tau/12,300);
  if(b.kind===7)for(const side of [-1,1]){
    const px=x+side*147;
    for(let j=-1;j<=1;j++)ray(px,y,aim(px,y)+j*.32);
  }
  if(b.kind===8)for(let i=-4;i<=4;i++)ray(i*109+35*Math.sin(b.turn),-438,Math.PI/2,380);
}
function barrage(b,dt,x,y){
  const pattern=patterns[b.seed],prev=b.cycle;
  b.kind=pattern[b.turn%pattern.length];
  b.cycle+=dt/(2.65-.055*b.seed+b.hp/210);
  if(prev<.68&&b.cycle>=.68){plan(b,x,y);sfx('warning')}
  if(b.cycle>=1){
    b.turn++;b.cycle=0;b.strike=.32;
    b.impact=zones(b);
    if(b.impact.length){
      sfx('thunder');
      if(b.impact.some(([x,y,w,h])=>b.x>x&&b.x<x+w&&b.y-25>y&&b.y-25<y+h))hurt(b,34);
    }else{
      sfx('gust');b.blades.push(...b.paths);
    }
    b.paths=[];
  }
  b.blades=b.blades.filter(q=>{
    q.x+=q.vx*dt;q.y+=q.vy*dt;
    if(distance(b,q.x,q.y)<28){hurt(b,25);return false}
    return Math.abs(q.x)<490&&q.y<20&&q.y>-490;
  });
}
export function advance(b,dt,dir,jump,cast,rig,fire,aim){
  if(b.entry>0){b.entry=Math.max(0,b.entry-dt);return}
  if(b.state==='fall'){
    b.fall+=dt;b.t+=dt;b.vy+=1080*dt;b.y=Math.min(0,b.y+b.vy*dt);
    b.x+=((b.x<0?-169:169)-b.x)*(1-Math.exp(-6*dt));
    if(b.fall>=1.15){b.state='crate';b.vx=b.vy=0}
    return;
  }
  if(b.state!=='fight')return;
  b.t+=dt;flight(b,dt);
  for(const k of ['recoil','flash','rest','cooldown','strike'])b[k]=Math.max(0,b[k]-dt);
  move(b,dt,dir,jump,cast,rig,aim);
  if(!b.hp)return;
  const x=drift(b),y=altitude(b)-58;
  barrage(b,dt,x,y);
  if(!b.life)return;
  if(fire&&b.anchor&&b.y<-45&&!b.cooldown){
    b.shots.push({x:b.x,y:b.y-25});b.cooldown=.53;sfx('lance');
  }
  for(const q of b.shots){
    const d=Math.hypot(x-q.x,y-q.y);
    if(d<21){q.done=true;hit(b,5);if(!b.hp)return}
    else{q.x+=(x-q.x)*880*dt/d;q.y+=(y-q.y)*880*dt/d}
  }
  b.shots=b.shots.filter(q=>!q.done);
}
function drawRing(g,a,active,t){
  g.save();g.translate(a.x,a.y);
  const c=active?'#8bffff':'#ffdc80';
  glow(g,0,0,33,active?'#58fbff':'#ffe19a99');
  g.rotate(t*.6);g.beginPath();g.arc(0,0,14,0,tau);
  g.strokeStyle=ink;g.lineWidth=8;g.stroke();
  g.strokeStyle=c;g.lineWidth=4;g.stroke();
  for(let j=0;j<4;j++){
    g.rotate(tau/4);g.fillStyle=ink;g.fillRect(-3,13,6,9);
    g.fillStyle=c;g.fillRect(-1.5,14,3,6);
  }
  g.restore();
}
function health(g,x,y,width,name,value,max,color){
  paper(g,x,y,width,63,12,'#10283fef');
  label(g,name+'     '+value+' / '+max,x+width/2,y+26,17,'#fff0c9');
  g.fillStyle='#061523';g.fillRect(x+16,y+37,width-32,13);
  g.fillStyle=color;g.fillRect(x+16,y+37,(width-32)*value/max,13);
  g.fillStyle='#ffffff66';g.fillRect(x+16,y+37,(width-32)*value/max,3);
}
function hazards(g,b,x,y){
  if(b.cycle>.68){
    g.fillStyle='rgba(212,46,23,'+(.16+.15*(b.cycle-.68)/.32)+')';
    g.strokeStyle='#e74421';g.lineWidth=2;
    for(const r of zones(b)){g.fillRect(...r);g.strokeRect(...r)}
    g.beginPath();
    for(const p of b.paths){
      g.moveTo(p.x,p.y);g.lineTo(p.x+p.vx*1.45,p.y+p.vy*1.45);
    }
    g.stroke();
  }
  if(b.strike)for(const [x,y,w,h] of b.impact){
    if(h>w)bolt(g,x+w/2,y,h,b.turn,b.strike/.32);
    else{
      g.save();g.rotate(-Math.PI/2);
      for(let j=0;j<3;j++)bolt(g,-y-h*(j+.5)/3,x,w,j,b.strike/.32);
      g.restore();
    }
  }
  for(const q of b.blades){
    g.save();g.translate(q.x,q.y);g.rotate(Math.atan2(q.vy,q.vx));
    glow(g,0,0,36,'#ff5425');
    g.fillStyle='#fff2ac';g.strokeStyle='#a62819';g.lineWidth=3;
    g.beginPath();g.moveTo(21,0);g.lineTo(-20,-9);g.lineTo(-11,0);g.lineTo(-20,9);g.closePath();g.fill();g.stroke();g.restore();
  }
  for(const q of b.shots){
    glow(g,q.x,q.y,26,'#67ffff');
    g.fillStyle='#edffff';g.beginPath();g.arc(q.x,q.y,6,0,tau);g.fill();
  }
}
export function arena(g,w,h,b,rig,touch=false,tap=false){
  const cx=w/2,x=drift(b),y=altitude(b);
  valley(g,w,h,b.t,0,0,2);
  skyLight(g,w,h,b.seed);
  stormFront(g,0,h*.79,w,h,b.t,.8,true);
  g.save();g.translate(cx,h*.76);
  g.save();g.translate(-457,0);island(g,914,2);g.restore();
  crate(g,0,0,b.state==='open');
  if(b.state==='fall'){
    g.save();g.globalAlpha=Math.max(0,1-b.fall*1.35);
    guardian(g,b,x,y+185*b.fall*b.fall);g.restore();
    for(let i=0;i<38;i++){
      const a=i*2.4,r=(90+i%7*27)*b.fall;
      glow(g,x+Math.cos(a)*r,y-58+Math.sin(a)*r+135*b.fall*b.fall,14*(1-b.fall/1.16),'#fff2a5');
    }
  }
  if(b.hp){
    guardian(g,b,x,y-300*b.entry**3);
    if(b.state==='fight')hazards(g,b,x,y-58);
    if(b.anchor){
      g.beginPath();g.moveTo(b.x,b.y-25);g.lineTo(b.anchor.x,b.anchor.y);
      g.strokeStyle=ink;g.lineWidth=5;g.stroke();g.strokeStyle='#fff3a0';g.lineWidth=2;g.stroke();
    }
    for(const a of b.hooks)drawRing(g,a,a===b.anchor,b.t);
  }
  if(b.dash){
    g.strokeStyle='#baffff';g.lineWidth=12;g.beginPath();g.moveTo(b.x,b.y-25);g.lineTo(b.x-b.vx*.12,b.y-25-b.vy*.12);g.stroke();
  }
  g.save();g.translate(b.x,b.y);
  if(b.flash)glow(g,0,-25,56,'#ff5338');
  g.scale(1.3,1.3);
  const grip=b.anchor?{x:(b.anchor.x-b.x)/1.3,y:(b.anchor.y-b.y)/1.3}:null;
  pilgrim(g,b.facing,b,b.t,b.stride,b.y<0,!b.y&&Math.abs(b.vx)>20,grip,0,0,undefined,true);g.restore();
  g.restore();
  health(g,cx-450,18,270,'COURIER',b.life,b.max,'#64dfbc');
  health(g,cx+150,18,300,b.seed?routes[b.seed-1][0].toUpperCase():'VAULT KEEPER',b.hp,b.total,'#ff8461');
  const danger=b.cycle>.68;
  const cue=danger?warnings[b.kind]:
    !b.hp?'Shipment secured':!b.anchor?(tap?'Tap ':'Hold ')+(touch?'LINE':'E')+' to swing':b.exposed?(touch?'STRIKE now':'Space  ·  Core strike'):b.rest?'Strike in '+b.rest.toFixed(1)+'s':b.cooldown?'Swing fast to strike':touch?'Hold FIRE':'Hold F to fire';
  paper(g,cx-145,27,265,43,10,danger?'#9f301f':ink);
  label(g,b.def&&b.ready?b.def.cargo:cue,cx-12,55,18,b.exposed?'#80ffff':'#fff2cd');
  if(!touch||b.ready){
  paper(g,cx-371,h-76,742,53,10);
  label(g,touch?'LINE to swing   ·   FIRE to shoot   ·   STRIKE when the core turns blue':
    (tap?'Tap E or click to toggle':'Hold E or hold a ring')+'   ·   A / D swing   ·   F fire   ·   Space when the core turns blue',cx,h-43,16);
  }
  if(b.practice){
    paper(g,cx-119,h-110,238,26,9);
    label(g,touch?'PRACTICE    ·    Tap to exit':'PRACTICE    ·    Esc to leave',cx,h-92,15);
    if(b.ready){
      paper(g,cx-171,h*.76+9,342,44,10,ink);
      label(g,touch?'Tap to fight': '← / →   Boss     ·     Enter to fight',cx,h*.76+38,18,'#fff5ce');
      for(const dir of [-1,1]){
        paper(g,cx+dir*209-29,h*.76+9,58,44,10,ink);
        label(g,dir<0?'◀':'▶',cx+dir*209,h*.76+38,19,'#ffdc80');
      }
    }
  }
  if(b.state!=='fight'&&b.state!=='fall'){
    paper(g,cx-375,h*.35-58,750,151,15);
    const retry=b.state==='retry',open=b.state==='open';
    label(g,retry?'Courier down':b.practice?'Practice complete':open?(b.def?b.def.cargo+' installed':'Shipment dispatched'):(b.def?b.def.cargo+' recovered':'The Keeper releases the shipment'),cx,h*.35-14,30);
    label(g,retry?(b.seed&&!b.practice?'The storm has covered the route. Start again at the launch deck.':'Try the vault again.'):b.practice?'Reach the summit in a climb to collect the real shipment.':open?(b.def?.ending||'The pumps start. Water reaches every district and the seed beds.'):(b.def?.cargo||'Filters and seeds')+' ready for the lift. Delivery reward +'+(20+b.count*2)+' embers.',cx,h*.35+25,17);
    label(g,(touch?'Tap to ':'Enter or click to ')+(retry?(b.seed&&!b.practice?'restart the race':'retry'):b.practice?(b.seed===8?'preview the flight':'return to title'):open?(b.seed===8?'leave the isles':'continue'):(b.def?'install the part':'open the supply crates')),cx,h*.35+65,18,'#965021');
  }
}
