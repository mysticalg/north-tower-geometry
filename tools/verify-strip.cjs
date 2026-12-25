// Reproject the M116 fit into the calibrated recording planes.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const read=file=>fs.readFileSync(path.join(__dirname,'../data',file),'utf8');
const cameras=JSON.parse(read('cameras.json'));
const strip=JSON.parse(read('fragments.json')).find(p=>p.id==='M116');
const {start,end,poses,ids}=strip;
assert.deepEqual([start,end,poses.length],[150,246,97]);
const residuals=[],turns=[],support=new Map(),wide=new Map();
const dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0);
const rad=Math.PI/180;
const lines=read('turning-strip.csv').trim().split(/\r?\n/).slice(1);
assert.equal(lines.length,279);
assert.equal(lines.length,strip.views);
for(const line of lines){
 const [n,id,f,avi,u,v,angle,reported]=line.split(',').map(Number);
 const rig=cameras[id].views.early,sample=rig.samples[n-rig.start];
 assert.equal(f,sample[0]);
 const [az,el,d,x,y,z]=sample.length===13?sample.slice(7):rig.axis;
 const ca=Math.cos(az*rad),sa=Math.sin(az*rad),ce=Math.cos(el*rad),se=Math.sin(el*rad);
 const project=([a,b,c])=>{
  const h=(a-x)*sa+(b-y)*ca,scale=1-(h*ce+(c-z)*se)/d;
  return [(-(a-x)*ca+(b-y)*sa)/scale,((c-z)*ce-h*se)/scale];
 };
 const p=poses[n-start],mid=p.slice(0,3),[s,t]=project(mid);
 const [l,r]=project(mid.map((val,i)=>val+p[i+3]));
 const dist=Math.hypot(s-u,t-v);
 assert.ok(Math.abs(reported-dist)<.003,'Check residual at '+n+' in '+id+' ('+dist+' vs '+reported+')');
 residuals.push(dist);
 turns.push(Math.asin(Math.abs(Math.sin(Math.atan2(t-r,l-s)-angle*rad)))/rad);
 assert.ok(ids.includes(id));
 const bit=1<<ids.indexOf(id),mask=support.get(n)||0;
 assert.equal(mask&bit,0);
 support.set(n,mask|bit);
 if(id===45){
  assert.equal(avi,f+cameras[45].reel.offset);
  wide.set(n,[avi,u,v,angle]);
 }
}
const counts=[0,0,0];
for(let n=start;n<=end;n++){
 const p=poses[n-start],a=p.slice(3,6),b=p.slice(6,9);
 const mask=support.get(n)||0;
 assert.equal(p[9],mask);
 counts[mask===0?0:(mask&(mask-1))===0?1:2]++;
 assert.ok(Math.abs(dot(a,b))<1e-5&&Math.abs(dot(a,a)-1)<1e-5&&Math.abs(dot(b,b)-1)<1e-5);
 if(n>start){
  const old=poses[n-start-1];
  assert.ok(dot(a,old.slice(3,6))>.985&&p[2]<old[2],'Discontinuous motion at '+n);
 }
}
assert.deepEqual(counts,[4,29,64]);
const [first,u0,v0,a0]=wide.get(191),[last,u1,v1,a1]=wide.get(225);
assert.deepEqual([first,last],[353,387]);
assert.ok(Math.abs(u1-u0)<2&&v0-v1>54&&v0-v1<58);
assert.ok(Math.min(a0,180-a0)<10&&Math.abs(a1-90)<5);
assert.equal(cameras[44].views.early.samples[98][0]+cameras[44].reel.offset,82);
const quantile=(a,q)=>a.sort((x,y)=>x-y)[Math.floor(a.length*q)];
console.log('M116',counts,'interpolated, single, multiple. Median and 90th percentile in m and degrees',
 ...[residuals,turns].flatMap(a=>[.5,.9].map(q=>quantile(a,q).toFixed(3))));
assert.ok(cameras[35].crop[3]===cameras[35].wh[1],'CBS shows the turn in the bottom rows');
assert.ok(quantile(turns,.5)<4&&quantile(turns,.9)<14);
assert.ok(quantile(residuals,.5)<1.5&&quantile(residuals,.9)<2.8);
