// Five tracked uprights and the hinged outer frame. The steel between
// visible edges and the continuation into the dust are illustrative.
// See data/spire.csv for the two additional tracked upright tips.
const Spire=(()=>{
 // The turns refer to the same pair of edges in all views. Each sample
 // stores tick, pitch from vertical, bearing, joint xyz and roll in degrees.
 // Beyond 815 the recording loses the moving edge. Its descent is estimated.
 const lean=[
  [382,1,42,7.544,12.725,186,0],[474,2.2,42,8.8,8.7,186,0],
  [532,6.159,46.356,9.211,7.038,186.494,-0.001],
  [566,8.921,36.485,9.267,6.75,186.5,-0.042],
  [610,13.033,25.704,9.294,6.477,186.378,-0.089],
  [643,15.409,14.878,9.071,6.03,186.183,0.176],
  [675,17.335,0.497,8.235,5.289,186.124,1.385],
  [690,19.212,-0.573,7.342,4.977,186.228,1.993],
  [708,26.421,0.941,6.338,4.754,186.226,3.281],
  [718,31.84,-0.069,5.837,4.634,186.215,4.988],
  [731,40.223,-2.879,5.272,4.496,186.239,8.199],
  [740,46.821,-6.196,4.996,4.464,186.252,10.95],
  [746,51.909,-7.688,4.873,4.528,186.302,12.988],
  [757,63.534,-2.741,4.827,4.79,185.869,16.613],
  [766,73.093,1.838,4.793,4.906,185.204,19.037],
  [772,79.333,4.28,4.776,4.661,183.008,20.083],
  [778,85.28,4.892,4.75,3.805,180.897,20.676],
  [783,89.962,2.964,4.721,2.49,179.066,20.968],
  [789,95.221,-0.955,4.695,0.233,176.742,21.21],
  [796,100.448,-6.029,4.671,-3.019,173.856,21.46],
  [803,105.199,-11.4,4.654,-6.699,170.846,21.72],
  [810,108.761,-15.72,4.661,-10.642,167.931,21.994],
  [815,111.227,-18.672,4.665,-13.585,165.747,22.192]
 ];
 // The two adjacent knots either side of the break remain independent
 // after separation. No crosspiece spans the opening as it develops.
 const outerLevels=[241,232,222,212,202,195,187,186,185.9,177,162,141,108,71,35,0];
 function leaf(t){
  let k=0;
  while(k+2<lean.length&&t>lean[k+1][0])k++;
  const A=lean[k],B=lean[k+1],C=lean[Math.max(k-1,0)],D=lean[Math.min(k+2,lean.length-1)];
  const dur=B[0]-A[0],u=Math.min(1,Math.max(0,(t-A[0])/dur));
  const curve=i=>{
   const m=(B[i]-C[i])*dur/(B[0]-C[0]),n=(D[i]-A[i])*dur/(D[0]-A[0]);
   return A[i]+u*(m+u*((3-2*u)*(B[i]-A[i])-(2-u)*m-(1-u)*n));
  };
  return [curve(1),curve(2),curve(3),curve(4),curve(5),curve(6)];
 }
 function directions(pitch,bearing,roll){
  const rad=Math.PI/180,a=pitch*rad,b=bearing*rad,r=roll*rad;
  const s=Math.sin(a),c=Math.cos(a),dx=Math.cos(b),dy=Math.sin(b);
  const u=4.65*Math.cos(r),v=4.65*Math.sin(r);
  return [[s*dx,s*dy,c],[dy*u-c*dx*v,-dx*u-c*dy*v,s*v]];
 }
 // North projection of the slender post alongside the lower opening.
 const spurPath=[[688,7.3],[712,2.6],[730,1.3],[746,.5],[764,-1.1],[785,-1.15],[809,.5],[825,1.58],[842,1.05],[865,.56],[885,-3.4],[928,-7.2],[958,-8.1],[978,-7.2]];
 function spurX(t){
  let i=0;while(i+2<spurPath.length&&t>spurPath[i+1][0])i++;
  const [a,x]=spurPath[i],[b,y]=spurPath[i+1];
  return x+(y-x)*ramp(t,a,b);
 }
 const half=25.85;
 function inertia(t){
  const [a,b,x,y,z,r]=leaf(t),[F,G]=directions(a,b,r);
  return [x,y,z].map((v,j)=>v+half*F[j]+.5*G[j]);
 }
 const release=lean.at(-1)[0],centre=inertia(release);
 const velocity=inertia(release-.1).map((v,j)=>(centre[j]-v)*300);
 function tilted(t){
  const [a,b,x,y,z,r]=leaf(t);
  if(t<=release)return [[x,y,z],...directions(a,b,r)];
  const sec=(t-release)/30;
  // Hold the actual span as the leading end reaches grade. Thereafter
  // the other end rotates down about it and the slide comes to rest.
  const dt=Math.min(4.,sec),slip=dt/(1.+.255*dt);
  const pitch=a+14.85*dt/(1.+.21*dt);
  const phi=pitch-(pitch-90)*ramp(dt,3.42,4.);
  const [F,G]=directions(phi,b-17.58*slip,r*(1-ramp(dt,2.68,3.77)));
  const c=centre.map((v,i)=>v+velocity[i]*(i===2?dt:slip));
  c[2]=Math.max(.85+Math.abs(F[2])*half+.5*Math.abs(G[2]),c[2]-4.905*dt*dt);
  return [c.map((v,i)=>v-half*F[i]-.5*G[i]),F,G];
 }
 function sideFrame(t,a,levels,base){
  const [A,F,G]=tilted(t);
  const [,,x,y,z]=leaf(Math.min(t,766));
  const swing=ramp(t,645,779),fold=ramp(t,845,927);
  const second=ramp(t,686,739),spur=spurX(t);
  // The bank of openings beneath the flange drops ahead of the post.
  // The continuation below the visible boundary is estimated.
  const dt=Math.max(0,(t-764)/30),run=Math.min(dt,6.5);
  const fall=dt<.44?11.2*dt*dt:2.168+9.856*(dt-.44)+3.58*(dt-.44)**2;
  const baseX=14.65-2.35*swing+1.06*run;
  const baseY=9.14-2.28*swing-1.96*run;
  const idx=(4*levels.length+levels.indexOf(186))*3;
  const dx=a[idx],dy=a[idx+1],dz=a[idx+2];
  for(let j=0;j<4;j++)for(const h of outerLevels){
   const side=j%2,low=j>=2,l=h-186;
   if(!low&&h>=186){
    for(let k=0;k<3;k++)a[base++]=A[k]+l*F[k]+side*G[k];
    continue;
   }
   // Two short open bays behind the rotating one. The upper edge of
   // this return settles inwards. Feet remain in their original bays.
   const [,px,py]=CoreLayout.at(axes[5+j]);
   const root=ramp(h,101,186),bend=ramp(h,161,186);
   const drop=(dz-186)*ramp(t,762,839);
   const X=low?baseX-side*.73:side?x+second*(spur-x):x+fold*(dx+2.01);
   const Y=low?baseY-side*4.67:y+fold*(dy-3.4)-side*4.65;
   const level=h+Math.pow(h/186,1.24)*(low?-.38*side:drop+z-186);
   const rest=.76+.8*side+.61*Math.sin(h*.35);
   const slip=low?ramp(fall,h-37,h+10):0;
   const cx=px+(X-px)*root+(low?1.06:.68)*root*(1.-bend);
   const cy=py+(Y-py)*root-.32*root*(1.-bend);
   if(low&&h>=195){
    // A short inclined return passes behind the long sections. Its
    // hidden length and twist are inferred. The unused upper knots of
    // these two short axes carry it independently of the other rails.
    const angle=.03+.55*ramp(t,382,586)+.71*ramp(t,554,702)+1.81*ramp(t,672,748);
    const len=(h-195)*.785,sg=Math.sin(angle),cg=Math.cos(angle);
    const kink=Math.sin((h-195)*.069)*1.23;
    const tx=(len*sg-kink*cg)*.974,ty=(len*sg-kink*cg)*.225;
    const y0=8.63-2.04*swing-side*3.82-1.96*run;
    const z0=185.56-fall-.68*side;
    a[base++]=baseX+tx-.54*side+slip*sg*9.1;
    a[base++]=y0+ty+.23*kink;
    a[base++]=Math.max(rest,z0+len*cg+kink*sg);
   }else{
    a[base++]=cx+slip*(.08*h+3*Math.sin(.042*h));
    a[base++]=cy+slip*3.4;
    a[base++]=low?Math.max(rest,level-fall):level;
   }
  }
 }
 // The survey resolves the tips and some edges. Under the dust, use
 // the northern rows of the LERA plan as a dimensional template. This
 // correspondence is a fit to the outline, not a positive identification.
 const axes=[501,503,601,602,504,506,606,507,607];
 // Intact heights covered by this mesh, including the two inclined returns.
 // The complementary core stops at these exact cuts, with no duplicate posts.
 const tops={501:285,502:CoreLayout.z[59]+.34,503:241,504:219,505:184.93,506:231.6,
  507:185.56+35.94,508:184.68,601:241,602:230,603:212.58,604:190.01,605:179.28,
  606:228.2,607:185.56+6*3.6576};
 const ramp=(x,l,h)=>{const f=Math.min(1,Math.max(0,(x-l)/(h-l)));return f*f*(3-2*f)};
 function placeFrame(t,a,levels){
  // Follow the exposed corner flange between the two observed edges.
  // It projects through the shared post in the NW view, while keeping
  // the full height and position of the surveyed tip.
  for(let i=0;i<levels.length;i++){
   const h=levels[i],k=i*3,j=k+6*levels.length;
   const u=.42+.055*ramp(213-h,0,24)-.19*ramp(h,216,236)-.07*ramp(192-h,0,28);
   const shoulder=1.-ramp(h,233,245);
   const shift=1.-.8*ramp(h,230,238);
   a[k]+=shoulder*(u*(a[j]-a[k])-1.25*shift);
   a[k+1]+=shoulder*(u*(a[j+1]-a[k+1])+1.1*shift);
  }
  // Use the static plan inside the intact walls. At the bottom keep
  // the footings in plan while letting the observed portions move.
  let k=0;
  for(let j=0;j<axes.length;j++){
   const [,x,y]=CoreLayout.at(axes[j]);
   for(const h of j<5?levels:outerLevels){
    const stationary=j>=7&&h>=195?185.56+(h-195)*.785:h;
    const motion=ramp(t,291-.56*Math.max(0,h-186),382)*(j>=7?1:ramp(h,74,j<5?184:186));
    a[k]=x+motion*(a[k]-x);a[k+1]=y+motion*(a[k+1]-y);
    a[k+2]=stationary+motion*(a[k+2]-stationary);
    k+=3;
   }
  }
 }
 function decode(d){
  const a=d.frames;
  for(let i=1;i<a.length;i++)for(let k=0;k<a[i].length;k++)a[i][k]+=a[i-1][k];
  const size=d.levels.length;
  d.hits=d.observations.map((times,j)=>{
   const k=((3+j)*size+d.levels.indexOf(j?219:230))*3;
   return Object.fromEntries(times.map(t=>[t,[[...a[t-d.first].slice(k,k+3).map(x=>x*.01)]]]));
  });
  return d;
 }
 const cache=new WeakMap();
 function members(levels){
  if(cache.has(levels))return cache.get(levels).data;
  const data=[],profiles={};
  let seed=35874831;
  const random=()=>{seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed/4294967296};
  const rnd=(a,b)=>a+random()*(b-a);
  const index=(i,h)=>{
   const heights=i<5?levels:outerLevels;
   const base=i<5?i*levels.length:5*levels.length+(i-5)*heights.length;
   let k=0;while(k+2<heights.length&&h<heights[k+1])++k;
   return base+k+Math.max(0,Math.min(.9999,(heights[k]-h)/(heights[k]-heights[k+1])));
  };
  // A joint stores two samples on the centrelines, a weight, and a 3D offset.
  const p=(i,h,x=0,y=0,z=0,j=i,f=0)=>[index(i,h),index(j,h),f,x,y,z];
  const offset=(p,x=0,y=0,z=0)=>{
   const q=[p[0],p[1],p[2],p[3]+x,p[4]+y,p[5]+z];
   q.rest=p.rest;return q
  };
  // The offsets and mixtures below describe the exposed, already distorted
  // frame. Store the inverse plan correction per end so the same girders
  // and flanges return to their own column centres before the disturbance.
  const idAt=j=>axes[j<levels.length*5?Math.floor(j/levels.length):
    5+Math.floor((j-5*levels.length)/outerLevels.length)];
  function align(q,id){
   const a=CoreLayout.at(idAt(q[0])),b=CoreLayout.at(idAt(q[1])),c=CoreLayout.at(id);
   q.rest=[1,2].map(i=>c[i]-a[i]-(b[i]-a[i])*q[2]-q[i+2]);
   return q
  }
  const dark=[.4,.48,.56],steel=[.62,.69,.74],weather=[.61,.59,.55],edge=[.79,.81,.78];
  const main=[.96,.74,.52],short=[.48,.8,.9],upright=[.68,.83,.67],inside=[.84,.78,.61],side=[.77,.69,.81];
  const height=j=>{
   const k=Math.floor(j),q=k-5*levels.length,hs=q<0?levels:outerLevels;
   const a=(q<0?k:q)%hs.length;
   const h=hs[a]+(hs[a+1]-hs[a])*(j-k);
   return q>=2*hs.length&&h>=194.999?185.56+(h-195)*.785:h;
  };
  function rod(a,b,w,d,c,tw=0,part=Math.min(5,Math.floor(a[0]/levels.length))){
   // Keep the reference height with the moving material, including
   // after a member bends over or drops below the initial tip.
   data.push(...a,...b,w,d,tw,...c,height(a[0]),height(b[0]),part,...(a.rest||[0,0]),...(b.rest||[0,0]));
  }
  function line(verts,w,d,col,tw=0){
   const id=idAt(verts[0][0]);
   for(const v of verts)align(v,id);
   for(let i=1;i<verts.length;i++)rod(verts[i-1],verts[i],w,d,col,tw);
  }
  // Paired seams and sheared narrow flanges on the tip.
  for(const [z,drop,dx,dy] of [[282.3,4.1,-.81,-.22],[279.1,7.5,-1.0,-.46],[276,3.6,-1.13,.04],[274.5,5.9,-1.43,.2],
    [272.6,9,-.65,.5],[271.2,2.6,-.6,-.98],[269.1,3.8,.43,-.49],[266.2,4.8,-.86,.12],
    [262.5,2.5,-.47,.1],[258.2,5.4,-.9,.3],[255.2,5.5,-1.46,.48],[253.9,7.5,-1.06,-.38],
    [252.8,4.5,.42,-.44],[249.4,2.7,-.34,-.45],[246.9,3.6,-.68,.02],[243.9,4.5,.31,-.62]]){
   line([p(0,z),p(0,z-drop*.39,dx*.65,dy*.26),p(0,z-drop,dx,dy)],rnd(.09,.17),.18,steel,rnd(-.5,.5));
  }
  line([p(2,241),p(2,239,-.95,-.1),p(2,237,-1.25,.49),p(2,236,-1.01,.6)],.22,.14,edge);
  line([p(0,241),p(0,239.4,.55,-.44),p(0,237,.81,-.61),p(0,233,.38,-.74)],.25,.13,steel);
  // Bow, second fork and slivers at the broken inner edge. Leave daylight
  // between the branches as they pass one another in projection.
  const bend=(h,x=0,y=0)=>p(1,h,x,y,0,3,.24);
  line([p(1,219.2),bend(223),bend(229.3),p(1,230.2,0,.42,0,3,.6),p(3,230,.2,0),p(3,229,0,.16,0,0,.38),p(0,226.6)],.23,.16,edge);
  line([bend(229.3),bend(223.8,.08,-.6),bend(218,-.55,-.73),bend(212,-.95,.06),p(1,199,-1.33,-.8)],.24,.23,steel);
  line([p(3,230.3),p(3,228.8,.95,.09),p(3,225.45,1.8,.4),p(3,223,1.52,1.6)],.22,.17,inside);
  line([p(3,222.4),p(3,225.6,1.63,.32),p(3,227,2.92,-.33)],.35,.29,steel);
  line([p(3,229.2),p(3,227.1,.1,-.4,0,1,.41),p(1,226.3,-2.14,-1.1)],.1,.1,weather);
  line([p(1,231.9),p(1,226.7,.8,.38),p(1,222.4,.76,.1),p(1,219.4)],.15,.14,steel);
  // The northwest close-up resolves two columns of dark openings on
  // either side of a narrow, pale edge. A second view from the east
  // shows the return across the upper opening. Fit the *projections* of
  // the repeated rows while retaining the five measured tips.
  // Heights here are coordinates along the moving rails, not floor IDs.
  const palette=[steel,dark,weather,steel,edge,dark,weather];
  const pick=()=>palette[Math.floor(random()*palette.length)];
  const span=(v,lo,hi)=>Math.max(0,Math.min(1,(v-lo)/(hi-lo)));
  // Build box columns from two flange plates and two webs. Sample each
  // tier independently. The nominal plate stock comes from the model,
  // while exposed edges, splits, local folds and displacements are fitted.
  function post(at,id,top,col,part,base=0){
   const cuts=[top,...CoreLayout.z.slice(1).filter(z=>z<top-.1&&z>base+.1).reverse(),base];
   const outline=profiles[id]??=[];
   for(const h of cuts)if(outline.at(-1)?.[0]!==h)outline.push([h,at(h)]);
   for(let j=1;j<cuts.length;j++){
    const hi=cuts[j-1],lo=cuts[j],h=(hi+lo)*.5;
    const [,width,depth,flange,web]=CoreLayout.box(id,h);
    const w=width*.001,d=depth*.001,tf=flange*.001,tw=web*.001;
    const a=at(hi),b=at(lo);
    if(hi<141||id>=506&&id<=508||id>=606){
     rod(a,b,w,d,col,0,part);
     if(hi>=163)rod(offset(a,-w*.46),offset(b,-w*.46),w*.11,d*1.02,edge,.03);
     continue;
    }
    for(const sign of [-1,1]){
     const x=sign*(w-tf)*.5,y=sign*(d-1.8*tw)*.5;
     rod(offset(a,x),offset(b,x),tf,d,sign<0?col:weather,0,part);
     rod(offset(a,0,y),offset(b,0,y),w-2*tf+.002,tw,sign>0?col:dark,0,part);
     if(part===6&&sign<0)rod(offset(a,x-.55*tf,d*.36),offset(b,x-.55*tf,d*.36),.047,d*.23,zinc,.015,6);
    }
    if(j>1&&j%3===1){
     // Short seams at the plate steps, attached on both sides.
     const u=at(hi-.28);
     for(const sign of [-1,1])rod(offset(a,sign*w*.5),offset(u,sign*w*.5),.053,d*.76,dark,.03);
    }
   }
  }
  // A girder sits below its original floor. The visible portion of
  // the frame shortens slightly between the lower junction and the
  // pronounced exposed diagonal. Apply the same correction at both ends.
  const level=k=>{
   const h=CoreLayout.z[59-k];
   return h-.16-.46*ramp(h,180,202)+.16*ramp(h,222,239);
  };
  const ridge=h=>p(0,h);
  const g=CoreLayout.at(501),w=CoreLayout.at(502),e=CoreLayout.at(503);
  const ratio=(w[1]-g[1])/(e[1]-g[1]),rise=w[2]-(g[2]+ratio*(e[2]-g[2]));
  const inner=h=>align(p(0,h,-.23*span(h,140,205),rise,0,1,ratio-.056*span(h,152,201)),502);
  const near=h=>p(2,h);
  const rib=h=>p(1,h,.28,-.48,0,3,.34);
  // The nearest pair of secondary uprights is tied to the back of
  // the short bays. The upper lengths are inferred from the edge.
  function behind(j,front,back,h){
   const [,x,y]=CoreLayout.at(j),[,fx,fy]=CoreLayout.at(axes[front]);
   const [,bx,by]=CoreLayout.at(axes[back]);
   const f=.17+.51*ramp(h,160,213);
   const r=span(h,18,222);
   const dx=x-fx-(bx-fx)*f,dy=y-fy-(by-fy)*f;
   return align(p(front,h,dx*(1.-.81*r),dy*(1.-.63*r),0,back,f),j);
  }
  const next=h=>behind(603,1,3,h);
  const lower=h=>behind(604,4,3,h);
  const shadow=[.26,.33,.39],zinc=[.83,.85,.86];
  const cap=(a,b,w,d,col,tw=0)=>rod(a,b,w,d,col,tw,7);
  for(let j=0;j<axes.length;j++){
   const high=j>=7?185.56:tops[axes[j]];
   const col=[main,short,upright,inside,side,side,steel,inside,steel][j];
   if(j===5||j===6){
    post(h=>p(j,h),axes[j],high,j===5?edge:dark,j===5?9:8,186);
    post(h=>p(j,h),axes[j],186,col,5);
   }else post(h=>p(j,h),axes[j],high,col,j===0?6:Math.min(j,5));
  }
  post(inner,502,CoreLayout.z[59]+.34,steel,7);
  post(next,603,212.58,dark,8);
  post(lower,604,190.01,weather,8);
  // The upper return is split at the top. Only a small, bent strip
  // reaches above the main corner. Leave daylight around the fork.
  line([ridge(234.6),ridge(237.1),p(0,238.6,-.49,.23,0,2,.47),p(2,240.25,.09,.37)],.29,.19,edge,.41);
  line([ridge(236.1),p(0,238.,-.27,.13,0,2,.23),p(0,239.6)],.17,.28,steel,-.22);
  line([ridge(229.),p(0,228.2,-.79,.14,0,2,.63),p(0,225.6,-.66,.22,0,2,.79)],.24,.11,weather,.13);
  function girder(a,b,w,depth,strong=true){
   const thick=depth*.44;
   rod(a,b,w,depth,strong?steel:dark,-10,strong?7:8);
   if(depth>.32){
    // Flat flange and a shadow immediately under the lip.
    rod(offset(a,0,0,thick),offset(b,0,0,thick),w*1.32,.114,strong?edge:weather,-10,strong?7:8);
    rod(offset(a,0,0,-thick),offset(b,0,0,-thick),w*1.26,.098,shadow,-10,8);
   }
  }
  for(let k=-6;k<58;k++){
   const h=level(k),c=ridge(h);
   const skew=.31+.11*Math.sin(.81*k);
   const b=near(h+skew);
   if(k<0){
    // Three corners are distinguishable at the top in the east view.
    // At this height the opening is through the steel to the sky.
    girder(c,b,k===-6?.47:.32,k===-6?.53:.39,k===-6||k===-3);
    continue;
   }
   const curl=.12*Math.sin(k*.96+.6)-.21*ramp(208-h,0,22);
   const u=inner(h+curl);
   girder(u,c,.34,k===0?.49:.39);
   if(k!==0)girder(c,b,.34,k===1?.51:.42);
   else{
    // A broken end at the first bay, then a full run on the next row.
    const tab=offset(c,-.27,-.83,-.07);
    rod(c,tab,.34,.41,weather);
    rod(tab,offset(tab,.11,-.37,-.98),.18,.26,steel);
   }
   if(k===0||k===4||k===8||k===13){
    const end=k===0?ridge(h-.14):offset(c,-.27,-.21,-.18);
    const v=inner(level(k+1)+.08);
    const m=offset(v,-.63,.22,.49);
    rod(v,m,.32,.26,weather,rnd(-.15,.21));
    rod(m,end,k===0?.48:.23,k===0?.62:.19,k===0?zinc:steel,.42,k===0?6:7);
   }
   if(k>1){
    const h1=h-.22,back=p(3,h1),far=p(1,h1);
    girder(p(2,h+.17),back,.29,.36,false);
    const post=next(h1);
    girder(back,post,.29,.35,false);
    if(k!==3&&k!==5)girder(post,far,.27,.35,false);
    if(k>=8){
     girder(post,lower(h1),.29,.36,false);
     girder(lower(h1),p(4,h),.27,.3,false);
    }
    if(k!==3&&k!==8)girder(far,u,.31,.35,k<5);
    if(k>=5&&k<14&&k!==10){
     // Short torn deck tabs along the inside, away from the openings.
     const tab=offset(u,.27,-.6,-.18);
     rod(u,tab,.28,.25,weather);
     rod(tab,offset(tab,.65,-.34,-.4-.4*(k%3)),.14,.22,dark);
    }
    if(k%4===1)rod(p(3,h),p(2,level(k+1)),.21,.15,dark,.22,8);
   }
   if(k>2&&k%3!==2){
    const v=rib(h+.15),end=p(1,h-.27);
    cap(end,v,.35,.29,weather);
    if(k%4===0)rod(v,p(1,level(k+1)-.21),.26,.23,dark,-.24);
   }
   if(k>4&&k%4!==2)girder(p(4,h-.65),p(1,h-.04),.33,.42,false);
  }
  // Preserve the torn, doubled edge to the left. The frontmost tilted
  // strip ties back to the shorter of the two columns at a lower joint.
  line([inner(217.97),p(1,215.,.15,.55,0,0,.48),p(1,211.8,.65,.61,0,0,.51),
    p(1,205.2,.39,.84,0,0,.35),p(1,198.1,-.47,.43,0,0,.24),p(1,192.8,-.51,.26),p(1,187.4)],.49,.34,steel,.24);
  line([inner(214.4),p(1,208.,.29,.63,0,0,.53),rib(202.5),rib(198.4)],.28,.27,edge,.13);
  // Split flanges arc in towards the pale diagonal and continue down
  // the other side of the shorter column. Keep the rungs unobstructed.
  line([p(1,230.3),p(1,227.6,-.71,.06),p(1,222.1,-.77,.1),p(1,216.6,-.7,.57),
    p(1,213.5,.36,-.18),p(1,211.8,.53,.69),p(1,210.4,.25,.99)],.21,.43,steel,.08);
  line([p(3,226.1),p(3,223.6,1.06,.27),inner(217.88),p(1,214.8,.4,.31,0,3,.51),
    p(1,211.6,.39,.13,0,3,.34),rib(207.)],.36,.27,steel,.33);
  line([inner(213.9),p(1,208.5,.12,.71,0,0,.39),p(1,204.3,.26,.6,0,0,.4),
    p(1,199.8,.61,.62,0,0,.21),p(1,193.6,.33,.87),p(1,187.3,.15,.64)],.34,.29,weather,.17);
  line([p(2,240.5),p(2,239.3,.77,.41),p(2,235.1,.33,.26),p(2,232.7,.71,.87),
    p(2,228.6,.41,1.03),p(2,225.8,.51,.49)],.2,.31,steel,.29);
  // Ripped material immediately behind the last open bay is visible
  // in the northwest view. Carry it with both sides of the top joint.
  for(let k=0;k<17;k++){
   const h=239.9-1.23*k,side=k%3===2?0:2;
   const r=side===0?2:0,u=rnd(.18,.59);
   const a=p(side,h),b=p(side,h-rnd(.34,1.84),.24,-.17,0,r,u);
   rod(a,b,rnd(.13,.33),rnd(.09,.28),pick());
   rod(b,offset(b,.13,.4,-rnd(.33,1.85)),.12,.095,weather);
  }
  // Behind the corner, the remaining strips cluster around the uprights
  // and the rear face instead of running across every opening. Broken
  // floor edges and short hanging folds follow the same joint motion.
  const bands=[
   [0,1,215,.48,3],[2,3,217,.44,3],[1,3,215,.81,6],
   [4,1,199,1.08,7],[4,3,198,1.24,4],[3,1,210,.54,3]
  ];
  for(const [i,j,top,spread,count] of bands){
   const mid=(h,u,x,y)=>p(i,h,x,y,0,j,u);
   for(let k=0;k<count;k++){
    const u=(k+random())/count;
    const start=top-rnd(.8,9.2),thick=rnd(.23,.48),c=i===4?pick():dark;
    const x=rnd(-spread,spread),y=rnd(-spread,spread),twist=rnd(-1.1,1.1);
    let last=mid(start,u,x,y),z=start;
    const end=(k%3===0)?rnd(1,50):rnd(65,151);
    while(z>end){
     const f=span(start-z,0,36),len=z>158?rnd(3.3,7.8):rnd(7.,13.);
     const v=mid(z-len,u,x+rnd(-.28,.28)+.43*f*x,y+rnd(-.28,.23)+.6*f*y);
     rod(last,v,thick,thick*.84,c,twist+f*.74,8);
     if(z>142&&random()<.67){
      const knee=mid(z-rnd(1.,3.4),Math.min(1,u+.13),x*.9,y*.47);
      rod(last,knee,.19,.22,weather,-.27,8);
      if(random()<.66)rod(knee,v,.13,.21,dark,.42,8);
     }
     if(z>139&&random()<.47){
      const a=rnd(-1.5,1.5),b=rnd(-1.35,1.35),bend=offset(last,a*.57,b*.57,rnd(-2.,.35));
      rod(last,bend,.12,rnd(.13,.3),steel);
      rod(bend,offset(bend,a,b,rnd(-4.,.6)),rnd(.08,.18),.14,pick());
     }
     last=v;z-=len;
    }
   }
  }
  for(let i=0;i<5;i++){
   const h=[240.5,221.,241.,225.,205.5][i];
   for(let k=0;k<(i===0||i===2?19:23);k++){
    const z=h-rnd(0.,i===0||i===2?81:50),a=rnd(-Math.PI,Math.PI),l=rnd(.31,1.6),x=Math.cos(a)*l,y=Math.sin(a)*l;
    const v=p(i,z-rnd(.1,1.95),.53*x,.46*y);
    rod(p(i,z),v,.11,rnd(.13,.26),pick());
    rod(v,p(i,z-rnd(1.3,3.9),x,y),.12,rnd(.09,.19),pick());
   }
  }

  // Attached folds in the two darker, recessed strips beside the grid.
  for(let k=0;k<11;k++){
   let h=rnd(196,221),f=rnd(.12,.88),x=rnd(-.83,.7),y=rnd(-.68,.88);
   const at=(z,u)=>p(1,z,x,y,0,3,u);
   let last=at(h,f);
   while(h>151.){
    h-=rnd(2.5,6.2);
    const v=offset(at(h,f),rnd(-.47,.41),rnd(-.22,.32));
    rod(last,v,rnd(.18,.46),rnd(.23,.51),pick(),.32,8);
    if(random()<.72)rod(v,p(1,h-1.,0,0,0,3,f*.7),.12,.25,dark,.23,8);
    last=v;
   }
  }
  // The close northwest exposure resolves a silver end on the shorter
  // upright and a second, shaded edge. Both follow its measured line.
  // The individual folds and their thicknesses are illustrative.
  line([p(1,241,.12,.08),p(1,240.6,.28,.17),p(1,237.2,.25,.13),p(1,234.4,.15,.1)],.21,.15,edge,.11);
  rod(p(1,241,-.17,-.26),p(1,240.6,.11,.17),.32,.47,edge,.18);
  line([p(1,240.7,-.19,-.22),p(1,235,-.27,-.15),p(1,227.3,-.17,-.27)],.16,.26,dark,-.1);
  line([p(4,219,.13,.09),p(4,215,.28,.13),p(4,211.4,.18,.12)],.17,.17,edge);
  line([p(0,263,.13,.22),p(0,259.4,.48,.41),p(0,257.7,.63,.39),p(0,255.8,.32,.17)],.28,.21,edge,-.25);
  line([p(0,276.4,.07,.11),p(0,275.1,.6,.34),p(0,271.9,.32,.51),p(0,270,.12,.09)],.16,.25,steel,.32);
  // Narrow, kinked strips interrupt the otherwise straight upper ridge.
  for(const [h,l,x,y] of [[284.4,4.8,.39,-.05],[279.2,5.8,.52,.17],[272.,7.3,-.32,-.25],
      [268.2,3.3,.45,.47],[262.2,4.7,.46,-.18],[257.3,7.8,.43,.14],[249.,5.7,-.59,-.19],[244.3,4.8,.56,.43]]){
   line([p(0,h,.15*x,.25*y),p(0,h-.32*l,x,y),p(0,h-l,.63*x,.84*y)],.24,.15,steel,.38);
  }
  // Keep the oblique double edge, its narrow seam of sky and the much
  // lower squared-off break separate. Both faces of the bay are open.
  line([p(5,231.6),p(5,234.4,-.09,.08),p(5,237.7,-.16,.1)],.31,.34,weather);
  line([p(6,226.8),p(6,228.5,.2,-.38),p(6,229.7,.04,-.85)],.18,.11,edge);
  // Across the rotating member the north view resolves open slots.
  // Construct the web in the local basis of the pair. Even the flanges
  // rotate during the horizontal crossing and travel with it afterwards.
  const pitch=CoreLayout.z[51]-CoreLayout.z[50];
  const rail=(h,u)=>p(5,h,0,0,0,6,u);
  for(let k=0;k<=4;k++){
   const h=186.28+k*pitch;
   rod(rail(h,0),rail(h,1),.32,.28,steel,-10,7);
   for(const d of [-.19,.19])rod(rail(h+d,0),rail(h+d,1),.42,.095,d>0?edge:dark,-10,7);
   const stop=h+pitch-.25;
   rod(rail(h,-.046),rail(stop,-.046),.24,.28,edge,-10,9);
   rod(rail(h,.92),rail(stop,.92),.21,.32,dark,-10,8);
  }
  rod(rail(186.2,.063),rail(202.02,.063),.24,.22,steel,-10,9);
  for(const u of [.77,.97,1.04])rod(rail(186.21,u),rail(200.89,u),.39,.45,dark,-10,8);
  for(const h of [186.27,189.96,193.61,197.23,200.94])
   rod(rail(h,.21),rail(h+.02,1.04),.42,.52,weather,-10,7);
  // The outward rails retain their long, nearly clear spans. Short
  // flanges are attached to one edge and turn with that same member.
  for(const [i,h,u] of [[5,227.3,.15],[5,219.5,.27],[5,206,.38],[6,221.6,.21],
      [6,212.6,.28],[6,203.2,.42],[6,196.4,.24],[5,192.8,.41]]){
   const j=i===5?6:5,a=p(i,h),b=p(i,h-.12,0,0,0,j,u);
   rod(a,b,.23,.26,steel,.37);
   rod(b,p(i,h-1.6,.17,.06,0,j,u+.03),.12,.19,weather);
  }
  // Two shorter frames remain below the swinging strip. Lay out the
  // two intermediate posts in plan, then deform with their neighbors.
  const between=(n,a,b)=>{
   const [,x,y]=CoreLayout.at(n),[,x0,y0]=CoreLayout.at(axes[a]),[,x1,y1]=CoreLayout.at(axes[b]);
   const f=(x-x0)/(x1-x0),off=y-y0-f*(y1-y0);
   return h=>align(p(a,h,0,off*(1-.69*ramp(h,127,182)),0,b,f),n);
  };
  const mid=between(505,4,5),back=between(605,4,6);
  post(mid,505,184.93,weather,7);
  post(back,605,179.28,dark,8);
  const left=h=>p(7,h),other=h=>p(8,h);
  const front=h=>p(5,h),rear=h=>p(6,h);
  const returnPost=h=>align(p(7,h,-4.48-.41*Math.sin(h*.112),.23,0,8,.23),508);
  post(returnPost,508,tops[508],steel,8);
  for(let k=50;k>=2;k--){
   const h=CoreLayout.z[k]-.32;
   const a=front(h),b=rear(h-.13),u=left(h-.29),v=other(h-.71);
   const exposed=k>=43;
   if(k<47||k===48)girder(a,b,.32,.42,exposed);
   if(k<50&&k!==47)girder(u,v,.34,.4,exposed);
   // Broken ends on either side of the joint leave a narrow gap.
   if(k!==42){
    const m=returnPost(h-.64),r=offset(a,1.04,.16,-.71);
    girder(u,m,.38,k===50?.61:.43,exposed);
    girder(a,r,.29,.31,false);
    if(k<=49&&exposed){
     const diag=offset(v,-1.47,-.54,-1.24);
     rod(m,diag,.26,.31,weather,-10,7);
     rod(diag,left(h-pitch),.18,.25,dark,-10,8);
     const x=offset(m,.23,-.21,-.04);
     rod(x,offset(returnPost(h-pitch),.33,-.25,.1),.21,.19,edge,.18,7);
    }
   }
   if(k<50&&k!==46)girder(v,offset(v,-1.72,.36,-.4),.34,.37,false);
   if(k<47)girder(mid(h),a,.34,.42,exposed&&k!==46);
   if(k<49)girder(back(h-.36),b,.32,.38,false);
   if(k<49)girder(mid(h),back(h-.36),.27,.34,false);
   if(k<50&&k!==47)girder(p(4,h-.37),mid(h),.3,.38,false);
   if(k<49&&k!==45)girder(lower(h-.81),back(h-.36),.28,.35,false);
   if(k<49&&(k%3===1||k===48)){
    rod(u,offset(other(h-pitch),-.24,.28,.09),.16,.17,weather,-10,8);
    rod(b,front(h-pitch-.61),.19,.18,dark,-10,8);
   }
  }
  // Short inclined return. The opposite edge breaks away after six bays.
  const arm=(h,u)=>p(7,195+h/.785,0,0,0,8,u);
  for(let k=0;k<10;k++){
   const a=k*pitch,b=Math.min(35.94,a+pitch);
   rod(arm(a,0),arm(b,0),.47,.5,steel,-10,8);
   rod(arm(a,.075),arm(b,.075),.24,.41,weather,-10,5);
   if(k<6)rod(arm(a,1),arm(b,1),.4,.48,dark,-10,8);
   if(k<6||k===8)rod(arm(a,0),arm(a+.11,k<6?1:.34),.31,.32,dark,-10,8);
   if(k===2||k===4)rod(arm(a,.07),arm(b,1),.24,.16,steel,-10,8);
  }
  for(const [id,u,count] of [[507,0,10],[607,1,6]]){
   const head=[];
   for(let k=count;k>0;k--){
    const h=Math.min(35.94,k*pitch);
    head.push([185.56+h,arm(h,u)])
   }
   profiles[id].unshift(...head)
  }
  // Torn outer lips at the abbreviated left break, within the same bays.
  for(const [m,h,f,l] of [[7,186.15,8,.34],[8,184.57,7,.21],[7,178.28,8,.47],[5,181.3,6,.4],[8,166.78,7,.63]]){
   const at=(z,r,x=0)=>p(m,z,x,0,0,f,r);
   line([at(h,0),at(h-.27,l),at(h-1.01,l+.03,-.21),at(h-2.36,l-.01,.1)],.22,.26,weather);
  }
  const result={data:new Float32Array(data),profiles};
  cache.set(levels,result);
  return result.data
 }
 // Keep measured tips in the observation overlay. The final three
 // samples of the tall edge are diffuse and briefly turn back. In the
 // connected mesh, ease out of the last clear pose over that interval.
 function descend(d,t,a,base){
  const {frames,levels,last}=d;
  if(t<=last-3)return;
  const dt=Math.max(0,(t-last)/30);
  const anchor=frames[frames.length-4];
  const fit=ramp(t,last-3,last);
  // North zoom gives the vertical displacement to tick 1017. The
  // other two sightlines constrain the turn until the roof intervenes.
  // Below the last visible edge, extrapolate to rest at ground level.
  const speed=24.25;
  for(let k=0;k<a.length;k+=3){
   const side=(k-base)/3;
   if(side>=0&&(side>=outerLevels.length*2||outerLevels[side%outerLevels.length]>=186))continue;
   if(k<levels.length*3){
    const w=fit*ramp(levels[k/3],187,245);
    a[k]+=w*(.01*anchor[k]-.16-a[k]);
    a[k+1]+=w*(.01*anchor[k+1]-.52-a[k+1]);
    a[k+2]+=w*(.01*anchor[k+2]-1.98-a[k+2]);
   }
   if(!dt)continue;
   const height=Math.max(0,a[k+2]),w=Math.min(1,height/195);
   const stop=Math.max(0,(Math.sqrt(speed*speed+19.62*height)-speed)/9.81);
   const age=Math.min(stop,dt),over=Math.max(0,dt-stop);
   const slide=age+.36*(1-Math.exp(-over/.36));
   a[k]-=w*slide*(1.14+.99*Math.exp(-age*.79));
   a[k+1]-=w*slide*(2.06+1.88*Math.exp(-age*1.22));
   const floor=.37+w*(1.17+.78*Math.sin(.378*height+.21*a[k+1]));
   a[k+2]=Math.max(floor,height-age*(speed+4.905*age));
  }
 }
 // Use the same solved axes for the draw, its guides, and the heels of
 // attached columns. Keep the original recorded tips in the overlays.
 function state(d,t,persistent=true,target){
  const {levels,frames,first,last}=d;
  const a=target||new Float32Array(frames[0].length+12*outerLevels.length);
  const idx=Math.max(0,Math.min(t,last)-first),i=Math.floor(idx),u=idx-i;
  const left=frames[i],right=frames[Math.min(i+1,frames.length-1)];
  for(let k=0;k<left.length;k++)a[k]=(left[k]+u*(right[k]-left[k]))*.01;
  sideFrame(t,a,levels,left.length);
  placeFrame(t,a,levels);
  if(persistent)descend(d,t,a,left.length);
  return a
 }
 function profile(d,column){
  if(!cache.has(d.levels))members(d.levels);
  return cache.get(d.levels).profiles[column]
 }
 function point(axes,t,[height,j]){
  function at(i,k){
   const a=Math.floor(i),s=i-a;
   const u=axes[a*3+k],v=axes[a*3+k+3];
   return u+(v-u)*s
  }
  const f=1-ramp(t,291-.56*Math.max(0,height-186),382)*ramp(height,74,185);
  return [0,1,2].map(k=>{
   const a=at(j[0],k),b=at(j[1],k);
   return a+(b-a)*j[2]+j[k+3]+(j.rest?.[k]||0)*f
  })
 }
 function stations(d,column,t){
  const a=state(d,t);
  return profile(d,column).map(node=>point(a,t,node))
 }
 function tip(d,column,t,axes=state(d,t)){
  return point(axes,t,profile(d,column)[0])
 }
 // Five of the fifteen upper outlines have tip picks. The others
 // are connected members of the reconstruction. Do not count an
 // interpolated post as a new image detection in the trajectory view.
 function study(d,steel){
  const titles={501:'Tall upright',503:'Short upright',601:'Frame edge',602:'Inner upright',
   504:'Side prong',506:'Outer rail',606:'Rear rail',507:'Long return',607:'Short return'};
  const tracked=[501,503,601,602,504];
  const ids=[...tracked,...Object.keys(tops).map(Number).filter(id=>!tracked.includes(id))];
  return ids.map(column=>{
   const idx=tracked.indexOf(column),obs=idx<0?{}:idx<3?steel.frames[idx]:d.hits[idx-3];
   const ns=Object.keys(obs).map(Number),hi=tops[column],lo=0;
   const name=titles[column]||'Support';
   const firstSeen=ns.length?ns[0]:null;
   const side=column===506||column===606,ret=column===507||column===607;
   const start=Math.floor(291-.56*Math.max(hi-186,0));
   const points=[];
   function marker(t){
    if(!Number.isInteger(t))return tip(d,column,t);
    return points[t]??=tip(d,column,t)
   }
   let ground;
   function landing(){
    if(ground)return ground;
    // Ground event means the tip reaches its modelled settling height.
    const stopHeight=marker(1200)[2]+.04;
    let a=815,b=1200;
    while(b-a>1){
     const mid=(a+b)>>1;
     if(marker(mid)[2]<=stopHeight)b=mid;else a=mid
    }
    return ground={hit:b,stop:Math.min(1200,b+40)}
   }
   return {post:true,id:'C'+column,column,hi,lo,floor:OriginFit.floor(hi),marker,
    home:{p:marker(0)},start,join:382,firstSeen,end:ns.at(-1)??(side?815:ret?748:d.last),landing,
    seen:n=>!!obs[n],bendAt:side||ret?382:null,formed:side?783:ret?748:null,
    title:name+' · '+column,feature:side?'Turn near 186 m':ret?'Inclined return near 186 m':''}
  })
 }
 function mount(gl,program,setup,common,d){
  const {levels,frames,first,last}=d,slots=levels.length*5+4*outerLevels.length;
  const vertex='#version 300 es\n'+common+`
  layout(location=0) in vec3 jointA;
  layout(location=1) in vec3 shiftA;
  layout(location=2) in vec3 jointB;
  layout(location=3) in vec3 shiftB;
  layout(location=4) in vec3 size;
  layout(location=5) in vec3 tint;
  layout(location=6) in vec3 material;
  layout(location=7) in vec4 toPlan;
  uniform float time;
  uniform vec3 axis[${slots}];
  out vec3 N,C,world;
  out vec3 samplePoint;
  vec3 at(float v){int k=int(v);return mix(axis[k],axis[k+1],fract(v));}
  vec3 joint(vec3 j){return mix(at(j.x),at(j.y),j.z);}
  void main(){
   vec3 a=joint(jointA)+shiftA,b=joint(jointB)+shiftB;
   vec2 undo=1.-smoothstep(291.-.56*max(vec2(0.),material.xy-186.),vec2(382.),vec2(time))
    *smoothstep(vec2(74.),vec2(185.),material.xy);
   a.xy+=toPlan.xy*undo.x;b.xy+=toPlan.zw*undo.y;
   vec3 t=b-a;float len=length(t);
   t=len<.0001?vec3(0.,0.,1.):t/len;
   vec3 q=vec3(cos(size.z),sin(size.z),0.);
   if(size.z< -9.&&length(t.xy)>.02)q=normalize(vec3(-t.y,t.x,0.));
   if(abs(dot(q,t))>.96)q=abs(t.z)<.8?vec3(0.,0.,1.):vec3(1.,0.,0.);
   vec3 v=normalize(cross(t,q)),u=cross(v,t);
   int side=gl_VertexID/6,j=gl_VertexID%6;
   float s=(j==1||j==4||j==5)?1.:-1.,r=(j==2||j==3||j==5)?1.:-1.;
   vec3 x=u*(size.x*.5),y=v*(size.y*.5),z=t*(len*.5+.012);
   float sign0=(side%2==0)?1.:-1.;
   vec3 norm;world=(a+b)*.5;
   if(side<2){world+=x*sign0+y*s+z*r;norm=u;}
   else if(side<4){world+=y*sign0+x*s+z*r;norm=v;}
   else{world+=z*sign0+x*s+y*r;norm=t;}
   N=B*norm*sign0;
   C=tint;
   samplePoint=vec3(mix(material.x,material.y,(r+1.)*.5),material.z,
                    fract(17.34*jointA.x+.784*shiftA.x+shiftB.y));
   gl_Position=project(B*(world-target));
  }`;
  const fragment=`#version 300 es
  precision highp float;
  in vec3 N,C,world;
  in vec3 samplePoint;
  uniform mat3 B;
  uniform float time,inspection;
  uniform bool persistent;
  out vec4 color;
  void main(){
   vec3 n=normalize(N),l=normalize(vec3(-.56,.72,.51));
   float wrap=.34+.55*max(0.,dot(n,l))+.13*pow(1.-abs(n.z),2.);
   float spec=.22*pow(max(0.,dot(n,normalize(l+vec3(0.,0.,1.)))),19.);
   float depth=world.z+1.7*sin(.47*world.x+.43*world.y);
   float haze=(1.-smoothstep(141.,226.,depth))*.37;
   vec3 c=mix(C*wrap+spec,vec3(.5,.54,.56),haze);
   if(inspection<.5){
    // Neutral metal in the scene. The inspection view keeps its colour
    // key. The upper strip is in shadow with a few edges in raking light.
    float h=samplePoint.x;
    float outer=1.-step(.5,abs(samplePoint.y-5.));
    float top=1.-smoothstep(.1,.6,abs(samplePoint.y-1.));
    float lip=top*smoothstep(232.,240.7,h);
    float high=smoothstep(236.,268.,h);
    float seam=samplePoint.z;
    vec3 sun=B*normalize(vec3(.557,.296,.776));
    float sky=.31+.61*max(0.,dot(n,sun))+.16*(1.-abs(n.z));
    float gleam=pow(max(0.,dot(n,normalize(sun+vec3(0.,0.,1.)))),23.);
    float flank=mix(.56,1.13,seam)*(.83+.155*sin(h*1.48+seam*5.3));
    float steel=dot(C,vec3(.24,.56,.20))*flank;
    float murk=.22+.19*high+.15*(1.-smoothstep(167.,224.,depth));
    vec3 gray=vec3(.31,.35,.39);
    vec3 face=vec3(.94,.96,.98)*(steel*sky+.19*gleam+.07*seam);
    c=mix(face,gray,murk);
    c+=vec3(.66,.676,.68)*lip*(.27+.36*wrap);
    // The shorter, pale breaks on the tall edge move with it in the
    // northwest close view. Keep these on the folds, without a screen glow.
    float breaks=1.-smoothstep(.48,1.82,abs(h-258.5));
    breaks+=.51*(1.-smoothstep(.43,1.6,abs(h-272.2)));
    breaks+=.47*(1.-smoothstep(.34,1.36,abs(h-275.5)));
    float glint=(.26+.74*sky)*(.62+.38*seam);
    c+=vec3(.91,.94,.95)*(.38*breaks+.083*high)*glint;
    // Exposed narrow flanges catch the same grazing light as the fork.
    c+=outer*vec3(.98,.97,.94)*smoothstep(175.,212.,h)*(.043+.17*sky*sky+.13*gleam);
   }
   // The return faces are in shadow. The exposed lip and upper edge
   // of the crosspieces share a lighter finish in either viewing mode.
   float joint=samplePoint.y;
   if(joint>5.5){
    float ramp=.82+.18*wrap;
    float k=.42+.58*smoothstep(112.,191.,samplePoint.x);
    if(joint<6.5){
     float exposed=(1.-smoothstep(221.,241.,samplePoint.x))*(.7+.3*samplePoint.z);
     c=mix(c,vec3(.64,.67,.7)*ramp,k*.72*exposed);
    }
    else if(joint<7.5)c=mix(c,C*ramp,k*.32);
    else if(joint<8.5)c=mix(c,vec3(.095,.125,.16),k*.59);
    else {
     // A bare flange below the first four openings catches light.
     float polish=(1.-smoothstep(196.,211.,samplePoint.x))*(.77+.23*wrap);
     c=mix(c,vec3(.84,.85,.835),.72*polish);
    }
   }
   float reveal=smoothstep(380.,393.,time);
   float tail=1.-smoothstep(962.,979.,time);
   float low=mix(26.,153.,inspection);
   float alpha=persistent?1.:smoothstep(low-29.,low+24.,depth)*reveal*tail;
   if(alpha<.004)discard;
   color=vec4(c,alpha);
  }`;
  const p=program(vertex,fragment);
  const [vao,buffer]=setup([3,3,3,3,3,3,3,4]);
  const data=members(levels),a=new Float32Array(slots*3);
  gl.bindVertexArray(vao);gl.bindBuffer(gl.ARRAY_BUFFER,buffer);gl.bufferData(gl.ARRAY_BUFFER,data,gl.STATIC_DRAW);
  for(let k=0;k<8;k++)gl.vertexAttribDivisor(k,1);
  gl.bindVertexArray(null);
  return function draw(t,inspection,use,persistent){
   if(!persistent&&(t<first||t>last+.999))return;
   state(d,t,persistent,a);
   const loc=use(p);
   gl.uniform1i(loc.persistent,persistent?1:0);
   gl.uniform3fv(loc['axis[0]'],a);gl.uniform1f(loc.time,t);gl.uniform1f(loc.inspection,inspection?1:0);
   gl.enable(gl.BLEND);gl.depthFunc(gl.LEQUAL);
   gl.bindVertexArray(vao);
   gl.drawArraysInstanced(gl.TRIANGLES,0,36,data.length/25);
   gl.disable(gl.BLEND);
  };
 }
 // Continue the faint late silhouette into the cloud with density in
 // world space. The lowest visible cross-section supplies the drifting
 // centre and spread. Continuity below that section is an estimate.
 function dust(gl,program,setup,common,d){
  const vertex= '#version 300 es\n'+common+`
  layout(location=0) in vec4 seed;
  uniform float tick,amount;
  uniform vec4 foot;
  uniform vec3 root;
  out vec2 uv;
  out float density,light,depthRadius;
  void main(){
   float n=tick/30.;
   float age=smoothstep(917.,975.,tick);
   float u=fract(seed.x+(tick-950.)*.00072);
   float a=seed.y*6.2831853+.11*n;
   float v=1.-u*u;
   float top=mix(218.,226.,age);
   float h=mix(94.,top,v);
   float stage=1.-smoothstep(114.,212.,h);
   float angle=a+.45*sin(2.4*a+v*7.5+.39*n)+stage*.28*n;
   float radial=sqrt(seed.z);
   vec2 shape=mix(vec2(12.,9.),foot.zw*1.76,age)+stage*vec2(16.,13.);
   vec2 center=mix(root.xy,foot.xy,age);
   center=mix(center,vec2(-12.,3.),stage*.7);
   center+=vec2(3.4*sin(v*7.+n*.6),2.5*cos(12.*v+n*.7))*stage;
   vec2 xy=center+vec2(cos(angle),sin(angle))*shape*radial;
   float r=(1.17+seed.w*2.5)*(1.+stage*1.15);
   vec3 world=vec3(xy,h);
   float upper=1.-smoothstep(top-13.,top+1.,h);
   float lower=smoothstep(96.,130.,h);
   float base=.009+.077*(1.-smoothstep(151.,218.,h));
   float fade=mix(base,.037+.049*(1.-stage),age);
   density=amount*lower*upper*fade*(1.1-.55*radial);
   light=.8+.11*cos(angle-.3)+.13*sin(v*27.+n+seed.z)+.045*sin(a*16.);
   vec3 q=B*(world-target);
   int i=gl_VertexID;
   uv=vec2((i==1||i==4||i==5)?1.:-1.,(i==2||i==3||i==5)?1.:-1.);
   gl_Position=project(q+vec3(uv*r,0.));
   depthRadius=r/4800.;
  }`;
  const fragment=`#version 300 es
  precision highp float;
  in vec2 uv;
  in float density,light,depthRadius;
  out vec4 color;
  void main(){
   float d=1.-dot(uv,uv);if(d<=0.)discard;
   gl_FragDepth=gl_FragCoord.z-depthRadius*sqrt(d);
   color=vec4(light*vec3(.48,.56,.61),density*d*d);
  }`;
  const prog=program(vertex,fragment);
  const [vao,buf]=setup([4]);
  let seed=124968;
  const a=new Float32Array(4*3060);
  for(let i=0;i<a.length;i++){seed=(Math.imul(1664525,seed)+1013904223)>>>0;a[i]=seed/4294967296}
  gl.bindVertexArray(vao);gl.bindBuffer(gl.ARRAY_BUFFER,buf);
  gl.bufferData(gl.ARRAY_BUFFER,a,gl.STATIC_DRAW);gl.vertexAttribDivisor(0,1);gl.bindVertexArray(null);
  return (tick,use,inspection)=>{
   if(tick<459||!inspection&&tick>=1068)return;
   const u=use(prog),foot=d.foot;
   const k=Math.max(0,Math.min(foot.length-1,(tick-foot[0][0])/2)),i=Math.floor(k);
   const row=foot[i].map((x,j)=>x+(k-i)*(foot[Math.min(i+1,foot.length-1)][j]-x));
   const m=Math.min(tick,d.last)-d.first,b=d.frames[Math.floor(m)],c=d.frames[Math.ceil(m)],f=m%1;
   const root=j=>(b[j]+f*(c[j]-b[j]))*.01;
   gl.uniform4fv(u.foot,row.slice(1));gl.uniform1f(u.tick,tick);
   gl.uniform3f(u.root,root(60)+4.,root(61),root(62));
   gl.uniform1f(u.amount,Math.min(1,(tick-459)/86)*(inspection?Math.min(1,.45+Math.max(0,tick-919)/82):Math.min(1,(1068-tick)/90)));
   gl.enable(gl.BLEND);gl.depthMask(false);gl.depthFunc(gl.LEQUAL);gl.bindVertexArray(vao);
   gl.drawArraysInstanced(gl.TRIANGLES,0,6,a.length/4);
   gl.disable(gl.BLEND);gl.depthMask(true);
  };
 }

 return {decode,mount,dust,tops,members,profile,state,stations,tip,study};
})();
