// The mast supplies a pose proxy, never a direct observation of the truss.
// Use the same tower axes as the rest of the study (+Y towards the north face).
const HatTruss=(()=>{
 const {plus,diff,scale,blend}=FieldParts;
 function geometry(stock){
  const nodes=stock.joints.map(v=>scale(v,.001)),mass=nodes.map(()=>0);
  const links=stock.hat.map(([a,b,w,d,area])=>{
   const len=Math.hypot(...diff(nodes[b],nodes[a]));
   // Split each steel volume equally across its ends. The absolute density
   // cancels. The mast and mechanical equipment are outside this estimate.
   mass[a]+=len*area*.5e-6;mass[b]+=len*area*.5e-6;
   return {a,b,len,w:w*.001,d:d*.001}
  });
  const sum=mass.reduce((a,b)=>a+b,0);
  const weights=mass.map(w=>w/sum);
  const center=nodes.reduce((q,v,i)=>plus(q,v,weights[i]),[0,0,0]);
  return {nodes,weights,center,links}
 }
 function pose(mast,n){
  const {roof,axes:a}=mast;
  const f=OriginFit.ease(n/6);
  const q=OriginFit.frame(blend([0,0,417],roof,f),blend([1,0,0],[a[0],a[3],a[6]],f),
   blend([0,1,0],[a[1],a[4],a[7]],f));
  q.p=plus(q.p,q.z,-417);
  return q
 }
 // Linear fit over equal durations before and after loss of the lower
 // band. A derivative of just the last two upper-only samples is unstable.
 function fit(scene,mastPose,center,from){
  const last=scene.mast.length-1,dual=scene.mast.findLastIndex(a=>a[7]>0);
  const start=from??Math.max(0,2*dual-last);
  const at=n=>pose(mastPose(scene,n),n);
  const origin=at(start);
  let v=[0,0,0],w=[0,0,0],norm=0;
  for(let n=start;n<=last;n++){
   const q=at(n),u=(n-.5*(start+last))/30;
   v=plus(v,OriginFit.point(q,center),u);
   w=plus(w,OriginFit.rotation(origin,q),u);
   norm+=u*u
  }
  return {v:scale(v,1/norm),w:scale(w,1/norm),last,dual,start,at}
 }
 // Second differences of mm offsets from the last mast pose. Decode once,
 // then sample by absolute viewer time so reverse seeks reproduce every joint.
 function prepare(stock,scene,mastPose,raw){
  const {nodes,weights,center,links}=geometry(stock);
  const model=fit(scene,mastPose,center),{last,dual,at}=model;
  const bytes=new Int16Array(raw.buffer,raw.byteOffset,raw.byteLength/2);
  const [size,count,fold,hit]=bytes,stride=size*3,stop=last+count;
  if(size!==nodes.length||count*stride+4!==bytes.length)throw Error('Truss data mismatch');
  const data=new Float32Array((stop+1)*stride);
  for(let t=0;t<=last;t++){
   const q=at(t);
   for(let i=0;i<size;i++)data.set(OriginFit.point(q,nodes[i]),t*stride+3*i)
  }
  for(let i=0;i<stride;i++){
   let dx=0,x=0;
   for(let t=0;t<count;t++){
    dx+=bytes[4+t*stride+i];x+=dx;
    data[(last+1+t)*stride+i]=data[last*stride+i]+.001*x
   }
  }
  const sample=(a,k,n,step)=>{
   const t=Math.max(0,Math.min(stop,n)),i=Math.floor(t),j=Math.min(i+1,stop);
   return a[i*step+k]+(t-i)*(a[j*step+k]-a[i*step+k])
  };
  function track(id,title,weight){
   const trace=new Float32Array((stop+1)*3);
   const sum=weight.reduce((a,b)=>a+b,0);
   for(let t=0;t<=stop;t++){
    const c=[0,0,0];
    for(let j=0;j<size;j++)if(weight[j]){
     for(let k=0;k<3;k++)c[k]+=data[t*stride+3*j+k]*weight[j]/sum
    }
    trace.set(c,t*3)
   }
   const marker=n=>[0,1,2].map(k=>sample(trace,k,n,3));
   return {id,title,hat:true,start:1,join:last,end:last,dual,fold,marker,landing:()=>({hit,stop})}
  }
  const tracks=[track('hat','Truss centre',weights)];
  for(const sign of [-1,1])tracks.push(track(sign<0?'south-rim':'north-rim',sign<0?'South rim':'North rim',
   nodes.map((v,i)=>v[1]*sign>31?weights[i]:0)));
  // The rendering uses the actual endpoints of each deformed member,
  // including after the first contacts. No separate display trajectory.
  const positions=new Float32Array(stride);
  function write(n,out){
   for(let i=0;i<stride;i++)positions[i]=sample(data,i,n,stride);
   for(let j=0;j<links.length;j++){
    const {a,b,len}=links[j];
    for(let k=0;k<3;k++){
     out[j*10+k]=positions[a*3+k];
     out[j*10+3+k]=positions[b*3+k]
    }
    out[j*10+9]=len
   }
  }
  return {tracks,write,model}
 }
 return {geometry,pose,fit,prepare}
})();
