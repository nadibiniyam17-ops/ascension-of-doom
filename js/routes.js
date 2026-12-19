import {spreadRings,ringClearance} from './level.js';
// Each digit marks a landing on one of nine lanes, starting in lane 4.
// Two-lane gaps require one grapple, three-lane gaps require a transfer.
export const routes=[
 ['Copper Atlas','56764321235 6765421234564 567542123564','c48143','ffe6af'],
 ['Briarhart','321235675343 212346765432 345642123564','16836c','cbf39b'],
 ['Windlance','642135753124 675312457642 135754213574','2852b1','ceeaff'],
 ['Glassfire','24686420352 46864202464 753124686424','c14e38','ffbf73'],
 ['Silkthorn','531243568642 135654213465 3213576421354','652988','ffc1d1'],
 ['Maelstrom','246753124675 312468642135 764213575314','155168','6bf2ed'],
 ['Solenne','753124675324 6753146753124 753146753124','b57c30','fff2c4'],
 ['Ash Regent','1357642035753 1468642135742 03576421357534','522044','ff9668']
];
export function circuitLevel(seed){
  const [name,path]=routes[seed-1];
  const platforms=[{x:540,y:0,w:520,h:16,camp:0,kind:'camp',zone:0}];
  const anchors=[],route=[],winds=[],droppers=[],hazards=[],signs=[];
  let lane=4,y=0;
  for(const [zone,section] of path.split(' ').entries()){
    for(let j=0;j<section.length;j++){
      const dest=Number(section[j]),gap=Math.abs(dest-lane),to=platforms.length;
      const x=800+(dest-4)*162,dir=Math.sign(dest-lane),rings=[];
      const camp=j===section.length-1;
      for(let k=1;k<gap;k++){
        const a={x:800+(lane-4+dir*k)*162,y:y-(gap===3?225+100*(k-1):243),kind:'ring'};
        if(seed===3&&to%3===0)a.move={ax:24,ay:0,period:4,phase:.2};
        if(seed===8&&k===2)a.kind='break';
        rings.push(anchors.push(a)-1);
      }
      y-=gap===1?79+to%3*5:gap===2?215:305;
      const w=camp?346:gap===1?152:184;
      const p={x:x-w/2,y,w,h:16,zone,kind:'isle'};
      if(camp){
        if(zone===2){p.summit=true;signs.push({x,y:y-126,text:name})}
      }else{
        if((seed===1&&to%4===0)||(seed===4&&to%2===0)||(seed===8&&to%5===0))p.kind='crumble';
        if(seed===2&&to%3!==0)p.kind='moss';
        if(seed===2&&to%3===0)p.move={ax:22,ay:0,period:4,phase:0};
        if(seed===7&&to%2===0)p.move={ax:0,ay:22,period:3.7,phase:.25};
        if(seed===5&&to%3===1)hazards.push({x:x+dir*49-14,y:y-14,w:28,h:14});
        if((seed===4||seed===8)&&to%7===4)droppers.push({x:x+45,y:y-510,period:3.3,phase:.3});
        if(seed===6&&j%4===2)winds.push({x:60,y:y-290,w:1480,h:320,force:dir*380,period:4.5,phase:.1});
      }
      platforms.push(p);route.push({from:to-1,to,rings});lane=dest;
    }
  }
  spreadRings(platforms,anchors,route);
  // Leave room under a switchback when the next landing overhangs this grapple.
  for(const r of route){
    const a=anchors[r.rings[0]],p=platforms[r.from];
    if(!a||ringClearance(a,platforms)>=80)continue;
    const cx=p.x+p.w/2;
    a.x=cx+Math.sign(a.x-cx)*43;a.y=p.y-187;
  }
  return {platforms,anchors,route,winds,hazards,droppers,signs,top:y,seed};
}
export function skyLight(g,w,h,seed){
  if(!seed)return;
  const [,,top,base]=routes[seed-1],light=g.createLinearGradient(0,0,0,h);
  light.addColorStop(0,'#'+top+'c0');light.addColorStop(.74,'#'+base+'72');
  light.addColorStop(1,'#'+base+'a0');
  g.fillStyle=light;g.fillRect(0,0,w,h);
}