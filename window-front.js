'use strict';
// Detail between the fitted outlets. Time is in 30 Hz ticks, geometry in
// metres. Nothing generated here is an additional spot in the review data.
function windowFront(windows){
 const {plus,diff,unit,cross}=FieldParts;
 const ease=x=>x<=0?0:x>=1?1:x*x*(3.-2.*x);
 const mix=(a,b,u)=>a+(b-a)*u;
 const directions=[[0,1,0],[1,0,0],[0,-1,0],[-1,0,0]];
 const vertical=[0,0,1];
 // Approximate elevations along four strips of each face, sampled left to
 // right looking at that face, from the moving edge of the model. Invert
 // them once at the actual storey levels. Do not sample a camera at runtime.
 const ticks=[89,111,125,137,161,191,209,227,245,263,287,311,330,350,376];
 const fronts=[
  [[344,342,343,344],[330,326,326,331],[320,317,312,318],[313,309,298,309],[293,288,282,294],
   [274,270,263,271],[260,254,250,264],[244,239,237,251],[217,218,222,232],[197,192,205,212],
   [167,164,175,183],[117,132,134,149],[81,97,100,115],[45,43,47,50],[0,0,0,0]],
  [[346,343,342,342],[332,327,325,326],[320,316,315,318],[309,302,306,310],[286,285,287,295],
   [263,261,264,268],[246,247,246,255],[228,229,227,233],[204,203,204,211],[178,176,183,189],
   [147,147,150,160],[110,112,114,128],[79,80,82,91],[40,40,42,44],[0,0,0,0]],
  [[344,341,341,343],[327,324,325,327],[313,310,315,316],[300,298,302,303],[281,280,283,285],
   [263,256,262,262],[249,240,247,246],[232,224,229,223],[208,202,204,202],[186,178,183,180],
   [153,148,152,152],[118,113,116,115],[90,83,83,84],[41,39,40,42],[0,0,0,0]],
  [[342,342,344,345],[327,326,326,329],[316,312,314,317],[304,302,301,307],[286,284,281,284],
   [271,266,262,265],[251,244,246,250],[228,232,233,232],[206,211,211,209],[183,181,185,190],
   [155,146,149,136],[116,104,105,119],[83,72,71,86],[42,42,42,45],[0,0,0,0]]
 ];
 function arrival(face,z,k){
  const u=Math.min(3,Math.max(0,(k-6.75)/14.5)),i=Math.min(2,Math.floor(u));
  const at=row=>mix(row[i],row[i+1],u-i);
  let last=at(fronts[face][0]);
  for(let j=1;j<ticks.length;j++){
   const now=at(fronts[face][j]);
   if(z>=now)return mix(ticks[j-1],ticks[j],(last-z)/(last-now));
   last=now;
  }
  return ticks.at(-1)
 }
 // Ordinary bays use the 12 ft pitch. Service and transfer levels break
 // that rhythm, so use the column schedule there instead of a fixed comb.
 const levels=[0,6.86,13.26,14.86,18.36,21.87,24.59,29.64,32.04];
 for(let i=0;i<=30;i++)levels.push(36.03+i*3.6576);
 levels.push(150.1,154.61,157.96,162.67,166.94);
 for(let i=0;i<=21;i++)levels.push(170.75+i*3.6576);
 for(let i=0;i<=6;i++)levels.push(252.44+i*3.6576);
 levels.push(278.73,283.24,286.59,290.84,294.96);
 for(let i=0;i<=12;i++)levels.push(298.77+i*3.6576);
 const roots=[],loose=[];
 // One impulse at a bay. Use the existing north groups and west sweep
 // directly where present, and only add the intervening edge elsewhere.
 const direct=new Map();
 for(const {t,z,bays} of windows.groups){
  bays.forEach((slot,j)=>{
   const {onset}=northFeed(t,z,slot,j);
   direct.set('0/'+Math.round(z)+'/'+(28-slot),onset)
  })
 }
 for(const [onset,z,count] of windows.wave){
  for(let i=0;i<count;i++){
   const {start}=westFeed(onset,z,i);
   direct.set('3/'+Math.round(z)+'/'+(57-i),start)
  }
 }
 let key=27413;
 const pick=()=>((key=Math.imul(1664525,key)+1013904223|0)>>>0)/4294967296;
 for(let face=0;face<4;face++){
  const normal=directions[face],along=[-normal[1],normal[0],0];
  for(let f=levels.length-1;f>=1;f--){
   const height=levels[f]-levels[f-1],z=levels[f]-.49*height;
   const service=(f>=40&&f<=42)||(f>=74&&f<=76);
   const levelPhase=face*7.32+f*.69,drift=Math.sin(levelPhase)*1.9+2.1*(pick()-.5);
   for(let k=0;k<58;){
    const count=Math.min(58-k,3+Math.floor(8*pick()));
    const a=pick(),weight=.08+1.31*a*a,delay=6.7*pick(),crossing=(pick()-.5)*1.32;
    const from=k;
    for(let j=0;j<count;j++,k++){
     const u=(k-28.5)*1.034;
     const edge=arrival(face,z,k);
     const sector=Math.sin(.257*k+.45*levelPhase)+.64*Math.cos(.54*k-.317*levelPhase);
     const sweep=(1.-ease((edge-215)/113))*.38+.62;
     const lead=(.77*delay+1.76*sector+(j-count*.5)*crossing+2.25*weight-1.35)*sweep;
     const lookup=v=>direct.get(face+'/'+Math.round(v)+'/'+k);
     const known=lookup(z)??lookup(z-1)??lookup(z+1);
     // The primary stream from these openings is already resolved in
     // the local jet volume. Keep only a small, dense collar here.
     const start=known??edge-lead+drift+4.3*(pick()-.5)+5.6*(1.-ease((edge-113)/24));
     const scale=(.15+.86*weight)*(.41+1.04*pick())*(service?.39:1.)*(known==null?ease((edge-99)/27):.41);
     const speed=7.29+7.7*weight+2.38*sector+7.2*pick();
     const pos=plus(plus([0,0,z+1.33*(pick()-.5)],normal,31.59),along,u);
     const seed=pick()*237,side=(pick()-.5)*.64,up=(pick()-.69)*.63;
     const axis=unit(plus(plus(normal,along,side),vertical,up));
     roots.push({start,pos,axis,normal,along,face,seed,scale,speed,duration:.24+.38*Math.min(1.55,scale)})
    }
    // Several adjacent ribs sometimes separate as a coherent piece.
    // These continuations are illustrative and use their own trajectories.
    if(!service&&f>=5&&f<87&&a>.81&&count>=4&&pick()<.054){
     const src=roots[roots.length-count+Math.floor(count/2)];
     const width=2+Math.floor(pick()*Math.min(4,count-2));
     const x=(from+.5*count-29)*1.034;
     const base=plus(plus([0,0,levels[f-1]],normal,31.7),along,x);
     loose.push({...src,start:src.start+1.2,width,base,height:height*(1.1+.81*pick()),
       spin:(pick()-.5)*2.41,twist:(pick()-.5)*2.2})
    }
   }
  }
 }
 function ordered(list){
  list.sort((a,b)=>a.start-b.start);
  return function active(t,span,visit){
   let i=0,j=list.length;
   while(i<j){const m=(i+j)>>>1;if(list[m].start<t-span)i=m+1;else j=m}
   for(;i<list.length&&list[i].start<t;i++)visit(list[i],(t-list[i].start)/30)
  }
 }
 const openings=ordered(roots),sections=ordered(loose);
 // A strip tips about its foot, then the centre continues in free flight.
 // Integrate the outward velocity with drag. Transfer the hinge velocity to
 // the centre at release so a spinning tip doesn't pull the foot backwards.
 function pose(s,t){
  const {normal,along,base,height,spin,twist}=s;
  const release=.22,dt=Math.max(0,t-release),a=Math.min(1,t/release);
  const tip=.64+.17*Math.sin(s.seed),angle=tip*a*a*(2.-a);
  const flip=tip/release,fall=angle+flip*dt/(1.+dt*.39);
  const h=height*.5,x=tip*Math.cos(tip)*h/release;
  const drift=(1.-Math.exp(-dt*.35))/.35;
  const carry=(1.-Math.exp(-dt*1.17))/1.17;
  const out=h*Math.sin(angle)+x*carry+s.speed*.58*(drift-carry);
  const down=h*Math.cos(angle)-flip*h*Math.sin(tip)*carry-4.905*dt*dt;
  const center=plus(plus(plus(base,normal,out),vertical,down),along,spin*drift*2.8);
  const tipAxis=plus(plus([0,0,0],vertical,Math.cos(fall)),normal,Math.sin(fall));
  const tilt=twist*dt/(1.+.22*dt);
  const axis=unit(plus(tipAxis,along,Math.sin(spin*dt)*.43));
  const w=unit(cross(axis,cross(along,axis)));
  const across=plus(plus([0,0,0],w,Math.cos(tilt)),cross(axis,w),Math.sin(tilt));
  return {center,axis,across,outward:cross(across,axis)}
 }
 function steel(t,mesh,draws){
  if(t<=88||t>500)return;
  const first=mesh.length/9;
  const rib=[.4,.43,.448],join=[.31,.32,.33];
  function box(center,x,y,z,a,b,c,col){
   // x cross y = z. Closed rectangular members have straight visible
   // edges and a thin side even when the panel turns away from the lens.
   const v=[];
   for(let i=0;i<8;i++)v.push(plus(plus(plus(center,x,i&1?a:-a),y,i&2?b:-b),z,i&4?c:-c));
   for(const [normal,corner,du,dv] of [[x,1,2,4],[y,2,4,1],[z,4,1,2]]){
    for(let d=0;d<2;d++){
     const k=d?0:corner,n=d?normal.map(u=>-u):normal;
     const i=k+(d?dv:du),j=k+(d?du:dv),m=k+du+dv;
     for(const a of [k,i,m,k,m,j])mesh.push(...v[a],...n,...col)
    }
   }
  }
  sections(t,330,(s,age)=>{
   const {center,axis,across,outward}=pose(s,age),r=.5*s.height;
   if(center[2]+r+s.width<0)return;
   for(let k=0;k<=s.width;k++){
    const u=(k-.5*s.width)*1.034;
    const tip=r*(1.-.13*Math.sin(k*2.4+s.seed));
    box(plus(plus(center,across,u),axis,.5*(tip-r)),across,axis,outward,.152,.5*(r+tip),.168,rib);
   }
   box(plus(plus(center,axis,.67*r),outward,-.04),across,axis,outward,s.width*.517+.08,.302,.156,join)
  });
  if(mesh.length/9>first)draws.push([first,mesh.length/9-first,1,true])
 }
 // The fast tip clears the first bays before the lower curtain arrives.
 // A slower part of the same pulse turns over close to the wall. Follow
 // the measured sweep along the row and preserve gaps between its tips.
 function returnFlow(t,deposit){
  if(t<136||t>330)return;
  // The three denser streams at the far corner reach ahead of the
  // sweeping row. Grow a leading roll at each existing tip, then let
  // the neck thin from the window outwards as the row closes.
  cornerProfiles(t,windows.wave,(i,x,y,z,r,power,u,h,above,phase)=>{
   const d=-31.75-x;
   if(d<.24||r<.075)return;
   const org=[-31.75,u,h],end=[x,y,z];
   const axis=unit(diff(end,org)),reach=Math.hypot(...diff(end,org));
   const amount=ease(r/1.24)*(.27+.17*power);
   const drop=ease((above-11.)/12.);
   const k=.47-.25*drop;
   const width=.20+.46*r;
   deposit(plus(end,axis,-reach*k),axis,width,reach*(k+.09),
     1.54*amount*(1.-drop),.14,phase,.516);
   const theta=phase+.18*above;
   const roll=plus(end,axis,-r*.38);
   roll[2]+=.38*r*Math.sin(theta);
   deposit(roll,axis,.92*r,1.44*r,amount*1.35,.37+.013*above,phase+2.,.597,true);
   const side=plus(roll,vertical,-r*Math.cos(theta)*.71);
   side[1]+=.57*r*Math.sin(theta);
   deposit(side,axis,r*.71,r*.89,amount,.41+.011*above,phase+.79,.541)
  });
  for(const [onset,z,count,strength,speed] of windows.wave){
   if(t<onset-16||t>onset+49)continue;
   for(let j=0;j<count;j+=2){
    const {root,phase,start,fan}=westFeed(onset,z,j);
    const age=t-start;
    if(age<=0||age>=47)continue;
    const pulse=12.4+1.52*Math.cos(phase*.83)-.98*j/count+1.6*fan;
    const dose=strength*(.85+.21*fan)*ease(age/3.2)*(1.-ease((age-pulse-6.)/26.));
    if(dose<.018)continue;
    const slip=a=>a*speed*.65/(1.+.115*a);
    const stop=Math.max(0,age-pulse);
    const lead=slip(age),tail=slip(stop)*(.19+.52*ease(stop/29));
    const phi=phase+.146*age,spread=ease(age/19.);
    const nz=Math.sin(phase)*.079-.0074*age;
    const axis=unit([-1,.068*Math.cos(phase),nz]);
    const p=[-31.81,root+.41,z+.19*Math.cos(phase)];
    const point=s=>plus(p,axis,tail+s*(lead-tail));
    const r=.25+.431*strength+.295*spread;
    const light=.537+.046*Math.cos(phase)+.052*fan;
    deposit(point(.26),axis,r*.76,.33*(lead-tail),.77*dose,age/113,phase*3.31,light);
    const stem=point(.69);
    stem[2]+=.47*Math.sin(phi)*spread;
    deposit(stem,axis,r*1.1,.42*(lead-tail),.79*dose,age/53.,phase*3.31+1.,light*1.09);
    const roll=point(.97);
    roll[1]+=1.23*Math.cos(phi)*spread;
    roll[2]+=.93*Math.sin(phi)*spread;
    deposit(roll,axis,r*(1.08+.36*spread),r*(2.21+.68*spread),.64*dose,age/30,phase+3.,light*1.16,true);
    // Shed a broad, low-speed eddy into the gap behind the rolling head.
    const shoulder=plus(p,axis,Math.min(.48*lead,1.+.14*age));
    shoulder[2]-=.049*age;
    const f=ease((age-4)/15),width=.78+1.1*f+.24*Math.cos(phi);
    deposit(shoulder,axis,width,width*1.67,.26*dose*f,age/37,phase+9.,light*.94)
   }
  }
 }
 // Each bay opens once. The short, fast stream stops feeding while
 // its slower eddies keep moving just outside the wall. Use the same
 // onset, direction and speed on either side of that transition.
 function breathe(t,deposit){
  if(t<=78||t>427)return;
  returnFlow(t,deposit);
  openings(t,56,(s,age)=>{
   const {along,axis,pos,seed,scale,speed,face}=s;
   const west=face===3,north=face===0;
   const flank=west||north;
   const end=s.duration+(flank?.156:.083);
   const after=Math.max(0,age-end);
   const life=flank?.82:.54;
   if(after>=life)return;
   const run=ease(age/.102);
   const power=scale*run*(1.-ease(after/life));
   if(power<.025)return;
   // The front moves fastest at the opening. Its momentum decays as
   // the neck lengthens. Keep it narrow for the first few metres.
   const d=age*speed/(1.+1.09*age);
   const r=.123+(.41+.143*d+.48*ease(age/.21))*(.46+.66*scale)*run;
   const light=[.455,.622,.471,.558][face]*(.96+.119*Math.sin(seed));
   const head=plus(plus(pos,axis,d),vertical,-2.68*age*age);
   const flow=unit(plus(axis,vertical,-.44*age));
   const amount=power*1.68/(1.+3.15*age*age);
   // The illuminated shoulder trails the head along its own axis.
   // Keep its forward limit as the leading edge stretches.
   const elongation=Math.min(.74*r,.23*d);
   deposit(plus(head,flow,-elongation),flow,.86*r,r*1.19+elongation,.62*amount,age,seed,light,true);
   if(power>.38){
    const phase=seed+age*4.;
    const side=plus(plus(head,along,.69*r*Math.sin(phase)),vertical,r*(.78*Math.cos(phase)+.36));
    deposit(side,flow,r*.51,r*.88,amount*.44*ease((power-.38)/.32),age,seed+.76,light*1.17,true)
   }
   // A tapered, nearly axial feed. The trailing end clears the window
   // after the pulse and catches the slowing head without retracting.
   const tail=after*speed/(1.+1.09*after);
   const span=d-tail;
   if(power>.085&&span>.08){
    const strength=power*ease((power-.085)/.23)/(1.+4.3*after);
    const root=plus(plus(pos,axis,tail),vertical,-2.68*after*after);
    const neck=plus(root,axis,.36*span);
    const width=.18+.26*scale+.058*span+.38*after;
    deposit(neck,axis,width,.45*span,1.27*strength,after+.13*age,seed+4.8,.93*light);
    const flare=plus(plus(pos,axis,tail+.72*span),vertical,-1.36*age*age-1.32*after*after);
    deposit(flare,flow,width*1.49,.38*span,.98*strength,.53*age,seed+2.26,light);
   }
   // A slower pocket of suspended dust near the sill. Adjacent pockets
   // overlap across the ribs as the streams above and below turn over.
   const linger=ease((age-.106)/.24)*power;
   if(linger>.055){
    const time=Math.min(age,end);
    const drift=.48*speed*time/(1.+3.26*time)+after*1.72;
    const swirl=seed+age*2.7;
    const pocket=plus(plus(plus(pos,axis,drift),along,.64*age*Math.sin(swirl)),vertical,
      age*(.46*Math.cos(swirl)-1.19*age));
    const blur=.36+(.72+.42*scale)*ease(age/.39)+.74*age;
    deposit(pocket,axis,blur,blur*1.31,.324*linger/(1.+.89*age*age),age,seed+.58,.87*light);
    if((north&&pos[0]<-26)||(west&&pos[1]>26)){
     const spill=plus(pocket,along,(north?1.:-1.)*Math.min(5.,age*5.4));
     spill[2]+=.38*blur*Math.cos(swirl);
     deposit(spill,along,1.06*blur,1.46*blur,.28*linger,age,seed+.19,.91*light)
    }
   }
  })
 }
 function trail(t,deposit){
  if(t<=88||t>=510)return;
  sections(t,330,(s,age)=>{
   const now=pose(s,age);
   if(now.center[2]< -70)return;
   const light=[.343,.72,.436,.314][s.face],width=s.width*.517;
   const gap=.102,until=Math.floor(age/gap),first=Math.max(1,until-13);
   const poses=[];
   for(let k=first;k<=until;k++)poses.push(pose(s,k*gap));
   // Fixed release times keep old eddies in place if the viewer scrubs.
   for(let j=0;j<=s.width;j++){
    const u=j*1.034-width;
    const seed=.49*j+s.seed;
    const a=s.height*(.31+.07*Math.sin(seed*3.1));
    const speed=s.speed*(.45+.26*Math.sin(1.61*seed));
    const lane=pose=>plus(plus(pose.center,pose.across,u),pose.axis,a);
    const tip=lane(now);
    let last=tip;
    for(let k=until;k>=first;k--){
     const ts=k*gap,dt=age-ts,prev=poses[k-first];
     const p=lane(prev);
     if(p[2]<0){last=p;continue}
     const drag=dt/(1.+dt*5.1);
     const off=plus(plus(p,s.normal,speed*drag),vertical,-Math.max(0,ts-.3)*5.7*drag-1.39*dt*dt);
     const v=diff(off,last),len=Math.hypot(...v);
     const mass=3.31*s.scale*ease(ts/.16)/(1.+dt*4.4+.37*ts*ts);
     const r=.48+1.99*dt+.163*Math.sin(k+seed);
     if(len>.002)deposit(plus(last,v,.5),unit(v),r,r*.76+len*.62,mass,dt,seed+k*.41,light);
     last=off;
    }
   }
  })
 }
 // Early north pair, two west streams and the two pale eastern
 // estimates. Draw the slow, expanding fringe around each tracked
 // path, tapering the stream as the last material exits the opening.
 function early(t,deposit,tracks,estimates){
  if(t<=55||t>=171)return;
  const stream=(base,tip,r,start,tail,seed,light,strength)=>{
   const v=diff(tip,base),length=Math.hypot(...v);
   if(length<.3||r<.08||strength<.01)return;
   const axis=unit(v),side=unit(cross(axis,vertical));
   const dt=t-start,wave=seed+.112*dt;
   const reach=length*(1.-tail);
   const mass=strength*ease(length/3.5)*ease(r/1.21);
   const place=u=>plus(tip,axis,-reach*(1-u));
   // Narrow opening flaring into an uneven pair of rolling shoulders.
   const middle=place(.37);
   middle[2]+=.11*r*Math.cos(wave);
   deposit(middle,axis,.17+.44*r,.46*reach,1.01*mass,.16,seed,.96*light);
   const feeder=plus(place(.45),vertical,-.33*r);
   deposit(feeder,axis,.38*r,.49*reach,.39*mass,.18,seed+.57,.88*light);
   const neck=plus(place(.72),side,.21*r*Math.cos(wave*.81));
   neck[2]+=.24*r*Math.sin(wave-1.);
   deposit(neck,axis,.63*r,.34*reach+.2*r,.81*mass,.29,seed+1.6,.96*light);
   deposit(tip,axis,1.04*r,r*1.38,.79*mass,.37,seed+2.,light,true);
   for(let i=0;i<5;i++){
    const phi=2.4*i+seed+.058*dt;
    const u=Math.sin(phi*.74+wave);
    const roll=plus(plus(tip,axis,r*(.58*u-.32)),side,1.03*r*Math.cos(phi));
    roll[2]+=r*(.78*Math.sin(phi)+.18*Math.sin(2.17*phi));
    const w=r*(.67+.17*Math.sin(phi*1.7+.28*wave));
    deposit(roll,axis,w,1.42*w,.41*mass,.21+i*.09,seed+i*.71,light*(.98+.17*u),true)
   }
  };
  for(const [key,seed,light,width] of [['high',1.17,.54,1.05],['short',3.4,.65,1.24],
    ['eastLobe',1.73,.63,1.38],['westLobe',4.51,.61,1.41]]){
   const {points,first,last}=tracks[key];
   if(t<first-5||t>=last+6)continue;
   const at=Math.max(0,Math.min(t,last)-first),i=Math.floor(at),u=at-i;
   const a=points[i],b=points[Math.min(points.length-1,i+1)];
   const grow=ease((t-first+5)/5),fade=1.-ease((t-132)/23);
   const base=jetOrigins[key];
   const tip=base.map((v,j)=>mix(v,mix(a[j],b[j],u),grow));
   const r=mix(a[3],b[3],u);
   if(key==='high')tip[0]+=.78*r*grow;
   stream(base,tip,r*width,first,0,seed,light,1.15*grow*fade*(1.-ease((t-last)/6)))
  }
  if(estimates)for(const {id,face,path} of estimates){
   if(id!=='eastOuter'&&id!=='eastUpper')continue;
   const state=extraJetAt(t,face,path);
   if(!state)continue;
   const outer=id==='eastOuter';
   stream(path[0].slice(1,4),state.end,state.radius*(outer?1.32:1.12),path[0][0],state.loose,
     outer?6.94:4.65,outer?.769:.69,outer?1.06:.89)
  }
 }
 return {breathe,trail,steel,early}
}
