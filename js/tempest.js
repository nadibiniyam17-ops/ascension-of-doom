const bank=new Image();
bank.src='assets/billow.png';
export const knight=new Image();
knight.src='assets/tempest-keeper.webp';
const wardens=new Image();
wardens.src='assets/wardens.webp';
export const net=new Image();
net.src='assets/cargo-net.webp';
const medals=[[235,208],[232,187],[225,187],[240,165],[224,156],[231,139],[224,144],[225,135]];
export const stormReady=Promise.allSettled([bank.decode(),net.decode(),wardens.decode(),knight.decode()]);
const tau=Math.PI*2;
export function glow(g,x,y,r,c){
  const grad=g.createRadialGradient(x,y,0,x,y,r);
  grad.addColorStop(0,c);grad.addColorStop(1,'transparent');
  g.fillStyle=grad;g.fillRect(x-r,y-r,2*r,2*r);
}
// Forks remain fixed for the duration of a strike.
export function bolt(g,x,y,length,seed,alpha=1){
  g.save();g.translate(x,y);g.globalAlpha*=alpha;
  g.lineJoin='round';g.beginPath();g.moveTo(0,0);
  const steps=Math.max(14,Math.ceil(length/16));
  for(let j=1;j<=steps;j++){
    const dx=j===steps?0:Math.sin(j*29+seed)*14+Math.sin(seed+j*2)*7;
    const dy=length*j/steps;g.lineTo(dx,dy);
    if(j%9===2){
      const way=j%2?1:-1;
      g.lineTo(dx+way*25,dy+9);g.lineTo(dx+way*19,dy+17);
      g.lineTo(dx+way*47,dy+39);g.moveTo(dx,dy);
    }
  }
  for(const [width,color] of [[11,'#246fb848'],[4,'#58f3ed9c'],[1.6,'#edfffa']]){
    g.strokeStyle=color;g.lineWidth=width;g.stroke();
  }
  g.restore();
}
export function stormFront(g,x,y,w,bottom,t,near,arena=false){
  g.save();g.translate(x,y);
  const depth=Math.max(1,bottom-y);
  const shade=g.createLinearGradient(0,-210,0,130);
  shade.addColorStop(0,'#132e5c00');shade.addColorStop(.55,'#15335b55');shade.addColorStop(1,'#071530');
  g.fillStyle=shade;g.fillRect(-5,-210,w+10,depth+220);
  function clouds(speed,off,opacity,flip){
    if(!bank.naturalWidth)return;
    g.save();g.globalAlpha=opacity;
    if(flip){g.translate(w,0);g.scale(-1,1)}
    const span=w*1.27,height=span*bank.naturalHeight/bank.naturalWidth;
    g.drawImage(bank,-w*(.135+.114*Math.sin(t*speed)),off-height*.409,span,height);
    g.restore();
  }
  clouds(.10,-15+Math.sin(t*1.36)*5,.46,true);
  clouds(.17,6+Math.sin(t*1.75)*6,1,false);
  const phase=t%3.6;
  if(phase<.52){
    const seed=Math.floor(t/3.6),cx=(.17+.66*((seed*.618)%1))*w;
    const a=Math.sin(Math.PI*phase/.52);
    glow(g,cx,42,163,'rgba(97,193,255,'+a*.64+')');
    bolt(g,cx,24,130,seed,a*.9);
  }
  clouds(.26,92+Math.sin(t*2)*7,.91,true);
  if(!arena){
    g.strokeStyle='rgba(231,251,255,'+near*.44+')';g.lineWidth=1;
    g.beginPath();
    for(let j=0;j<66;j++){
      const px=(j*283+t*314)%w,py=-((j*83+t*712)%190);
      g.moveTo(px,py);g.lineTo(px+6,py-14);
    }
    g.stroke();
  }
  g.restore();
}

export function guardian(g,b,x,y){
  g.save();g.translate(x,y);
  const pulse=Math.sin(b.t*3);
  g.save();g.translate(0,-37);
  g.rotate(b.t*.17);
  g.strokeStyle=b.exposed?'#a9ffff':'#ffeec3a8';g.lineWidth=1.4;
  for(let i=0;i<3;i++){
    g.beginPath();g.arc(0,0,123+i*7,0,tau);g.stroke();
  }
  for(let i=0;i<48;i++){
    g.rotate(tau/48);g.fillStyle='#ffe8a8';g.fillRect(-1,129,2,i%4?6:17);
  }
  g.restore();
  // Gilded vanes open as the next volley charges.
  g.save();g.translate(0,-39);
  for(let i=0;i<12;i++){
    g.rotate(tau/12);
    g.save();g.translate(0,118+19*b.cycle**4);
    const vane=new Path2D('M-11 2 Q-8 24 0 39 Q8 24 11 2 L0 11 Z');
    g.fillStyle='#ae7138';g.strokeStyle='#483344';g.lineWidth=2;g.fill(vane);g.stroke(vane);
    g.fillStyle='#ffe49e';g.fill(new Path2D('M0 11 L10 3 0 37Z'));
    g.fillStyle=b.cycle>.68?'#ff512c':'#2b667b';
    g.rotate(Math.PI/4);g.fillRect(-4,-4,8,8);g.restore();
  }
  g.restore();
  if(b.seed&&wardens.naturalWidth){
    const i=b.seed-1,[mx,my]=medals[i];
    const sw=wardens.naturalWidth/4,sh=wardens.naturalHeight/2;
    g.save();g.translate(0,-58);g.rotate(b.bank+.035*Math.sin(b.t*2.2)+b.recoil*.24);
    const k=.713;
    // Independent shoulder pivots. The torso overlaps each joint.
    g.scale(k,k);g.translate(-mx,-my);
    const joint=[104,108,76,100,88,91,102,85][i],py=[169,213,170,205,209,166,225,176][i];
    const swing=b.beat*[.43,.47,1.08,.53,.69,.65,.39,.82][i];
    function piece(l,r,top=3,bottom=sh-4){
      g.drawImage(wardens,sw*(i%4)+l,sh*Math.floor(i/4)+top,r-l,bottom-top,l,top,r-l,bottom-top);
    }
    const left=mx-joint,right=mx+joint;
    const top=[150,180,3,3,165,3,3,3][i];
    for(const side of [-1,1]){
      const pivot=mx+side*joint;
      g.save();g.translate(pivot,py);g.rotate(side*swing);g.translate(-pivot,-py);
      piece(side<0?3:right-13,side<0?left+13:sw-3,top);g.restore();
    }
    if(top>3)piece(3,sw-3,3,top+4);
    piece(left-6,right+6,top);
    g.restore();
  }else if(knight.naturalWidth){
    g.save();g.translate(0,-58);
    g.rotate(.025*Math.sin(b.t*2.2)+b.recoil*.25);
    g.drawImage(knight,-228,-94,456,304);g.restore();
  }
  // The chest medallion is the damage target.
  g.translate(0,-58);
  const c=b.exposed?'#86ffff':b.cycle>.68?'#ff7f47':'#ffca57';
  glow(g,0,0,24+8*pulse+b.recoil*110,c);
  g.fillStyle='#142436';g.strokeStyle=c;g.lineWidth=2.4;
  g.beginPath();g.arc(0,0,13,0,tau);g.fill();g.stroke();
  g.fillStyle=c;g.rotate(Math.PI/4);g.fillRect(-5,-5,10,10);
  if(b.exposed){
    g.rotate(b.t*2);g.lineWidth=3;
    for(let j=0;j<3;j++){
      g.beginPath();g.arc(0,0,26,j*tau/3,j*tau/3+1.48);g.stroke();
    }
  }
  if(b.recoil>0){
    for(let i=0;i<15;i++){
      g.rotate(tau/15);g.fillStyle=i%2?'#fff8bc':'#79ffff';
      g.fillRect(18+(1-b.recoil/.24)*(52+i%4*17),0,10*b.recoil/.24,2);
    }
  }
  g.restore();
}
