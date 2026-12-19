import {CLIMB_KEYS} from './sim.js';
const art=['haze','courier','earth','sandstone'].map(name=>{
  const im=new Image(); im.src='assets/'+name+'.webp';return im;
});
const [sky,hero,earth,sandstone]=art;
const shelf=new Image();
shelf.src='assets/shelf.png';
art.push(shelf);
const tau=2*Math.PI;
export const inkReady=Promise.allSettled(art.map(im=>im.decode()));

// Each crop includes the grass above the collision plane and its hanging roots.
const ledges=[
  [12,99,850,265,73],
  [912,99,842,265,73],
  [12,475,850,369,78],
  [912,475,842,300,78],
];
export function sandLedge(g,w){
  if(!sandstone.naturalWidth)return false;
  const h=w*.29;
  g.imageSmoothingQuality='high';
  g.drawImage(sandstone,6,160,2160,490,-1,-h*.115,w+2,h);
  return true;
}
export function island(g,w,i){
  // Preserve the complete silhouette. Anchor the grass at the collision plane.
  if(w>545&&shelf.naturalWidth){
    const scale=w/shelf.naturalWidth;
    g.save();g.imageSmoothingQuality='high';
    g.drawImage(shelf,0,252,shelf.naturalWidth,238,0,-44*scale,w,238*scale);
    g.restore();return true;
  }
  if(!earth.naturalWidth)return false;
  const type=i%4;
  const [sx,sy,sw,sh,lip]=ledges[type];
  const scale=w*1.036/sw;
  g.save();
  g.imageSmoothingQuality='high';
  if(i%8>=4){g.translate(w,0);g.scale(-1,1)}
  g.drawImage(earth,sx,sy,sw,sh,-w*.018,-lip*scale,w*1.036,sh*scale);
  g.restore();
  return true;
}

export function valley(g,w,h,t,x,y,z,menu=false){
  g.save();
  g.fillStyle='#a9e2f8';g.fillRect(0,0,w,h);
  if(sky.naturalWidth){
    const a=w*1.018,b=h*1.09;
    g.drawImage(sky,(w-a)*(.5+.34*Math.sin(x*.002+t*.021)),(h-b)*(.48+.44*Math.sin(y*.00094)),a,b);
  }
  // Change the light with altitude without bringing the silhouettes closer.
  const warmth=1-Math.abs(z-1),upper=Math.max(0,z-1);
  const light=g.createLinearGradient(0,0,0,h);
  light.addColorStop(0,'rgba(30,35,123,'+(.23*warmth+.56*upper)+')');
  light.addColorStop(.63,'rgba(114,119,223,'+(.12*warmth+.24*upper)+')');
  light.addColorStop(1,'rgba(255,175,113,'+(.55*warmth+.17*upper)+')');
  g.fillStyle=light;g.fillRect(0,0,w,h);

  if(menu){
    const size=Math.min(h*.65,w*.418),left=w*.555,base=h*.792;
    g.save();g.translate(left-size*.105,base);island(g,Math.min(w*.458,size*1.37),1);g.restore();
    if(hero.naturalWidth)g.drawImage(hero,left,base-size,size*hero.naturalWidth/hero.naturalHeight,size);
  }
  g.restore();
}
function knot(g,x,y,s){
  g.save();g.translate(x,y);g.scale(s,s);
  g.lineWidth=2;g.strokeStyle='#cf9544';
  g.beginPath();g.arc(0,0,8,0,tau);g.stroke();
  g.rotate(Math.PI/4);g.fillStyle='#f6b451';g.fillRect(-3,-3,6,6);
  g.restore();
}
export function paper(g,x,y,w,h,r=20,c='#fff9e6f5'){
  g.save();g.beginPath();g.roundRect(x,y,w,h,r);
  g.fillStyle=c;g.shadowColor='#34482138';g.shadowBlur=9;g.shadowOffsetY=3;g.fill();
  g.shadowColor='transparent';g.strokeStyle='#82602e80';g.lineWidth=1.3;g.stroke();
  g.restore();
}
export function title(g,w,h,t,sub,stats,touch,tap,details,bottom){
  valley(g,w,h,t,0,0,0,true);
  const cx=w*.29,pw=Math.min(550,w*.52),size=Math.min(69,w*.055);
  const top=h*.27-size*1.65;
  paper(g,cx-pw/2,top,pw,bottom-top,20,'#fff9eae3');
  g.save();g.beginPath();g.roundRect(cx-pw/2+8,top+8,pw-16,bottom-top-16,14);g.strokeStyle='#ae8a42';g.stroke();
  g.translate(cx,h*.27);g.textAlign='center';
  function label(str,y,px,spacing,color){
    g.font=px+'px Georgia,serif';g.letterSpacing=spacing+'px';g.fillStyle=color;
    g.fillText(str,spacing/2,y,pw-56);
  }
  label('THE',-size*1.04,17,8,'#95501f');
  label('ASCENSION',0,size,2,'#142f48');
  label('OF DOOM',size*.79,size*.6,6,'#142f48');
  for(const dir of [-1,1]){
    g.beginPath();g.moveTo(dir*44,-size*1.13);g.quadraticCurveTo(dir*108,-size*1.3,dir*145,-size*1.1);g.stroke();
    knot(g,dir*145,-size*1.1,1.05);
  }
  label(sub||stats,size*.79+(sub==='SETTINGS'?26:36),15,2,'#874624');
  if(details)label(details,size*.79+60,15,.6,sub==='ERASE ALL PROGRESS?'?'#943124':'#355c58');
  g.restore();
  paper(g,w/2-343,h-49,686,37,18);
  g.save();g.textAlign='center';g.font='bold 15px Georgia';g.fillStyle='#245039';
  g.fillText(touch?'Move with arrows   ·   JUMP   ·   '+(tap?'Tap':'Hold')+' LINE or touch a ring   ·   Reel with ▲ / ▼':
    'A / D   Move    ·    Space   Jump    ·    E   '+(tap?'Toggle hook':'Hook')+'    ·    W / S   Reel    ·    1–3   Rig    ·    Q   Relic',w/2,h-25,652);
  g.restore();
}
export function choice(g,r,label,on,t){
  g.save();g.translate(r.x+r.w/2,r.y+r.h/2);
  paper(g,-r.w/2,1-r.h/2,r.w,r.h-2,9,on?'#143850':'#f7edcc');
  if(on)for(const dir of [-1,1])knot(g,dir*(r.w/2-24+3*Math.sin(t*3)),0,.84);
  g.textAlign='center';g.fillStyle=on?'#fffbe3':'#143850';g.font='bold 21px Georgia';
  g.fillText(label,0,7,r.w-(on?77:28));g.restore();
}
// Cache the ink outlines. Pose these parts around the feet in local coordinates.
const outlines=new Map();
function shape(g,d,color,width=1){
  let path=outlines.get(d);
  if(!path){path=new Path2D(d);outlines.set(d,path)}
  g.fillStyle=color;g.fill(path);
  if(width){g.strokeStyle='#201824';g.lineWidth=width;g.stroke(path)}
}
const poses=new WeakMap();
const sm=x=>{x=Math.max(0,Math.min(1,x));return x*x*(3-2*x)};
export function pilgrim(g,f,p,t,stride,air,running,anchor,cx,feet,coat='#ffba32',ribbon=false){
  const speed=Math.min(1,Math.abs(p.vx)/245);
  let a=poses.get(p);
  if(!a){a={t,run:0,lift:0,reach:0,arm:0,hang:0,pull:0};poses.set(p,a)}
  const dt=Math.min(.1,Math.max(0,t-a.t));a.t=t;
  const blend=1-Math.exp(-23*dt);
  a.run+=((running?speed:0)-a.run)*blend;
  // Match hand contact and weight transfer to the movement simulation.
  const cl=p.climb;
  const [hang,haul,knee]=CLIMB_KEYS;
  const uClimb=cl?.u??0;
  const strain=cl&&uClimb>hang&&uClimb<haul?
    Math.sin(t*19)*.65*Math.sin(Math.PI*(uClimb-hang)/(haul-hang)):0;
  const planted=cl&&anchor?1-sm((uClimb-knee)/.12):0;
  a.lift+=(((air&&!cl)?1:0)-a.lift)*blend;
  const hold=1-Math.exp(-30*dt);
  a.hang+=((cl?1-sm((cl.u-hang)/(haul-hang)):0)-a.hang)*hold;
  a.pull+=((cl?sm((cl.u-hang)/(knee-hang))*(1-sm((cl.u-knee)/(1-knee))):0)-a.pull)*hold;
  a.reach+=((cl?planted:anchor?1:0)-a.reach)*(1-Math.exp(-38*dt));
  if(anchor)a.arm=Math.atan2(anchor.y-feet+26,(anchor.x-cx)*f);
  const swing=Math.sin(stride),fall=Math.tanh(p.vy/430);
  const bob=strain+a.run*2.1*Math.pow(swing,2)+.85*Math.sin(t*2.6)*(1-a.run);
  const lean=4*a.run+3*speed*a.lift-3*a.hang+8*a.pull;
  g.save();g.translate(cx,feet);g.scale(f,1);g.lineCap=g.lineJoin='round';
  if(p.stun>0)g.rotate(.23*Math.sin(32*t)*Math.min(1,p.stun*9));
  const line=(x,y,m,n,u,v,c,l)=>{
    g.strokeStyle=c;g.lineWidth=l;g.beginPath();g.moveTo(x,y);g.lineTo(m,n);g.lineTo(u,v);g.stroke();
  };
  // Keep both hands on the moving lip, bending the elbows during the haul.
  const gripX=planted?(anchor.x-cx)*f:0, gripY=planted?anchor.y-feet:0;
  if(planted){
    const x=gripX+5,y=gripY-1;
    const elbow=6+(x-6)*.5+6*a.pull;
    line(4,-24-bob,elbow,(y-24)/2,x,y,'#201824',5);
    line(4,-24-bob,elbow,(y-24)/2,x,y,'#8e522a',2.8);
  }
  if(ribbon){
    g.save();g.translate(-5,-29-bob);g.rotate(.14*Math.sin(t*5)+.36*fall-.18);
    shape(g,'M2 -3 Q-10 -8 -20 -3 L-35 -6 Q-29 -2 -22 1 L-28 3 Q-17 5 -11 1 L2 3Z','#c51e39');
    shape(g,'M0 -1 Q-9 -6 -20 -2 Q-9 -4 0 1Z','#ff6742',0);g.restore();
  }
  for(const side of [-1,1]){
    const phase=side*swing,back=Math.max(0,-side*Math.cos(stride));
    let x=side*4+(phase*11-side*4)*a.run+(side*3-4)*a.lift;
    let y=-2-7*back*back*a.run-(5-side*fall*4)*a.lift;
    if(a.hang>.01||a.pull>.01){
      const kick=Math.sin(t*9+side*1.7);
      x=x*(1-a.hang)+(side*2.4+kick*1.2)*a.hang+(side>0?7:-1)*a.pull;
      y=y*(1-a.hang)+(4+kick*kick)*a.hang-(side>0?12:3)*a.pull;
    }
    line(side*3,-15-bob,3+x*.48+a.lift*3,y-6,x,y,'#211926',4.3);
    g.save();g.translate(x,y);g.rotate(.45*back*a.run+.25*a.lift+.35*a.hang);
    shape(g,'M-2 -5 L2 -5 L2 -2 Q6 -2 5 1 L-2 1Z','#71402c');
    line(-2,-4,0,-4,2,-4,'#e2a359',1);g.restore();
  }
  g.save();g.translate(0,-bob);g.transform(1,0,-lean/32,1,0,0);
  g.save();g.translate(-4,-26);g.rotate(-.18*a.run+.18*fall+.07*Math.sin(t*7));
  shape(g,'M0 0 Q-4 11 -14 13 L-8 14 -12 18 Q-4 15 5 17 L6 2Z','#a85320');g.restore();
  shape(g,'M-6 -29 Q-6 -19 -13 -10 L-6 -12 -8 -8 Q1 -12 12 -9 L6 -28Z',coat,1.45);
  shape(g,'M-5 -24 L-10 -12 L-3 -16 L-5 -11 L4 -13Z','#ad4918',0);
  shape(g,'M-8 -24 Q0 -17 9 -17 L9 -14 Q-1 -15 -9 -21Z','#583129');
  shape(g,'M-12 -26 L-5 -27 -4 -16 -12 -17 -14 -23Z','#75442a');
  line(-12,-23,-9,-24,-6,-24,'#daa461',1.4);
  g.save();g.translate(0,-29);g.rotate(.12*fall+.04*Math.sin(t*3));
  shape(g,'M-9 3 Q-12 -9 -20 -22 Q-10 -20 2 -17 Q14 -14 10 -1 L6 3Z',coat,1.45);
  shape(g,'M-18 -21 Q-9 -15 -7 -4 Q-2 -8 3 -7 Q-6 -4 -6 1 L-10 1Z','#b8551a',0);
  shape(g,'M-15 -20 Q8 -17 9 -10 Q2 -15 -8 -16Z','#fff1aa',0);
  shape(g,'M-10 -3 Q0 0 10 -3 L10 3 Q3 6 -10 3Z','#d51d35');
  line(-7,0,-1,1,7,-1,'#ff704e',1);g.restore();g.restore();
  const freeX=(-6-10*a.run*swing)*(1-a.reach)+16*Math.cos(a.arm)*a.reach;
  const freeY=(-16-bob-(8+fall*6)*a.lift)*(1-a.reach)+(-26+16*Math.sin(a.arm))*a.reach;
  const u=freeX+(gripX-freeX)*planted, v=freeY+(gripY-freeY)*planted;
  const sx=lean*.7,sy=-25-bob,ex=(sx+u)/2-2-7*a.pull,ey=(sy+v)/2+3*a.pull;
  line(sx,sy,ex,ey,u,v,'#201824',5.6);
  line(sx,sy,ex,ey,u,v,'#ab6531',3);
  g.save();g.translate(u,v);shape(g,'M-2 -2H2L3 1 1 3H-2Z','#513129');g.restore();
  g.save();g.translate(-9,-17);g.rotate(.2*Math.sin(t*5)+.32*fall);
  shape(g,'M-2 0H2L3 6H-3Z','#ffda65');g.fillStyle='#fffde0';g.fillRect(-1,1,2,4);g.restore();
  g.restore();
}
