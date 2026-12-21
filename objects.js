// In tower coordinates. The broad fragment uses the observed grid to show the openwork.
// Widths, unobserved depth, and the short broken ends are display estimates.
const FieldParts=(()=>{
 const plus=(a,b,t=1)=>[a[0]+b[0]*t,a[1]+b[1]*t,a[2]+b[2]*t],dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2],
 diff=(a,b)=>plus(a,b,-1),scale=(a,s)=>[a[0]*s,a[1]*s,a[2]*s],
 blend=(a,b,s)=>plus(a,diff(b,a),s),unit=a=>scale(a,1/(Math.hypot(...a)||1)),
 cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
 const palette=[[.33,.82,.79],[.80,.65,1],[1.,.54,.40],[.40,.76,1.],[.98,.83,.34],[.95,.54,.77]];
 function read(data,t,i){
  let n=Math.floor(t),a=data.frames[n-data.lo]?.[i];if(!a||t>data.spans[i][1])return;
  let b=data.frames[n+1-data.lo]?.[i],s=t-n;
  return [b?a[0].map((x,k)=>x+s*(b[0][k]-x)):a[0],a[1],a[2]]
 }
 function center(r,i){
  if(!r)return;
  let p=r[0];if(i===1)return p.slice(0,3);
  return plus(plus(p.slice(0,3),p.slice(3,6),[.46,0,.54,.47,0,0][i]),p.slice(6),[.53,0,.035,.51,.47,.34][i])
 }
 // C through F have a fitted moving basis. Construct their cross sections
 // once in metres, keeping the gaps open even when seen from the side.
 const forms=[];
 function form(i){
  if(forms[i])return forms[i];
  const out=[];
  function quad(a,b,c,d,k){
   const n=unit(cross(diff(b,a),diff(c,a)));
   for(const v of [a,b,c,a,c,d])out.push(...v,...n,k);
  }
  function member(x0,y0,x1,y1,w,h,z,k,cut=0,taper=1){
   const u=unit([x1-x0,y1-y0,0]),v=[-u[1],u[0],0];
   const loop=(x,y,s,slant)=>[[-1,-1],[1,-1],[1,1],[-1,1]].map(([a,b])=>
    plus(plus([x,y,z+b*h*.5],v,a*s*w*.5),u,a*slant));
   const a=loop(x0,y0,1,cut),b=loop(x1,y1,taper,-cut*.37);
   for(let l=0;l<4;l++){const j=(l+1)%4;quad(a[l],a[j],b[j],b[l],k*(l%2?.82:1))}
   quad(a[3],a[2],a[1],a[0],k*.80);quad(...b,k*.86)
  }
  if(i===2){
   // The NY1 view separates three long rails. The short return edges
   // and the depth of the connecting pieces are less certain.
   for(const [j,y,x0,x1] of [[0,-4.52,.46,10.2],[1,.08,.04,10.8],[2,4.45,1.1,9.7]]){
    member(x0,y,x1,y-.23,.49,.41,0,1.03,.14);
    member(x0+.13,y,x1-.08,y-.23,.69,.105,.23,.89,.08);
    member(x0,y,x1-.19,y-.23,.59,.09,-.229,.94,.07)
   }
   for(const [x,y0,y1,w] of [[1.49,-4.9,4.58,.89],[5.29,-4.75,4.98,1.05],[9.15,-4.89,4.62,.86]]){
    member(x,y0,x+.28,y1,w,.32,-.04,.83,.24);
    member(x-.31,y0,x-.04,y1-.13,.18,.51,-.025,1.06,.07)
   }
   member(9.44,-3.08,10.57,-2.88,.28,.32,-.06,.88,.08);
   member(9.23,1.25,10.08,1.47,.37,.25,.1,.92,.07)
  }else if(i===3){
   // Two ends straddle the open notch. Shorter outer runs and five
   // cross bands give the upper outline its uneven, stepped shoulder.
   const uprights=[[-.65,.16,19.38],[.38,-.38,23.27],[1.4,.12,22.77],
    [2.42,3.7,22.32],[3.46,4.03,19.81],[4.5,4.29,19.25],
    [5.54,3.82,16.08],[6.57,-.13,15.71],[7.6,.33,12.31]];
   for(let j=0;j<uprights.length;j++){
    const [x,low,high]=uprights[j],v=x-.084*j/4,offset=.10*Math.sin(j*2.63);
    member(x,low,v,high,.52,.57,offset,.95,.17);
    member(x-.018,low+.04,v,high-.04,.66,.092,offset+.31,1.1,.065);
    member(x,low-.018,v,high-.15,.57,.08,offset-.303,.94,.06)
   }
   for(const [j,start,end] of [[0,-1.22,8.22],[1,-1.13,8.46],[2,-1.38,8.08],[3,-.97,7.08],[4,-.93,5.06]]){
    const y=4.66+3.78*j,tip=y-.46-.12*(j%2);
    member(start,y,end,tip,1.21,.44,-.02,.83,.19,.93);
    member(start,y-.51,end+.07,tip-.51,.17,.78,.03,.97,.075)
   }
   member(2.6,22.13,-.13,22.75,.58,.39,0,.88,.15,.77);
   member(7.13,8.46,8.65,7.67,.41,.4,-.23,.95,.11,.69)
  }else if(i===4){
   // A narrow free end with a slight bend. Its upper attachment and
   // cross-section are unresolved. Keep the profile open on one face.
   member(.02,0,-.081,3.73,.53,.36,0,.94,.12,.93);
   member(-.08,3.63,.14,6.31,.48,.39,0,.94,.035);
   member(.14,6.21,-.17,8.56,.49,.38,0,1.0,.12,.8);
   for(const sign of [-1,1]){
    const z=sign*.212;
    member(.02,.07,-.08,3.72,.756,.095,z,1.06,.065,.9);
    member(-.08,3.65,.14,6.32,.70,.097,z,1.04,.022);
    member(.14,6.24,-.17,8.45,.70,.096,z,.98,.071,.84)
   }
   member(.15,5.78,.77,7.06,.24,.29,.02,.86,.08,.82);
   member(-.32,7.84,-1.02,8.17,.27,.18,-.03,.89,.06,.75)
  }else if(i===5){
   // Only the moving lower edge stays clear. A shallow folded return
   // represents the unresolved material disappearing into the dust.
   member(-3.13,.24,-.38,.33,.59,.47,.06,.85,.12);
   member(-.47,.32,3.09,.18,.66,.51,.06,.95,.09,.85);
   member(-3.01,.11,2.87,.055,.21,.75,.05,1.07,.065);
   member(-2.71,.56,.87,.75,.55,.23,-.22,.82,.11);
   member(.7,.69,2.96,.59,.59,.19,-.15,.91,.1);
   for(const [x0,x1,h,z] of [[-2.74,-3.18,3.1,.17],[-1.22,-1.46,2.7,-.04],[.41,.25,4.6,.06],[2.45,2.29,4.05,-.08]]){
    member(x0,.35,x1,h,.52,.47,z,.92,.19,.81);
    member(x0,.52,x1,h-.13,.62,.10,z+.24,1.08,.09,.83)
   }
   member(-3.18,2.09,2.64,2.64,.68,.45,-.01,.92,.19,.89)
  }
  return forms[i]=new Float32Array(out)
 }
 function movingFrame(q,i,rgb,out){
  const mesh=form(i),x=unit(q.slice(3,6)),z=unit(cross(x,q.slice(6,9))),y=cross(z,x);
  for(let j=0;j<mesh.length;j+=7){
   for(let k=0;k<3;k++)out.push(q[k]+mesh[j]*x[k]+mesh[j+1]*y[k]+mesh[j+2]*z[k]);
   for(let k=0;k<3;k++)out.push(mesh[j+3]*x[k]+mesh[j+4]*y[k]+mesh[j+5]*z[k]);
   for(let k=0;k<3;k++)out.push(rgb[k]*mesh[j+6]);
  }
  return out;
 }
 function build(r,i,tinted=true){
  let vertices=[];
  if(!r)return vertices;
  const rgb=tinted?palette[i]:[.88,.91,.94];
  if(i>=2)return movingFrame(r[0],i,rgb,vertices);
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
