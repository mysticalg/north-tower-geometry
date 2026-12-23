// Two long, independently moving edges and the two earlier compact marks.
// Only the position and (for the long sections) projected heading are fitted.
// The hidden length, transverse shapes and rotation about each axis are estimates.
const FallingSections=(()=>{
 const {plus,diff,unit,cross,dot,scale,blend}=FieldParts;
 const names={
  upper:['Upper section','#ffc184',[1,.69,.39]],
  lower:['Lower section','#79ddfd',[.41,.82,.98]],
  bright:['Bright piece','#f6ecba',[1,.95,.75]],
  dark:['Dark piece','#c7b2fa',[.75,.66,.93]]
 };
 const ease=v=>{const x=Math.min(1,Math.max(0,v));return x*x*(3-2*x)};
 // Track the same rigid geometry beyond the final exposure. The
 // continuation uses the outgoing velocity and angular rate. Contact,
 // friction and the final resting attitude are illustrative.
 const landings=new WeakMap();
 function landing(tr){
  if(landings.has(tr))return landings.get(tr);
  const a=tr.poses.at(-1),b=tr.poses.at(-8),dt=7/30;
  const [vx,vy,vz]=diff(a,b).map(x=>x/dt);
  const yaw=Math.atan2(a[4],a[3]),pitch=Math.asin(a[5]);
  const turn=Math.atan2(a[4]*b[3]-a[3]*b[4],a[3]*b[3]+a[4]*b[4])/dt;
  const tilt=(pitch-Math.asin(b[5]))/dt;
  const impact=(vz+Math.sqrt(vz*vz+19.62*(a[2]-.65)))/9.81;
  const state={vx,vy,vz,yaw,pitch,turn,tilt,impact};
  landings.set(tr,state);
  return state;
 }
 function sample(tracks,t,carry=false){
  const rows=[];
  for(const tr of tracks){
   const {id,poses,first}=tr,u=t-first,end=poses.length-1;
   if(u<0||(!carry&&u>end))continue;
   const i=Math.min(end,Math.floor(u)),a=poses[i],b=poses[Math.min(end,i+1)],f=Math.min(end,u)-i;
   const p=blend(a,b,f);
   let x=unit(blend(a.slice(3,6),b.slice(3,6),f)),tick=t,settled=0;
   if(u>end){
    const {vx,vy,vz,yaw,pitch,turn,tilt,impact}=landing(tr);
    const age=(u-end)/30,dt=Math.min(age,impact),elapsed=Math.max(0,age-impact);
    const slide=Math.min(1,elapsed/.42),travel=dt+.42*slide*(1-.5*slide);
    p[0]+=vx*travel;p[1]+=vy*travel;p[2]+=dt*(vz-4.905*dt);
    tick=first+end+30*travel;
    const phi=yaw+turn*travel,theta=(pitch+tilt*travel)*(1-ease(elapsed/.48));
    x=[Math.cos(phi)*Math.cos(theta),Math.sin(phi)*Math.cos(theta),Math.sin(theta)];
    settled=ease(elapsed/.48);
   }
   const vertical=unit(cross([0,1,0],x)),normal=cross(x,vertical);
   const long=id==='upper'||id==='lower';
   const spin=id==='upper'?-.24+.006*(tick-665):id==='lower'?.17-.009*(tick-665):
    id==='bright'?.05*(tick-590):-.041*(tick-629);
   const y=plus(scale(vertical,Math.cos(spin)),normal,Math.sin(spin));
   const z=cross(x,y);
   if(u>end&&p[2]<(long?49:5)){
    if(!meshes.has(id))meshes.set(id,geometry(id));
    const m=meshes.get(id);
    let contact=0;
    for(let j=0;j<m.length;j+=7)contact=Math.max(contact,-(m[j]*x[2]+m[j+1]*y[2]+m[j+2]*z[2]));
    p[2]=Math.max(contact,p[2]+settled*(contact-p[2]));
   }
   const [name,ink]=names[id],fade=long?12:8;
   const alpha=carry?1:ease(u/fade)*ease((end-u)/fade);
   rows.push({id,name,ink,p,x,y,z,alpha,tr,i,views:poses[Math.round(u)]?.[6]||0,long});
  }
  return rows
 }
 // Axial distance is measured from the outer, tracked end, towards the
 // screened end. Keep flat side faces and daylight between the partial rails.
 function geometry(id){
  const m=[];
  function quad(a,b,c,d,k){
   const n=unit(cross(diff(b,a),diff(c,a)));
   for(const p of [a,b,c,c,d,a])m.push(...p,...n,k)
  }
  function bar(a,b,width,depth,k=1,cut=0){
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
  function section(len,w,d){
   bar([.04,0,0],[len,0,0],w,d,.88,.33);
   for(const s of [-1,1]){
    const off=s*(w*.5+.026);
    bar([s*.23,off,0],[len+s*.24,off,0],.091,d+.13,s<0?.87:1.35,.055)
   }
  }
  if(id==='upper'){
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
 const meshes=new Map();
 function emit(rows,mesh,draws,tinted){
  for(const r of rows){
   const {id,p,x,y,z,alpha}=r;
   if(alpha<=0)continue;
   if(!meshes.has(id))meshes.set(id,geometry(id));
   const shape=meshes.get(id),start=mesh.length/9;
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
  if(t>tr.first+tr.poses.length-1)return v;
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
 return {sample,emit,contrast}
})();
