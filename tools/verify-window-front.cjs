// Test the exterior dust separately from the interior pulse table.
'use strict';
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const assert=require('node:assert/strict');
const read=name=>fs.readFileSync(path.join(__dirname,'..',name),'utf8');
const {cornerProfiles,windowFront}=vm.runInNewContext(
 ['objects.js','field.js','window-front.js'].map(read).join('\n')+'\n;({cornerProfiles,windowFront})');
const windows=JSON.parse(read('data/windows.json')),front=windowFront(windows);
const rows=new Map();
for(let n=144;n<=306;n+=.5){
 cornerProfiles(n,windows.wave,(i,x,y,z,r,power,root,height,h,phase,mouth)=>{
  const row=rows.get(i)??{x:Infinity,feed:false,after:false};
  assert(x<=row.x+1e-5,'Head reversed at row '+i+' tick '+n);
  row.x=x;
  if(mouth>.1)row.feed=true;
  if(h>12.15){
   assert.equal(mouth,0);
   if(row.feed&&r>.25)row.after=true;
  }
  rows.set(i,row)
 })
}
const lingering=[...rows.values()].filter(row=>row.after).length;
assert(lingering>rows.size*.8);
let peak=0;
function sample(n,save=false){
 const result=[];
 let count=0;
 const add=(p,v,r,l,mass,age,seed,light,dense)=>{
  assert(Number.isFinite(p[0]+p[1]+p[2]+v[0]+v[1]+v[2]+r+l+mass+age+seed+light));
  assert(r>0&&l>=0&&mass>=0&&age>=0);
  count++;
  if(save)result.push([p,v,r,l,mass,age,seed,light,dense])
 };
 front.breathe(n,add);
 front.trail(n,add);
 peak=Math.max(peak,count);
 return result
}
const reference=sample(203,true);
assert(reference.some(([p,v,r,l,m])=>p[0]<-34&&l>r*4&&m>.3&&v[0]<-.92));
for(let n=78;n<=428;n+=2)sample(n);
assert.deepEqual(sample(203,true),reference);
// The secondary east patches must disappear when estimates are off.
// Their fringe and the primary streams must also agree across seeks.
const tracks=JSON.parse(read('data/debris.json')).jets;
const extras=JSON.parse(read('data/jet-observations.json')).records.filter(r=>r.path);
function streams(n,estimates){
 const list=[];
 front.early(n,(p,v,r,l,mass,age,seed,light)=>{
  assert([...p,...v,r,l,mass,age,seed,light].every(Number.isFinite));
  assert(Math.abs(Math.hypot(...v)-1)<1e-6&&r>0&&l>=0&&mass>=0);
  list.push([p,v,r,l,mass])
 },tracks,estimates&&extras);
 return list
}
const early=streams(96,true);
assert(early.some(([p,v,r,l])=>p[0]>33&&v[0]>.9&&l>2*r));
assert(streams(117,false).some(([p,v])=>p[0]<-32&&v[0]<-.92));
for(let t=54;t<=172;t+=.5){
 const all=streams(t,true),observed=streams(t,false);
 assert.deepEqual(all.slice(0,observed.length),observed);
 assert(all.slice(observed.length).every(([p])=>p[0]>29));
}
assert.deepEqual(streams(96,true),early);
assert.equal(streams(172,true).length,0);
// Leave at least a third of the shared fine-wake buffer for other parts.
assert(peak<32768*2/3);
console.log(lingering+' rows with residual dust, peak '+peak+' window parcels, repeat seek matched');
