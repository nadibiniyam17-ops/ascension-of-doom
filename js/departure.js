import {valley,island,pilgrim,paper} from './ink.js';
import {glow} from './tempest.js';
const smooth=x=>{x=Math.max(0,Math.min(1,x));return x*x*(3-2*x)};
const ink='#16293a',gold='#ffba45',red='#db502a';
function helicopter(g,t,passenger){
  const rpm=Math.min(1,t/2.45),spin=t<2.45?6*t*t:18*t-8.1;
  g.save();
  g.lineWidth=3;g.strokeStyle=ink;g.lineCap='round';g.lineJoin='round';
  function shell(d,color){
    const p=new Path2D(d);g.fillStyle=color;g.fill(p);g.stroke(p);
  }
  function line(d,color=ink,width=3){
    g.save();g.strokeStyle=color;g.lineWidth=width;g.stroke(new Path2D(d));g.restore();
  }
  // Tail boom, stabilizer and anti-torque rotor.
  shell('M-65 -25 L-245 -52 L-269 -95 L-283 -93 L-269 -28 L-262 -7 L-249 -8 L-246 -34 L-68 12Z',gold);
  shell('M-176 -42 L-205 -46 L-209 -25 L-180 -18Z',red);
  line('M-246 -36 L-88 -3','#ab472c',5);
  g.save();g.translate(-264,-53);g.rotate(-spin*2.3);
  for(let i=0;i<4;i++){
    g.rotate(Math.PI/2);shell('M-3 1 L-5 -38 L4 -41 L3 0Z','#324757');
    g.fillStyle='#fff3c9';g.fillRect(-4,-37,7,6);
  }
  g.restore();
  // Skids and suspension.
  line('M-54 31 L-78 72 M59 35 L76 72 M-114 72 L100 72 Q119 72 126 59',ink,8);
  line('M-110 70 L100 70 Q116 70 122 60','#b7d2c8',2);
  shell('M-80 -32 Q-77 -80 -29 -80 L35 -73 L65 -37Z','#546675');
  for(let i=0;i<6;i++)line('M'+(-61+i*9)+' -56 l5 -14',ink,4);
  shell('M-98 -18 Q-88 -53 -45 -55 L45 -54 Q106 -54 141 9 Q157 44 98 49 L-21 49 Q-111 44 -98 -18Z',gold);
  shell('M-98 -5 Q-40 24 140 19 Q144 42 97 48 L-28 48 Q-90 42 -98 -5Z',red);
  line('M-83 10 Q-1 39 134 28','#ffeaa2',4);
  shell('M47 -46 Q98 -46 132 8 L55 8Z','#20475a');
  shell('M-38 -42 L28 -42 L34 13 L-37 13Z','#294454');
  shell('M-79 -25 Q-74 -42 -50 -42 L-50 0 L-82 -7Z','#214054');
  line('M62 -37 Q90 -32 108 -8 M-72 -24 L-65 -30','#84d7da',5);
  line('M-40 14 L-39 39 L38 39 L34 14 M-28 21 h14',ink,2);
  if(passenger){
    g.save();g.translate(-3,11);g.scale(1.04,1.04);
    pilgrim(g,1,passenger,t,0,false,false,null,0,0,undefined,true);g.restore();
  }
  line('M-31 -32 L-16 -36 M6 -31 L19 -34','#ace3e5',3);
  for(let i=0;i<8;i++){g.fillStyle=ink;g.fillRect(-66+i*23,40,2.4,2.4)}
  glow(g,137,21,23,'#fff39c');glow(g,-272,-92,11,'#ff532e');
  line('M-8 -80 V-102 M-24 -91 L9 -91',ink,8);
  g.translate(-8,-104);
  g.fillStyle='rgba(232,251,255,'+rpm*.26+')';g.beginPath();g.ellipse(0,0,242,19,0,0,Math.PI*2);g.fill();
  for(let j=0;j<3;j++){
    const a=spin+j*2*Math.PI/3;
    line('M0 0 L'+240*Math.cos(a)+' '+18*Math.sin(a),ink,6);
    line('M'+215*Math.cos(a)+' '+16*Math.sin(a)+' L'+240*Math.cos(a)+' '+18*Math.sin(a),gold,4);
  }
  g.restore();
}
export function departure(g,w,h,b){
  const t=b.leave,lift=smooth((t-2)/2.7),travel=smooth((t-4)/4);
  valley(g,w,h,t,travel*2800,-2000*lift,1-lift);
  const cx=w/2,base=h*.76;
  g.save();g.translate(cx,base+travel*h*.53);
  g.save();g.translate(-457,0);island(g,914,2);g.restore();
  if(t<1.55){
    g.save();g.translate(-328+330*smooth(t/1.65),-43*smooth((t-1)/.6));g.scale(1.35,1.35);
    pilgrim(g,1,b,t,t*15,t>1,true,null,0,0,undefined,true);g.restore();
  }
  g.restore();
  g.save();g.translate(cx+travel*w*.87,base-89-lift*h*.34-travel*125+lift*Math.sin(t*5)*4);
  g.rotate(travel*.13);g.scale(1.18-.7*travel,1.18-.7*travel);
  helicopter(g,t,t>=1.55?b:null);g.restore();
  if(t>5.7){
    g.save();g.globalAlpha=smooth((t-5.7)/1.6);
    paper(g,cx-304,h*.42-64,608,144,16,'#132d43ed');
    g.textAlign='center';g.fillStyle='#ffda86';g.font='bold 32px Georgia';g.fillText('Beyond the isles',cx,h*.42-12);
    g.fillStyle='#fff8df';g.font='bold 17px Georgia';g.fillText('The mainland beacon answers. You made it out.',cx,h*.42+22);
    if(t>=7.5)g.fillText(b.practice?'Enter to return to title':'Enter to see race results',cx,h*.42+54);
    g.restore();
  }
}
