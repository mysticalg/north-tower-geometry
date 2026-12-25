// What-if flight projections for the trail study. All fitted positions
// are visible features or model estimates, never surveyed impact sites.
const FlightData=(()=>{
 const {diff,cross,dot}=FieldParts;
 const tracks=[];
 const row=(t,p)=>[t/30,...p];
 // Check each short chord against the reference building triangles.
 // Mesh coordinates in fronts.json are stored in decimetres.
 function firstOverlap(roofs,curve,start,end){
  const path=[];
  for(let t=start;t<end;t+=2)path.push([t,curve.at(t)]);
  path.push([end,curve.at(end)]);
  let first=null;
  for(const [id,xyz,faces] of roofs){
   const points=[];
   for(let i=0;i<xyz.length;i+=3)points.push(xyz.slice(i,i+3).map(v=>v/10));
   const lo=[0,1,2].map(i=>Math.min(...points.map(p=>p[i])));
   const hi=[0,1,2].map(i=>Math.max(...points.map(p=>p[i])));
   for(let i=1;i<path.length;i++){
    const [from,x]=path[i-1],[to,y]=path[i];
    if(first&&first.tick<=from)break;
    if(lo.some((l,j)=>Math.max(x[j],y[j])<l||Math.min(x[j],y[j])>hi[j]))continue;
    const ray=diff(y,x);
    for(let k=0;k<faces.length;k+=3){
     const a=points[faces[k]],b=diff(points[faces[k+1]],a),c=diff(points[faces[k+2]],a);
     const h=cross(ray,c),det=dot(b,h);
     if(Math.abs(det)<1e-9)continue;
     const s=diff(x,a),u=dot(s,h)/det;
     if(u<0||u>1)continue;
     const q=cross(s,b),v=dot(ray,q)/det,r=dot(c,q)/det;
     if(v<0||u+v>1||r<0||r>1)continue;
     const tick=from+r*(to-from),normal=cross(b,c);
     if(!first||tick<first.tick)first={tick,id,roof:Math.abs(normal[2])>.7*Math.hypot(...normal)};
    }
   }
  }
  return first;
 }
 function build(scene){
  function add(id,name,rows,note,camera,tick,supported){
   const first=rows[0][0],last=rows.at(-1)[0];
   const cases=[['Best fit',EdgeMotion.best(rows)],['No drag',EdgeMotion.fit(rows,0)],['Higher drag',EdgeMotion.fit(rows,.3)]];
   const scenarios=cases.map(([label,curve])=>{
    const root=curve.origin(),floor=curve.crossing();
    const start=root?root[0]:first;
    const hit=firstOverlap(scene.roofs,curve,start,floor);
    const at=t=>row(t,curve.at(t));
    const points=[];
    for(let t=start;t<floor;t+=2)points.push(at(t));
    const land=at(floor);land[3]=0;
    points.push(land);
    let why='Linear drag '+curve.k.toFixed(3)+' s⁻¹. RMS difference from input positions '+curve.rms.toFixed(2)+' m.';
    if(hit)why+=' The path intersects the '+(hit.roof?'roof':'side')+' of '+(hit.id===-7?'the simplified 7 WTC model':'reference building '+hit.id)+'.';
    else why+=' No overlap with the limited set of reference buildings.';
    if(!root)why+=' The reverse path misses the tower envelope within the study interval.';
    const obstacle=hit?scene.roofs.find(([id])=>id===hit.id):null;
    const structure=hit?(hit.id===-7?'7 WTC':'Building '+hit.id)+(hit.roof?' roof':' side'):'';
    return {name:label,points,origin:root?at(start):null,contact:hit?at(hit.tick):null,land,note:why,obstacle,structure};
   });
   tracks.push({id,name,note,viewer:'./#view=0&shot='+(id==='early'?49:11)+'&t='+tick+'&source='+camera+'&speed=0.25&roofs=1&features=1&quality=native&layout=side',
    first:supported?first/30:null,last:supported?last/30:null,scenarios});
  }
  const forks=forkBranches(scene);
  const measured='The fit uses only the multi-camera edge samples. The solid shape and its connection to this edge are uncertain.';
  add('bright','Bright tip',EdgeMotion.observations(scene.fork,0),measured,156,371,true);
  add('hook','Outer hook',EdgeMotion.observations(scene.counterArc,1),measured,179,395,true);
  add('early','Early finger',earlyFinger,'Estimated edge positions from ABC, Onno de Jong and Main/Ballou. The tip may include dust. The last positions follow the narrowing outline.',2,234,true);
  for(const [i,id] of ['upper','middle','lower'].entries()){
   const q=southTips[i],rows=[];
   for(let t=q.first;t<=q.last;t++)rows.push([t,southFace(i,t).p]);
   add(id,'WCBS · '+id,rows,'Fit to estimated centres during WCBS tracking. The picks correspond to visible ends. Depth from the opposing view is uncertain.',36,298,true);
  }
  for(let i=2;i<forks.length;i++){
   const title=i===2?'Right fan':i<6?'Roof group '+(i-2):'Hook fringe '+(i-5);
   const id=i===2?'fan':i<6?'east'+(i-2):'step'+(i-5);
   const rows=EdgeMotion.observations(forks[i]).filter(([t])=>t>=350&&t<=409);
   add(id,title,rows,'Illustration only. This fit samples the model trajectory from 11.67 to 13.63 s. It has no independent record of an individual solid.',2,380,false);
  }
 }
 const ready=fetch('data/fronts.json').then(res=>{
  if(!res.ok)throw Error('Could not load the flight geometry.');
  return res.json();
 }).then(build);
 return {tracks,ready};
})();
