// node tools/generate-hat.cjs --write
// A kinematic hypothesis for hidden steel, not an engineering failure model.
// Animate the HA graph by relaxing lengths around shared joints. No filmed
// landing, fracture sequence, connection strengths or material law is assumed.
const fs=require('node:fs'),path=require('node:path'),zlib=require('node:zlib'),assert=require('node:assert/strict');
const {base,H,s,stock,R,P,O}=require('./assembly.cjs');
const {nodes,links,weights,center}=H.geometry(stock),N=nodes.length,stride=N*3;
const {plus,scale,diff,cross,unit,dot}=P;
const model=H.fit(s,R.mastPose,center),{v,w,at,last}=model;
const pos=nodes.map(a=>O.point(at(last),a));
const c=O.point(at(last),center);
const x=Float64Array.from(pos.flat()),p=x.slice(),initial=x.slice();
const clearance=new Float64Array(N),neighbours=nodes.map(()=>[]);
const bounds=[],bends=[];
function distance(a,b,len,k){
 const u=weights[b]/(weights[a]+weights[b]);
 return {a:3*a,b:3*b,len,ka:k*u,kb:k*(1-u)}
}
for(const {a,b,len,w,d} of links){
 const r=.5*Math.hypot(w,d)+.002;
 clearance[a]=Math.max(clearance[a],r);clearance[b]=Math.max(clearance[b],r);
 neighbours[a].push(b);neighbours[b].push(a);
 bounds.push(distance(a,b,len,1))
}
// Soft second-neighbour constraints prevent free ends swinging like strings.
// They can flex as different parts reach the moving support at different times.
for(let i=0;i<N;i++){
 const near=neighbours[i];
 for(let j=0;j<near.length;j++){
  const a=near[j],u=unit(diff(nodes[a],nodes[i]));
  for(let k=j+1;k<near.length;k++){
   const b=near[k],v=unit(diff(nodes[b],nodes[i]));
   const cos=dot(u,v);
   if(cos<-.82||near.length===2||neighbours[a].length===1||neighbours[b].length===1){
    bends.push(distance(a,b,Math.hypot(...diff(nodes[a],nodes[b])),cos<-.82?.021:.009))
   }
  }
 }
}
function relax(links,rev){
 for(let j=0;j<links.length;j++){
  const {a,b,len,ka,kb}=links[rev?links.length-1-j:j];
  let dx=x[b]-x[a],dy=x[b+1]-x[a+1],dz=x[b+2]-x[a+2];
  const r=Math.sqrt(dx*dx+dy*dy+dz*dz),q=1-len/Math.max(1e-10,r);
  dx*=q;dy*=q;dz*=q;
  x[a]+=ka*dx;x[a+1]+=ka*dy;x[a+2]+=ka*dz;
  x[b]-=kb*dx;x[b+1]-=kb*dy;x[b+2]-=kb*dz
 }
}
const sub=4,dt=1/(30*sub),gravity=9.81*dt*dt,vel=new Float64Array(stride);
for(let i=0;i<N;i++)vel.set(plus(v,cross(w,diff(pos[i],c))),3*i);
function band(n){
 const a=s.bands,j=Math.min(a.length-1,Math.floor(n));
 if(j===a.length-1)return Math.max(0,a[j][1]-(n-j)*44/30);
 return a[j][1]+(n-j)*(a[j+1][1]-a[j][1])
}
let hit=0,fold=0;
const stop=675;
function step(n){
 p.set(x);
 // Use the viewer's descending level inside the footprint as a yielding
 // support. Only vertical momentum is resisted there. Beyond the wall
 // the same part continues under gravity until pulled by its neighbours.
 const front=band(n),before=band(n-1/sub);
 const fade=1-O.ease((n-(stop-54))/54);
 // Loss of momentum propagates through the connected graph after contact.
 const impact=hit?O.ease((n-hit+1)/7):0;
 const damp=Math.exp(-dt*(.046+1.85*impact))*fade;
 for(let i=0;i<stride;i+=3){
  const edge=Math.max(Math.abs(x[i]),Math.abs(x[i+1]));
  const u=O.ease((33.4-edge)/4);
  const penetration=front-x[i+2];
  const contact=u*O.ease((penetration+1)/4);
  if(contact>.1&&!fold)fold=Math.ceil(n);
  const low=O.ease((12-x[i+2])/12);
  const drag=Math.exp(-dt*low*5);
  const drift=dt*damp*drag*(x[i+2]<clearance[i/3]+.012?.81:1);
  x[i]+=vel[i]*drift;x[i+1]+=vel[i+1]*drift;
  const dy=vel[i+2]*dt*damp*drag-gravity*fade;
  x[i+2]+=dy+contact*Math.max(0,(front-before-dy)*.29+.006*Math.max(0,penetration-1.5))*fade
 }
 for(let k=0;k<(hit?44:26);k++){
  if(k<3&&(!hit||n<hit+16))relax(bends,k%2);
  relax(bounds,k%2);
  for(let i=2;i<stride;i+=3)if(x[i]<clearance[(i-2)/3]){
   if(!hit)hit=Math.ceil(n);
   x[i]=clearance[(i-2)/3]
  }
 }
 for(let i=0;i<stride;i++){
  if(fade<1)x[i]=p[i]+fade*(x[i]-p[i]);
  const v=(x[i]-p[i])/dt;
  vel[i]=hit&&i%3===2&&v>0?v*.72:v
 }
}
const poses=[x.slice()];
const out=new Int16Array(4+stride*(stop-last));
const sum=new Int32Array(stride),delta=new Int32Array(stride);
let peak=0,maxDelta=0;
for(let t=last+1;t<=stop;t++){
 for(let k=1;k<=sub;k++)step(t-1+k/sub);
 poses.push(x.slice());
 for(let i=0;i<stride;i++){
  const mm=Math.round(1000*(x[i]-initial[i])),dx=mm-sum[i],d=dx-delta[i];
  assert(Number.isInteger(d)&&Math.abs(d)<32768);
  out[4+(t-last-1)*stride+i]=d;
  delta[i]=dx;sum[i]=mm
 }
 for(const {a,b,len} of bounds){
  const r=Math.hypot(x[a]-x[b],x[a+1]-x[b+1],x[a+2]-x[b+2]);
  peak=Math.max(peak,Math.abs(r-len))
 }
 if(process.argv.includes('--details')&&t%30===0){
  const c=[0,0,0];
  for(let i=0;i<stride;i++)c[i%3]+=x[i]*weights[Math.floor(i/3)];
  console.log(t,c.map(q=>q.toFixed(2)).join(' '),'speed',Math.max(...vel.map(Math.abs)).toFixed(2))
 }
}
out.set([N,stop-last,fold,hit]);
const bytes=new Uint8Array(out.buffer),packed=zlib.deflateSync(bytes,{level:9});
const {tracks,write}=H.prepare(stock,s,R.mastPose,bytes);
const a=new Float32Array(links.length*10);
for(let n=last;n<=stop;n++){
 write(n,a);
 for(let i=0;i<links.length;i++)for(let j=0;j<3;j++){
  maxDelta=Math.max(maxDelta,Math.abs(a[10*i+j]-poses[n-last][3*links[i].a+j]))
 }
}
const fmt=v=>[...v].map(x=>+x.toFixed(3));
console.log('centre',fmt(center),'velocity',fmt(v),'angular',fmt(w),'contact',fold,hit);
console.log('max length change (m)',peak.toFixed(4),'codec error (m)',maxDelta.toFixed(5),'final peak speed',Math.max(...vel.map(Math.abs)).toFixed(4));
for(const tr of tracks)console.log(tr.id,fmt(tr.marker(last)),fmt(tr.marker(hit)),fmt(tr.marker(stop)));
assert(maxDelta<.0006&&fold>last&&hit>fold&&hit<stop);
const file=path.join(base,'data/hat-motion.deflate');
if(process.argv.includes('--write'))fs.writeFileSync(file,packed);
else if(fs.existsSync(file))assert.deepEqual(zlib.inflateSync(fs.readFileSync(file)),Buffer.from(bytes));
console.log(packed.length,'bytes');
