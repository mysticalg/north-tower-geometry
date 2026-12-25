// Run with --write to refresh the estimates, or without it to verify them.
// Geometry, marker positions, and film support use the viewer's own functions.
const fs=require('node:fs'),path=require('node:path'),zlib=require('node:zlib'),assert=require('node:assert/strict');
const {FrameA,base,read,s,stock,P,S,L,Spire,F,O,H,C,R}=require('./assembly.cjs');
const {plus,diff,dot,scale}=P;
const steel=read('remnants'),d=read('debris'),parts=read('fragments');
P.addLip(d);
const fa=F.prepare(steel,stock),ag=O.assemble(d,parts,s,R.leadingPieces(s),stock);
const all=[...ag.panels,...ag.edges,...ag.chips,...fa.sections];
const A=ag.panels[0],variants=[A,A.core,A.alternative];
const posts=Spire.study(Spire.decode(read('spire')),steel);
const file=name=>path.join(base,'data',name);
const hat=H.prepare(stock,s,R.mastPose,zlib.inflateSync(fs.readFileSync(file('hat-motion.deflate'))));
const pose=(a,t)=>a.tr?F.sample([a.tr],t,true)[0]:a.edge?a.pose(t):a.track?S.carry(a.track,t):P.basis(d,t,a.k,a);
const meta={parts:d,steel};
const xyz=(a,t)=>O.marker(meta,a,t);
const fmt=(value,precision=4)=>{
 assert(Number.isFinite(value),'Non-finite measurement '+value);
 return +value.toFixed(precision)
};
const seconds=t=>t==null?'':fmt(t/30);
function csv(name,header,rows){
 const cols=header.split(' ');
 const escape=x=>/[",\r\n]/.test(String(x))?'"'+String(x).replaceAll('"','""')+'"':x;
 const out=[cols,...rows].map(row=>{
  assert.equal(row.length,cols.length,name);
  return row.map(escape).join(',')
 }).join('\n')+'\n';
 if(process.argv.includes('--write'))fs.writeFileSync(file(name),out);
 else assert(fs.readFileSync(file(name),'utf8').replaceAll('\r\n','\n')===out,'Outdated '+name);
 console.log(name,rows.length,'rows')
}

function vertsFor(a,n){
 const m=pose(a,n),out=[];
 function append(m,g,step){for(let j=0;j<g.length;j+=step)out.push(...O.point(m,[g[j],g[j+1],g[j+2]]))}
 if(a.tr)append(m,F.shapeAt(a.id,m.bend),7);
 else if(a.edge&&a.draw)append(m,a.vertices,7);
 else if(a.edge){
  for(const row of R.edgeRows(a,n))append(row,S.shape(row.track,false),7)
 }else if(a.track)append(m,S.shape(a.track,false),7);
 else{
  const vertices=P.build(P.panelPose(d,n,a.k,a),a.k,false,[],true);
  for(let j=0;j<vertices.length;j+=9)out.push(vertices[j],vertices[j+1],vertices[j+2]);
 }
 return out
}
function ext(a,t){
 const vs=vertsFor(a,t);
 const lo=[1e6,1e6,1e6],hi=lo.map(v=>-v);
 for(let j=0;j<vs.length;j++){
  const k=j%3;lo[k]=Math.min(lo[k],vs[j]);hi[k]=Math.max(hi[k],vs[j])
 }
 return [lo,hi]
}
// Check whole meshes on either side of each hand-off and at rest.
assert.equal(all.length,299);
assert.equal(new Set([...all,...posts].map(a=>a.id)).size,314);
const pairs=[];
let peak=0;
for(const a of all){
 const [lo,hi]=ext(a,0);
 for(const [id,m,n] of pairs)assert(!lo.every((x,k)=>x<n[k]&&hi[k]>m[k]),a.id+' overlaps '+id);
 pairs.push([a.id,lo,hi]);
 if(a.box){
  const dir=O.faces[a.box.face][1],ends=[dot(lo,dir),dot(hi,dir)];
  assert(Math.max(hi[2]-a.box.hi,a.box.lo-lo[2],Math.max(...ends)-a.box.b,a.box.a-Math.min(...ends))<.001,'Outside slot '+a.id)
 }
 for(const j of [a.join,a.end]){
  const p=vertsFor(a,j-.0001),q=vertsFor(a,j+.0001);
  assert(p.length&&p.length===q.length,a.id+' topology');
  for(let k=0;k<p.length;k++)peak=Math.max(peak,Math.abs(p[k]-q[k]));
  assert(peak<.005,a.id+' discontinuity')
 }
 assert(Math.abs(ext(a,a.landing().stop+1)[0][2])<.002,a.id+' settlement');
 if(a.tr)assert(Math.abs(lo[2]-a.lo)<.001&&Math.abs(hi[2]-a.hi)<.001,a.id+' fitted length')
}
console.log(pairs.length,'separate initial boxes, max change over 0.0002 tick at joins (m)',fmt(peak,6));
const core=C.build(stock,fa.sections,A.core);
assert.equal(L.plan.length,47);
assert.equal(posts.length,15);
for(const a of posts)assert(Math.hypot(...diff(a.marker(0),[...L.at(a.column).slice(1,3),a.hi]))<.005,a.id+' centreline');
for(const a of fa.sections){
 const cuts=core.cuts.get(a.column);
 assert.equal(cuts[0][1],a.lo);
 assert.equal(cuts[1][0],a.hi)
}
const counts={};
for(let i=8;i<core.data.length;i+=10)counts[core.data[i]]=(counts[core.data[i]]||0)+1;
assert.equal(counts[2],1013);
assert.equal(counts[4],11);
assert.equal(counts[5],9);
const starts=[121,126,130,137,146,154,166];
for(const start of starts)assert.equal(FrameA.rank(d,s,start,12)[0].kind,'wall');
console.log('Frame A',FrameA.evidence(d),starts.length,'launch windows');
for(const a of variants){
 let rest,err=0;
 for(let n=0;n<=Math.ceil(a.landing().stop)+2;n++){
  const row=P.panelPose(d,n,a.k,a),m=row[5].m,verts=vertsFor(a,n);
  if(n>=a.join&&n<=a.end)assert(Math.hypot(...diff(row[0].slice(0,3),P.read(d,n,0)[0].slice(0,3)))<.0001);
  const v=[];
  for(let j=0;j<verts.length;j+=3){
   const q=diff(verts.slice(j,j+3),m.p);
   v.push(dot(q,m.x),dot(q,m.y),dot(q,m.z))
  }
  if(!rest)rest=v;
  assert.equal(rest.length,v.length);
  for(let j=0;j<v.length;j++)err=Math.max(err,Math.abs(v[j]-rest[j]))
 }
 assert(err<.0001,a.kind+' resized');
 console.log(a.kind,'max local vertex displacement (m)',fmt(err,7))
}

// Positions identify the displayed marker at each event. A marker need not
// lie at z=0 when the first corner touches the ground.
const positions=(a,n)=>xyz(a,n).map(v=>fmt(v));
function originRow(a){
 const [bottom,top]=a.open?a.floors:a.box?a.box.floors:[O.floor(a.lo),a.floor];
 const location=a.box?a.box.name:a.slab?'North floor strip':'Core';
 const cols=a.box?a.box.cols:a.columns||[a.column];
 const category=a.open?'Frame A '+a.kind:a.post?'Upright':a.tr?'Core section':a.edge?'Trail edge':a.track?'Fragment':'Panel';
 const reference=a.post?'Tip':a.tr&&a.long?'Outer tip':a.edge?'Edge marker':'Centre';
 const {hit,stop}=a.landing();
 const ticks=[];
 for(let n=0;n<=a.end;n++)if(O.seen(meta,a,n))ticks.push(n);
 const type=a.post?'Tip settles':'First grade contact';
 const detail=a.feature||(a.long?'Turn at support':'');
 const support=a.edge?'Outline or tip':a.track&&a.track.ids.length===1?'Single recording':'Image track';
 const joint=a.hinge?a.hinge.map(v=>fmt(v)):['','',''];
 assert(0<=a.start&&a.start<=a.join&&a.join<=a.end&&(a.end<=hit||a.post&&!ticks.length)&&hit<=stop,a.id+' event order');
 return [a.id,category,a.open&&!a.box?'Alternative':'Default',location,Math.min(...cols),Math.max(...cols),bottom,top,reference,
  ...positions(a,0),seconds(a.start),seconds(a.free),seconds(a.join),a.post&&!ticks.length?'':seconds(a.end),ticks.length?support:'Inferred',ticks.length,seconds(ticks[0]),seconds(ticks.at(-1)),
  detail,seconds(a.bendAt),seconds(a.formed),...joint,type,seconds(hit),...positions(a,hit),seconds(stop),...positions(a,stop)]
}
const items=[...all,...posts,A.core,A.alternative];
const origins=items.map(originRow);
const xyzHeader=prefix=>['x','y','z'].map(axis=>prefix+'_'+axis+'_m').join(' ');
csv('estimated-origins.csv',
 'id kind scenario location min_column max_column lower_floor upper_floor marker '+xyzHeader('initial')+
 ' motion_s joint_free_s model_join_s model_end_s support supported_ticks first_support_s last_support_s turn_or_bend turn_start_s turn_end_s '+
 xyzHeader('initial_pivot')+' event event_s '+xyzHeader('event')+' end_s '+xyzHeader('end'),origins);
const [center,south,north]=hat.tracks,{hit,stop}=center.landing();
assert.equal(center.end,147);
assert.equal(center.dual,118);
assert(center.fold>center.end&&hit>center.fold&&stop>hit);
const rows=[];
for(let t=0;t<=stop;t++){
 const i=Math.max(0,t-1),j=Math.min(stop,t+1);
 const v=scale(diff(center.marker(j),center.marker(i)),30/(j-i));
 const phase=t<=center.dual?'Mast fit':t<=center.end?'Upper band only':t<center.fold?'Projected descent':t<hit?'Estimated flex':'Estimated ground contact';
 rows.push([t,seconds(t),phase,...positions(center,t),...positions(south,t),...positions(north,t),...v.map(k=>fmt(k))])
}
csv('estimated-hat.csv','tick seconds basis '+['centre','south_rim','north_rim'].map(xyzHeader).join(' ')+' centre_vx_m_s centre_vy_m_s centre_vz_m_s',rows);
