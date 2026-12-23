'use strict';
// Eight neighborhoods of the advancing lower front. Heights are measured
// on the upper edge in the image, so they are NOT ellipsoid centers.
// The descending skirt, unobserved sectors and sub-rolls are approximations.
const GroundFront=(()=>{
 const limit=x=>Math.max(0,Math.min(1,x));
 const ease=x=>(x=limit(x),x*x*(3-2*x));
 const mix=(a,b,f)=>a+f*(b-a);
 const sample=(a,b,f)=>a.slice(0,3).map((x,k)=>mix(x,b[k],f));
 const side=k=>k===0||k===1?1:k===2||k===3||k===7?-1:0;
 function at(record,n){
  const t=(n-record.first)/3,a=record.samples;
  if(t<=0)return a[0].slice(0,3);
  if(t>=a.length-1)return a[a.length-1].slice(0,3);
  const i=Math.floor(t);return sample(a[i],a[i+1],t-i);
 }
 function mark(record,n){
  const i=Math.round((n-record.first)/3);
  if(!record.samples[i]?.[3])return null;
  return record.samples[i];
 }
 // First and second spread radii, release tick, and estimated start
 // inside the falling curtain. Unseen approach joins the observed crest.
 const path=[
  [45,53,342,70,54,39],[51,47,377,100,46,29],
  [51,46,357,-77,35,26],[36,37,356,-43,67,24],
  [30,34,374,73,74,20],[35,31,435,7,92,20],
  [36,48,403,-29,85,22],[46,44,359,-92,41,18]
 ];
 // Offsets in the ground plane of the lower layer relative to the crest.
 // The western high roll turns back east while its foot continues west.
 const slip=[[12,14],[23,10],[-21,10],[-14,15],[0,23],[9,24],[-4,22],[-24,10]];
 const motion=[[-.5,-2,4.3],[.4,-2.5,2.2],[4.9,-4.1,4.2],[6.3,-3,2.3],[1.1,-.3,4.7],[1.3,.2,2.4],[.7,.8,2.6],[1.3,.7,.2]];
 function describe(group,k,n){
  const [rx,ry,start,x0,y0,z0]=path[k],m=group.samples.length-1;
  const last=group.first+3*m,f=limit((n-start)/(group.first-start));
  let p=at(group,n);
  if(n<group.first){
   const q=at(group,group.first+24);
   const prev=[x0,y0,z0];
   p=p.map((x,j)=>{
    const v=Math.min(.75,Math.max(-.75,(q[j]-x)/24));
    const carry=(group.first-start)*v;
    return mix(prev[j],x,f*f*(3-2*f))+(x-prev[j])*.86*f*(1-f)**2-carry*f*f*(1-f);
   });
  }else if(n>last){
   const a=(1-Math.exp(-(n-last)/105))*105;
   const q=at(group,last-42);
   p=p.map((x,j)=>x+(x-q[j])*a/42);
  }
  const onset=ease((n-start)/76),grow=.48+.39*ease(f)+.27*ease((n-group.first+105)/430);
  // Roll up from the street as the foot widens. The estimated height
  // inside the curtain is the mature shoulder, not a vertical column
  // to switch on at release. Finish this well before the first sample.
  p[2]*=ease((n-start)/Math.min(94,group.first-start));
  return [...p,rx*onset*grow,ry*onset*grow,onset];
 }
 // Ellipsoid support is rasterized in a separate coarser, wider world
 // volume. It shares the camera, shadows and depth of the finer curtain.
 // Beyond the fitted interval, the ABC and WTCI skyline views constrain
 // the projected flanks. Their hidden depth and the individual turns
 // between buildings are estimates. Continue the same kernels in 3D.
 function scaleAt(n){
  const dt=Math.max(0,(n-1042)/30);
  return 1.+1.47*(1.-Math.exp(-dt/69));
 }
 function continueFront(fronts,n,add){
  const dt=(n-1042)/30,scale=scaleAt(n);
  const spread=1.-Math.exp(-dt/61),billow=1.-Math.exp(-dt/11);
  const lift=1.-Math.exp(-dt/44),settle=ease((dt-44)/56);
  const originX=-16*spread,originY=-19*spread;
  // Sub-rolls share the motion of the crest that emitted them.
  // Let smaller offsets evolve, but keep their inner edge in contact
  // even when the two sides of a ridge take different streets.
  let crown;
  const tether=ease(dt/7);
  function attached(x,y,z,u,v,w){
   const [X,Y,Z,U,V,W]=crown;
   const r=Math.hypot((x-X)/(u+U),(y-Y)/(v+V),(z-Z)/(w+W));
   const f=r>.755?tether*(1-.755/r):0;
   add(x+f*(X-x),y+f*(Y-y),z+f*(Z-z),u,v,w);
  }
  function lead(x,y,z,u,v,w){
   crown=[x,y,z,u,v,w];
   // Keep the high east lobe fed from its rising base, including
   // when the crown curls back and the low front runs out ahead.
   const tie=ease((n-1120)/732)*ease((x*scale-30)/105);
   if(tie>.01)add(x*(1-.15*tie),y*(1-.14*tie),z*(1-.16*tie),
                  u*(1+.14*tie),v,w*(1+.32*tie));
   add(x,y,z,u,v,w);
  }
  seed(fronts,1042,(x,y,z,u,v,w,role)=>{
   const r=Math.hypot(x,y),angle=Math.atan2(y,x);
   const west=ease((.5-Math.cos(angle))*.86);
   const flank=ease((r-35)/244),low=1.-ease(z/153);
   const phase=.044*x-.035*y+.026*z;
   const turn=dt*(.12+.028*Math.sin(phase))+.83*phase;
   // The far western edge clears the foreground roofs later than the
   // high rolls. Move its centre outward as it clears the skyline.
   const reach=(218+27*west)*spread+75*west*ease((dt-12)/68);
   const travel=reach*flank*(.84+.20*low);
   const toe=travel+billow*(8*Math.sin(turn)+5*Math.cos(2*phase));
   const across=billow*flank*(14*Math.sin(phase+dt*.068)+6*Math.cos(angle*4.6));
   const px=x+originX+Math.cos(angle)*toe-Math.sin(angle)*across;
   const py=y+originY+Math.sin(angle)*toe+Math.cos(angle)*across;
   // In the later aerial frames the western toe runs forward at
   // street level. Taller returns continue to rise closer to the site.
   const edge=ease((r-131)/158);
   const height=1.+lift*(.29+.17*Math.sin(phase)-edge*(.21+.43*west))-.08*settle;
   // The footprint grows by separation of the rolls. Expanding each
   // cross section by the same amount as the whole front flattened it.
   const size=1.+spread*(.44+.16*west)+.12*billow*Math.sin(turn)-.10*settle*edge;
   const depth=size*(1.-edge*west*.29*lift);
   const pz=z*height+billow*Math.min(8,z*.21,w*.17)*Math.cos(turn);
   // Normalise the expanding footprint into the existing atlas. Undo
   // the change of units on the ray, preserving the spatial detail.
   const sz=1.+.48*lift;
   route(role===1?lead:role===2?attached:add,n,px,py,pz,u*size,v*size,w*depth,x,y,scale,sz);
  });
 }
 // The windward ridge and the lower street front separate in the
 // Hoboken view. In projection the two lanes nearly coincide from
 // NewsCopter 7. Route their centres before depositing the density.
 function route(add,n,x,y,z,u,v,w,x0,y0,scale,sz){
  const dt=Math.max(0,(n-1042)/30);
  const t=ease((n-560)/605),travel=1-Math.exp(-dt/34);
  // Track each parcel by its initial bearing. The high return stays
  // inland of the WFC row. The lower one feeds north through the gap.
  const west=ease((-x0-20)/117);
  const outside=ease((-x0-129)/52)*ease((y0-37)/54);
  const turn=t*outside;
  const lift=ease((z+w-32)/114);
  const inland=west*(1-outside)*ease((155-y0)/73);
  const head=turn*(.51+.49*lift);
  x+=head*(8+84*travel);
  y+=head*(23+116*travel);
  u*=1-head*(.064+.08*travel);
  v*=1+turn*.08;
  const level=1+turn*travel*(.11+.17*lift);
  z*=level;w*=level;
  // The roof peak is still distinct after ninety seconds. A thin
  // low tongue reaches the water first, with taller rolls behind it.
  const back=inland*travel;
  x+=back*(16+33*travel)*lift;
  y-=back*(14+33*travel)*lift;
  const high=t*west*ease((z+w-112)/79)*(1-outside);
  u*=1-high*(.08+.18*travel);
  v*=1-high*.12*travel;
  // The pyramid remains clear in the late western frames. Let the
  // upper return curl behind it while the low front crosses in front.
  const late=ease((n-2040)/1310)*inland*ease((z+w-123)/82);
  x+=late*32;
  y-=late*26;
  u*=1-.17*late;
  const heel=west*(1-turn)*ease((-x-131)/109)*ease((107-y)/59);
  const shelter=1-heel*t*.66;
  z*=shelter;w*=shelter;
  add(x/scale,y/scale,z/sz,u/scale,v/scale,w/sz);
 }
 function collect(fronts,n,add){
  if(n>1042)return continueFront(fronts,n,add);
  if(n<=560)return seed(fronts,n,add);
  return seed(fronts,n,(x,y,z,u,v,w)=>route(add,n,x,y,z,u,v,w,x,y,1,1));
 }
 function seed(fronts,n,add){
  if(n<304)return;
  const seconds=n/30;
  const nodes=fronts.map((group,k)=>describe(group,k,n));
  function swell(x,y,z,a,b,c,role=0){
   if(Math.min(a,b,c)<1.35||z+c<1)return;
   add(x,y,z,a,b,c,role);
  }
  // Site area. The descending front crosses the low rolls and loses its
  // separate outline. The two sides of the exposed spire stay uneven.
  const fill=ease((n-304)/154),under=ease((n-425)/118);
  const edge=1.2+48*fill+66*under+19*ease((n-614)/344);
  const spread=fill*(82+41*under+23*ease((n-539)/409));
  swell(1,8,edge*.39,spread,spread*.96,edge*.61);
  for(let k=0;k<8;k++){
   const [x,y,h,rx,ry,on]=nodes[k];if(!on)continue;
   const [vx,vy,vz]=motion[k],[dx,dy]=slip[k];
   const a=Math.min(h*.43,(rx+ry)*.44),clock=(n-fronts[k].first)/30;
   const age=on*(.45+.55*ease((n-421)/374));
   const z=h-a-2.9*on;
   swell(x,y,z,rx,ry,a,1);
   const pull=age*(1+.20*Math.sin(.43*clock+3.11*k));
   // Roll toe below the crest, feeding into a thicker lower body.
   const base=Math.max(1,z-.31*a);
   swell(x+dx*pull,y+dy*pull,base*.39,rx*1.15,ry*1.21,base*.74);
   swell(x+on*(dx*.23-x*.24),y+on*(dy*.23-y*.24),z*.43,rx*1.34,ry*1.27,z*.66);
   swell(x+dx*pull*.85,y+dy*pull*.85,z-a*.54,rx*1.05,ry*1.06,a*1.25);
   // The visible texture rolls up the leading face and folds back at
   // the edge. Tangential drift and lift follow regional optical flow.
   const length=Math.hypot(x,y)||1,nx=x/length,ny=y/length;
   const turn=(vx*ny-vy*nx)*clock*.011;
   for(let i=0;i<13;i++){
    const phi=i*2.39996+k*2.03+turn;
    const elevation=(i-4)*.136+.16*Math.sin(clock*.31+phi);
    const rise=elevation+Math.min(.3,vz*clock*.004);
    const w=Math.cos(rise),b=Math.sin(rise),u=Math.cos(phi),v=Math.sin(phi);
    const size=(.29+.079*Math.cos(k*6.51+i*4.83+.32*clock));
    const reach=.91+.08*Math.sin(.54*clock+3.08*i+1.34*k);
    const dr=Math.max(.69,1-.15*Math.max(b,0));
    const X=x+rx*w*u*reach*dr,Y=y+ry*w*v*reach*dr;
    const Z=z+a*(.81*b-.08*size);
    swell(X,Y,Z,rx*size,ry*size,Math.min(a*size*1.07,h-Z-3.1*on),2);
   }
   for(let j=-2;j<=2;j++){
    const phase=.45*clock+k*2.5+j*4.74;
    const shift=dx*nx+dy*ny;
    const reach=shift*age+(rx+ry)*.46;
    const width=.39+.055*Math.cos(phase*.5);
    const X=x+reach*nx+ny*rx*j*.43,Y=y+reach*ny-nx*ry*j*.43;
    const Z=z*.44+a*.13*Math.sin(phase);
    swell(X,Y,Z,rx*width,ry*width,Math.min(z*.52,a*.61));
    swell(X+nx*rx*.21,Y+ny*ry*.21,Z*.36,rx*width,ry*width,Z*.6);
   }
  }
  // Hidden intervals between measured lanes. Keep an indentation over
  // the lower near front. No observations are exported for these joins.
  for(const [a,b,gap]of [[0,1,.19],[0,4,.26],[4,5,.18],[5,6,.25],[6,3,.16],[3,2,.19],[2,7,.17],[7,6,.31]]){
   const A=nodes[a],B=nodes[b],on=Math.min(A[5],B[5]);
   if(!on)continue;
   for(let j=1;j<=3;j++){
    // The older crest feeds the intervening dust. A new lane may
    // still have no width, even when its neighbour is fully developed.
    // Move the connecting rolls out of that neighbour as the gap fills.
    const f=mix(A[5]>=B[5]?0:1,j/4,on),at=i=>mix(A[i],B[i],f);
    const u=Math.sin(f*Math.PI);
    const h=at(2)*(1-gap*u)*on;
    swell(at(0),at(1),h*.36,at(3)*.84*on,at(4)*.9*on,h*.61);
   }
  }
  // Behind the site, most ground-level boundaries are hidden by roofs
  // or earlier smoke. These strokes are inferred continuity only.
  const arc=[
   [84,63,193,120,101,371],[106,116,284,139,118,339],
   [129,86,313,151,112,342],[154,89,318,125,145,352],
   [177,100,284,105,129,376],[201,79,221,115,166,354],
   [225,79,181,128,140,364],[249,81,147,115,119,377],
   [272,74,155,97,111,366],[292,82,205,90,109,359]
  ];
  for(const [angle0,origin,dest,top,tall,start]of arc){
   const f=limit((n-start)/(1042-start)),on=ease((n-start)/80);
   if(on<.01)continue;
   const angle=(angle0+3.74*Math.sin(f*3+angle0))*Math.PI/180;
   const nx=Math.sin(angle),ny=Math.cos(angle),s=1-(1-f)**1.6;
   const r=mix(origin,dest,s),h=on*(24+ease(f*2)*(mix(top,tall,ease(f))*.85));
   // The western photograph still shows the faces of the two river
   // towers below their crowns. Hold the taller inferred rolls inland.
   const west=angle0>=224&&angle0<=292?1:0;
   for(let i=0;i<4;i++){
    const t=i/3,q=r*(.34+.66*t),w=on*(42+f*18+Math.cos(angle0+i)*6);
    const H=h*(.86+.135*Math.cos(i*2.22+angle0+f*3.33))*(1-.39*west*ease((t-.36)/.59));
    swell(q*nx,q*ny,H*.31,w,w,H*.65);
    const az=angle0+2.1*f+i*2.8;
    swell(q*nx+ny*Math.sin(az)*w*.72,q*ny-nx*Math.sin(az)*w*.72,H*.62,w*.6,w*.55,H*.42);
   }
   for(let i=0;i<5;i++){
    const q=r+on*(31+7*Math.sin(angle0*3.34+i*2.5+f*3)),a=(i-2)*22*on;
    const w=on*(25+5*Math.sin(i*4.221+angle0));
    const toe=h*(1-.68*west);
    swell(q*nx+a*ny,q*ny-a*nx,toe*.19,w,w*1.1,toe*(.27+.09*Math.sin(i*2.399+angle0+f*3)));
   }
  }
 }
 return {collect,at,mark,scaleAt};
})();
