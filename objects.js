// In tower coordinates. The broad fragment uses the observed grid to show the openwork.
// Widths, unobserved depth, and the short broken ends are display estimates.
const FieldParts=(()=>{
 const plus=(a,b,t=1)=>[a[0]+b[0]*t,a[1]+b[1]*t,a[2]+b[2]*t],dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2],
 diff=(a,b)=>plus(a,b,-1),scale=(a,s)=>[a[0]*s,a[1]*s,a[2]*s],
 blend=(a,b,s)=>plus(a,diff(b,a),s),unit=a=>scale(a,1/(Math.hypot(...a)||1)),
 cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
 const palette=[[.33,.82,.79],[.80,.65,1],[1.,.54,.40],[.40,.76,1.],[.98,.83,.34],[.95,.54,.77],[.57,.89,.41],[.99,.71,.46],[.55,.80,1.],[.98,.74,.48],[.73,.91,1.],[.98,.93,.74],[.81,.91,.64],[.99,.69,.35]];
 // N. The wide turning edge above the western tips in ABC Dub 2 and
 // 5 Penn Plaza. The BBC and the oblique northwest view constrain depth
 // over the overlap. Endpoints disappear behind different parts of the
 // dust, so use the central break to move a constant-length assembly.
 // Tick, centre (m), plan yaw, left and right rise per metre, inward tilt.
 // The approach to the first visible edge and travel past the roof are estimates.
 const lipKeys=[
  [149,-28,7,352,1.57,0,0,1.53],
  [207,-51,20,335,.94,-.13,.06,.89],
  [248,-73.8,29,309,.53,-.12,-.02,.49],
  [285,-88.1,34.2,282.4,.21,-.04,-.16,.27],
  [300,-95,36.8,268.6,.12,-.07,-.17,.22],
  [312,-99.6,38.3,257.9,.054,-.17,-.14,.21],
  [321,-103,39.1,249.3,.038,-.27,-.07,.24],
  [332,-105.6,39.3,237.2,-.01,-.36,.032,.22],
  [344,-109.5,39.6,223.6,-.017,-.398,.067,.17],
  [354,-112.8,40.1,211.3,.014,-.368,.062,.137],
  [363,-115.1,40.8,199.4,.067,-.264,.051,.12],
  [374,-117.8,41.9,184.2,.21,-.117,-.011,.104],
  [384,-119.9,43.1,170.4,.325,-.033,-.065,.09],
  [393,-122.3,44.5,157.2,.38,.017,-.089,.09],
  [404,-126.9,46.1,142,.46,.134,-.121,.14],
  [416,-132.9,47.9,125.1,.52,.248,-.196,.182]
 ];
 const lipPace=43.4,lipBase=.415;
 const lipHit=416+30*(Math.sqrt(lipPace*lipPace+19.62*(125.1-lipBase))-lipPace)/9.81;
 function lipPose(n){
  let v;
  if(n>=416){
   const age=(Math.min(lipHit,n)-416)/30,c=-2.3*Math.expm1(-age/2.3);
   const a=Math.min(1,(lipHit-Math.min(n,lipHit))/27),s=a*a*(3.-2.*a);
   v=[n,-132.9-14.6*c,47.9+4.5*c,Math.max(lipBase,125.1-age*(lipPace+4.905*age)),
    .52+.15*c,(.248+.076*c)*s,(-.196-.056*c)*s,(.182+.26*c)*s];
  }else if(n<=lipKeys[0][0])v=lipKeys[0];
  else {
   const j=lipKeys.findIndex(q=>q[0]>n);
   const a=lipKeys[j-1],b=lipKeys[j],lo=lipKeys[Math.max(0,j-2)],hi=lipKeys[Math.min(lipKeys.length-1,j+1)];
   const dt=b[0]-a[0],u=(n-a[0])/dt;
   v=a.map((x,i)=>x+(b[i]-x)*u*u*(3-2*u)+dt*u*(1-u)*(
     (j===1?0:(b[i]-lo[i])/(b[0]-lo[0]))*(1-u)-(hi[i]-a[i])/(hi[0]-a[0])*u));
  }
  const [,X,Y,Z,a,l,r,b]=v,c=Math.cos(a),s=Math.sin(a),u=Math.cos(b),h=Math.sin(b);
  return [X,Y,Z,-c,s,0,-s*u,-c*u,h,l,r]
 }
 function addLip(data){
  const first=285,last=416;
  if(data.spans.length>13)return;
  data.spans.push([first,last]);data.depthUntil[13]=380;
  for(let n=data.lo;n<=last;n++){
   const row=data.frames[n-data.lo]??=Array(13).fill(null);
   const ids=n<303||n>404?[206]:n<309?[202,206,178]:n<=380?[202,206,16,178]:[202,206];
   const span=ids.length===1?0:ids.length===2?2.1:34.9;
   row[13]=n<first?null:[lipPose(n),ids,[span,null],ids.length<3?'limited':'rim'];
  }
  data.hi=last;
 }
 // Each side folds about the observed break. Preserve the distance
 // along the rail as it turns. Emission and solid geometry share this map.
 function lipPoint(q,u,v,w){
  const slope=u<0?-q[9]:q[10],c=1/Math.hypot(1,slope),s=c*slope;
  const i=u*c-w*s,j=u*s+w*c;
  const p=q.slice(0,3),x=q.slice(3,6),y=q.slice(6,9);
  return plus(plus(plus(p,x,i),y,v),cross(x,y),j);
 }
 function read(data,t,i){
  let n=Math.floor(t),a=data.frames[n-data.lo]?.[i];if(!a||t>data.spans[i][1])return;
  let b=data.frames[n+1-data.lo]?.[i],s=t-n;
  return [b?a[0].map((x,k)=>x+s*(b[0][k]-x)):a[0],a[1],a[2],a[3]]
 }
 // Outside the observed spans keep a separate estimated pose. Never
 // mutate a sampled basis or extend measurements in the inspection UI.
 // At 30 fps the centre of the narrow falling piece in CBS Dub 4
 // and WPIX Air 11 agrees closely from 197 to the first fitted rigid
 // pose at 229. The earlier orientation and emergence are estimates.
 // Keep this approach out of the measured intervals and CSV.
 const approach=[
  [140,5.17,30.62,299.57,5.33,0,0],
  [154,4.56,34.2,291.22,5.32,-.24,-.12],
  [172,3.98,40.1,277.27,5.24,-.68,.74],
  [184,4.66,43.47,266.03,5.3,-.67,1.14],
  [192,5.98,45.34,258.46,5.31,-.71,.66],
  [197,6.49,46.34,252.97,5.32,-.42,-.11],
  [202,6.74,47.11,247.04,5.18,-.2,.94],
  [207,6.95,48.2,240.68,4.12,.08,3.34],
  [212,7.46,48.67,233.97,2.37,.36,4.73],
  [217,8.87,49.14,226.88,1.28,.08,5.16],
  [222,10.36,49.38,219.55,.69,-.2,5.33]
 ];
 function approachB(data,t){
  const sample=n=>[n,...data.frames[n-data.lo][1][0]];
  const j=approach.findIndex(a=>a[0]>t);
  if(j===0)return [approach[0].slice(1),[],[0,0],'continued'];
  const k=j<0?approach.length:j,a=approach[k-1],b=approach[k]||sample(229);
  const lo=approach[k-2]||a,hi=approach[k+1]||sample(k===approach.length?231:229);
  const dt=b[0]-a[0],u=(t-a[0])/dt;
  const q=a.slice(1).map((x,i)=>{
   i++;
   const start=k===1?0:(b[i]-lo[i])/(b[0]-lo[0]);
   const end=k===approach.length?(hi[i]-b[i])/2:(hi[i]-a[i])/(hi[0]-a[0]);
   return x+(b[i]-x)*u*u*(3.-2.*u)+dt*u*(1.-u)*((1.-u)*start-u*end);
  });
  return [q,[],[0,0],'continued']
 }
 const endpoints=new WeakMap();
 function continued(data,t,i){
  if(i===1&&t<229)return approachB(data,t);
  if(i===13)return [lipPose(t),[],[0,0],'continued'];
  const [start,end]=data.spans[i],before=t<start;
  if(!before&&t<=end)return read(data,t,i);
  let cache=endpoints.get(data);
  if(!cache)endpoints.set(data,cache=[]);
  const index=2*i+Number(before);
  if(!cache[index]){
   const n=before?start:end,row=read(data,n,i);
   const pose=row[0],verts=build(row,i,false,[],true),lo=[Infinity,Infinity,Infinity],hi=lo.map(x=>-x);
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
 // The narrow reference chord is close to the low corner rather than
 // the middle of the long grille. The northern photograph and the two
 // side views show the far end higher until the grille rolls over.
 // Use the same pivot for both steel and every point it sheds.
 function panelPose(data,t,i,lead=data.assembly?.panels[i]){
  if(lead&&(lead.open||t<lead.join))return lead.pose(t);
  if(lead&&t>lead.end)return lead.landing().row(t);
  const r=continued(data,t,i);
  if(i!==9||t>=260)return r;
  const roll=Math.max(0,(t-222)/38),angle=.558*(1.-roll*roll*(3.-2.*roll));
  const q=r[0],x=unit(q.slice(3,6)),y=unit(cross(cross(x,q.slice(6,9)),x));
  const a=Math.cos(angle),b=Math.sin(angle);
  const u=plus(scale(x,a),y,b),v=plus(scale(y,a),x,-b);
  const p=plus(q.slice(0,3),diff(u,x),9.3);
  return [[...p,...u,...v,...q.slice(9)],r[1],r[2],r[3]]
 }
 function center(r,i){
  if(!r)return;
  let p=r[0];if(i===1||i===13)return p.slice(0,3);
  if(i>=9)return plus(p.slice(0,3),p.slice(6,9),i===9?.29:.31);
  return plus(plus(p.slice(0,3),p.slice(3,6),[.46,0,.54,.47,0,0,-.22,-.18,-.022][i]),p.slice(6,9),[.53,0,.035,.51,.47,.34,.41,.27,-.24][i])
 }
 // C onward have a fitted moving basis. Construct their cross sections
 // once in metres, keeping the gaps open even when seen from the side.
 const forms=[];
 function form(i,detail=false,flat=false){
  const key=(i===9&&detail?14:i)+(flat?15:0);
  if(forms[key])return forms[key];
  const out=[];
  // In the intact configuration register the continuous rails to the
  // 40-inch column pitch and the cross bands to 12-foot office floors.
  // Short cut ends retain the estimated lengths of the visible fragments.
  const pitch=1.016,level=3.6576;
  const band=(x,b)=>flat?b+level*Math.round((x-b)/level):x;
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
  if(i===13){
   // The long lower rim is visible. The depth, short ties and rear
   // return are illustrative. Split the rails at the moving knuckle.
   for(const side of [-1,1]){
    const a=side*17.9;
    member(0,0,a,0,.59,.83,0,.76,.045);
    member(0,-.19,a,-.19,.47,.13,.4,1.38,.08);
    member(0,band(3.77,0),a*.97,band(3.77,0),.49,.56,.03,.86,.07);
    member(0,band(6.25,0),a*.83,band(6.25,0),.44,.39,.08,.94,.03);
    for(let j=0;j<17;j++){
     const at=(j+.5)*(flat?pitch:1.034)*side;
     const end=j<14?6.45+.36*Math.sin(j*8.+side):4.16-.4*Math.cos(j*7.3);
     member(at,.04,flat?at:at+.15*side,flat&&j<14?end+1:end,.34,.43,0,.93,.04);
    }
   }
  }else if(i===2){
   // The NY1 view separates three long rails. The short return edges
   // and the depth of the connecting pieces are less certain.
   for(const [j,off,x0,x1] of [[0,-4.52,.46,10.2],[1,.08,.04,10.8],[2,4.45,1.1,9.7]]){
    const y=flat?(j-1)*4*pitch:off,tip=flat?y:y-.23;
    member(x0,y,x1,tip,.49,.41,0,1.03,.14);
    member(x0+.13,y,x1-.08,tip,.69,.105,.23,.89,.08);
    member(x0,y,x1-.19,tip,.59,.09,-.229,.94,.07)
   }
   for(const [off,y0,y1,w] of [[1.49,-4.9,4.58,.89],[5.29,-4.75,4.98,1.05],[9.15,-4.89,4.62,.86]]){
    const x=band(off,5.29),tip=flat?x:x+.28;
    member(x,y0,tip,y1,w,.32,-.04,.83,.24);
    member(x-.31,y0,tip-.32,y1-.13,.18,.51,-.025,1.06,.07)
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
    const [u,low,high]=uprights[j],x=flat?3.46+pitch*(j-4):u;
    const v=flat?x:x-.084*j/4,offset=flat?0:.10*Math.sin(j*2.63);
    member(x,low,v,high,.52,.57,offset,.95,.17);
    member(x-.018,low+.04,v,high-.04,.66,.092,offset+.31,1.1,.065);
    member(x,low-.018,v,high-.15,.57,.08,offset-.303,.94,.06)
   }
   for(const [j,start,end] of [[0,-1.22,8.22],[1,-1.13,8.46],[2,-1.38,8.08],[3,-.97,7.08],[4,-.93,5.06]]){
    const y=4.66+(flat?level:3.78)*j,tip=flat?y:y-.46-.12*(j%2);
    member(start,y,end,tip,1.21,.44,-.02,.83,.19,.93);
    member(start,y-.51,end+.07,tip-.51,.17,.78,.03,.97,.075)
   }
   member(2.6,band(22.13,4.66),-.13,band(22.75,4.66),.58,.39,0,.88,.15,.77);
   member(7.13,band(8.46,4.66),8.65,band(7.67,4.66),.41,.4,-.23,.95,.11,.69)
  }else if(i===4){
   // A narrow free end with a slight bend. Its upper attachment and
   // cross-section are unresolved. Keep the profile open on one face.
   const upright=(x,y,u,v,...args)=>member(flat?0:x,y,flat?0:u,v,...args);
   upright(.02,0,-.081,3.73,.53,.36,0,.94,.12,.93);
   upright(-.08,3.63,.14,6.31,.48,.39,0,.94,.035);
   upright(.14,6.21,-.17,8.56,.49,.38,0,1.0,.12,.8);
   for(const sign of [-1,1]){
    const z=sign*.212;
    upright(.02,.07,-.08,3.72,.756,.095,z,1.06,.065,.9);
    upright(-.08,3.65,.14,6.32,.70,.097,z,1.04,.022);
    upright(.14,6.24,-.17,8.45,.70,.096,z,.98,.071,.84)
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
   for(const [j,[a,b,h,z]] of [[-2.74,-3.18,3.1,.17],[-1.22,-1.46,2.7,-.04],[.41,.25,4.6,.06],[2.45,2.29,4.05,-.08]].entries()){
    const x0=flat?([0,2,3,5][j]-2.5)*pitch:a,x1=flat?x0:b;
    member(x0,.35,x1,h,.52,.47,z,.92,.19,.81);
    member(x0,.52,x1,h-.13,.62,.10,z+.24,1.08,.09,.83)
   }
   member(-3.18,flat?.24+level:2.09,2.64,flat?.24+level:2.64,.68,.45,-.01,.92,.19,.89)
  }else if(i===6){
   // G is anchored at the compact dark corner. Two transverse bands
   // are visible below it as the frame swings out of foreshortening.
   const heights=[[-.06,8.67],[.7,11.14],[1.02,12.34],[-1.25,10.8],[-1.15,9.52],[-.87,8.9]];
   heights.forEach(([top,end],j)=>{
    const x=-3.94+j*(flat?pitch:1.055),drift=[-.57,-.21,.12,.075,.21,.58][j];
    const q=flat?[[x,top,0],[x,level,0],[x,2*level,0],[x,end,0]]:[[x+.08,top,.08],[x,4.18,0],[x+.025,8.36,-.07],[x+drift,end,.23-.13*j]];
    sweep(q,.39,.46,.9,.106);
    sweep(q.map(([x,y,z])=>[x,y,z-.25]),.48,.07,1.08,.049);
   });
   member(-.98,-.04,1.42,.13,1.36,.69,-.05,.78,.26);
   member(-1.08,-.62,1.06,-.57,.18,.79,-.045,1.14,.07);
   for(const [a,at,b,dz] of [[-4.34,4.18,1.61,.02],[-4.52,8.33,1.32,.11]]){
    const y=band(at,0),z=flat?0:dz;
    member(a,y,b,y+z,1.01,.43,.065,.81,.135);
    member(a-.07,y-.41,b+.09,y+z-.4,.17,.66,-.07,.98,.065)
   }
   member(-4.26,3.79,-5.03,2.64,.35,.31,-.04,1.04,.17,.67);
   member(-3.14,10.65,-.75,11.9,.52,.35,.05,.89,.14,.73)
  }else if(i===7){
   // H follows the measured bright edge. A bent return links the open
   // lower ribs to the upright wake. Its hidden ends are approximate.
   const rib=(y,reach,tip,z)=>{
    // On H unroll the hooked return around the cross band, retaining
    // the successive distances along each rib and removing the shear.
    const a=y/9.46,d=2.10*a;
    if(flat)return [[-5.14-reach,y,0],[-5.14-.686*reach,y,0],[-5.14-.34*reach,y,0],
     [-5.14,y,0],[.08,y,0],[tip,y,0]];
    return [[-5.14+d-reach*.82,y-reach*.53,z+1.76*a+.94],
     [-5.14+d-reach*.61,y-reach*.32,z+1.13*a+.52],
     [-5.14+d-reach*.32,y-reach*.11,z+.38*a+.21],
     [-5.13+d,y,z],[.08+d,y+.09*a,z-.07],[tip+d,y+.16*a,z+.04]];
   };
   for(const [y,end,tip,dz] of [[-1.04,7.91,5.16,0],[.17,8.54,5.37,.09],[1.25,10.33,5.34,.12]]){
    const p=rib(flat?pitch*Math.round(y):y,end,tip,dz);
    sweep(p,.88,.54,1.12,.15);sweep(p.map(([x,y,z])=>[x,y,z-.31]),1.03,.11,1.12,.06)
   }
   const lengths=[11.66,12.5,13.94,13.47,14.6,15.2,15.76,13.18];
   lengths.forEach((reach,j)=>{
    const p=rib(flat?(2+j)*pitch:2.29+j*1.023,reach,[5.75,5.3,5.15,5.1,5.53,5.29,5.37,5.71][j],.06+.083*Math.sin(2*j));
    sweep(p,.39,.49,.73+.024*(j%3),.13);
    sweep(p.map(([x,y,z])=>[x,y,z-.27]),.53,.08,.83,.05)
   });
   for(const at of [-4.99,-.12,4.17]){
    const x=flat?-5.14+level*Math.round((at+4.99)/4.7):at;
    member(x,-1.35,flat?x:x+2.38,9.87,.68,.44,.23,.65,.11);
    member(x-.26,-1.41,flat?x-.26:x+2.1,10.14,.15,.72,.18,.80,.05)
   }
   sweep(flat?[-1,.2,4,8.3].map(y=>[-5.14-2*level,y,.13]):[[-11.08,-4.64,.9],[-10.11,-2.58,.89],[-9.87,1.85,1.11],[-8.37,7.48,1.12]],.57,.39,.75,.19);
   member(-5.62,-1.16,-6.04,flat?-1.77:-2.85,.32,.43,.06,.89,.13,.75);
   member(flat?4.69:6.52,8.62,flat?6.66:8.79,8.8,.29,.33,.09,.94,.07,.76);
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
    if(flat)return [u,v,off];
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
     q.push(flat?[x,pitch*Math.round((y-.21)/1.04),0]:onSheet(x,y+d,.045*Math.cos(j*2.57)+(.17*Math.sin(j*4.51))*Math.pow(a,8)))
    }
    sweep(q,j===17?.49:.36,.43,.91+.08*Math.sin(j*2.39),.135);
    sweep(q.map(([x,y,z])=>[x,y,z-.24]),.44,.09,1.02,.055)
   });
   for(const [x,a,b,slant] of [[-18,-2.09,.49,.24],[-14.71,-10.45,2.76,.37],[-10.98,-11,2.79,.13],
    [-7.1,-12.26,2.74,-.27],[-3.42,-13.56,3.88,-.66],[.43,-13.56,-1.52,-.32],[.35,1.24,4.75,-.24],
    [4.16,-13.59,2.53,.28],[8.01,-13.68,1.4,.09],[12.02,-13.51,.41,.14],[16,-10.3,-.59,-.19]]){
    const q=[],count=Math.ceil((b-a)/2.);
    for(let k=0;k<=count;k++)q.push(onSheet(flat?band(x,.43):x+slant*k/count,a+(b-a)*k/count,.085));
    sweep(q,.89,.41,.73,.14);
    sweep(q.map(([x,y,z])=>[x-.34,y,z-.09]),.17,.55,.9,.06)
   }
   sweep([[-2.27,4.47,.42],[-1.54,4.96,.3],[.16,4.63,.54]],.63,.41,.74,.16);
   sweep(flat?[[12.17,-13.28,.18],[14.1,-13.05,.18],[14.34,-10.28,.18],[15.91,-10.1,.18]]:[[12.17,-13.28,2.2],[14.1,-13.05,2.92],[14.34,-10.28,2.34],[15.91,-10.1,2.49]],.56,.54,.79,.15);
  }else if(i===9&&detail){
   // The close view constrains the lower chord. The longer broken
   // parallel rails are also visible in the street and Memorial views.
   // Hold the chord in the fitted basis and fold the inner end upward.
   const along=(u,v,d=0)=>{
    if(flat)return [u,v,d];
    const a=Math.max(0,-u-7.3),b=Math.max(0,u-9.1);
    return [u+.014*a*a-.039*v,v+.11+.106*a*a+.008*b*b+.11*Math.sin(.64*u),
     d-.17-.018*u-.018*v+.018*a*a-.011*b*b+.14*Math.cos(u*.37+v*.29)];
   };
   function rail(lo,hi,v,w,k,lip=false){
    const steps=Math.ceil((hi-lo)/2.4),q=[];
    for(let s=0;s<=steps;s++){
     const u=lo+(hi-lo)*s/steps;
     q.push(flat?[u,Math.round(v/1.06)*pitch,0]:along(u,v+.071*Math.sin(.49*u+v*1.24),.06*Math.sin(2.63*v)));
    }
    sweep(q,w,lip?.82:.51,k,.16);
    sweep(q.map(([x,y,z])=>[x,y+.14,z-.29]),w+.08,.087,k*1.25,.065)
   }
   rail(-8.7,19.85,0,.58,.95,true);
   [[-12.7,21.7],[-16.5,20.63],[-18.44,22.6],[-18.1,21.62],
    [-18.83,20.8],[-17.6,16.72],[-18.37,14.25],[-17.61,10.25],
    [-15.81,5.83],[-15.28,-4.1]].forEach(([a,b],i)=>rail(a,b,1.06*(i+1),.38,.98+.1*Math.cos(i*2.4)));
   for(const [x,y0,y1] of [[-16.91,2.7,9.2],[-13.22,1.72,10.71],[-9.55,.6,10.78],[-5.75,.3,10.96],
    [-1.97,-.17,9.64],[1.76,.04,9.67],[5.63,-.33,9.74],[9.45,-.25,8.91],[13.18,-.29,7.65],[16.97,-.23,6.64],[20.58,1.02,6.04]]){
    sweep(flat?[y0,.5*(y0+y1),y1].map(y=>[band(x,1.76),y,.15]):[along(x,y0,.21),along(x-.09,.5*(y0+y1),.14),along(x+.07,y1,.15)],.77,.43,.76,.11)
   }
   sweep([along(20.9,1),along(22.6,1.38,.49),along(23.5,1.76,1.05)],.35,.38,.82,.19);
   sweep([along(-9.2,.51),along(-11.44,1.09,.2),along(-13.69,1.48,.17)],.35,.39,1,.17)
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
  return forms[key]=new Float32Array(out)
 }
 // The observed shapes are unchanged once image support starts. The
 // pre-exposure blend uses the same topology at both ends, including
 // the broken rails, so no member is swapped in at the changeover.
 const workMesh=[];
 function deform(i,detail,bend){
  const target=form(i,detail);
  if(!(bend<1)||i<2||(i>9&&i!==13)||i===9&&!detail)return target;
  const start=form(i,detail,true);
  if(bend<=0)return start;
  const m=workMesh[i]??=new Float32Array(start.length);
  for(let j=0;j<m.length;j++)m[j]=start[j]+(target[j]-start[j])*bend;
  return m
 }
 function movingFrame(q,i,rgb,out,detail,bend){
  const mesh=deform(i,detail,bend),x=unit(q.slice(3,6)),z=unit(cross(x,q.slice(6,9))),y=cross(z,x);
  if(i===8)return flexGrid(mesh,q,x,y,z,rgb,out);
  if(i===13){
   for(let j=0;j<mesh.length;j+=7){
    const u=mesh[j],m=u<0?-q[9]:q[10],c=1/Math.hypot(1,m),s=c*m;
    for(let a=0;a<=3;a+=3){
     const i=mesh[j+a]*c-mesh[j+a+2]*s,k=mesh[j+a]*s+mesh[j+a+2]*c;
     for(let t=0;t<3;t++)out.push((a?0:q[t])+i*x[t]+mesh[j+a+1]*y[t]+k*z[t]);
    }
    for(let t=0;t<3;t++)out.push(rgb[t]*mesh[j+6]);
   }
   return out;
  }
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
 function build(r,i,tinted=true,vertices=[],detail=false){
  if(!r)return vertices;
  const rgb=tinted?palette[i]:i===13?[.244,.259,.281]:i===9?[.238,.256,.285]:i>=10?[.52,.54,.55]:i===0?[.239,.258,.287]:[.385,.407,.424];
  if(i>=2)return movingFrame(r[0],i,rgb,vertices,detail,r[4]);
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
   const seat=r[5];
   function beam(s,t,w,d,tone=1,over=0){
    let dir=unit(diff(t,s)),axis=unit(cross(normal,dir));
    const ring=(p,ww,dd,cut)=>[[-.88,-1],[.88,-1],[1,-.86],[1,.86],[.88,1],[-.88,1],[-1,.86],[-1,-.86]].map(([x,y])=>plus(plus(plus(p,axis,x*ww*.5),normal,y*dd*.5),dir,cut*x));
    loft([ring(s,w,d,over),ring(t,w,d,-over*.31)],tone)
   }
   if(seat){
    for(const [start,end,width,depth] of seat.stockRails){
     beam(OriginFit.point(seat.m,start),OriginFit.point(seat.m,end),width,depth,.96)
    }
    return vertices
   }
   // The archived silhouette-only comparison retains its original envelope.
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
   let dir=unit(u),side=unit(cross(dir,v.length?v:[0,1,0])),axis=cross(side,dir);
   const ring=(k,w,h,off)=>[[-1,-.58],[-.72,-1],[.8,-1],[1,-.73],[1,.62],[.57,1],[-.68,1],[-1,.52]].map(([x,y])=>plus(plus(plus(a,u,k),side,x*w+off),axis,y*h));
   loft([ring(-.5,.46,.42,0),ring(-.36,.8,.61,0),ring(.29,.82,.6,.04),ring(.49,.55,.39,.05)],1.04)
  }
  return vertices
 }
 // Sample the actual support plane at release, including after a track
 // disappears behind dust. Local coordinates here are expressed in metres.
 function basis(data,t,i,lead){
  const q=panelPose(data,t,i,lead)[0],x=unit(q.slice(3,6)),z=unit(cross(x,i===1&&q.length<9?[0,1,0]:q.slice(6,9)));
  // The assembly has a rigid, orthogonal basis even on the fitted interval.
  return {p:q.slice(0,3),x,y:i===0?unit(q.slice(6,9)):cross(z,x),z};
 }
 return {plus,dot,diff,unit,cross,blend,scale,read,continued,panelPose,center,build,basis,addLip,lipPoint,lipPose,lipHit}
})();
