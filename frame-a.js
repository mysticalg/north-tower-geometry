// A is a large open grid in the imagery. Compare the perimeter, upright
// two-bay core grids and horizontal floor strips. Rank them with the same
// span, turning and travel costs. All use the same filmed corner.
const FrameA=(()=>{
 const {plus,diff,scale,unit,dot,cross,blend}=FieldParts;
 const up=[0,0,1];
 // The two vectors in debris.json are image fits, including perspective
 // and picking error. Fit an orthonormal orientation to both directions.
 // Neither their lengths nor a changing angle between them scales the mesh.
 function measure(data,n,mid){
  const q=FieldParts.read(data,n,0)[0],u=unit(q.slice(3,6)),v=unit(q.slice(6,9));
  const z=unit(cross(u,v)),x=unit(plus(u,cross(v,z))),y=cross(z,x);
  const m={p:q.slice(0,3),x,y,z};
  return {...m,p:OriginFit.point(m,mid)}
 }
 function evidence(data){
  const rows=[];
  // The early directions use length priors. Check dimensions in the later
  // frames with at least four contributing recordings, excluding coasts.
  for(let n=175;n<=data.spans[0][1];n++){
   const [q,ids]=FieldParts.read(data,n,0);
   if(ids.length>=4)rows.push([Math.hypot(...q.slice(3,6)),Math.hypot(...q.slice(6,9))])
  }
  const median=k=>rows.map(r=>r[k]).sort((a,b)=>a-b)[Math.floor(rows.length/2)];
  return {length:median(0),width:median(1),count:rows.length}
 }
 function rank(data,scene,n=data.spans[0][0],interval=12){
  const {frame,rotation}=OriginFit;
  const {length:along,width:across}=evidence(data);
  const rows=Array.from({length:6},(_,r)=>CoreLayout.plan.filter(([id])=>Math.floor(id/100)===r+5));
  const transverse=rows[0].map(a=>rows.map(row=>row.reduce((p,q)=>
   Math.abs(q[1]-a[1])<Math.abs(p[1]-a[1])?q:p)));
  const scores=[];
  // Penalise mismatch in span, turn, travel and departure from the moving
  // level. The scales are geometric priors, not standard errors. Use the
  // same costs on both sides of the comparison and retain the runners-up.
  function test(kind,columns,axis,side,base,length,width){
   const mid=[length/2,width/2,0],head=measure(data,n,mid),next=measure(data,n+interval,mid);
   const v=scale(diff(next.p,head.p),30/interval);
   const turn=Math.hypot(...rotation(frame(base,axis,side),head));
   const span=((width-across)/1.32)**2+((length-along)/1.32)**2;
   let best=Infinity,result;
   for(let f=87;f<=103;f++){
    const z=CoreLayout.z[f],h=z-head.p[2];
    if(h<=0)continue;
    for(let tick=48;tick<=95;tick++){
     const T=(n-tick)/30-.17,down=2*h/T+v[2],g=(-v[2]-down)/T;
     const east=2*(head.p[0]-base[0])/T-v[0],north=2*(head.p[1]-base[1])/T-v[1];
     const speed=Math.hypot(east,north);
     const score=span+(turn/1.05)**2+(speed/28)**2+((z-scene.bands[tick][1])/12)**2+
      ((g-8.2)/3.2)**2+((down-2)/6)**2+((tick-69)/20)**2;
     if(score>=best)continue;
     best=score;
     result={kind,columns,f,start:tick,turn,score,length,width,
      home:frame([base[0],base[1],z],axis,side)}
    }
   }
   if(result)scores.push(result)
  }
  for(const row of [...rows,...transverse])for(let j=2;j<row.length;j++){
   const [a,b,c]=row.slice(j-2,j+1),base=[b[1],b[2],0];
   const line=[a[1]-c[1],a[2]-c[2],0],width=Math.hypot(...line),d=unit(line);
   if(Math.abs(dot([b[1]-a[1],b[2]-a[2],0],cross(d,up)))>1.1)continue;
   for(const sign of [1,-1]){
    const v=scale(d,sign),ids=(sign===1?[c,b,a]:[a,b,c]).map(p=>p[0]);
    test('core',ids,up,v,base,4*3.6576,width);
    test('across',ids,v,up,base,width,3*3.6576);
    if(row===rows[0]||row===rows[5]){
     // In the office floor alternative the long members span north/south.
     // Snap the five retained runs to a subset of 80-inch truss pairs.
     const x=1.016+2.032*Math.round((b[1]-1.016)/2.032);
     test('floor',ids,[0,Math.sign(b[2]),0],v,[x,Math.sign(b[2])*(13.35+along*.5),0],along,6*2.032)
    }
   }
  }
  // Scan complete groups on all four faces, in both possible orders.
  // The fitted width is between the end axes. Include either adjacent
  // column count and use the actual member envelope for occupancy.
  const pitch=1.016,near=Math.round(across/pitch);
  for(const [face,[,u,normal]] of OriginFit.faces.entries()){
   for(let r=near-1;r<=near+1;r++)for(let j=-29;j+r<=29;j++){
    const base=plus(scale(normal,31.4071),u,(j+r/2)*pitch);
    const cols=Array.from({length:r+1},(_,i)=>130+100*face+j+i);
    test('wall',cols,up,u,base,4*3.6576,r*pitch);
    test('wall',cols.slice().reverse(),up,scale(u,-1),base,4*3.6576,r*pitch)
   }
  }
  return scores.sort((a,b)=>a.score-b.score)
 }
 // Typical 40-inch centres, 14-inch box columns and 52-inch spandrels.
 // The LERA Tower A export gives ES52X0.375 plates in this area. These
 // are plate depths and gauges, not the apparent widths of blurred bars.
 // Which ends survived is inferred from the step in the close view.
 function wallShape(a){
  const {columns,f,width,home}=a,rails=[],last=columns.length-1;
  const short=Math.round(.56*last),y=i=>(i-last/2)*1.016;
  const level=k=>CoreLayout.z[f+k-2]-CoreLayout.z[f];
  const face=Math.floor(columns[0]/100)-1,[,side,normal]=OriginFit.faces[face];
  const gauge=.009525,web=-.165*dot(home.z,normal);
  for(let k=0;k<5;k++){
   const x=level(k);
   rails.push([[x,y(0)-.176,web],[x,y(k===4?short:last)+.176,web],1.3208,gauge])
  }
  for(let i=0;i<=last;i++){
   const lo=level(0)-.66-[.02,.18,.06,.29,.09][i%5];
   const hi=level(i>short?3:4)+.66+[.09,.24,.16,.03][i%4];
   rails.push([[lo,y(i),0],[hi,y(i),0],.3556,.3429])
  }
  const u=dot(home.p,side),box=OriginFit.space(face,u,home.p[2],width+.3556,a.length+1.94);
  return {rails,box}
 }
 function stockShape(a,stock){
  const {home,columns,f,length,width}=a,rails=[];
  const slab=a.kind==='floor',z=CoreLayout.z;
  const edges=columns.map(id=>{
   const [,x,y]=CoreLayout.at(id),p=diff([x,y,z[f]],home.p);
   return [0,dot(p,home.y),dot(p,home.z)]
  });
  const marks=slab?[-3,-2,0,1,3].map(k=>[0,k*2.032,0]):
   [edges[0],blend(edges[0],edges[1],.5),edges[1],blend(edges[1],edges[2],.43),edges[2]];
  // Keep the two neighbouring bays sharing their middle column. The
  // short upper cross member stops at that column. Intermediate narrow
  // rails are inferred, not additional numbered columns.
  for(let j=0;j<5;j++){
   const span=slab?length*(j/4-.5):z[f+j-2]-z[f]-.26;
   const lo=plus(marks[0],[span,0,0]),hi=plus(marks[j===4?2:4],[span,0,0]);
   rails.push([lo,hi,.31,.18]);
   rails.push([plus(lo,[0,0,.105]),plus(hi,[0,0,.105]),.35,.032])
  }
  for(let j=0;j<5;j++){
   let w=.115,d=.145;
   if(!slab&&!(j%2)){
    const id=columns[j/2],dims=stock?.columns[id]?.findLast(r=>r[0]<=f);
    const [,a,b]=dims||[0,...CoreLayout.at(id).slice(3)];
    w=a*.001;d=b*.001
   }
   const lo=slab?-length*.5:z[f-2]-z[f],hi=slab?(j<3?.5:.25)*length:z[f+(j<3?2:1)]-z[f];
   rails.push([plus(marks[j],[lo,0,0]),plus(marks[j],[hi,0,0]),w,d])
  }
  return rails
 }
 function prepare(data,scene,stock){
  const [join,end]=data.spans[0],scores=rank(data,scene);
  function make(candidate){
   const {home,start,kind,columns,f,length,width}=candidate,slab=kind==='floor';
   const wall=kind==='wall'?wallShape(candidate):null;
   const stockRails=wall?wall.rails:stockShape(candidate,stock);
   // Register the observed corner to the low end of the first full post.
   // The same local rail coordinates apply in place, in flight and at rest.
   const mid=wall?[length/2,width/2,0]:scale(stockRails[10][0],-1);
   const at=n=>measure(data,n,mid);
   const motion=OriginFit.bridge(home,at(join),at(join+1),start,join);
   let last;
   const row=(m,source)=>{
    const corner=OriginFit.point(m,scale(mid,-1));
    const q=[...corner,...scale(m.x,length),...scale(m.y,width)];
    return [q,source?.[1]||[],source?.[2]||[0,0],source?.[3]||'estimated',0,{m,stockRails}]
   };
   function landing(){
    if(!last){
     const local=OriginFit.frame([0,0,0],[1,0,0],[0,1,0]);
     const verts=FieldParts.build(row(local),0,false,[],true);
     last=OriginFit.runout(end,at(end),at(end-5),5,verts,9)
    }
    return last
   }
   const pose=t=>t<join?row(motion.sample(t)):t>end?row(landing().at(t)):row(at(t),FieldParts.read(data,t,0));
   const floors=slab?[f,f]:[f-2,f+2];
   const cuts=kind!=='core'?[]:columns.map((column,j)=>({column,lo:CoreLayout.z[f-2],hi:CoreLayout.z[f+(j===2?1:2)]}));
   return {...candidate,...motion,id:'A',k:0,open:true,slab,box:wall?.box,mid,pose,floors,cuts,stockRails,firstSeen:join,end,landing}
  }
  const wall=make(scores.find(q=>q.kind==='wall'));
  wall.core=make(scores.find(q=>q.kind==='core'));
  wall.alternative=make(scores.find(q=>q.kind==='floor'));
  return wall
 }
 return {evidence,rank,prepare}
})();
