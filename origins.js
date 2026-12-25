// Estimate an intact location for each exposed piece. All fitting is in the
// tower coordinate system. Source arrays are read-only. A "join" here is
// the start of the existing pose curve, not necessarily the first clear frame.
const OriginFit=(()=>{
 const {unit,cross,dot,plus,diff,scale,blend}=FieldParts;
 const up=[0,0,1],pitch=1.016,wall=31.4071,clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
 const ease=x=>{x=clamp(x,0,1);return x*x*(3-2*x)};
 function frame(p,x,y){
  x=unit(x);
  const z=unit(cross(x,y));
  return {p,x,y:cross(z,x),z}
 }
 function point(q,c){
  return plus(plus(plus(q.p,q.x,c[0]),q.y,c[1]),q.z,c[2])
 }
 // Log of B Aᵀ in world coordinates. The symmetric part supplies the axis
 // near a half-turn, where normalising the antisymmetric part is unstable.
 function rotation(a,b){
  const m=(i,j)=>a.x[j]*b.x[i]+a.y[j]*b.y[i]+a.z[j]*b.z[i];
  const d=[m(0,0),m(1,1),m(2,2)];
  const c=clamp((d[0]+d[1]+d[2]-1)*.5,-1,1);
  const w=[m(2,1)-m(1,2),m(0,2)-m(2,0),m(1,0)-m(0,1)];
  const s=Math.hypot(...w);
  if(c>-.99999)return scale(w,s>1e-8?Math.atan2(.5*s,c)/s:.5);
  const j=d.indexOf(Math.max(...d)),v=d.map((x,i)=>i===j?2*(x-c):m(i,j)+m(j,i));
  return scale(unit(v),Math.acos(c)*(dot(v,w)<0?-1:1))
 }
 function turn(a,v){
  const n=Math.hypot(...v);
  if(n<1e-10)return a;
  const axis=scale(v,1/n),s=Math.sin(n),c=1-Math.cos(n);
  function rotate(e){
   const u=cross(axis,e);
   return plus(plus(e,u,s),cross(axis,u),c)
  }
  return {p:a.p,x:rotate(a.x),y:rotate(a.y),z:rotate(a.z)}
 }
 // Smoothly release from rest. After the short acceleration ramp, the
 // vertical fit is a constant effective acceleration solved from displacement
 // and arrival speed. Fit horizontal drag, with a terminal tangent correction
 // for deflection or sideways drift. Integrate in seconds, independent of fps.
 function bridge(home,head,next,start,join,step=1,drag=.38){
  const span=(join-start)/30,ramp=Math.min(.34,.24*span),T=span-ramp*.5;
  const v=scale(diff(next.p,head.p),30/step),w=scale(rotation(head,next),30/step);
  const delta=diff(head.p,home.p),angle=rotation(home,head);
  const reach=-Math.expm1(-drag*T),end=drag*Math.exp(-drag*T)/reach;
  const release=2*delta[2]/T-v[2];
  const sample=t=>{
   if(t<=start)return home;
   if(t>=join)return head;
   const age=(t-start)/30,dt=age<ramp?age*age/(2*ramp):age-ramp*.5,u=dt/T;
   const travel=-Math.expm1(-drag*dt)/reach,rate=(dt-T)*u*u;
   const q=turn(turn(home,scale(angle,ease(u))),scale(w,rate/(1+Math.abs(rate)*Math.hypot(...w)*.95)));
   const p=home.p.map((x,i)=>{
    if(i!==2){
     const power=delta[i]?v[i]*T/delta[i]:0;
     if(power>2)return x+delta[i]*Math.pow(u,power);
     return x+delta[i]*travel+rate*(v[i]-end*delta[i])
    }
    // Do not send a falling member upward simply to meet a fast first sample.
    if(release>0&&v[i]<0&&delta[i]<0)return x+delta[i]*Math.pow(u,v[i]*T/delta[i]);
    return x+dt*(release+.5*u*(v[i]-release))
   });
   return {...q,p}
  };
  return {sample,start,join,v,w,release}
 }
 // Free-flight estimates after the final sample. Integrate the centre, not
 // a rotating corner. Find first contact against z=0 using all of the
 // actual vertices, then pivot toward the nearer broad face. The result is
 // an unobstructed projection. It does not establish a recovery location.
 function runout(end,last,prior,step,vertices,stride,drag=3.2){
  const {size,mid}=boxOf(vertices,stride),wide=Math.max(...size);
  const center=point(last,mid),v=scale(diff(center,point(prior,mid)),30/step);
  const w=scale(rotation(prior,last),30/step),tau=Math.min(2.5,1.25+wide*.04);
  const travel=u=>-drag*Math.expm1(-u/drag);
  function inAir(u){
   const q=turn(last,scale(w,-tau*Math.expm1(-u/tau)));
   const c=plus(center,v,travel(u));
   c[2]=center[2]+u*(v[2]-4.905*u);
   return {...q,p:point({...q,p:c},scale(mid,-1))}
  }
  function low(q){
   let z=Infinity;
   const [a,b,c]=[q.x[2],q.y[2],q.z[2]];
   for(let j=0;j<vertices.length;j+=stride)
    z=Math.min(z,vertices[j]*a+vertices[j+1]*b+vertices[j+2]*c);
   return q.p[2]+z
  }
  let lo=0,hi=(v[2]+Math.sqrt(v[2]**2+19.62*Math.max(0,center[2]+wide)))/9.81;
  for(let j=0;j<16;j++){
   const u=.5*(lo+hi);
   if(low(inAir(u))>0)lo=u;else hi=u
  }
  const contact=inAir(hi),c=point(contact,mid);
  const sign=contact.z[2]<0?-1:1;
  let x=unit([contact.x[0]+sign*contact.y[1],contact.x[1]-sign*contact.y[0],0]);
  const flat={p:c,x,y:cross(scale(up,sign),x),z:scale(up,sign)};
  const change=rotation(contact,flat);
  const settle=.28+Math.sqrt(wide)*.17;
  function onFloor(u){
   const f=clamp(u/settle,0,1),slide=.46*(1-Math.exp(-u/.46));
   const r=turn(contact,scale(change,f*(2-f)));
   const p=plus(c,v,slide*Math.exp(-hi/drag));
   p[2]=c[2];
   const q={...r,p:point({...r,p},scale(mid,-1))};
   q.p[2]-=low(q);
   return q
  }
  const hit=end+30*hi,stop=hit+30*Math.max(settle,2.7);
  const rest=onFloor((stop-hit)/30);
  const at=t=>t>=stop?rest:t<hit?inAir(Math.max(0,(t-end)/30)):onFloor((t-hit)/30);
  return {end,hit,stop,rest,at}
 }
 // Transform a fitted mesh to rigid coordinates only once, keeping the
 // last supported deflection. A uses its own rigid frame throughout.
 function panelEnd(data,k){
  const end=data.spans[k][1],r=FieldParts.read(data,end,k);
  const pose=n=>{
   const q=FieldParts.read(data,n,k)[0];
   return frame(q.slice(0,3),q.slice(3,6),k===1?[0,1,0]:q.slice(6,9))
  };
  const last=pose(end),verts=FieldParts.build(r,k,false,[],true);
  for(let j=0;j<verts.length;j+=9){
   const p=diff(verts.slice(j,j+3),last.p);
   verts[j]=dot(p,last.x);verts[j+1]=dot(p,last.y);verts[j+2]=dot(p,last.z)
  }
  const motion=runout(end,last,pose(end-5),5,verts,9);
  const a=r[0],x=dot(a.slice(3,6),last.x),v=k===1?last.y:a.slice(6,9);
  const b=dot(v,last.x),c=dot(v,last.y);
  const row=t=>{
   const m=motion.at(t);
   return [[...m.p,...scale(m.x,x),...plus(scale(m.y,c),m.x,b),...a.slice(9)],[],[0,0],'estimated']
  };
  return {...motion,row}
 }
 const faces=[
  ['North',[1,0,0],[0,1,0]],['East',[0,-1,0],[1,0,0]],
  ['South',[-1,0,0],[0,-1,0]],['West',[0,1,0],[-1,0,0]]
 ];
 function floor(h){
  const a=CoreLayout.z;
  let i=1;
  while(i+1<a.length&&h>(a[i]+a[i+1])*.5)i++;
  return i
 }
 function space(face,u,h,w,l){
  const [name,side,n]=faces[face],a=u-w/2,b=u+w/2,lo=h-l/2,hi=h+l/2;
  const col=x=>130+100*face+clamp(Math.round(x/pitch),-29,29);
  return {face,name,u,h,a,b,lo,hi,cols:[col(a),col(b)],floors:[floor(lo),floor(hi)],
   p:plus(plus(scale(n,wall),side,u),up,h)}
 }
 function free(used,box){
  for(const v of used)if(v.face===box.face&&v.a<box.b+.08&&box.a<v.b+.08&&
   v.lo<box.hi+.08&&box.lo<v.hi+.08)return false;
  return box.lo>0&&box.hi<CoreLayout.z[111]&&box.a> -30.18&&box.b<30.18
 }
 function flush(box,head,upright){
  const side=faces[box.face][1];
  let best=Infinity,pose;
  for(const sign of [1,-1])for(const h of [1,-1]){
   const x=scale(upright?up:side,sign),y=scale(upright?side:up,h);
   const q=frame(box.p,x,y),angle=Math.hypot(...rotation(q,head));
   if(angle<best){best=angle;pose=q}
  }
  return pose
 }
 // Test a band of possible departure times, panel centres and floor
 // elevations jointly. An observed speed belongs to the moving centre.
 // The static plan supplies dimensions, never release times. The score is
 // regularisation in metres / seconds, not a statistical confidence.
 function fitBay(scene,used,face,head,v,w,l,u,h,guess,join,edge=false,dx=0,dz=0){
  const [,side,normal]=faces[face],p=head.p;
  const along=dot(p,side),out=dot(p,normal)-wall,vs=dot(v,side),vn=dot(v,normal);
  const f0=floor(h),first=Math.max(52,guess-(edge?58:36)),last=Math.min(join-16,guess+32);
  const headroom=edge?26:19,span=edge?29:21;
  const candidates=[];
  const timeCost=[];
  for(let start=first;start<=last;start++){
   const S=(join-start)/30,T=S-Math.min(.17,.12*S);
   const z=scene.bands[start][1];
   const cost=((start-guess)/span)**2+((vn-out/T*.77)/13)**2+
    (Math.max(0,out/T-33)/6)**2;
   timeCost.push({start,T,cost,z})
  }
  for(let f=Math.max(2,f0-9);f<=Math.min(110,f0+9);f++){
   const alt=CoreLayout.z[f]+dz,drop=alt-p[2];
   if(drop<-.03&&v[2]<0)continue;
   for(let col=-29;col<=29;col++){
    const x=col*pitch+dx;
    if(Math.abs(x)+w*.5>=30.18)continue;
    const delta=along-x,penalty=((x-u)/6.5)**2+((alt-h)/10.5)**2;
    const slot=space(face,x,alt,w,l);
    if(!free(used,slot))continue;
    candidates.push({slot,delta,penalty,alt,drop})
   }
  }
  let best=Infinity,box,start;
  for(const c of candidates){
   if(c.penalty>=best)continue;
   const {slot,delta,penalty,alt,drop}=c;
   for(const p of timeCost){
    const {T,z}=p;
    // Solve the velocity on leaving the short connection ramp, then
    // penalise reversals, very large launch speeds and a release much
    // earlier/later than the neighbouring moving front.
    const launch=2*drop/T+v[2],g=(-v[2]-launch)/T;
    const cost=penalty+p.cost+((alt-z)/headroom)**2+
     ((delta/T*.85-vs)/7)**2+((launch-3)/10)**2+((g-7.6)/6)**2+
     (Math.max(0,-launch-3)/6)**2+(Math.max(0,-g-1)/3)**2;
    if(cost<best){best=cost;box=slot;start=p.start}
   }
  }
  if(!box)throw Error('No vacant wall bay for a fitted section');
  used.push(box);
  return {box,start}
 }
 // Short tracks have weaker priors. Look for the nearest free cell around
 // the estimated floor and first drift, excluding implausible elevations.
 function locate(used,face,head,velocity,seconds,w,l,prior){
  const u=clamp(prior[0],-30+w/2,30-w/2),h=clamp(prior[1],155,396);
  const col0=Math.round(u/pitch),f0=floor(h);
  let best=Infinity,box;
  for(let r=0;r<60;r++){
   if(r>1&&(r-1)**2>best)break;
   for(let i=-r;i<=r;i++)for(let j=-r;j<=r;j++){
    if(Math.max(Math.abs(i),Math.abs(j))!==r)continue;
    const n=col0+i,f=f0+j;
    if(Math.abs(n)>29||f<2||f>110)continue;
    const at=CoreLayout.z[f],cost=((n*pitch-u)/pitch)**2+((at-h)/3.66)**2;
    if(cost>=best||at<head.p[2]+.16*seconds*Math.max(0,-velocity[2])||
     at>head.p[2]+Math.max(8,-velocity[2]*1.1*seconds))continue;
    const slot=space(face,n*pitch,at,w,l);
    if(free(used,slot)){box=slot;best=cost}
   }
  }
  if(!box)throw Error('No vacant wall bay');
  used.push(box);
  return box
 }
 // Face and principal rail are hypotheses from the approach direction,
 // the spacing of bands and the lengths of the two sides. The near-corner
 // cases in particular can also be projected onto a neighbouring face.
 // Wall number, upright local axis, approximate transverse centre and level,
 // release window centre, first fully turned pose, location of the fold.
 const hints=[
  null, // A uses the core and floor fits in frame-a.js
  [0,0,5,82,124,154,'Short strip'],
  [1,1,-10,90,107,195,'Three rails'],
  [1,0,14,93,121,260,'Stepped shoulder'],
  [3,0,-14,86,100,184,'Narrow strip'],
  [3,0,-21,85,108,224,'Lower return'],
  [0,0,-12,94,102,225,'Projecting corner'],
  [0,1,-23,93,115,250,'Return at the cross band'],
  [0,1,6,88,111,235,'Two sides of the open slot'],
  [3,1,19,86,110,211,'Inner end of the long grille'],
  [0,0,-2,84,125,220,'Dark tip'],
  [0,0,26,86,126,219,'Outer tip'],
  [0,0,24,92,132,260,'Bright tip'],
  [3,0,7,95,149,207,'Central knuckle']
 ];
 function boxOf(vertices,stride){
  const a=[Infinity,Infinity,Infinity],b=a.map(x=>-x);
  for(let j=0;j<vertices.length;j+=stride)for(let i=0;i<3;i++){
   a[i]=Math.min(a[i],vertices[i+j]);b[i]=Math.max(b[i],vertices[i+j])
  }
  return {size:diff(b,a),mid:blend(a,b,.5)}
 }
 // Registration point in local mesh coordinates (rail and cross band),
 // then the likely bend zone. No inferences about actual connection strength.
 const seats={
  2:[[5.29,0],[5.29,0],'Middle cross band'],
  3:[[3.46,4.66],[3.46,4.66],'At the step in the lower runs'],
  4:[[0,0],[0,3.66],'First change of curvature'],
  5:[[.508,.24],[.508,.24],'Junction with the short return'],
  6:[[-3.94,0],[-1.91,3.66],'Near the first tie'],
  7:[[-5.14,0],[-5.14,3.05],'Return at the cross band'],
  8:[[.43,0],[.43,-2.8],'Edges of the open slot'],
  9:[[1.76,0],[-7.3,4.06],'Inner end of the grille'],
  13:[[.508,0],[0,0],'Central knuckle']
 };
 // Set the centre offset from a known rail, rather than snapping the
 // centre of a torn and often asymmetric bounding box to a column.
 function registration(k,face,vertical,head,mid){
  if(!seats[k])return [0,0];
  const probe=flush({face,p:[0,0,0]},head,vertical);
  const offset=point(probe,diff(mid,[...seats[k][0],0]));
  const phase=(x,p)=>x-Math.round(x/p)*p;
  return [phase(dot(offset,faces[face][1]),pitch),phase(offset[2],3.6576)]
 }
 // The front, edge travel and turn constrain an estimated deformation
 // interval. Delay flex until the moving frame separates, then let it
 // develop through the local passage of the front. The photograph fixes
 // the final shape, not the time the bend was made.
 function bending(k,home,mid,size,scene,motion){
  if(!seats[k])return {flat:false,bend:()=>1};
  const [,zone,feature]=seats[k],local=diff([...zone,0],mid),hinge=point(home,local);
  const {start,join,sample}=motion,span=join-start;
  const radius=.5*Math.hypot(size[0],size[1]),depth=Math.max(3.66,Math.min(radius,14));
  let onset=0,clear=0;
  for(let t=start+1;t<=join;t++){
   const q=sample(t),delta=diff(point(q,local),hinge);
   const travel=Math.hypot(...delta),swept=radius*Math.hypot(...rotation(home,q));
   const pass=hinge[2]-scene.bands[t][1];
   if(!onset&&travel+swept>.55&&(pass>=-depth||swept>1.5||travel>depth))onset=t;
   if(onset&&travel+swept>=depth*2.2&&pass>depth){clear=t;break}
  }
  const bendAt=Math.min(onset||join,start+Math.round(.47*span));
  const formed=Math.min(join,Math.max(clear||join,bendAt+Math.round(.4*span)));
  return {flat:true,hinge,zone,feature,bendAt,formed,bend:t=>ease((t-bendAt)/(formed-bendAt))}
 }
 function panel(data,used,k,scene,stock){
  if(k===0){
   const a=FrameA.prepare(data,scene,stock);
   used.push(a.box);
   return a
  }
  const [face,vertical,u,f,guess,join,feature]=hints[k];
  const read=t=>FieldParts.panelPose(data,t,k)[0];
  const q=read(join),sx=k===1?5.33:1,sy=1;
  const local=[0,0,0,sx,0,0,0,sy,0,0,0,0];
  const {size,mid}=boxOf(FieldParts.build([local,[],[],'estimated',0],k,false,[],true),9);
  mid[2]=0;
  function centre(a){
   const pose=frame(a.slice(0,3),a.slice(3,6),k===1?[0,1,0]:a.slice(6,9));
   return {...pose,p:point(pose,mid)}
  }
  const head=centre(q),velocity=scale(diff(centre(read(join+6)).p,head.p),5);
  const {box,start}=fitBay(scene,used,face,head,velocity,size[vertical],size[1-vertical],u,CoreLayout.z[f],guess,join,false,
   ...registration(k,face,vertical,head,mid));
  const home=flush(box,head,vertical),motion=bridge(home,head,centre(read(join+1)),start,join);
  const axis=k===1?head.y:q.slice(6,9);
  const a=dot(q.slice(3,6),head.x),b=dot(axis,head.y),c=dot(axis,head.x);
  const shape=bending(k,home,mid,size,scene,motion);
  const pose=t=>{
   const m=motion.sample(t),r=shape.bend(t),s=ease((t-start)/(join-start));
   const p=point(m,scale(mid,-1));
   const x=scale(m.x,sx+(a-sx)*s),y=plus(scale(m.y,sy+(b-sy)*s),m.x,c*s);
   const v=[...p,...x,...y,...q.slice(9).map(x=>x*r)];
   return [v,[],[0,0],'estimated',r]
  };
  let last;
  const landing=()=>last??=k===13?{hit:FieldParts.lipHit,stop:FieldParts.lipHit,row:t=>[FieldParts.lipPose(t),[],[],'estimated']}:panelEnd(data,k);
  const [firstSeen,end]=data.spans[k];
  return {id:String.fromCharCode(65+k),box,home,mid,feature,pose,...shape,firstSeen,end,k,landing,...motion}
 }
 // Choose a release time from the first drift and descent, a drag prior
 // and the height of the moving front in the scene. Fit short tracks
 // after long panels, in decreasing order of their actual footprint.
 function small(scene,used,a){
  const f=SmallParts.flight(a),head=f.head,v=f.lead;
  const {p}=head,face=a.north||p[1]>Math.abs(p[0])?0:p[1]<-Math.abs(p[0])?2:a.side===1?3:1;
  const [,side,n]=faces[face],distance=Math.max(0,dot(p,n)-wall);
  let best=Infinity,start,h;
  for(let t=66;t<=a.start-13;t+=2){
   const T=(a.start-t)/30-.12,speed=distance/T;
   const rise=Math.max(-v[2]*T*.37,-v[2]*T-3.9*T*T),z=scene.bands[t][1];
   const level=clamp(.55*(p[2]+rise)+.45*z,p[2],Math.min(398,p[2]+Math.max(1,-v[2]*T)));
   const cost=((z-level)/25)**2+((p[2]+rise-level)/15)**2+
    ((dot(v,n)-speed*.65)/9)**2+(Math.max(0,speed-29)/5)**2+
    ((v[2]+7.8*T)/14)**2;
   if(cost<best){best=cost;start=t;h=level}
  }
  const T=(a.start-start)/30,vertical=Math.abs(dot(head.x,up))>.55;
  const dims=boxOf(SmallParts.shape(a,false),7);
  const lengths=dims.size.map((x,i)=>x+2*Math.abs(dims.mid[i]));
  const box=locate(used,face,head,v,T,lengths[+vertical],lengths[1-vertical],[dot(p,side)-T*dot(v,side),h]);
  const home=flush(box,head,vertical);
  const motion=bridge(home,head,SmallParts.pose(a,a.start+1),start,a.start);
  const pose=t=>({...motion.sample(t),track:a,mask:0});
  let last;
  const landing=()=>last??=runout(a.end,f.last,SmallParts.pose(a,a.end-Math.min(5,a.end-a.start)),Math.min(5,a.end-a.start),SmallParts.shape(a,false),7,3.8);
  const info={id:a.id,box,home,pose,firstSeen:a.start,end:a.end,track:a,landing,...motion};
  f.approach=info;
  return info
 }
 // Additional trail heads have no unique material identification. Treat
 // their first projected rim and its orientation as boundary conditions.
 // Their approach is completed before the existing emission curve begins.
 function edge(used,q,scene){
  const {join,end,raw,vertical,width,length,face,u,h}=q;
  const head=raw(join),next=raw(join+1),mid=q.mid||0;
  const centre=m=>({...m,p:plus(m.p,m.x,mid)});
  const velocity=scale(diff(centre(raw(join+5)).p,centre(head).p),6);
  const size=vertical?[width,length]:[length,width];
  const {box,start}=fitBay(scene,used,face,centre(head),velocity,...size,u,h,q.start,join,true);
  const home=flush(box,head,vertical);
  const motion=bridge(home,centre(head),centre(next),start,join);
  let last;
  const landing=()=>last??=q.stop?{hit:q.stop,stop:q.stop+(q.settle||0)}:runout(end,raw(end),raw(end-6),6,q.vertices,7);
  const pose=t=>{
   if(t<join){
    const m=motion.sample(t);
    return {...m,p:plus(m.p,m.x,-mid)}
   }
   if(t>end&&!q.stop)return landing().at(t);
   return raw(t)
  };
  const result={...q,box,home,pose,landing,edge:true,...motion};
  if(q.attach)q.attach.approach=result;
  return result
 }
 function assemble(data,list,scene,heads=[],stock){
  const used=[],panels=hints.map((_,i)=>panel(data,used,i,scene,stock));
  const edges=heads.slice().sort((a,b)=>b.length*b.width-a.length*a.width)
   .map(q=>edge(used,q,scene)).sort((a,b)=>heads.findIndex(h=>h.id===a.id)-heads.findIndex(h=>h.id===b.id));
  const chips=list.slice().sort((a,b)=>b.length*b.width-a.length*a.width).map(a=>small(scene,used,a));
  return data.assembly={panels,chips,used,edges}
 }
 // The exported estimates, plan trace and live readout use the same
 // reference point and visibility convention for every piece.
 function marker(d,a,n){
  if(a.post||a.hat)return a.marker(n);
  if(a.tr)return FallingSections.sample([a.tr],n,true)[0].p;
  if(a.edge){const q=a.pose(n);return plus(q.p,q.x,a.mid||0)}
  if(a.track)return SmallParts.carry(a.track,n).p;
  const q=FieldParts.basis(d.parts,n,a.k,a);
  return OriginFit.point(q,a.mid)
 }
 function seen(d,a,n){
  if(a.hat)return false;
  if(a.post)return a.seen(n);
  if(n<a.firstSeen||n>a.end)return false;
  if(a.tr)return a.id==='arm'?!!d.steel.frames[3][n]:!!a.tr.poses[n-a.join]?.[6];
  if(a.edge)return a.firstSeen!=null&&n<=a.lastSeen;
  if(a.track)return !!a.track.poses[n-a.join]?.[9];
  return !!FieldParts.read(d.parts,n,a.k)?.[1].length
 }
 return {marker,seen,assemble,bridge,turn,rotation,point,frame,space,free,floor,ease,runout,faces}
})();
