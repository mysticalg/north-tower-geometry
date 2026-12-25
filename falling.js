// Two long, independently moving edges and the two earlier compact marks.
// Only the position and (for the long sections) projected heading are fitted.
// The hidden length, transverse shapes and rotation about each axis are estimates.
const FallingSections=(()=>{
 const {plus,diff,unit,cross,dot,scale,blend}=FieldParts;
 const names={
  arm:['Outward arm','#d7baff',[.77,.64,.94]],
  upper:['Upper section','#ffc184',[1,.69,.39]],
  lower:['Lower section','#79ddfd',[.41,.82,.98]],
  bright:['Bright piece','#f6ecba',[1,.95,.75]],
  dark:['Dark piece','#c7b2fa',[.75,.66,.93]]
 };
 const ease=v=>{const x=Math.min(1,Math.max(0,v));return x*x*(3-2*x)};
 // A moving edge in remnants.json is clipped by the dust. The first
 // point is the traced end. Use all visible chord lengths to estimate its
 // heading, without treating a change in visibility as a change in length.
 function armTrack(frames){
  const ns=Object.keys(frames).map(Number),first=Math.min(...ns),last=Math.max(...ns);
  const rows=ns.map(n=>{
   const q=frames[n][0],p=q.slice(0,3),d=diff(q.slice(-3),p);
   return {n,p,d}
  });
  const poses=[];
  for(let n=first;n<=last;n++){
   const j=rows.findIndex(a=>a.n>=n),a=rows[j],b=rows[Math.max(0,j-1)];
   const p=a.n===n?a.p:blend(b.p,a.p,(n-b.n)/(a.n-b.n));
   let sum=[0,0,0];
   for(const q of rows)if(Math.abs(n-q.n)<10){
    const w=Math.exp(-.5*((q.n-n)/3.5)**2);
    sum=plus(sum,q.d,w);
   }
   poses.push([...p,...unit(sum),0]);
  }
  return {id:'arm',first,poses}
 }
 // Each record supplies an assumed span, a coarse area on the plan
 // and a timing prior. No member was identified by its column number.
 const stock=[
  ['arm',34.8234,502,75,334],
  ['upper',43.6,608,77,496],
  ['lower',35.9,807,76,480],
  ['bright',3.71,1008,76,488],
  ['dark',3.62,508,65,332]
 ];
 const median=v=>[...v].sort((a,b)=>a-b)[Math.floor(v.length*.5)];
 const starts=new WeakMap();
 // Use several overlapping windows. For long pieces the tracked end
 // sweeps a substantial arc. Solve at the OTHER end of the member so
 // the rotation is not counted again as translation. Free-flight reversal
 // to the vertical apex gives a height and a time, not a unique socket.
 function reverse(tr,length,prior,level,onset,taken){
  const long=length>10,arm=tr.id==='arm',light=tr.id==='dark';
  const heel=q=>plus(q.slice(0,3),q.slice(3,6),long?length:0);
  const rows=[],pitch=q=>Math.acos(Math.max(-1,Math.min(1,-q[5])));
  for(let i=0;i<=24;i+=6){
   const m=tr.poses[i],b=tr.poses[i+6];
   const p=heel(m),v=scale(diff(heel(b),p),5),t=tr.first+i;
   const dt=Math.max(0,-v[2]/9.81),rise=.5*9.81*dt*dt;
   // Extend the fitted heading to the near side of the core. On the
   // compact marks roll is unknown, so use lateral drift instead.
   const y=arm?p[1]:long?p[1]+(20-p[0])*m[4]/m[3]:
    Math.abs(v[0])>.3?p[1]+(20-p[0])*v[1]/v[0]:p[1];
   const rate=5*(pitch(b)-pitch(m));
   const turn=rate>.06?t-42*pitch(m)/rate:onset;
   rows.push({x:arm?p[0]:20,y,z:p[2]+rise+(long?length:length*.5),free:t-30*dt,turn})
  }
  const mid=key=>median(rows.map(r=>r[key]));
  const spread=Math.max(...rows.map(r=>r.free))-Math.min(...rows.map(r=>r.free));
  // A drifting mark may have no consistent ballistic origin. Keep a
  // clearly identified prior in that case, rather than projecting it to
  // a bay far outside the frame.
  const constrained=arm||!light&&spread<12;
  const ref=CoreLayout.at(prior);
  const x=constrained?mid('x'):ref[1],y=constrained?mid('y'):ref[2];
  const floor=constrained?OriginFit.floor(mid('z')):level;
  const hi=CoreLayout.z[floor],lo=hi-length;
  let best=Infinity,column;
  for(const [id,e,n] of CoreLayout.plan){
   if(taken.has(id)||(Spire.tops[id]||0)>lo)continue;
   const err=(x-e)**2+(y-n)**2+.09*((e-ref[1])**2+(n-ref[2])**2);
   if(err<best){best=err;column=id}
  }
  if(!column)throw Error('No open core interval');
  taken.add(column);
  const start=Math.round(long?.7*mid('turn')+.3*onset:constrained?mid('free'):onset);
  let free=long?Math.round(mid('free')):start;
  if(arm){
   // The exposed arm stays near one elevation after its first exposure.
   // Use the first sustained downward movement of the estimated heel.
   const i=tr.poses.findIndex((v,i,a)=>i>13&&i+12<a.length&&
    heel(a[i+6])[2]<heel(v)[2]-.50&&heel(a[i+12])[2]<heel(a[i+6])[2]-.50);
   free=tr.first+Math.max(0,i)
  }
  return {column,floor,hi,lo,start,free,constrained,windows:rows}
 }
 function hermite(a,b,u,v,T,s){
  const w=s*s*(3-2*s),k=T*s*(1-s);
  return plus(plus(blend(a,b,w),u,k*(1-s)),v,-k*s)
 }
 // During the supported swing, keep the heel on a tilting column. Solve
 // its horizontal departure by reversing the fitted exit tangent with
 // mild drag. After separation preserve both the position and velocity at
 // the splice and at the first frame, including the vertical component.
 function guided(a,b,next,start,free,join){
  const T=(join-free)/30,U=(free-start)/30;
  const v=scale(diff(next,b),30),drag=.095;
  const turn=plus(b,v,-Math.expm1(drag*T)/drag);
  const dx=turn[0]-a[0],dy=turn[1]-a[1];
  turn[2]=Math.sqrt(Math.max(0,a[2]**2-dx*dx-dy*dy));
  const release=scale(v,Math.exp(drag*T));
  release[2]=-(release[0]*dx+release[1]*dy)/turn[2];
  return t=>{
   if(t>=free)return hermite(turn,b,release,v,T,(t-free)/(30*T));
   const p=hermite(a,turn,[0,0,0],release,U,(t-start)/(30*U));
   p[2]=Math.sqrt(Math.max(0,a[2]**2-(p[0]-a[0])**2-(p[1]-a[1])**2));
   return p
  }
 }
 // Divide a fitted column at its changes of section. These dimensions
 // follow the piece through every pose. Only secondary attachments and
 // cut ends change shape during separation.
 const sockets=new Map();
 function socket(fit,columns){
  const {hi,lo,column}=fit,levels=CoreLayout.z;
  const intervals=[],ties=[];
  let a=hi;
  for(let f=fit.floor-1;a>lo+.0001;f--){
   const [,w,d]=columns[column].findLast(q=>q[0]<=f);
   const b=Math.max(levels[f],lo);
   if(b>lo)ties.push(hi-b+.26);
   const last=intervals.at(-1);
   if(last&&last[2]===w&&last[3]===d)last[1]=hi-b;
   else intervals.push([hi-a,hi-b,w,d]);
   a=b
  }
  return {ties,intervals}
 }
 function prepare(steel,reference){
  sockets.clear();meshes.clear();flatMeshes.clear();turning.clear();
  const arm=armTrack(steel.frames[3]),taken=new Set();
  const tracks=steel.falling.concat(arm);
  const sections=stock.map(([id,length,prior,level,onset])=>{
   const tr=tracks.find(q=>q.id===id),join=tr.first;
   const fit=reverse(tr,length,prior,level,onset,taken);
   const {column,hi,lo,start,free}=fit,[,x,y]=CoreLayout.at(column);
   const long=length>10,lever=long?length:0;
   const heel=q=>({...q,p:plus(q.p,q.x,lever)});
   if(long&&reference)sockets.set(id,socket(fit,reference.columns));
   const home={p:[x,y,long?hi:hi-length/2],x:[0,0,-1],y:[-1,0,0],z:[0,1,0]};
   const first=heel(sample([tr],join)[0]),next=heel(sample([tr],join+1)[0]);
   const spin=OriginFit.bridge(heel(home),first,next,start,join,1,id==='dark'?.31:.16);
   const travel=long&&free<join?guided(heel(home).p,first.p,next.p,start,free,join):null;
   const pose=t=>{
    if(t<=start)return home;
    const q=spin.sample(t);
    return {...q,p:plus(travel?travel(t):q.p,q.x,-lever)}
   };
   let last;
   const end=join+tr.poses.length-1;
   const landing=()=>last??=OriginFit.runout(end,sample([tr],end)[0],sample([tr],end-6)[0],6,shapeAt(id),7);
   let bendAt=start;
   const formed=long?Math.min(join,free+6):join;
   while(bendAt+1<formed&&Math.hypot(...diff(pose(bendAt).p,home.p))<.4)bendAt++;
   const section={...fit,id,join,home,pose,tr,long,length,landing,end,bendAt,formed,
    hinge:long?[x,y,lo]:null,
    firstSeen:id==='arm'?join:join+tr.poses.findIndex(v=>v[6])};
   starts.set(tr,section);
   // Support motion is shared by the instanced frame and the detached
   // mesh. Only the carrier is evaluated after the section leaves it.
   const at=t=>long?heel(t<join?pose(t):sample([tr],t,true)[0]).p:[x,y,lo];
   const stop=at(free),kick=scale(diff(stop,at(free-1)),30);
   section.support=t=>{
    const dt=Math.max(0,(t-free)/30);
    const p=dt===0?at(t):plus(stop,kick,-1.2*Math.expm1(-dt/1.2));
    return [p[0]-x,p[1]-y,p[2]-lo,lo]
   };
   return section
  });
  return {tracks,sections,arm}
 }
 function sample(tracks,t,carry=false){
  const rows=[];
  for(const tr of tracks){
   const {id,poses,first}=tr,u=t-first,end=poses.length-1;
   if(u<0){
    const lead=carry&&starts.get(tr);
    if(lead)rows.push({id,name:names[id][0],ink:names[id][1],tr,i:0,views:0,
     ...lead.pose(t),alpha:1,long:lead.long,estimated:true,bend:ease((t-lead.bendAt)/(lead.formed-lead.bendAt))});
    continue
   }
   if(u>end&&(!carry||!starts.has(tr)))continue;
   if(u>end){
    const lead=starts.get(tr);
    rows.push({id,name:names[id][0],ink:names[id][1],tr,i:end,views:0,
     ...lead.landing().at(t),alpha:1,long:lead.long,estimated:true});
    continue
   }
   const i=Math.min(end,Math.floor(u)),a=poses[i],b=poses[Math.min(end,i+1)],f=Math.min(end,u)-i;
   const p=blend(a,b,f);
   const x=unit(blend(a.slice(3,6),b.slice(3,6),f)),tick=t;
   const vertical=unit(cross([0,1,0],x)),normal=cross(x,vertical);
   const long=id==='upper'||id==='lower'||id==='arm';
   const spin=id==='arm'?.0045*(tick-395):id==='upper'?-.24+.006*(tick-665):id==='lower'?.17-.009*(tick-665):
    id==='bright'?.05*(tick-590):-.041*(tick-629);
   const y=plus(scale(vertical,Math.cos(spin)),normal,Math.sin(spin));
   const z=cross(x,y);
   const [name,ink]=names[id],fade=long?12:8;
   const alpha=carry?1:ease(u/fade)*ease((end-u)/fade);
   rows.push({id,name,ink,p,x,y,z,alpha,tr,i,views:poses[Math.round(u)]?.[6]||0,long});
  }
  return rows
 }
 // Axial distance is measured from the outer, tracked end, towards the
 // screened end. Keep flat side faces and daylight between the partial rails.
 function geometry(id,flat=false){
  const m=[],seat=sockets.get(id);
  function quad(a,b,c,d,k){
   const n=unit(cross(diff(b,a),diff(c,a)));
   for(const p of [a,b,c,c,d,a])m.push(...p,...n,k)
  }
  function bar(a,b,width,depth,k=1,cut=0,shaft=false){
   if(flat&&!shaft){
    // Fold the torn ties back onto their storeys. Do not shrink the
    // strip or replace the whole column when its projecting ends appear.
    a=a.slice();b=b.slice();
    if(Math.abs(a[0]-b[0])<2.4&&Math.abs(a[1]-b[1])>.53){
     if(seat&&a[0]>2&&seat.ties.length){
      a[0]=seat.ties.reduce((x,y)=>Math.abs(x-a[0])<Math.abs(y-a[0])?x:y);
     }
     b[0]=a[0];b[2]=a[2];
    }else if(Math.abs(a[0]-b[0])>2.4){
     b[1]=a[1];b[2]=a[2];
    }
    cut=0;
   }
   const x=unit(diff(b,a));
   const z0=Math.abs(x[2])<.9?[0,0,1]:[0,1,0];
   const y=unit(cross(z0,x)),z=cross(x,y);
   const end=(p,slant)=>[[-1,-1],[1,-1],[1,1],[-1,1]].map(([u,v])=>
    plus(plus(plus(p,y,u*width*.5),z,v*depth*.5),x,u*slant));
   const s=end(a,cut),e=end(b,-cut*.39);
   for(let i=0;i<4;i++){
    const j=(i+1)%4;
    quad(s[i],s[j],e[j],e[i],k*(i===1?1.16:i===3?.83:1))
   }
   quad(s[3],s[2],s[1],s[0],k*.71);
   quad(...e,k*.76)
  }
  function shaft(){
   for(const [a,b,w,d] of seat.intervals){
    bar([a,0,0],[b,0,0],w*.001-.058,d*.001,.89,0,true);
    for(const sign of [-1,1]){
     const y=sign*(w*.0005-.0145);
     bar([a,y,0],[b,y,0],.029,d*.001,sign<0?.86:1.22,0,true)
    }
   }
  }
  function section(len,w,d){
   if(seat)return shaft();
   bar([.04,0,0],[len,0,0],w,d,.88,.33);
   for(const s of [-1,1]){
    const off=s*(w*.5+.026);
    bar([s*.23,off,0],[len+s*.24,off,0],.091,d+.13,s<0?.87:1.35,.055)
   }
  }
  if(id==='arm'){
   const length=stock[0][1];
   if(seat)shaft();
   else{
    bar([0,0,0],[length,0,0],.48,.81,.9,.09);
    for(const sign of [-1,1])bar([0,.247*sign,0],[length,.247*sign,0],.073,.91,sign<0?.82:1.15)
   }
   for(const s of [4.34,8,11.66,15.32,18.97,22.63,26.29,31.17]){
    bar([s-.15,0,0],[s+.2,0,0],.61,.96,1.16);
    bar([s,0,0],[s+.24,(s<18?1:-1)*.91,.13],.21,.26,.87)
   }
  }else if(id==='upper'){
   section(43.6,.63,.58);
   // The outer break is appreciably broader than the long trailing line.
   bar([.06,-.05,-.09],[4.8,.23,.01],1.07,.64,.74,.18);
   bar([.28,.52,.04],[2.84,.73,-.26],.21,.41,.98,.12);
   // Irregular projecting ends along the dark, interrupted upper edge.
   for(const [s,h,q] of [[.7,1.08,.16],[3.9,-.87,-.05],[7.55,1.76,.48],
     [11.41,-1.41,-.17],[15.05,.71,.05],[22.48,-.99,.23],[26.21,.88,.17],[37.35,-1.8,.49]]){
    bar([s,0,0],[s+.32,h,q],.31,.36,.81,.08);
    bar([s-.22,0,.32],[s+.25,0,.32],1.02,.09,1.19,.07)
   }
   bar([.12,.15,-.19],[1.66,1.12,-.42],.17,.13,1.18);
   bar([7.19,.22,.02],[10.96,.91,.38],.16,.22,.88);
   bar([24.2,0,-.27],[33.12,.41,-.66],.24,.12,1.37);
   bar([40.16,0,.3],[44.45,-1.01,1.04],.23,.26,.92,.18)
  }else if(id==='lower'){
   section(35.9,.52,.51);
   // A heavier middle stretch and a second, shorter seam below it.
   bar([4.6,-.17,0],[6.2,-1.64,-.21],.4,.35,.81);
   bar([5.65,-1.6,-.2],[17.23,-1.73,-.48],.53,.6,.91,.29);
   bar([6.,-.41,-.13],[12.55,-.73,-.18],.91,.65,.72,.22);
   for(const u of [5.97,9.63,13.41,17.08]){
    bar([u,.26,0],[u+.11,-1.78,-.22-(u-6)*.023],u<7?.66:.29,.35,.97,.09)
   }
   bar([8.9,-1.58,-.49],[13.5,-.47,.11],.14,.15,1.1);
   bar([17.04,-1.64,-.36],[19.72,-2.26,-1.16],.22,.26,.84,.16);
   bar([21.25,.22,0],[26.84,1.31,.29],.24,.17,1.18,.14);
   bar([24.36,0,0],[24.43,.84,.17],.25,.26,.84);
   bar([31.06,0,0],[31.52,-1.16,.29],.33,.24,.9,.07)
  }else if(id==='bright'){
   bar([-1.79,0,0],[1.63,0,0],.61,1.18,1.12,.32);
   bar([-1.44,.32,.45],[1.92,.37,.42],.13,.41,1.27,.17);
   bar([-.85,-.14,.37],[1.28,-.59,.6],.19,.16,.58,.05)
  }else{
   bar([-1.73,0,0],[1.51,0,0],.68,.89,.86,.36);
   bar([-.74,.19,0],[.84,.46,.13],.37,.85,.94,.15);
   bar([-1.35,0,.36],[1.89,-.29,.53],.15,.17,1.07,.08)
  }
  return new Float32Array(m)
 }
 const meshes=new Map(),flatMeshes=new Map(),turning=new Map();
 function shapeAt(id,bend=1){
  if(!meshes.has(id))meshes.set(id,geometry(id));
  const q=meshes.get(id);
  if(bend>=1)return q;
  if(!flatMeshes.has(id)){
   // The measured envelope includes ragged lips beyond the nominal cut.
   // Restore its axial range to the socket until those ends break free.
   const a=geometry(id,true),length=stock.find(r=>r[0]===id)[1];
   let lo=Infinity,hi=-Infinity;
   for(let j=0;j<a.length;j+=7){lo=Math.min(lo,a[j]);hi=Math.max(hi,a[j])}
   for(let j=0;j<a.length;j+=7)a[j]=sockets.has(id)?Math.min(length,Math.max(0,a[j])):
    (a[j]-lo)*length/(hi-lo)-(length<10?length*.5:0);
   flatMeshes.set(id,a);
   turning.set(id,new Float32Array(q.length));
  }
  const a=flatMeshes.get(id);
  if(bend===0)return a;
  const m=turning.get(id);
  for(let i=0;i<m.length;i++)m[i]=a[i]+bend*(q[i]-a[i]);
  return m
 }
 function emit(rows,mesh,draws,tinted){
  for(const r of rows){
   const {id,p,x,y,z,alpha}=r;
   if(alpha<=0)continue;
   const shape=shapeAt(id,r.bend),start=mesh.length/9;
   const color=tinted?names[id][2]:id==='bright'?[1,.986,.92]:
    id==='dark'?[.27,.28,.3]:[.33,.345,.36];
   for(let j=0;j<shape.length;j+=7){
    for(let k=0;k<3;k++)mesh.push(p[k]+x[k]*shape[j]+y[k]*shape[j+1]+z[k]*shape[j+2]);
    for(let k=0;k<3;k++)mesh.push(x[k]*shape[j+3]+y[k]*shape[j+4]+z[k]*shape[j+5]);
    for(let k=0;k<3;k++)mesh.push(color[k]*shape[j+6])
   }
   draws.push([start,mesh.length/9-start,alpha,!tinted,tinted?null:r])
  }
 }
 // Blend the measured contrast along the sections by viewing direction.
 // The same 3D geometry casts the silhouette in every camera. A near-zero
 // value may indicate a roof, a gap in coverage or an obscured edge.
 function contrast({id,tr},t,eye){
  const c=tr.contrast,v=new Float32Array(8);
  if(t<tr.first||t>tr.first+tr.poses.length-1||id==='arm')return v;
  if(!c){
   if(id==='bright')v.fill(ease((eye[1]-.21)/.63)*ease((t-579)/9)*ease((628-t)/9));
   return v
  }
  const u=(t-c.first)/c.step,i=Math.floor(u),f=u-i;
  let total=0;
  for(const {axis,samples} of c.sightlines){
   const w=Math.exp(64*(dot(axis,eye)-1));
   if(w<.00001)continue;
   const a=samples[i],b=samples[i+1];
   for(let k=0;k<8;k++)v[k]+=w*((1-f)*(a?.[k]||0)+f*(b?.[k]||0));
   total+=w
  }
  const gain=1/(255*Math.max(total,.23));
  for(let k=0;k<8;k++){
   const sample=v[k]*gain;
   // The upper section resolves as a broad end leading a very faint
   // ridge. The lower one is strongest several metres inside its end.
   v[k]=id==='upper'?sample*(.51+.49*sample)/(1+.64*k*k):
    id==='lower'?Math.min(1.06,sample*2.15):sample;
  }
  return v
 }
 return {sample,emit,contrast,prepare,shapeAt}
})();
