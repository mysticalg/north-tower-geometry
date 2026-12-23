// In tower coordinates. The broad fragment uses the observed grid to show the openwork.
// Widths, unobserved depth, and the short broken ends are display estimates.
const FieldParts=(()=>{
 const plus=(a,b,t=1)=>[a[0]+b[0]*t,a[1]+b[1]*t,a[2]+b[2]*t],dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2],
 diff=(a,b)=>plus(a,b,-1),scale=(a,s)=>[a[0]*s,a[1]*s,a[2]*s],
 blend=(a,b,s)=>plus(a,diff(b,a),s),unit=a=>scale(a,1/(Math.hypot(...a)||1)),
 cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
 const palette=[[.33,.82,.79],[.80,.65,1],[1.,.54,.40],[.40,.76,1.],[.98,.83,.34],[.95,.54,.77],[.57,.89,.41],[.99,.71,.46],[.55,.80,1.],[.98,.74,.48],[.73,.91,1.],[.98,.93,.74],[.81,.91,.64]];
 function read(data,t,i){
  let n=Math.floor(t),a=data.frames[n-data.lo]?.[i];if(!a||t>data.spans[i][1])return;
  let b=data.frames[n+1-data.lo]?.[i],s=t-n;
  return [b?a[0].map((x,k)=>x+s*(b[0][k]-x)):a[0],a[1],a[2],a[3]]
 }
 // Outside the observed spans keep a separate estimated pose. Never
 // mutate a sampled basis or extend measurements in the inspection UI.
 const endpoints=new WeakMap();
 function continued(data,t,i){
  const [start,end]=data.spans[i],before=t<start;
  if(!before&&t<=end)return read(data,t,i);
  let cache=endpoints.get(data);
  if(!cache)endpoints.set(data,cache=[]);
  const index=2*i+Number(before);
  if(!cache[index]){
   const n=before?start:end,row=read(data,n,i);
   const pose=row[0],verts=build(row,i,false),lo=[Infinity,Infinity,Infinity],hi=lo.map(x=>-x);
   for(let j=0;j<verts.length;j+=9)for(let k=0;k<3;k++){
    lo[k]=Math.min(lo[k],verts[j+k]);
    hi[k]=Math.max(hi[k],verts[j+k]);
   }
   const span=Math.min(7,end-start),other=read(data,n+(before?span:-span),i)[0];
   const v=scale(diff(pose,other),(before?-30:30)/span);
   const offset=[0,1].map(k=>Math.min(31-hi[k],Math.max(-31-lo[k],0)));
   const duration=Math.min(3.5,.72+Math.hypot(...offset)/26.);
   offset.push(Math.min(368-hi[2],Math.max(0,-.66*v[2]*duration)));
   const contact=(v[2]+Math.sqrt(v[2]*v[2]+19.62*Math.max(0,lo[2])))/9.81;
   cache[index]={row,offset,duration,v,contact};
  }
  const {row,offset,duration,v,contact}=cache[index],q=row[0].slice();
  if(before){
   const u=Math.min(1,(start-t)/(30*duration));
   for(let k=0;k<3;k++)q[k]+=offset[k]*u*u*(3-2*u)-duration*v[k]*u*(1-u)*(1-u);
  }else{
   const dt=Math.min(contact,(t-end)/30),travel=-2.6*Math.expm1(-dt/2.6);
   q[0]+=travel*v[0];q[1]+=travel*v[1];q[2]+=dt*(v[2]-4.905*dt);
  }
  return [q,row[1],row[2],row[3]];
 }
 function center(r,i){
  if(!r)return;
  let p=r[0];if(i===1)return p.slice(0,3);
  if(i>=9)return plus(p.slice(0,3),p.slice(6,9),i===9?.29:.31);
  return plus(plus(p.slice(0,3),p.slice(3,6),[.46,0,.54,.47,0,0,-.22,-.18,-.022][i]),p.slice(6,9),[.53,0,.035,.51,.47,.34,.41,.27,-.24][i])
 }
 // C onward have a fitted moving basis. Construct their cross sections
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
  // Carry each cross section through the bends. Shared rings avoid cracks
  // between adjacent sections when the piece is seen edge-on.
  function sweep(points,w,h,k,cut=0){
   const rings=points.map((p,j)=>{
    const dir=unit(diff(points[Math.min(j+1,points.length-1)],points[Math.max(j-1,0)]));
    const v=unit(cross([0,0,1],dir)),z=cross(dir,v);
    const end=j===0?cut:j===points.length-1?-.67*cut:0;
    return [[-1,-1],[1,-1],[1,1],[-1,1]].map(([a,b])=>
     plus(plus(plus(p,v,a*w*.5),z,b*h*.5),dir,a*end))
   });
   const a=rings[0];quad(a[3],a[2],a[1],a[0],k*.77);
   for(let m=1;m<rings.length;m++){
    const p=rings[m-1],q=rings[m];
    for(let j=0;j<4;j++){
     const l=(j+1)%4;quad(p[j],p[l],q[l],q[j],k*(j%2?.76:1))
    }
   }
   quad(...rings[rings.length-1],k*.85)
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
  }else if(i===6){
   // G is anchored at the compact dark corner. Two transverse bands
   // are visible below it as the frame swings out of foreshortening.
   const heights=[[-.06,8.67],[.7,11.14],[1.02,12.34],[-1.25,10.8],[-1.15,9.52],[-.87,8.9]];
   heights.forEach(([top,end],j)=>{
    const x=-3.94+j*1.055,drift=[-.57,-.21,.12,.075,.21,.58][j];
    const q=[[x+.08,top,.08],[x,4.18,0],[x+.025,8.36,-.07],[x+drift,end,.23-.13*j]];
    sweep(q,.39,.46,.9,.106);
    sweep(q.map(([x,y,z])=>[x,y,z-.25]),.48,.07,1.08,.049);
   });
   member(-.98,-.04,1.42,.13,1.36,.69,-.05,.78,.26);
   member(-1.08,-.62,1.06,-.57,.18,.79,-.045,1.14,.07);
   for(const [a,y,b,z] of [[-4.34,4.18,1.61,.02],[-4.52,8.33,1.32,.11]]){
    member(a,y,b,y+z,1.01,.43,.065,.81,.135);
    member(a-.07,y-.41,b+.09,y+z-.4,.17,.66,-.07,.98,.065)
   }
   member(-4.26,3.79,-5.03,2.64,.35,.31,-.04,1.04,.17,.67);
   member(-3.14,10.65,-.75,11.9,.52,.35,.05,.89,.14,.73)
  }else if(i===7){
   // H follows the measured bright edge. A bent return links the open
   // lower ribs to the upright wake. Its hidden ends are approximate.
   const rib=(y,reach,tip,z)=>{
    const a=y/9.46,d=2.10*a;
    return [[-5.14+d-reach*.82,y-reach*.53,z+1.76*a+.94],
     [-5.14+d-reach*.61,y-reach*.32,z+1.13*a+.52],
     [-5.14+d-reach*.32,y-reach*.11,z+.38*a+.21],
     [-5.13+d,y,z],[.08+d,y+.09*a,z-.07],[tip+d,y+.16*a,z+.04]];
   };
   for(const [y,end,tip,dz] of [[-1.04,7.91,5.16,0],[.17,8.54,5.37,.09],[1.25,10.33,5.34,.12]]){
    const p=rib(y,end,tip,dz);
    sweep(p,.88,.54,1.12,.15);sweep(p.map(([x,y,z])=>[x,y,z-.31]),1.03,.11,1.12,.06)
   }
   const lengths=[11.66,12.5,13.94,13.47,14.6,15.2,15.76,13.18];
   lengths.forEach((reach,j)=>{
    const p=rib(2.29+j*1.023,reach,[5.75,5.3,5.15,5.1,5.53,5.29,5.37,5.71][j],.06+.083*Math.sin(2*j));
    sweep(p,.39,.49,.73+.024*(j%3),.13);
    sweep(p.map(([x,y,z])=>[x,y,z-.27]),.53,.08,.83,.05)
   });
   for(const x of [-4.99,-.12,4.17]){
    member(x,-1.35,x+2.38,9.87,.68,.44,.23,.65,.11);
    member(x-.26,-1.41,x+2.1,10.14,.15,.72,.18,.80,.05)
   }
   sweep([[-11.08,-4.64,.9],[-10.11,-2.58,.89],[-9.87,1.85,1.11],[-8.37,7.48,1.12]],.57,.39,.75,.19);
   member(-5.62,-1.16,-6.04,-2.85,.32,.43,.06,.89,.13,.75);
   member(6.52,8.62,8.79,8.8,.29,.33,.09,.94,.07,.76);
  }else if(i===8){
   // I. Rest surface through the slot, projecting corners and broken
   // return. Coordinates in metres at sample 267. The photo resolves
   // bands of rails but not every rib or their hidden ends.
   const heights=[
    [.01,-.15,-.35,-.60,-.82,-.89,-.57,.51,2.18,3.49],
    [.18,.03,-.21,-.53,-.90,-1.2,-1.19,-.35,1.17,2.46],
    [.45,.35,.16,-.18,-.62,-.98,-1.15,-.71,.34,1.37],
    [.78,.77,.69,.41,-.10,-.33,-.34,-.17,.10,.66],
    [.94,.98,.98,.77,.13,0,.11,.24,.17,.52],
    [1.09,1.18,1.24,1.12,.35,.19,.42,.52,.34,.52],
    [1.33,1.45,1.51,1.35,.71,.37,.60,.67,.59,.66]
   ];
   const onSheet=(u,v,off)=>{
    const a=Math.max(0,Math.min(9,(u+20)/4)),b=Math.max(0,Math.min(6,v< -2?3.5+v*.25:v<2?4+v*.5:5+(v-2)*.25));
    const i=Math.min(8,Math.floor(a)),j=Math.min(5,Math.floor(b));
    const row=k=>heights[k][i]*(1-a+i)+heights[k][i+1]*(a-i);
    return [u,v,off+row(j)*(1-b+j)+row(j+1)*(b-j)]
   };
   // Long cut ends and a short return at the near corner. Two rails
   // terminate before the bright, open slot at the centre.
   const runs=[
    [-13.30,-2.53,14.15],[-12.22,-7.39,14.47],[-11.19,-8.9,13.98],
    [-10.16,-14.18,16.27],[-9.13,-15.26,15.42],[-8.08,-16.69,15.91],
    [-7.05,-10.51,13.08],[-6.02,-11.61,16.52],[-4.97,-14.61,16.02],
    [-3.94,-16.28,16.67],[-2.92,-15.53,15.73],[-1.87,-19.25,16.1],
    [-.82,-18.71,-3.18],[-.82,4.14,16.48],[.21,-18.33,-3.54],[.21,4.35,12.32],
    [1.33,-14.91,8.15],[2.33,-14.58,4.46],[3.42,-4.38,2.07],[4.54,-2.51,.05]
   ];
   runs.forEach(([y,start,end],j)=>{
    const q=[],count=Math.ceil((end-start)/2.2);
    for(let k=0;k<=count;k++){
     const a=k/count,x=start+(end-start)*a;
     const d=.037*Math.sin(x*.41+y)+(.18*Math.sin(j*4.9)+.11)*Math.pow(a,8);
     q.push(onSheet(x,y+d,.045*Math.cos(j*2.57)+(.17*Math.sin(j*4.51))*Math.pow(a,8)))
    }
    sweep(q,j===17?.49:.36,.43,.91+.08*Math.sin(j*2.39),.135);
    sweep(q.map(([x,y,z])=>[x,y,z-.24]),.44,.09,1.02,.055)
   });
   for(const [x,a,b,slant] of [[-18,-2.09,.49,.24],[-14.71,-10.45,2.76,.37],[-10.98,-11,2.79,.13],
    [-7.1,-12.26,2.74,-.27],[-3.42,-13.56,3.88,-.66],[.43,-13.56,-1.52,-.32],[.35,1.24,4.75,-.24],
    [4.16,-13.59,2.53,.28],[8.01,-13.68,1.4,.09],[12.02,-13.51,.41,.14],[16,-10.3,-.59,-.19]]){
    const q=[],count=Math.ceil((b-a)/2.);
    for(let k=0;k<=count;k++)q.push(onSheet(x+slant*k/count,a+(b-a)*k/count,.085));
    sweep(q,.89,.41,.73,.14);
    sweep(q.map(([x,y,z])=>[x-.34,y,z-.09]),.17,.55,.9,.06)
   }
   sweep([[-2.27,4.47,.42],[-1.54,4.96,.3],[.16,4.63,.54]],.63,.41,.74,.16);
   sweep([[12.17,-13.28,2.2],[14.1,-13.05,2.92],[14.34,-10.28,2.34],[15.91,-10.1,2.49]],.56,.54,.79,.15);
  }else if(i===9){
   // The wide edge is above and separate from F's lower end in CBS.
   // Only the lip and its short return are clear. Hide the irregular back
   // in the wake. The thickness and divisions behind the lip are estimates.
   const lower=[[-7.3,1.22,-.16],[-6.43,.19,.07],[-4.7,.03,0],
    [-1.22,-.09,0],[2.84,.12,-.17],[5.81,.18,-.31],[7.14,.57,-.5]];
   const edge=lower.map(([x,y,z])=>[x,y+.32,z+.39]);
   sweep(lower,.56,1.02,.88,.23);
   sweep(edge,.18,.27,1.21,.16);
   const top=[2.17,3.31,4.74,6.13,4.5,4.84,2.68];
   for(let a=0;a<lower.length-1;a++){
    const [x,y,z]=lower[a],[u,v,w]=lower[a+1];
    const p=[x,y,z],q=[u,v,w],r=[u-.28,top[a+1],w-.72],s=[x-.28,top[a],z-.72];
    quad(p,q,r,s,.87-.03*(a%3));
    const back=([x,y,z])=>[x,y,z-.52];
    quad(back(q),back(p),back(s),back(r),.74);
    quad(q,r,back(r),back(q),.82);quad(s,p,back(p),back(s),.79);
    quad(s,r,back(r),back(s),.89);
    if(a)sweep([[x,y+.08,z+.19],[x-.27,top[a]+.21,z-.62]],.12,.21,.91,.06)
   }
   // Only the sloping lower rim is continuous in the close view.
   // Shorter, broken folds turn into the dust above it.
   sweep([[-6.43,.12,.14],[-7.32,1.62,-.19],[-8.17,3.95,-.5]],.42,.49,.74,.16);
   sweep([[-6.82,1.,.32],[-4.36,1.35,.13],[-.63,1.07,.31],[2.38,1.46,-.17]],.24,.37,.83,.15);
   sweep([[-4.68,2.46,.12],[-2.48,2.94,.05],[1.63,2.42,.29],[5.88,2.93,-.32]],.25,.48,.96,.2);
   sweep([[.86,.24,.31],[4.11,.39,.04],[6.62,.65,-.16],[7.86,1.25,-.81]],.32,.44,.81,.16)
  }else if(i>=10&&i<=12){
   // The small dark terminations occupy only a few image samples.
   // Preserve a broken rim, with a pale face above it in the moving wake.
   const l=i===10?.84:i===11?1.03:.99,h=i===12?3.38:i===10?1.42:1.22;
   sweep([[-l,.04,.04],[0,-.063,-.04],[l,.22,-.17]],.32,.56,.56,.08);
   sweep([[-l*.82,.03,.03],[-.54*l,h*.47,-.08],[-.70*l,h,-.13]],.31,.43,.74,.13);
   sweep([[l,.23,-.15],[l*.62,h*.96,-.44]],.28,.4,.83,.11);
   if(i===12){
    quad([-.54*l,.18,.02],[.79*l,.31,-.11],[.56*l,h*.58,-.26],[-.64*l,h*.54,-.12],1.23);
    quad([-.64*l,h*.54,-.12],[.56*l,h*.58,-.26],[.42*l,h*.79,-.38],[-.3*l,h,-.18],1.36);
   }else quad([-.72*l,.12,.02],[.93*l,.26,-.11],[.58*l,h*.93,-.34],[-.72*l,h,-.14],1.68);
   sweep([[-.84*l,.3,.2],[.67*l,.42,.027]],.23,.25,1.7,.1);
   if(i===12)sweep([[-.79,.15,.25],[-.42,h*1.05,.16]],.19,.26,1.61);
  }
  return forms[i]=new Float32Array(out)
 }
 function movingFrame(q,i,rgb,out){
  const mesh=form(i),x=unit(q.slice(3,6)),z=unit(cross(x,q.slice(6,9))),y=cross(z,x);
  if(i===8)return flexGrid(mesh,q,x,y,z,rgb,out);
  for(let j=0;j<mesh.length;j+=7){
   for(let k=0;k<3;k++)out.push(q[k]+mesh[j]*x[k]+mesh[j+1]*y[k]+mesh[j+2]*z[k]);
   for(let k=0;k<3;k++)out.push(mesh[j+3]*x[k]+mesh[j+4]*y[k]+mesh[j+5]*z[k]);
   for(let k=0;k<3;k++)out.push(rgb[k]*mesh[j+6]);
  }
  return out;
 }
 // Three changes in curvature in inverse kilometres are interpolated
 // alongside the measured pose. Bend on circular arcs so the midlines
 // keep their lengths. Turn the surface normals with each section.
 function flexGrid(mesh,q,x,y,z,rgb,destination){
  const count=mesh.length/7*9;
  const out=destination.reserve?destination.reserve(count):new Float32Array(count);
  for(let j=0,l=0;j<mesh.length;j+=7,l+=9){
   let u=mesh[j],v=mesh[j+1],w=mesh[j+2],a=mesh[j+3],b=mesh[j+4],c=mesh[j+5];
   const du=Math.max(u-2,0)+Math.min(u+3,0),dv=Math.min(v+2.8,0);
   const ku=(du>0?q[9]:q[10])*.001,kv=q[11]*.001;
   if(du&&Math.abs(ku)>1e-8){
    const C=Math.cos(du*ku),S=Math.sin(du*ku);
    u+=S/ku-du-w*S;w=w*C+(1-C)/ku;
    const tmp=a*C-c*S;c=c*C+a*S;a=tmp
   }
   if(dv&&Math.abs(kv)>1e-8){
    const C=Math.cos(dv*kv),S=Math.sin(dv*kv);
    v+=S/kv-dv-w*S;w=w*C+(1-C)/kv;
    const tmp=b*C-c*S;c=c*C+b*S;b=tmp
   }
   for(let k=0;k<3;k++){
    out[l+k]=q[k]+u*x[k]+v*y[k]+w*z[k];
    out[l+3+k]=a*x[k]+b*y[k]+c*z[k];
    out[l+6+k]=rgb[k]*mesh[j+6]
   }
  }
  return destination.reserve?destination:out
 }
 function build(r,i,tinted=true,vertices=[]){
  if(!r)return vertices;
  const rgb=tinted?palette[i]:i===9?[.238,.256,.285]:i>=10?[.52,.54,.55]:i===0?[.239,.258,.287]:[.385,.407,.424];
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
 return {plus,dot,diff,unit,cross,blend,scale,read,continued,center,build}
})();
