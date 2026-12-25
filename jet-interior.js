'use strict';
// An interior projection is conditional on the direction surviving the
// opening. It is neither a measured path nor a pressure simulation.
const JetInterior=(()=>{
 const wall=31.75;
 // Enclose the exterior faces of the reference column sections in plan.
 // This is a test envelope, not a surveyed partition or shaft boundary.
 const extent=CoreLayout.plan.reduce(([x,y],[,u,v,w,d])=>
  [Math.max(x,Math.abs(u)+w/2000),Math.max(y,Math.abs(v)+d/2000)],[0,0]);

 function trace(face,u,z,slope=0){
  const axis=face==='N'||face==='S'?1:0,side=1-axis;
  const sign=face==='N'||face==='E'?1:-1;
  const mouth=[u,u,z];mouth[axis]=sign*wall;
  const near=wall-extent[axis],far=wall+extent[axis];
  // Parameter is inward distance along the face normal. If the ray
  // skirts a corner, retain the offset at the near face for inspection.
  let first=near,last=far;
  if(Math.abs(slope)>1e-8){
   const a=(u-extent[side])/slope,b=(u+extent[side])/slope;
   first=Math.max(first,Math.min(a,b));last=Math.min(last,Math.max(a,b));
  }else if(Math.abs(u)>extent[side])last=-1;
  const hit=first<=last,depth=hit?first:near;
  const end=mouth.slice();end[axis]-=sign*depth;end[side]-=slope*depth;
  const length=Math.hypot(depth,depth*slope);
  // A horizontal continuation within the outlet storey avoids inferring
  // penetration through a slab from the fall of dust outside the wall.
  const floor=CoreLayout.z.findIndex(h=>h>z)-1;
  // Use a common illustrative transit rate of 0.8 m per 30 Hz tick.
  // Exterior tip speed is not a measurement of air speed in a floor.
  const ticks=Math.ceil(length/.8);
  return {face,mouth,end,axis,side,slope,hit,depth,length,floor,ticks,
   offset:hit?0:Math.abs(end[side])-extent[side]};
 }

 function fit(face,u,z,path){
  const {axis,side,mouth}=trace(face,u,z);
  const start=path[0][0],sign=Math.sign(mouth[axis]);
  // Fit across-wall displacement against outward distance, constrained
  // to pass through the nominal opening. Use early samples only. Repeat
  // with two other time windows to expose sensitivity to the later bend.
  function early(frames){
   let num=0,den=0,count=0;
   for(const p of path){
    if(p[0]>start+frames)break;
    const d=sign*p[axis+1]-wall;
    if(d<.5||d>12)continue;
    num+=d*(p[side+1]-u);den+=d*d;count++;
   }
   return {slope:den?num/den:0,count};
  }
  const {slope,count}=early(12);
  const tests=[8,16].map(n=>early(n)).filter(p=>p.count>=2).map(p=>trace(face,u,z,p.slope));
  return {...trace(face,u,z,slope),count,tests,start,last:path.at(-1)[0]};
 }

 const rowKey=(face,u,z)=>face+':'+u.toFixed(3)+':'+z.toFixed(3);

 function build(jets,windows,candidates){
  const tracks={};
  for(const [key,[x,y,z]] of Object.entries(jetOrigins)){
   const {first,points}=key==='westJet'?windows.westJet:jets[key];
   const path=points.map((p,i)=>[first+i,...p.slice(0,3)]);
   const west=x< -31;
   tracks[key]=fit(west?'W':'N',west?y:x,z,path);
  }
  for(const {id,face,u,z,path,tentative} of candidates)if(path){
   // WCBS provides one sightline. The model assumes the wall normal
   // for that test, so re-fitting the synthetic depth would be circular.
   tracks[id]=tentative?{...trace(face,u,z),tentative,start:path[0][0],last:path.at(-1)[0]}:fit(face,u,z,path);
  }
  for(const {t,z,bays} of windows.groups)bays.forEach((slot,j)=>{
   const {x,onset}=northFeed(t,z,slot,j);
   tracks[rowKey('N',x,z)]={...trace('N',x,z),start:Math.max(t,onset),row:true};
  });
  for(const [onset,z,count] of windows.wave)for(let i=0;i<count;i++){
   const {root,start}=westFeed(onset,z,i);
   tracks[rowKey('W',root,z)]={...trace('W',root,z),start,row:true};
  }
  return tracks;
 }
 // At t, the parcel k steps behind the window is the one that will
 // cross it at t+k. Sampling the same aperture function as the outer
 // volume gives a moving front and a draining tail, even when seeking.
 function motion(tracks,sample){
  const range=Math.max(...Object.values(tracks).map(p=>p.ticks));
  const history=new Map();
  let options;
  function outlets(t){
   if(!history.has(t)){
    const frame=new Map();
    sample(t,(key,x,y,z,width)=>{
     if(width<.095)return;
     // Several components can feed the same bay in the corner wave.
     if(frame.has(key)&&frame.get(key).width>=width)return;
     frame.set(key,{x,y,z,width});
    });
    history.set(t,frame);
   }
   return history.get(t);
  }
  return (n,flags,puff)=>{
   if(flags!==options){history.clear();options=flags}
   const lines=new Map();
   for(let k=0;k<=range;k++){
    const arrival=n+k;
    for(const [key,{x,y,z,width}] of outlets(arrival)){
     const {ticks,end,hit,row,side}=tracks[key];
     if(k>ticks)continue;
     const u=k/ticks;
     // Keep the exact wall contact. The flow narrows in the recess and
     // rolls into a broader, uneven wake inside the storey. Continue
     // misses into the open floor without redirecting them to a column.
     const phase=.57*x+.39*z+.53*y+.43*arrival;
     const a=phase+.74*u,b=1.91*phase-1.28*u;
     const inlet=1-(hit?.52:.83)*u**5;
     const mix=Math.min(1,k*.52);
     const spread=Math.min(row?1.07:1.42,width*.87+(row?.26:.31)*Math.min(1,width/.31));
     const r=(width+mix*(spread*(1+.146*Math.sin(a)+.095*Math.cos(b))-width))*inlet;
     const curl=r*.28*Math.sin(u*Math.PI);
     const p=[x+(end[0]-x)*u,y+(end[1]-y)*u,z+(end[2]-z)*u];
     p[side]+=curl*Math.sin(b);
     p[2]+=.77*curl*Math.cos(1.36*a);
     const prev=lines.get(key);
     const line=prev?.k===k-1?prev.line:[];
     puff(...p,r,line);
     lines.set(key,{k,line});
    }
   }
  };
 }
 // The optional south test begins earlier than the primary feeds.
 const inRange=(t,inside,south)=>t>(south?(inside?0:24):(inside?32:54))&&t<373;
 return {extent,trace,rowKey,build,motion,inRange};
})();
