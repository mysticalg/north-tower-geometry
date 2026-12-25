'use strict';
// Short image tracks. Each sample has its own fitted centre and principal
// direction. Keep its section rigid during playback, including subframes.
const SmallParts=(()=>{
 const {unit,cross,diff,plus}=FieldParts;
 function pose(track,t){
  const i=Math.floor(t)-track.start,a=track.poses[i],b=track.poses[i+1]||a,f=t-Math.floor(t);
  if(!a||t>track.end)return;
  const at=k=>[0,1,2].map(l=>a[k+l]+(b[k+l]-a[k+l])*f);
  const p=at(0),x=unit(at(3)),z=unit(cross(x,at(6))),y=cross(z,x);
  return {track,p,x,y,z,mask:a[9]}
 }
 // Long playback follows the steel beyond a short detection. Keep this
 // separate from pose(), which supplies the inspection and CSV intervals.
 const extrapolations=new WeakMap();
 function flight(a){
  let cache=extrapolations.get(a);
  if(cache)return cache;
  const head=pose(a,a.start),last=pose(a,a.end);
  const span=Math.min(6,a.end-a.start);
  const velocity=(p,q)=>diff(p,q).map(d=>d*30/span);
  const lead=velocity(a.poses[span],head.p);
  const v=velocity(last.p,a.poses[a.poses.length-1-span]);
  // Return the inferred start to the correct face at depth, carrying
  // the measured velocity continuously through the first clear sample.
  const reach=Math.max(Math.abs(head.p[0]),Math.abs(head.p[1]));
  const duration=Math.min((a.start-68)/30,.47+Math.max(0,reach-29)/26);
  const launch=a.start-duration*30;
  const origin=head.p.map((d,k)=>k===2?Math.min(365,d-.67*duration*lead[2]):
   d*(29.-.35*a.length)/Math.max(1,reach));
  // Estimate spin about the measured normal change. Rotation slows
  // before the section settles on its broad face.
  const prior=pose(a,a.end-span);
  const spin=plus(plus(cross(prior.x,last.x),cross(prior.y,last.y)),cross(prior.z,last.z));
  const rot=unit(spin),speed=Math.min(4.5,.5*Math.hypot(...spin)*30/span);
  const thickness=a.depth||a.width*(a.length/a.width>4?.55:.44);
  const hang=(v[2]+Math.sqrt(v[2]*v[2]+19.62*(last.p[2]-.5*thickness)))/9.81;
  const hit=a.end+30*hang;
  cache={head,lead,last,v,origin,launch,duration,hang,hit,rot,speed,thickness};
  extrapolations.set(a,cache);
  return cache;
 }
 function carry(a,t){
  if(t>=a.start&&t<=a.end)return pose(a,t);
  const f=flight(a);
  if(f.approach)return t<a.start?f.approach.pose(t):{...f.approach.landing().at(t),track:a,mask:0};
  if(t<f.launch)return;
  if(t<a.start){
   const u=(a.start-t)/(30*f.duration),s=u*u*(3.-2.*u);
   const p=f.head.p.map((d,k)=>d+s*(f.origin[k]-d)-f.lead[k]*f.duration*u*(1.-u)*(1.-u));
   return {...f.head,p,mask:0}
  }
  if(f.rest&&t>=f.hit)return f.rest;
  const dt=Math.min(f.hang,(t-a.end)/30),travel=-3.8*Math.expm1(-dt/3.8);
  const p=f.last.p.map((d,k)=>d+(k===2?dt*(f.v[2]-4.905*dt):travel*f.v[k]));
  const turn=f.speed*travel,rot=f.rot,c=Math.cos(turn),s=Math.sin(turn);
  function twist(u){
   const a=cross(rot,u),b=cross(rot,a);
   return plus(plus(u,a,s),b,1-c);
  }
  let x=twist(f.last.x),y=twist(f.last.y);
  if(f.hang-dt<.38){
   const u=Math.min(1,Math.max(0,(f.hang-dt)/.38)),k=u*u*(3.-2.*u);
   const azimuth=Math.atan2(x[1],x[0]);
   const x1=[Math.cos(azimuth),Math.sin(azimuth),0];
   const sign=cross(x,y)[2]<0?-1:1,y1=[-sign*x1[1],sign*x1[0],0];
   x=unit(plus(x1,diff(x,x1),k));y=plus(y1,diff(y,y1),k)
  }
  const z=unit(cross(x,y));
  const row={track:a,p,x,y:cross(z,x),z,mask:0};
  if(t>=f.hit)f.rest=row;
  return row
 }
 function sample(list,t,west,east,multi,inferred,selected,persist=false){
  if(selected){const row=pose(selected,t);return row?[row]:[]}
  const rows=[];
  if(multi||inferred)for(const a of list){
   if((a.side===1?!west:!east)||(a.ids.length>1?!multi:!inferred))continue;
   const row=persist?carry(a,t):pose(a,t);
   if(row)rows.push(row)
  }
  return rows
 }
 // A tapered, chamfered prism gives the measured major axis a solid section.
 // The depth of the section, end cuts and narrow edge highlights are inferred.
 const shapes=new WeakMap(),distant=new WeakMap();
 function shape(track,small){
  const cache=small?distant:shapes;
  if(cache.has(track))return cache.get(track);
  const L=track.length,w=.5*track.width,h=track.depth ? .5*track.depth : w*(L/track.width>4?.55:.44);
  const out=[],stations=[-.49,-.41,-.28,-.14,0,.14,.28,.41,.49];
  const rings=track.profile.map(([mid,r,bend=0],i)=>{
   const slope=i===0?.15*w:i===8?-.08*w:0;
   return [[-1,-.62],[-.8,-1],[.78,-1],[1,-.66],[1,.7],[.83,1],[-.72,1],[-1,.72]]
    .map(([a,b])=>[stations[i]*L+a*slope,(mid+r*a)*w,h*(bend+Math.sqrt(r)*b)])
  });
  function tri(a,b,c,shade){
   const N=unit(cross(diff(b,a),diff(c,a)));
   for(const p of [a,b,c])out.push(...p,...N,shade)
  }
  if(small){
   // Sub-pixel bevels can use the four corners of each measured end.
   const a=[0,2,4,6].map(i=>rings[0][i]),b=[0,2,4,6].map(i=>rings[8][i]);
   for(let i=0;i<4;i++){
    const j=(i+1)%4,f=[1.11,.82,1.13,.86][i];
    tri(a[i],a[j],b[j],f);tri(b[j],b[i],a[i],f)
   }
   tri(a[0],a[2],a[1],.77);tri(a[0],a[3],a[2],.77);
   tri(b[0],b[1],b[2],.92);tri(b[0],b[2],b[3],.92)
  }else for(let i=0;i<8;i++){
   const j=(i+1)%8,f=[1.11,.83,1.06,.71,1.24,.97,1.16,.64][i];
   for(let t=1;t<rings.length;t++){
    const a=rings[t-1],b=rings[t];
    tri(a[i],a[j],b[j],f);tri(b[j],b[i],a[i],f)
   }
   if(i&&i<7){
    const a=rings[0],b=rings[8];
    tri(a[0],a[j],a[i],.77);tri(b[0],b[i],b[j],.92)
   }
  }
  const g=new Float32Array(out);cache.set(track,g);return g
 }
 function emit(rows,t,mesh,draws,marked,focus,persist=false,small=false,solid=false,selected=null){
  // Group equal fade weights. Keep fragments behind the reconstructed
  // surface occluded. The selected piece is also drawn in the hidden pass.
  const buckets=new Map();
  for(const r of rows){
   const m=r.track;
   let f=r.alpha??(persist||focus||m.continuous?1:Math.min(1,(t-m.start+.5)/3.5,(m.end-t+.5)/3.5));
   if(solid){
    const age=t-flight(m).approach.start;
    if(age<=0)continue;
    f=Math.min(1,age/6)
   }
   if(!buckets.has(f))buckets.set(f,[]);
   buckets.get(f).push(r)
  }
  for(const [f,list] of buckets){
   const begin=mesh.length/9;
   for(const {track,p,x,y,z,active} of list){
    const highlight=active||selected&&selected===track.id;
    const g=shape(track,small&&!highlight),rgb=highlight?[1.25,.72,.18]:marked?(track.ids.length>1?[.61,.94,.95]:[.88,.74,.52]):
     track.continuous?[.322,.339,.358]:persist?(track.side===1?[.31,.326,.36]:[.38,.392,.41]):track.depth?[.206,.231,.256]:track.start<195?[.452,.48,.507]:[.68,.72,.75];
    for(let j=0;j<g.length;j+=7){
     for(let k=0;k<3;k++)mesh.push(p[k]+x[k]*g[j]+y[k]*g[j+1]+z[k]*g[j+2]);
     for(let k=0;k<3;k++)mesh.push(x[k]*g[j+3]+y[k]*g[j+4]+z[k]*g[j+5]);
     mesh.push(rgb[0]*g[j+6],rgb[1]*g[j+6],rgb[2]*g[j+6])
    }
   }
   draws.push([begin,mesh.length/9-begin,f*f*(3-2*f),!focus])
  }
 }
 function pick(rows,project,px,py,touch){
  let best=touch?19:11,result=null;
  for(const r of rows){
   const a=project(plus(r.p,r.x,-r.track.length*.5)),b=project(plus(r.p,r.x,r.track.length*.5));
   const dx=b[0]-a[0],dy=b[1]-a[1],u=Math.min(1,Math.max(0,((px-a[0])*dx+(py-a[1])*dy)/(dx*dx+dy*dy+.0001)));
   const d=Math.hypot(px-a[0]-u*dx,py-a[1]-u*dy);
   if(d<best){best=d;result=r.track}
  }
  return result
 }
 // A single continuous registration per source, shared by all of its short
 // tracks. Each row gives time and the fitted shift of the reference plane.
 const calibration={"35":[[0.000304269,-0.000700383,0.000130198,0.971486594],[[159.0,-0.385663,0.712062,4.731716],[204.0,-0.466462,0.621985,4.435983],[221.0,-0.580454,0.407537,3.548787],[241.0,-0.676568,0.177033,2.533439],[261.0,-0.67153,0.039951,1.784251],[275.0,-0.757221,-0.013769,1.695531],[300.0,-0.903709,-0.02793,1.96169],[325.0,-0.961331,-0.221554,1.054778],[338.0,-0.972512,-0.220914,1.084351]]],"16":[[0.000543828,-0.001092234,0.000348246,0.923734141],[[159.0,0.50219,0.158064,-0.28848],[204.0,0.960902,0.223964,-0.798128],[221.0,1.111916,0.234769,-1.000064],[241.0,1.389032,0.351285,-1.067376],[261.0,1.606709,0.474997,-1.019296],[275.0,1.640013,0.565162,-0.788512],[300.0,1.726638,0.660414,-0.62504],[325.0,1.877206,0.716987,-0.682736],[338.0,1.839284,0.793149,-0.38464]]],"109":[[0.000508969,-0.001055113,0.000320534,0.929803011],[[159.0,-0.504235,-0.105515,0.453336],[204.0,-0.292325,-0.038455,0.337591],[221.0,-0.302145,-0.087146,0.192909],[241.0,-0.195691,-0.1237,-0.096454],[261.0,-0.032421,-0.047872,-0.1061],[275.0,-0.050768,-0.009838,0.048227],[300.0,-0.131348,0.042127,0.347236],[325.0,-0.21683,-0.010829,0.308654],[338.0,-0.193897,-0.05837,0.115745]]],"2":[[4.3536e-05,-0.00020329,4.62e-07,0.999807402],[[159.0,-0.978377,-0.206845,1.179997],[204.0,-1.027278,-0.217272,1.199997],[221.0,-0.978261,-0.207389,0.929998],[241.0,-0.899918,-0.191179,0.679998],[261.0,-0.841188,-0.178897,0.549999],[275.0,-0.821566,-0.175013,0.409999],[300.0,-0.850878,-0.181404,0.359999],[325.0,-0.977968,-0.208757,0.299999],[338.0,-1.075751,-0.229698,0.299999]]]};
 function registration(key,t,target,early=false){
  if(early){
   if(+key!==105)return [0,0,0];
   // Remaining change in the NBC crop, shared across this group of
   // fragments. Apply it in the vertical plane of the near view.
   const u=Math.min(1,Math.max(0,(t-128)/29));
   return [0,0,2.44+u*2.13]
  }
  const entry=calibration[key];
  if(!entry)return [0,0,0];
  const [lens,table]=entry;
  const hi=table.findIndex(r=>r[0]>=t),b=hi<0?table.at(-1):table[hi],a=hi>0?table[hi-1]:b;
  const f=a===b?0:(t-a[0])/(b[0]-a[0]),s=lens[3]+FieldParts.dot(lens,target);
  return [1,2,3].map(i=>s*(a[i]+(b[i]-a[i])*f))
 }
 return {sample,pose,carry,flight,shape,emit,pick,registration}
})();
