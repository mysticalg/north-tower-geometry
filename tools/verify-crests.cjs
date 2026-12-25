// Run from the repository with node tools/verify-crests.cjs.
// Report errors against registered measurements before any fit correction.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const assert=require('node:assert/strict');
const read=f=>fs.readFileSync(path.join(__dirname,'..',f),'utf8');
const cameras=JSON.parse(read('data/cameras.json'));
const {crestPose,forkFlow}=vm.runInNewContext(read('field.js')+'\n;({crestPose,forkFlow})');
const lines=read('data/paired-crests.csv').trim().split(/\r?\n/);
const headings=lines.shift().split(',');
const seen=new Set(),samples=new Map();
function project(id,n,p,frame){
 const {early,late}=cameras[id].views;
 const a=early?.samples[n-early.start],b=late?.samples[n-late.start];
 const second=b&&(!a||n-late.start>=(early.start+early.samples.length-1-late.start)*.5);
 assert.equal((second?b:a)[0],frame,'Archive frame mismatch');
 const row=a||b;
 let [az,el,L,x,y,z]=row.length===13?row.slice(7):(a?early:late).axis;
 az*=Math.PI/180;el*=Math.PI/180;
 const across=(p[0]-x)*Math.sin(az)+(p[1]-y)*Math.cos(az);
 const scale=1-(across*Math.cos(el)+(p[2]-z)*Math.sin(el))/L;
 return [(-(p[0]-x)*Math.cos(az)+(p[1]-y)*Math.sin(az))/scale,
         ((p[2]-z)*Math.cos(el)-across*Math.sin(el))/scale];
}
for(const line of lines){
 const fields=line.split(',');
 assert.equal(fields.length,headings.length);
 const row=Object.fromEntries(headings.map((k,i)=>[k,fields[i]]));
 const n=+row.tick,id=+row.camera,low=row.outline==='lower';
 assert.ok(low||row.outline==='high');
 const key=[row.outline,id,n].join('/');
 assert.ok(!seen.has(key),key);seen.add(key);
 assert.ok(n%3===0&&n>=285&&n<=(low?405:465),key);
 assert.equal(row.use,id===36||id===129?'fit':'check',key);
 if(id===129){
  assert.ok(!low&&n>=339&&n<=438);
  assert.equal(+row.avi_frame,+row.archive_frame+cameras[id].reel.offset);
 }else assert.equal(row.avi_frame,'');
 const p=crestPose(low,n);
 assert.ok(p[3]>0);
 const [u,v]=project(id,n,p,+row.archive_frame);
 assert.ok(Math.hypot(u-row.model_right_m,v-row.model_up_m)<.0001,key);
 const error=Math.hypot(u-row.right_m,v-row.up_m);
 assert.ok(Math.abs(error-row.error_m)<.00015,key);
 const f=id===36?Math.max(0,Math.min(1,(n-397)/23)):0;
 const s=f*f*(3-2*f);
 assert.ok(Math.hypot(+row.fit_offset_right_m+6*s,+row.fit_offset_up_m-16.1*s/3)<.0001,key);
 const group=[row.outline,id,row.use].join(' ');
 if(!samples.has(group))samples.set(group,[]);
 samples.get(group).push([n,error]);
}
assert.equal(seen.size,256);
for(const low of [false,true]){
 const start=low?248:246,end=low?470:544;
 for(let n=start;n<=end;n+=.5){
  const p=crestPose(low,n);
  assert.ok(p.every(Number.isFinite)&&p[3]>=0&&p[3]<=1);
  assert.equal(p[3]===0,n===start||n===end);
  if(n>start+.5&&n<end){
   const q=crestPose(low,n-.5);
   assert.ok(Math.hypot(p[0]-q[0],p[1]-q[1],p[2]-q[2])<1);
   if(n>=285&&n<=(low?405:465))assert.ok(p[2]<q[2]);
  }
 }
}
for(let i=0;i<10;i++){
 assert.ok(forkFlow(i,0,380).every(x=>x===0));
 for(const age of [.1,.5,1,2,3])assert.ok(forkFlow(i,age,380).every(Number.isFinite));
}
function median(rows){
 const v=rows.map(q=>q[1]).sort((a,b)=>a-b);
 return ((v[Math.floor((v.length-1)/2)]+v[Math.floor(v.length/2)])/2).toFixed(2);
}
console.log('Projected median error in metres, full interval and ticks 339–396');
for(const [group,rows] of samples){
 const overlap=rows.filter(([n])=>n>=339&&n<=396);
 console.log(group,rows.length,median(rows),overlap.length,median(overlap));
}
