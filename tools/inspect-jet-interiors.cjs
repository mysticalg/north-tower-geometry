// Generate the model-only cutaway table and exercise the viewer's real
// aperture sampler. The input tracks and the evidence tables are read only.
'use strict';
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const assert=require('node:assert/strict');
const root=path.join(__dirname,'..');
const text=f=>fs.readFileSync(path.join(root,f),'utf8');
const data=f=>JSON.parse(text('data/'+f+'.json'));
const {J,makeField}=vm.runInNewContext(['field','core-layout','jet-interior'].map(f=>text(f+'.js')).join('\n')+
 '\n;({J:JetInterior,makeField})');
const parts=data('debris'),windows=data('windows');
const jetTraces=data('jet-observations').records.filter(r=>r.path);
const paths=J.build(parts.jets,windows,jetTraces);
const keys=Object.keys(paths),main=keys.filter(k=>!paths[k].row&&!jetTraces.some(r=>r.id===k));
assert.equal(main.length,8);
assert.equal(keys.length,8+jetTraces.length+windows.groups.reduce((s,g)=>s+g.bays.length,0)+windows.wave.reduce((s,g)=>s+g[2],0));
assert.equal(main.filter(k=>paths[k].hit).length,7);
assert(Math.abs(paths.short.offset-12.7)<.1);
assert.equal(paths.eastLower.tests.some(p=>!p.hit),true);
for(const key of keys){
 const r=paths[key];
 assert(r.floor>0&&r.length>0&&r.ticks>0&&r.length/r.ticks<=.8);
 assert.equal(r.mouth[2],r.end[2]);
 assert.equal(Math.abs(r.mouth[r.axis]),31.75);
 if(r.hit)assert(r.end.slice(0,2).every((v,i)=>Math.abs(v)<=J.extent[i]+1e-6));
 else assert(r.offset>0);
 // An isolated material pulse must travel from the estimated start
 // to the opening once and disappear. Check one sample after closure.
 const sample=J.motion({test:r},(n,record)=>{if(n===40)record('test',...r.mouth,.82)});
 let prev=Infinity;
 for(let n=40-r.ticks;n<=41;n++){
  const packets=[];
  sample(n,0,(...p)=>packets.push(p));
  assert.equal(packets.length,Number(n<=40));
  if(n>40)continue;
  const p=packets[0],dist=Math.abs(p[r.axis]-r.mouth[r.axis]);
  assert(dist<prev);
  if(n===40)assert.deepEqual(p.slice(0,4),[...r.mouth,.82]);
  if(n===40-r.ticks)assert(Math.abs(dist-r.depth)<1e-6);
  prev=dist;
 }
}
// Collect real opening intervals, merging repeated samples of a single bay.
const active=new Map(),motion=J.motion;
J.motion=(routes,probe)=>motion(routes,(t,record)=>probe(t,(key,...p)=>{
 assert(paths[key],key);
 if(p[3]>=.095){
  if(!active.has(key))active.set(key,new Set());
  active.get(key).add(t);
 }
 record(key,...p);
}));
const scene={parts,windows,jetTraces,jetPaths:paths,showWindows:true,showCandidates:true,showSouthTest:true,showInterior:true};
const bounds=[[Infinity,Infinity,Infinity],[-Infinity,-Infinity,-Infinity]];
let values,peak=0;
const run=makeField(scene,[],1,(x,y,z,r,previous)=>{
 for(const [i,p] of [x,y,z].entries()){
  bounds[0][i]=Math.min(bounds[0][i],p-r);
  bounds[1][i]=Math.max(bounds[1][i],p+r);
 }
 values.push(x,y,z,r,...(previous||[]));
});
function frame(n){
 values=[];run(n,2);
 assert(values.every(Number.isFinite));
 peak=Math.max(peak,values.length);
 return values;
}
// No other jet is active in the early cutaway. Switching off either
// layer must remove the preview even after its future samples are cached.
assert.equal(frame(-1).length,0);
assert.equal(frame(0).length,0);
const early=frame(12);
assert(early.length>0);
for(const flag of ['showSouthTest','showInterior']){
 scene[flag]=false;
 assert.equal(frame(12).length,0,flag);
 scene[flag]=true;
 assert.deepEqual(frame(12),early);
}
// These two tables contain only simple fields in the south test rows.
const southRows=file=>text('data/'+file+'.csv').split(/\r?\n/).filter(s=>/^south(High|Low),/.test(s)).map(s=>s.split(','));
const southPicks=southRows('jet-south-picks'),southMotion=southRows('jet-candidates');
assert.equal(southPicks.length,26);
assert.equal(southMotion.length,194);
for(const {id,path} of jetTraces.filter(r=>r.tentative)){
 const r=paths[id],picks=southPicks.filter(p=>p[0]===id),track=southMotion.filter(p=>p[0]===id);
 assert.equal(r.face,'S');
 assert.equal(r.slope,0);
 assert(r.end[1]>r.mouth[1]);
 assert.equal(picks.length,13);
 assert.equal(new Set(picks.map(p=>p[1])).size,13);
 assert.equal(track.length,path.at(-1)[0]-path[0][0]+1);
 for(const [i,row] of track.entries()){
  const [,n,,x,y,z,radius,support,source,error,camera,frame]=row;
  assert.equal(+n,path[0][0]+i);
  assert.equal(+x,r.mouth[0]);
  assert(i?+y<+track[i-1][4]:+y===-31.75);
  assert(Number.isFinite(+z)&&+radius>=0);
  assert.equal(camera,'36');
  assert.equal(+frame,+n+6);
  if(i%2===0)assert.deepEqual(Array.from(path[i/2]),[+n,+x,+y,+z,+radius]);
  const pick=picks.find(p=>p[1]===n);
  if(pick)assert.deepEqual([frame,support,source,error],[pick[2],'one angle','36',pick[5]]);
  else assert.deepEqual([support,source,error],['inferred','','']);
 }
}
const check=[0,10,24,35,44,52,76,108,124,138,165,211,252,272,306,319,342,369];
const samples=new Map();
for(let n=0;n<=373;n++){
 const values=frame(n);
 if(check.includes(n))samples.set(n,values);
}
assert.equal(active.size,keys.length);
for(const n of check.reverse()){
 const on=samples.get(n);
 scene.showInterior=false;
 const off=frame(n);
 assert.deepEqual(on.slice(0,off.length),off,'Changed exterior at '+n);
 scene.showInterior=true;
 assert.deepEqual(frame(n),on,'Seek at '+n);
 for(const flag of ['showWindows','showCandidates','showSouthTest']){
  scene[flag]=false;frame(n);
  scene[flag]=true;assert.deepEqual(frame(n),on,flag+' reset');
 }
}
console.log('Volume bounds',bounds.map(p=>p.map(v=>v.toFixed(2))));
const csv=['route,status,model_floor,face,wall_x_m,wall_y_m,z_m,interior_x_m,interior_y_m,projected_length_m,plan_intersection,near_edge_offset_m,early_samples,fit_8_ticks,fit_16_ticks,assumed_transit_ticks,first_interior_tick,first_mouth_tick,last_mouth_tick,method'];
function fmt(q){return q.toFixed(3)}
for(const key of keys){
 const a=paths[key],ticks=[...active.get(key)],first=Math.min(...ticks);
 const label=a.row?'grouped window':main.includes(key)?'principal':a.tentative?'tentative south test':'additional patch';
 const fit=p=>p?p.hit?'intersects':'misses':'';
 csv.push([key,label,a.floor,a.face,...a.mouth.map(fmt),...a.end.slice(0,2).map(fmt),fmt(a.length),fit(a),fmt(a.offset),a.count??'',
  fit(a.tests?.[0]),fit(a.tests?.[1]),a.ticks,first-a.ticks,first,Math.max(...ticks),a.row||a.tentative?'wall normal estimate':'early direction estimate'].join(','));
}
const file='data/jet-interiors.csv',result=csv.join('\n')+'\n';
if(process.argv.includes('--write'))fs.writeFileSync(path.join(root,file),result);
else assert.equal(text(file).replace(/\r/g,''),result,'Stale estimates. Run with --write');
console.log(keys.length+' estimated routes · '+active.size+' fed · all 374 ticks finite · '+check.length+' seek and layer checks · peak '+peak+' scalar values');
