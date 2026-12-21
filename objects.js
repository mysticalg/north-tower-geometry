// In tower coordinates. The broad fragment uses the observed grid to show the openwork.
// Widths, unobserved depth, and the short broken ends are display estimates.
const FieldParts=(()=>{
 const plus=(a,b,t=1)=>[a[0]+b[0]*t,a[1]+b[1]*t,a[2]+b[2]*t],dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2],
 diff=(a,b)=>plus(a,b,-1),scale=(a,s)=>[a[0]*s,a[1]*s,a[2]*s],
 blend=(a,b,s)=>plus(a,diff(b,a),s),unit=a=>scale(a,1/(Math.hypot(...a)||1)),
 cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
 const palette=[[.33,.82,.79],[.80,.65,1],[.88,.91,.94]];
 function read(data,t,i){
  let n=Math.floor(t),a=data.frames[n-data.lo]?.[i];if(!a||t>(i?data.hi:270))return;
  let b=data.frames[n+1-data.lo]?.[i],s=t-n;
  return [b?a[0].map((x,k)=>x+s*(b[0][k]-x)):a[0],a[1],a[2]]
 }
 function center(r,i){
  if(!r)return;
  let p=r[0];if(i)return p.slice(0,3);
  return plus(plus(p.slice(0,3),p.slice(3,6),.46),p.slice(6),.53)
 }
 function build(r,i,tinted=true){
  let vertices=[];
  if(!r)return vertices;
  const rgb=palette[tinted?i:2];
  function face(a,b,c,d,k=1){
   let n=unit(cross(diff(b,a),diff(c,a))),color=scale(rgb,k);
   for(let p of [a,b,c,c,d,a])vertices.push(...p,...n,...color)
  }
  function loft(rings,tone){
   let a=rings[0],b=rings[rings.length-1];
   for(let k=1;k<rings.length;k++)for(let j=0;j<a.length;j++){
    const l=(j+1)%a.length;
    face(rings[k-1][j],rings[k-1][l],rings[k][l],rings[k][j],tone*(j%2===0?.94:1.0))
   }
   for(let j=1;j<a.length-1;j++){
    face(a[0],a[j+1],a[j],a[0],tone*.79);face(b[0],b[j],b[j+1],b[0],tone*.87);
   }
  }
  let q=r[0],a=q.slice(0,3),u=q.slice(3,6),v=q.slice(6,9);
  if(i===0){
   const normal=unit(cross(u,v));
   const pos=(x,y,z=0)=>plus(plus(plus(a,u,x/4),v,y),normal,z);
   function beam(s,t,w,d,tone=1,over=0){
    let dir=unit(diff(t,s)),axis=unit(cross(normal,dir));
    const ring=(p,ww,dd,cut)=>[[-.88,-1],[.88,-1],[1,-.86],[1,.86],[.88,1],[-.88,1],[-1,.86],[-1,-.86]].map(([x,y])=>plus(plus(plus(p,axis,x*ww*.5),normal,y*dd*.5),dir,cut*x));
    loft([ring(s,w,d,over),ring(t,w,d,-over*.31)],tone)
   }
   // Five resolved ends across the edge, one short side. Three upper openings
   // remain clearly separated in the close camera. The far face is unresolved.
   for(let k=0;k<5;k++){
    let bot=[.025,0,-.018,.02,.105][k],top=[1.13,1.17,1.22,1.21,.56][k];
    beam(pos(k,bot),pos(k,top),k===4?1.23:1.38,.84,.93,.14);
    beam(pos(k,bot,.38),pos(k,top,.38),k===4?1.33:1.52,.16,1.06,.11)
   }
   for(let [s,t,low,high,w] of [[.3,4,.13,.19,.38],[0,4,.35,.41,.47],[.04,3.22,.56,.66,.53],[-.16,3.23,.70,.80,1.32],[-.13,3.18,1.04,1.14,1.5]]){
    beam(pos(s,low,-.1),pos(t,high,-.1),w,.55,.82)
   }
  }else{
   // Long-axis fit to the two camera silhouettes. The thickness and reverse
   // side are unresolved. Keep a plain, faceted envelope.
   let dir=unit(u),side=unit(cross(dir,[0,1,0])),axis=cross(side,dir);
   const ring=(k,w,h,off)=>[[-1,-.58],[-.72,-1],[.8,-1],[1,-.73],[1,.62],[.57,1],[-.68,1],[-1,.52]].map(([x,y])=>plus(plus(plus(a,u,k),side,x*w+off),axis,y*h));
   loft([ring(-.5,.46,.42,0),ring(-.36,.8,.61,0),ring(.29,.82,.6,.04),ring(.49,.55,.39,.05)],1.04)
  }
  return vertices
 }
 return {plus,dot,diff,unit,cross,blend,scale,read,center,build}
})();
