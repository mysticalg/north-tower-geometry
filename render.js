// WebGL 2 renderer. The surface, triangular objects and feature points use
// the same world coordinates and depth buffer. Lengths are in metres.
const Graphics=(()=>{
const screenVS=`#version 300 es
void main(){vec2 p=vec2(float((gl_VertexID<<1)&2),float(gl_VertexID&2));gl_Position=vec4(p*2.-1.,0.,1.);}`;
const common=`
precision highp float;
uniform mat3 B;
uniform vec2 scale,offset;
uniform vec3 target;
uniform vec3 lens;
vec4 project(vec3 q){
 float w=1.-q.z*lens.z;
 return vec4((q.xy+q.z*lens.xy)*scale+offset*w,-q.z/2400.*w,w);
}
`;
const surfaceFS=`#version 300 es
`+common+`
precision highp sampler3D;
uniform float tick,t,blendN,stepSize,crest;
uniform vec2 res;
uniform vec3 band;
uniform vec4 frontA,frontB,westHook,westTip,westUnder,frontUnder;
uniform vec4 northPuff,northLobes[7];
uniform vec4 frameRidges[30];
uniform vec3 plumeTip,shadowTip;
uniform vec3 roofCenter;
uniform mat3 localAxis;
uniform float joinZ;
uniform int flags,probeCount;
uniform bool originalCloud;
uniform sampler2D profile,sections,outflow;
uniform sampler3D noiseMap;
uniform sampler2D sliceA,sliceB,lowA,lowB;
uniform vec4 lowGrid;
uniform vec3 lowBound;
uniform vec4 forkTip;
uniform vec4 grid;
float field(vec3 coord){
 float z=coord.z*grid.y-.5;
 float k=floor(z);
 vec2 local=clamp(coord.xy,vec2(.5/grid.x),vec2(1.-.5/grid.x));
 vec2 xy=(local+vec2(mod(k,grid.z),floor(k/grid.z)))/grid.zw;
 vec2 other=(local+vec2(mod(k+1.,grid.z),floor((k+1.)/grid.z)))/grid.zw;
 vec2 d=vec2(textureLod(sliceA,xy,0.).r,textureLod(sliceA,other,0.).r);
 if(blendN>.00001){
  vec2 b=vec2(textureLod(sliceB,xy,0.).r,textureLod(sliceB,other,0.).r);
  d=mix(d,b,blendN);
 }
 return mix(d.x,d.y,fract(z));
}
out vec4 color;
const vec3 sun=vec3(.557,.296,.776);
float noise1(vec3 p){return textureLod(noiseMap,p/64.,0.).r-.5;}
float billow(vec3 p){return textureLod(noiseMap,p/64.,0.).g-.5;}
float roll(vec3 p){
 vec3 r=p.yzx*vec3(-.57,.81,-.66)+p.zxy*vec3(.81,.66,.57);
 float b=billow(p)+.58*billow(r*2.13)+.25*billow(p.zxy*4.43);
 return b;
}
float detail(vec3 p){
 return noise1(.080*p)+.52*noise1(.18*p)+.24*noise1(.4*p)+.11*noise1(.88*p);
}
float ease(float k){k=clamp(k,0.,1.);return k*k*(3.-2.*k);}
float unionD(float a,float b,float k){float h=max(k-abs(a-b),0.)/k;return min(a,b)-h*h*k*.25;}
float block(vec2 xy){
 vec2 q=abs(xy);
 return max(max(q.x,q.y)-31.75,(q.x+q.y-61.4)*.7071);
}
vec3 upper(vec3 p){
 return localAxis*(p-roofCenter);
}
float tower(vec3 p){
 float z=joinZ-max(0.,t-14.)*44.;
 float spine=max(block(p.xy),max(-p.z,p.z-z));
 if(tick>=175.)return spine;
 vec3 q=upper(p);
 float roof=max(block(q.xy),abs(q.z+26.6)-26.6);
 float antenna=max(length(q.xy)-mix(1.59,.93,smoothstep(3.,94.,q.z))+.68*smoothstep(99.6,100.5,q.z),abs(q.z-54.6)-55.13);
 // End the display in the same order in which features disappear. The
 // smoke hides the lower band well before the upper tip is lost.
 float bottom=mix(-54.,6.,smoothstep(109.,138.,tick))+106.*smoothstep(122.,174.,tick);
 return min(spine,max(min(roof,antenna),bottom-q.z));
}
// Refine the coarse ray-march hit on the façade. Starting the ribs at the
// march threshold made straight lines wobble as the foreground dust moved.
// Return distance into the wall and the resolved exterior and reveal masks.
vec3 wallHit(vec3 q,vec3 eye){
 bool side=abs(q.x)>abs(q.y);
 vec2 a=side?q.xy:q.yx,dir=side?eye.xy:eye.yx;
 float along=dir.x*sign(a.x);
 if(along<.015||abs(a.x)<31.42)return vec3(0.,.5,0.);
 float base=(abs(a.x)-31.75)/along;
 float across=a.y-dir.y*base;
 if(abs(across)>29.65)return vec3(0.,.83,0.);
 // Use the measured pitch in tower coordinates. The depth of the
 // recessed glass, rib section and corner transitions are estimates.
 float pitch=1.034;
 float u=across-pitch*floor(across/pitch+.5);
 float halfWidth=.213;
 float footprint=stepSize/max(along,.18);
 float near=1.-smoothstep(.26,.92,footprint);
 float aa=clamp(.53*footprint,.009,.22);
 float solid=1.-smoothstep(halfWidth-aa,halfWidth+aa,abs(u));
 float delta=(u*dir.y>=0.?abs(u):pitch-abs(u))-halfWidth;
 float rise=.16*near/along;
 float edge=max(0.,delta)/max(abs(dir.y),.0001);
 float strip=(1.-solid)*near;
 float depth=base+strip*min(edge,rise);
 float lip=strip*smoothstep(-aa,aa,(rise-edge)*abs(dir.y))*smoothstep(.01,.09,abs(dir.y));
 return vec3(depth,mix(.51,solid,near),lip);
}
// Local plume coordinates. The long axis follows the observed upper drift.
const vec2 wind=vec2(.771625,-.636078);
vec2 windFrame(vec2 p){return vec2(dot(p,wind),dot(p,vec2(-wind.y,wind.x)));}
float both(float a,float b,float k){return -unionD(-a,-b,k);}
// Calibrated silhouettes: at each height the centre, mean support radius
// and two coefficients of azimuthal variation. The unobserved side is inferred.
float suspended(vec3 p,vec2 w,vec3 slow,vec3 fast){
 float bottom=mix(365.,110.,smoothstep(2.8,14.4,t))+21.*smoothstep(15.,21.,t);
 float envelope=max(max(bottom-p.z,p.z-582.),length(p.xy)-360.);
 if(envelope>41.)return envelope*.68;
 float loft=smoothstep(345.,466.,p.z);
 float relief=7.1*noise1(slow*.165)+10.*noise1(fast*.073);
 float h=clamp((p.z-134.+relief)*.25,0.,108.);
 vec2 uv=(vec2(h,t*15.)+.5)/vec2(218.,522.);
 vec4 sec=textureLod(sections,uv,0.)*255.;
 vec2 corr=(textureLod(sections,uv+vec2(.5,0.),0.).rg*255.-128.)*.25;
 vec2 center=sec.xy-vec2(30.,202.);
 vec2 q=p.xy-center;
 vec2 dir=q/max(length(q),.05);
 float dr=dot(vec2(dir.x*dir.x-dir.y*dir.y,2.*dir.x*dir.y),corr);
 float tangent=dot(vec2(-dir.x*dir.y*2.,dir.x*dir.x-dir.y*dir.y),corr)*2.;
 float side=length(q)-sec.z*.5-dr+.48*tangent*tangent/max(22.,sec.z*.5);
 // The upper part turns into the long plume. Its curved shoulder rolls
 // under the downwind volume and the lower end recedes behind the dust.
 float end=length(vec2(max(p.z-464.,0.),max(146.-w.x,0.)*.64))-105.;
 float d=both(side,max(end,bottom-p.z),33.);
 if(t<7.4){
  // Lofted smoke behind the roof. The sightline to the two antenna bands
  // narrows and finally closes as the shaft tilts into the smoke.
  float cap=413.-3.*smoothstep(0.,2.1,t)+9.*smoothstep(2.5,3.8,t)+26.*smoothstep(3.8,5.65,t);
  vec3 m=upper(p);
  float rim=abs(m.x-.05*m.y)-.54*m.y-4.;
  float slot=max(max(rim,-m.y-3.5),cap-p.z);
  d=both(d,-slot+3.-78.*smoothstep(5.15,7.4,t),6.);
  // Low overhang at the roof, wrapping around the exposed shaft.
  vec3 lip=vec3(p.x-4.,p.y-5.,p.z-(391.-8.*smoothstep(2.7,5.,t)));
  float shelf=length(lip*vec3(.92,1.12,1.92))-44.-5.*smoothstep(1.2,3.,t)+72.*smoothstep(3.3,6.45,t);
  d=unionD(d,shelf,7.);
 }
 // Separate supports for the short dark finger and the upper puff.
 // Avoid counting their visible outline twice as the back of the plume.
 float reveal=smoothstep(5.6,7.7,t)*(1.-smoothstep(11.,15.6,t));
 if(reveal>.001){
  float low=smoothstep(259.,325.,p.z)*(1.-smoothstep(367.,399.,p.z));
  float rim=max(dot(p.xy,vec2(-.917,.398))+4.,dot(p.xy,vec2(-.996,-.086))-13.);
  d=both(d,rim-(1.-low*reveal)*86.,14.);
 }
 if(d<31.){
  // Broad rolls affect the silhouette. Finer relief is attached to each
  // moving layer to keep the edges coherent in slow motion.
  float lower=loft>.999?0.:roll(slow*.192)*16.+detail(slow*.72)*6.9;
  float upper=loft<.001?0.:roll(fast*.131)*24.5+detail(fast*.64)*7.3;
  d-=mix(lower,upper,loft);
 }
 return d*.62;
}
// The terrain under the sky line is synthesized between measured profiles.
// The rolling lobes move with the broad flow of the matched high features.
float downwind(vec3 p,vec2 w,vec3 fast){
 float bound=max(max(64.-w.x,abs(w.y)-334.),max(304.-p.z,p.z-1155.));
 if(bound>32.)return bound*.65;
 float s=w.x;
 // Warp the span of a crest slightly across its width, keeping its measured
 // central profile and avoiding extruded planar ridges when seen from above.
 s+=smoothstep(88.,540.,s)*smoothstep(9.,150.,abs(w.y+17.))*noise1(fast.zxy*.019)*74.;
 vec4 sampleAt=textureLod(outflow,(vec2(s*.25,t*5.)+.5)/vec2(404.,175.),0.)*255.;
 float top=sampleAt.x*2.65+375.,base=sampleAt.y+272.;
 float rx=sampleAt.w,rz=(top-base)*.5;
 float left=w.y-(sampleAt.z-128.);
 float up=p.z-(base+rz);
 float distanceAlong=clamp((s-130.)*.001,0.,1.);
 vec2 v=vec2(left,up)/vec2(rx,rz);
 float d=(length(v)-1.)*min(rx,rz);
 // Curved in both directions at the neck. The terminal extent is unknown.
 float end=length(vec2(max(185.-s,0.)*.90,max(p.z-503.-max(s-104.,0.)*.78,0.)*.81))-94.;
 float tail=length(vec2(max(s-1210.,0.),length(v)*365.))-394.;
 d=both(d,max(end,tail),36.);
 if(d<65.){
  vec3 local=fast+vec3(8.5*noise1(fast*.043),7.*noise1(fast.yzx*.039),12.*noise1(fast.zxy*.034));
  float broad=roll(local*.055)*72.+detail(local*.181)*30.;
  float small=roll(local.zxy*.206)*16.+detail(local*.61)*9.;
  // Control displacement near the measured upper and lower ridges.
  float rim=1.-.63*smoothstep(.29,.97,abs(v.y));
  d-=(broad*rim+small)*(1.+.35*distanceAlong);
 }
 return d*.54;
}
float plume(vec3 p){
 vec2 w=windFrame(p.xy);
 vec3 slow=p-vec3(2.04,-1.42,-1.21)*t;
 vec3 fast=p-vec3(6.17,-4.18,.23)*t;
 float stem=suspended(p,w,slow,fast);
 float rise=downwind(p,w,fast);
 return unionD(stem,rise,14.);
}

float curtain(vec3 p){
 float sx=1.+.30*smoothstep(431.,900.,t*30.);
 float outside=max(length(p.xy)-max(89.,min(t,14.)*11.+68.)*sx,max(p.z-426.,band.z-61.-p.z));
 if(outside>14.)return outside;
 vec3 uvw=clamp((vec3(p.xy/sx,p.z)/2.65+vec3(78.,78.,3.))/vec3(156.,156.,164.),vec3(.0035),vec3(.9965));
 float s=field(uvw);
 float d=max((s*255.-128.)*(2.65/34.),outside);
 float descent=max(246.94-crest,0.);
 float zcut=max(p.z-band.x+descent,band.z-p.z);
 if(t>1.77&&t<21.&&zcut<17.&&(flags&8)==0){
  vec4 width=textureLod(profile,vec2((clamp(p.z+descent,0.,450.)*.5+.5)/226.,(tick+.5)/421.),0.)*255.;
  vec2 q=p.xy+vec2(1.,1.4)*min(5.,max(0.,t-2.));
  vec4 planes=abs(vec4(dot(q,vec2(-.956,-.292)),dot(q,vec2(-.588,.809)),dot(q,vec2(.253,.967)),dot(q,vec2(.682,.731))))-width;
  float l=max(max(planes.x,planes.y),max(planes.z,planes.w));
  float f=smoothstep(1.8,6.,t);
  float side=mix(l,length(q)-dot(width,vec4(.25)),.38)+mix(4.,dot(width,vec4(.076)),f);
  float core=max(side+150.*smoothstep(17.,21.,t),zcut+mix(4.,14.,f));
  if(!originalCloud){
   // The interior descends with the lower edge. Round only the outside
   // of its foot, leaving the deep, rolling layer behind the fingers.
   float reach=max(0.,length(q)-21.);
   float interior=smoothstep(4.7,7.25,t)*(1.-smoothstep(15.,20.,t));
   float rise=interior*(.12+.23*smoothstep(24.,78.,reach))*(band.y-band.z);
   float toe=band.z+mix(4.,14.,f)+rise+.007*reach*reach;
   core=both(core,toe-p.z,7.+6.*interior);
  }
  if(core<18.)core-=detail(vec3(p.xy,(p.z-band.y)*.55)*.61)*(6.+8.*f);
  d=unionD(d,max(core,(2.23-t)*55.),3.7);
 }
 if(d<9.35){
  float mid=band.y-1.48*descent;
  float fall=smoothstep(1.8,6.,t)*(1.-smoothstep(mid-28.,mid+51.,p.z));
  // Keep the same material coordinates through the shoulder and the toe.
  // Cross-fading two independently moving patterns loses the travelling roll.
  vec3 pos=p+vec3(-.052*p.z,-.038*p.x,t*3.+fall*(321.-mid)*.47);
  float f=smoothstep(4.5,9.,t)*smoothstep(band.x-descent-7.,band.x-descent+31.,p.z);
  // Blend the two displacement fields in place so their different velocities
  // cannot stretch a noise coordinate across the top of the falling curtain.
  vec3 loft=p-vec3(5.7,-3.8,-1.6)*t;
  float lower=f>.999?0.:detail(pos*1.24)*clamp(t*.85+1.,2.,6.35)+noise1(pos*1.67)*.58;
  float upper=f<.001?0.:roll(loft*.892)*3.7+detail(loft*1.92)*2.15;
  float relief=mix(lower,upper,f);
  if(!originalCloud&&f<.999){
   // Shorten the transverse bumps as a roll divides into thin streaks.
   // Keep the original descent in the material coordinates. A smaller,
   // oblique fold gives the narrow ends longitudinal surface detail.
   float u=(band.x-descent-p.z)/max(26.,band.x-band.z);
   float taper=smoothstep(.23,.87,u)*(1.-smoothstep(15.,19.,t));
   vec3 v=vec3(pos.xy,pos.z*.65+.27*p.z);
   vec3 a=vec3(dot(v.xy,vec2(.80,.60)),dot(v.xy,vec2(-.60,.80)),v.z+.083*v.x);
   float fold=noise1(a*.183)*2.76+noise1(a*.43)*1.42+noise1(a*1.07)*.63;
   relief+=(1.-f)*((.61+.23*taper)*fold-(.085+.31*taper)*lower);
  }
  if(!originalCloud&&tick>88.&&tick<211.&&p.z<338.&&p.z>251.){
   // Resolve the small lobes at a shorter wavelength. Move their folds
   // outwards with the projecting ends instead of with the falling skirt.
   bool front=p.y>31.2&&p.x> -27.;
   vec4 a=front?frontA:westTip,b=front?frontB:westHook,c=front?frontUnder:westUnder;
   float d1=length(p-a.xyz)-1.64*a.w,d2=length(p-b.xyz)-1.75*b.w;
   float d3=length(p-c.xyz)-1.55*c.w;
   float support=max(max((1.-smoothstep(.0,4.,d1))*min(a.w,1.),
      (1.-smoothstep(.0,4.,d2))*min(b.w,1.)),(1.-smoothstep(.0,3.,d3))*min(c.w,1.));
   if(support>.002){
    vec3 v=p-(front?vec3(.44,16.,-8.1):vec3(-15.7,1.22,-6.5))*(t-4.4);
    float small=roll(v*.86)*1.47+noise1(v.yzx*2.31)*.44;
    relief=mix(relief,.33*relief+small,support);
   }
  }
  d-=relief;
  // The slender parts of the two bright streaks can be thinner than the
  // cloud atlas sampling interval. Join the original sections directly
  // in 3D, interpolated in both height and time, including the taper.
  if(!originalCloud&&(flags&8)==0&&tick>153.&&tick<252.&&p.x>17.&&p.y>5.&&p.x<92.&&p.y<81.){
   float h=(p.z-frameRidges[0].z)/3.;
   if(h>0.&&h<14.){
    int k=int(floor(h));
    float fade=smoothstep(153.,193.,tick)*(1.-smoothstep(236.,252.,tick))*
     smoothstep(.0,1.7,h)*(1.-smoothstep(11.5,14.,h));
    for(int j=0;j<2;j++){
     int q=k+15*j;
     vec4 row=mix(frameRidges[q],frameRidges[q+1],fract(h));
     float r=row.w*fade;
     float tube=length(p.xy-row.xy);
     if(tube<r+4.){
      vec3 uv=vec3(p.xy-row.xy,p.z+tick*.60);
      float ripple=roll(.62*uv)*.71+.29*noise1(uv*2.19);
      float trail=tube-r*(.88+ripple*.33)+max(0.,1.-r)*4.;
      d=unionD(d,trail,1.18);
     }
    }
   }
  }
 }
 return d;
}
// Coarser front field with no radial dome. The four samples per depth
// interpolate neighboring heights and the two enclosing time slices.
float nearSample(sampler2D atlas,vec2 u,vec2 v,float f){
 return mix(textureLod(atlas,u,0.).r,textureLod(atlas,v,0.).r,f);
}
float groundCloud(vec3 p){
 vec3 box=vec3(abs(p.xy),p.z)-lowBound;
 float outer=max(max(box.x,box.y),max(box.z,-p.z-4.));
 if(outer>19.)return outer;
 float h=clamp((p.z+8.)*lowGrid.y/260.-.5,0.,lowGrid.y-1.001);
 float k=floor(h);
 vec2 uv=clamp(p.xy/832.+.5,vec2(.5/lowGrid.x),vec2(1.-.5/lowGrid.x));
 vec2 u=(uv+vec2(mod(k,8.),floor(k/8.)))/vec2(8.,lowGrid.z);
 vec2 v=(uv+vec2(mod(k+1.,8.),floor((k+1.)/8.)))/vec2(8.,lowGrid.z);
 float a=nearSample(lowA,u,v,fract(h));
 if(lowGrid.w>.00001)a=mix(a,nearSample(lowB,u,v,fract(h)),lowGrid.w);
 float d=max((a-.5)*56.,outer);
 if(d<20.){
  float age=max(0.,t-10.13);
  float rise=smoothstep(10.15,14.,t);
  // The top rolls back while the foot spreads. Texture transport uses
  // the direction and relative speed of optical flow in each region.
  float east=smoothstep(-98.,99.,p.x);

  vec3 west=vec3(4.9,-4.1,4.2),right=vec3(-.5,-2.,4.3);
  vec3 flow=mix(west,right,east);
  vec2 radial=normalize(p.xy+vec2(.7,1.4));
  float nearWall=smoothstep(134.,220.,p.y);
  flow=mix(flow,vec3(1.,-.35,3.1),nearWall);
  float toe=1.-smoothstep(14.,112.,p.z);
  vec3 foot=vec3(radial*(13.3-.35*min(age,22.)),1.2);
  vec3 move=p-flow*(t-23.8);
  vec3 trail=p-foot*(t-21.2);
  // Cross-fade independently transported roughness at the base.
  // Warping a single noise field can stretch the grooves into long streaks.
  float body=roll(move*.19)*12.1+roll(move*.53)*4.6+detail(move*.93)*3.7;
  float ground=toe<.001?0.:roll(trail*.186)*11.8+roll(trail*.62)*5.4+detail(trail*.97)*3.6;
  float folds=mix(body,ground,toe);
  float fine=detail((p-vec3(.58,-.93,2.79)*(t-20.))*1.91)*1.04;
  float warp=rise*(folds+fine+1.23);
  d-=warp;
 }
 return d*.79;
}

// This feature is smaller than one cloud voxel at onset. Evaluate its
// overlapping fitted lobes in metres, even when the main cloud is hidden.
float northTip(vec3 p,float d){
 vec3 q=p-northPuff.xyz;
 float r=northPuff.w;
 float nearD=length(q)-3.1*r-1.35;
 if(nearD>3.1)return min(d,nearD);
 float f=30.;
 float width=.27*r+.14;
 for(int k=0;k<7;k++){
  vec4 v=northLobes[k];
  f=unionD(f,length(q-v.xyz)-v.w,width);
 }
 if(f<2.2){
  // Carry the fine folds along the same path, with a smaller roll behind.
  vec3 w=q*1.47+vec3(-.53,-2.25,.75)*(t-8.4);
  f-=(roll(w)*.54+noise1(w.zxy*2.72)*.17)*min(1.,r*.51);
 }
 // Account for the ray hit threshold, especially at the first few samples.
 return unionD(d,f+.24+max(0.,.39-r)*1.12,.26+.27*r);
}
// The 13:52 build used a simple ground envelope. This is retained only
// for the reference view. The fitted fronts use groundCloud above.
float originalGround(vec3 p){
 float age=max(t-11.,0.);
 float radius=67.+age*(14.2-.16*age);
 float top=9.+106.*smoothstep(11.,21.,t)+62.*smoothstep(20.,33.,t);
 vec2 v=p.xy-vec2(1.,-1.85)*age;
 vec2 q=v*vec2(.91,1.09);
 float r=length(q);
 float f=r/max(60.,radius);
 vec2 foot=p.xy+vec2(17.,0.);
 float z0=top+smoothstep(13.,17.7,t)*(217.+8.*smoothstep(24.,34.,t)-top)*exp(-.000071*dot(foot,foot));
 float d=max(r-radius,p.z-z0+95.*f*f);
 if(d<60.){
  vec3 s=vec3(v*(150./max(80.,radius)),p.z-z0-age*.8);
  float nearAxis=smoothstep(16.,126.,length(foot));
  d+=(detail(s*.19)*36.+detail(s*.56)*18.)*(.23+nearAxis*.77)+detail(vec3(v,p.z+age)*1.37)*5.;
 }
 return d*.69;
}
float dust(vec3 p){
 if(t<1.25)return 700.;
 float d=curtain(p);
 if(originalCloud){
  if(t>11.)d=unionD(d,originalGround(p),9.+smoothstep(14.,19.,t)*11.);
  return max(d,1.8-p.z);
 }
 if(northPuff.w>.001)d=northTip(p,d);
 if(t>10.13334)d=unionD(d,groundCloud(p),4.5+smoothstep(11.,17.,t)*6.);
 return max(d,1.8-p.z);
}
vec3 scene(vec3 p){
 vec3 d=vec3(1000.);
 if((flags&1)!=0)d.x=tower(p);
 if((flags&2)!=0)d.y=dust(p);
 if((flags&4)!=0)d.z=plume(p);
 if((flags&6)==6&&p.z>169.&&p.z<399.&&t>6.2){
  // A continuous interface where the slowly moving smoke meets the
  // suspension under the bright crown. Keep the tip and its notch separate.
  float a=smoothstep(6.2,12.7,t)*smoothstep(169.,268.,p.z)*(1.-smoothstep(333.,399.,p.z));
  float f=a*(1.-smoothstep(19.,91.,length((p-plumeTip)*vec3(.94,.84,.33))));
  float joint=unionD(d.y,d.z,.001+6.1*f);
  if(d.y<d.z)d.y=joint;else d.z=joint;
 }
 return d;
}
float nearest(vec3 p){vec3 s=scene(p);return min(s.x,min(s.y,s.z));}
float puffLight(vec3 p,vec4 tip){
 float r=max(.01,tip.w);
 return (1.-smoothstep(.99*r,1.84*r+.69,length(tip.xyz-p)))*smoothstep(0.,.91,r);
}
void main(){
 vec2 screen=gl_FragCoord.xy/res*2.-1.;
 vec2 xy=(screen-offset)/scale;
 vec3 front=normalize(vec3(-lens.xy-xy*lens.z,1.))*B;
 float depthScale=dot(front,vec3(0.,0.,1.)*B);
 vec3 plane=target+vec3(xy,0.)*B;
 vec3 bg=mix(vec3(.159,.207,.242),vec3(.035,.068,.092),smoothstep(0.,1.44,length((screen-offset)*vec2(.89,1.))));
 float grain=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))-.5;
 gl_FragDepth=1.;
 color=vec4(bg+grain*.004,1.);
 if(flags==0)return;
 // Clip the ray to the whole scene in plume coordinates. The old fixed
 // near/far slab clipped the long plume when orbiting or following the crown.
 vec3 org=vec3(windFrame(plane.xy),plane.z);
 vec3 ray=vec3(windFrame(front.xy),front.z);
 vec3 invRay=sign(ray+vec3(.0000001))/max(abs(ray),vec3(.000001));
 vec3 low=(vec3(-480.,-480.,-14.)-org)*invRay;
 vec3 high=(((flags&4)!=0?vec3(1680.,480.,1160.):vec3(480.,480.,554.))-org)*invRay;
 vec3 a=min(low,high),b=max(low,high);
 float s=min(b.x,min(b.y,b.z));
 float last=max(a.x,max(a.y,a.z));
 if(s<last)return;
 vec3 scatter=vec3(0.);
 float transmission=1.;
 bool insideHaze=false;
 for(int k=0;k<196;k++){
  vec3 p=plane+front*s;
  vec3 ds=scene(p);
  float d=min(ds.x,min(ds.y,ds.z));
  // Distant silhouettes lose contrast. Integrate the diffuse end instead of
  // using an opaque end face, including when looking back toward the tower.
  float extent=dot(p.xy,wind);
  if(insideHaze&&extent>734.&&ds.z==d&&d<4.5){
   float fade=smoothstep(825.,1566.,extent);
   float thick=clamp(6.-d*.83,5.,27.);
   float a=(1.-fade)*smoothstep(-3.9,16.,-d)*thick;
   float alpha=1.-exp(-a*.0068/(.15+fade));
   vec3 local=p-vec3(6.17,-4.18,.23)*t;
   float light=.85+.36*billow(local*.061)+.18*noise1(local*.085)+.52*clamp(.002*(p.z-756.),-.56,.47);
   scatter+=transmission*alpha*vec3(.303,.379,.434)*light;
   transmission*=1.-alpha;
   if(transmission<.009)break;
   s-=thick;
   if(s<last)break;
   continue;
  }
  if(d<.29){
   bool clad=ds.x==d,gray=ds.z==d;
   float h=clad?.17:gray?clamp(1.1+stepSize,.93,4.4):clamp(.48+stepSize*.90,.53,2.38);
   if(!clad&&!gray&&tick>88.&&tick<211.&&p.z<338.&&p.z>251.)
    h*=1.-.42*(1.-smoothstep(.065,.42,stepSize));
   if(!clad&&!gray&&northPuff.w>.001&&length(p-northPuff.xyz)<northPuff.w*3.+1.)
    h*=1.-.67*(1.-smoothstep(.06,.36,stepSize));
   // Share one field evaluation between normal, ambient and shadow probes.
   // A bounded dynamic loop keeps compile times down on translating drivers.
   vec3 n=vec3(0.),search=vec3(0.);
   float ao=1.,shadow=.33;
   const vec2 e=vec2(1.,-1.);
   for(int j=0;j<probeCount;j++){
    vec3 dir=j==0?e.xyy:j==1?e.yyx:j==2?e.yxy:e.xxx;
    float u=float((j-3)*(j-3))*1.22;
    vec3 stepVec=j<4?dir*h:j<8?search*u:sun*(j==8?20.:45.);
    float oc=nearest(p+stepVec);
    if(j<4){
     n+=dir*oc;
     if(j==3){n=normalize(n+.00001);search=normalize(n*.58+sun*.75);}
    }else if(j<8)ao-=.145*clamp(1.-oc/min(u,8.1),0.,1.);
    else shadow+=(j==8?.035:.023)*oc;
   }
   shadow=clamp(shadow,.22,1.);
   float light=max(0.,dot(n,sun)),rim=1.-max(0.,dot(n,front));
   vec3 shade=mix(vec3(.245,.287,.337),vec3(1.018,.963,.846),light*(.48+.52*shadow));
   shade+=vec3(.075+.06*n.z+.112*rim*rim);
   vec3 tint=gray?vec3(.58,.70,.797):mix(vec3(.931,.755,.573),vec3(1.,.924,.805),.5+.5*n.z);
   if(!clad&&!gray){
    float age=smoothstep(5.8,10.9,t);
    float shoulder=smoothstep(232.,315.,p.z);
    float rear=(1.-smoothstep(-27.,8.,p.y))*shoulder;
    float dark=(1.-smoothstep(6.,23.,length((p-shadowTip)*vec3(1.,1.,.36))))*smoothstep(6.,7.7,t)*(1.-smoothstep(16.,20.,t));
    float cloudMix=age*(.46*rear+.27*shoulder)+.43*dark;
    tint=mix(tint,vec3(.61,.68,.72),min(.92,cloudMix));
    shade*=1.-.48*dark;
    // Directional lighting on the receding side and the two shoulders.
    // Preserve the dark gap behind the curled, bright surface in all views.
    float low=smoothstep(7.3,10.7,t)*(1.-smoothstep(262.,331.,p.z));
    float turn=smoothstep(-60.,56.,p.x);
    float litSide=1.-.39*low*(1.-turn)*(1.-smoothstep(14.,24.,t));
    float late=smoothstep(13.,22.,t);
    float rearBody=late*(1.-smoothstep(-6.,81.,p.y))*smoothstep(92.,230.,p.z);
    tint=mix(tint,vec3(.71,.78,.83),rearBody*.8);
    shade*=litSide*(1.-rearBody*.32);
    float at=p.z-forkTip.z;
    vec2 bias=vec2(-.147,-.955)*clamp(at,0.,44.);
    float spread=length(p.xy-forkTip.xy-bias);
    float fold=(1.-smoothstep(2.8+.215*max(at,0.),6.7+.25*max(at,0.),spread))*smoothstep(-4.,2.5,at)*(1.-smoothstep(21.,46.,at));
    float valley=(1.-smoothstep(16.,46.,abs(p.x+7.)))*smoothstep(47.,83.,p.y)*smoothstep(145.,190.,p.z)*(1.-smoothstep(242.,277.,p.z));
    shade*=1.-.51*valley*(1.-fold)*forkTip.w;
    tint=mix(tint,vec3(1.,.935,.802),fold*forkTip.w);
    shade+=vec3(.22,.213,.194)*fold*forkTip.w;
    if(northPuff.w>.001){
     float tip=puffLight(p,vec4(northPuff.xyz,1.48*northPuff.w));
     tint=mix(tint,vec3(.966,.92,.804),.83*tip);
     ao=mix(ao,1.,.72*tip);
     shade+=vec3(.276,.26,.242)*tip*(.94+.21*n.z-.33*light);
    }
    if(tick>88.&&tick<202.){
     // Keep light on the small projecting tips even in the shadow of the
     // larger mass. All probes are in scene metres and follow the volume.
     float pair=max(puffLight(p,frontA),puffLight(p,frontB));
     float west=max(puffLight(p,westHook),puffLight(p,westTip));
     float low=max(puffLight(p,westUnder),puffLight(p,frontUnder));
     float face=max(pair,max(.86*west,low));
     tint=mix(tint,vec3(.978,.914,.801),.72*face);
     ao=mix(ao,1.,.74*face);
     shade+=face*vec3(.26,.246,.22)*(.87+.24*n.z-.41*light);
    }
   }
   if(clad){
    vec3 q=p;
    bool moving=tick<175.&&p.z>joinZ-.3;
    vec3 viewRay=moving?localAxis*front:front;
    if(moving)q=upper(p)+vec3(0.,0.,417.);
    vec3 hit=wallHit(q,viewRay);
    q-=hit.x*viewRay;
    s-=hit.x;
    float facade=.421+.48*hit.y+.177*hit.z;
    float z=q.z;
    float stripe=min(min(abs(z-154.),abs(z-282.)),abs(z-395.));
    float tone=facade*(1.-.39*(1.-smoothstep(2.7,5.,stripe)));
    if(z>417.3){
     float bandEdge=min(abs(z-505.6),abs(z-460.1));
     tone=.15+.85*(1.-smoothstep(10.9,11.6,bandEdge));
     if(z<427.)tone=.74;
    }
    tint=mix(vec3(.36,.54,.66),vec3(.83,.90,.94),tone);
    shade=vec3((.44+.44*light)*(.52+.67*tone));
   }
   gl_FragDepth=clamp(.5-s*depthScale/4800.,0.,1.);
   vec3 lit=tint*shade*(.20+.80*ao)+vec3(.026,.039,.054);
   if(gray&&extent>742.){
    float mixIn=smoothstep(742.,1340.,extent+34.*billow(p*.085));
    scatter+=transmission*(1.-mixIn)*lit;
    transmission*=mixIn;
    if(transmission<.009)break;
    insideHaze=true;
    s-=3.;
    if(s<last)break;
    continue;
   }
   color=vec4(lit+grain*.006,1.);
   break;
  }
  s-=max(d*.765,.29);
  if(s<last)break;
 }
 color.rgb=scatter+transmission*color.rgb;
}`;
const hardVS=`#version 300 es
`+common+`
layout(location=0) in vec3 p;
layout(location=1) in vec3 normal;
layout(location=2) in vec3 tint;
out vec3 N,C;
void main(){vec3 q=B*(p-target);gl_Position=project(q);N=B*normal;C=tint;}
`;
const hardFS=`#version 300 es
precision highp float;
in vec3 N,C;
out vec4 color;
uniform bool hidden;
uniform float visibility;
void main(){
 if(visibility<1.&&fract(52.982*fract(dot(floor(gl_FragCoord.xy),vec2(.06711056,.00583715))))>=visibility)discard;
 if(hidden&&mod(gl_FragCoord.x-gl_FragCoord.y,5.)>2.6)discard;
 vec3 a=normalize(N);if(a.z<0.)a=-a;
 vec3 l=normalize(vec3(-.43,.77,.70));
 float lum=.38+.62*max(0.,dot(a,l))+.14*pow(1.-abs(a.z),3.);
 float spec=.22*smoothstep(.19,.52,C.g)*pow(max(0.,dot(a,normalize(l+vec3(0.,0.,1.)))),18.);
 color=vec4(C*lum+spec,hidden?.81:1.);
}`;
const cloudVS=`#version 300 es
`+common+`
layout(location=0) in vec3 p;
layout(location=1) in vec2 w;
uniform float radius,phase,strength,softEnd;
out float a;
void main(){
 float r=fract(52.982*fract(dot(p,vec3(.06711056,.00583715,.062973))));
 vec3 v=p+vec3(.42,.42,.86)*vec3(r-.5,fract(37.*r)-.5,fract(17.*r)-.5);
 vec3 q=B*(v-target);
 a=mix(w.x,w.y,phase)*strength*mix(1.,smoothstep(212.,226.,v.z+.94*r),softEnd);
 gl_Position=project(q);gl_PointSize=radius*(.82+.42*a);
}`;
const cloudFS=`#version 300 es
precision highp float;
in float a;
out vec4 color;
void main(){float d=length(gl_PointCoord-vec2(.5));if(d>.5)discard;color=vec4(mix(vec3(.26,.38,.46),vec3(.75,.83,.86),a),.115*a*(1.-smoothstep(.06,.5,d)));}`;

const {plus,unit,diff,cross,center,read,build}=FieldParts;
// Positions refer to the middle of the upper bright band. The local Z
// axis follows both bands while available, then the upper shaft alone.
function mastPose(scene,tick){
 const a=scene.mast,n=Math.min(tick,a.length-1),i=Math.floor(n),s=n-i;
 const r=a[i],b=a[Math.min(i+1,a.length-1)];
 const d=Math.min(28,Math.max(0,tick-n));
 const sample=r.map((x,j)=>x+(b[j]-x)*s);
 // A short extrapolation only for the final obscured transition. It is
 // excluded from the coordinates and the observation readout.
 const pin=plus(sample,[.30-.0045*d,-.37,-.745-.0023*d],d);
 const up=unit(plus(sample.slice(3,6),[.0061-.00015*d,-.0023,0],d));
 const x=unit(cross([0,1,0],up)),y=cross(up,x);
 return {pin,up,roof:plus(pin,up,-88.6),axes:[x[0],y[0],up[0],x[1],y[1],up[1],x[2],y[2],up[2]],record:a[Math.round(n)]};
}
const paints=[[.98,.72,.46],[.4,.88,.95],[.69,.91,.68],[.82,.72,1.]];
function bars(rec,i,mesh){
 if(!rec||rec[0].length<6)return;
 const line=rec[0],r=rec[5]*(i===2?.44:.53),col=paints[i];
 let prev;
 const tri=(a,b,c)=>{const n=unit(cross(diff(b,a),diff(c,a)));for(const p of [a,b,c])mesh.push(...p,...n,...col)};
 let ref=[1,0,0];
 for(let j=0;j<line.length;j+=3){
  const v=line.slice(j,j+3),s=j>0?line.slice(j-3,j):v,e=j+3<line.length?line.slice(j+3,j+6):v,axis=unit(diff(e,s));
  if(!j&&Math.abs(axis[0])>.8)ref=[0,1,0];
  const y=unit(cross(axis,ref)),x=unit(cross(y,axis)),z=r*(j?1:.9);
  const ring=[[-1,-.76],[-.76,-1],[.76,-1],[1,-.76],[1,.76],[.76,1],[-.76,1],[-1,.76]].map(([a,b])=>plus(plus(v,x,a*z),y,b*z));
  if(prev)for(let k=0;k<8;k++){let h=(k+1)%8;tri(prev[k],prev[h],ring[h]);tri(prev[k],ring[h],ring[k])}
  if(!prev||j===line.length-3)for(let k=1;k<7;k++)tri(ring[0],ring[k],ring[k+1]);
  prev=ring;
 }
}
// Rasterize the distance to every cloud kernel on all the depth slices
// touched by its support. MIN blending implements the union. The atlas
// is complete before the screen pass. No background job changes a still.
const sliceVS=`#version 300 es
precision highp float;
layout(location=0) in vec4 ball;
layout(location=1) in float slice;
layout(location=2) in vec4 toPrevious;
uniform vec2 dims;
uniform vec2 tiles;
out vec3 local;
flat out float radius;
flat out vec4 sweep;
void main(){
 float idx=float(gl_VertexID);
 vec2 vertex=vec2((idx==1.||idx==4.||idx==5.)?1.:-1.,(idx==2.||idx==3.||idx==5.)?1.:-1.);
 float pitch=413.4/dims.x;
 vec2 origin=vec2(mod(slice,tiles.x),floor(slice/tiles.x));
 float height=(slice+.5)*pitch-7.95-ball.z;
 float support=ball.w+max(toPrevious.w,0.)+9.98;
 vec3 mid=toPrevious.xyz*.5;
 float dz=max(0.,abs(height-mid.z)-abs(mid.z));
 float halfSize=sqrt(max(support*support-dz*dz,0.));
 vec2 xy=clamp(ball.xy+mid.xy+(halfSize+abs(mid.xy))*vertex,vec2(-206.7),vec2(206.7));
 vec2 uv=(origin+xy/413.4+.5)/tiles;
 local=vec3(xy-ball.xy,height);radius=ball.w;sweep=toPrevious;
 gl_Position=vec4(uv*2.-1.,0.,1.);
}`;
const sliceFS=`#version 300 es
precision highp float;
in vec3 local;
flat in float radius;
flat in vec4 sweep;
out vec4 value;
void main(){
 // Minimize distance to a sphere swept along a segment, accounting
 // for both the change in radius and the true 3D direction of travel.
 // If one end contains the other, the larger sphere is the whole union.
 float l2=dot(sweep.xyz,sweep.xyz),dr=sweep.w;
 float s=dr>0.?1.:0.;
 if(l2>dr*dr+.000001){
  float a=dot(local,sweep.xyz)/l2;
  vec3 across=local-sweep.xyz*a;
  s=clamp(a+dr*sqrt(dot(across,across)/(l2*(l2-dr*dr))),0.,1.);
 }
 float d=length(local-s*sweep.xyz)-radius-s*dr;
 float v=(128.+d*(34./2.65))/255.;
 value=vec4(clamp(v,0.,1.),0.,0.,1.);
}`;
function cloudField(gl,program,setupBuffer,scene,ridge,parts){
 scene.parts=parts;
 scene.wake=[];
 for(let k=0;k<=95;k+=5){
  const q=parts.frames[175+k-parts.lo][0][0],p=plus(plus(q,q.slice(3,6),.52),q.slice(6),.85);
  scene.wake.push([(k+175)/30,...p,6.25+.014*k]);
 }
 const max=Math.min(gl.getParameter(gl.MAX_TEXTURE_SIZE),...gl.getParameter(gl.MAX_VIEWPORT_DIMS));
 const fine=max>=5928&&!(navigator.deviceMemory<=3);
 const dim=fine?312:156,depth=fine?328:164,cols=fine?19:13,rows=Math.ceil(depth/cols);
 const w=dim*cols,h=dim*rows,pitch=413.4/dim;
 const draw=program(sliceVS,sliceFS),[vao,instance]=setupBuffer([4,1,4]),fb=gl.createFramebuffer(),slices=[];
 const keys=[-1,-1],ridges=[new Float32Array(120),new Float32Array(120)];
 gl.bindVertexArray(vao);
 for(let i=0;i<3;i++)gl.vertexAttribDivisor(i,1);
 gl.bindVertexArray(null);
 gl.bindFramebuffer(gl.FRAMEBUFFER,fb);
 for(let slot=0;slot<2;slot++){
  const tex=gl.createTexture();slices.push(tex);gl.activeTexture(gl.TEXTURE2+slot);gl.bindTexture(gl.TEXTURE_2D,tex);
  gl.texStorage2D(gl.TEXTURE_2D,1,gl.R8,w,h);
  for(const f of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER])gl.texParameteri(gl.TEXTURE_2D,f,gl.LINEAR);
  gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,tex,0);
  if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)throw Error('Insufficient graphics memory for the cloud atlas.');
 }
 gl.bindFramebuffer(gl.FRAMEBUFFER,null);
 const stride=9;
 let buf=new Float32Array(stride*150000),length=0;
 const collect=makeField(scene,ridge,1,(x,y,z,r,previous)=>{
  const dx=previous?previous[0]-x:0,dy=previous?previous[1]-y:0;
  const dz=previous?previous[2]-z:0,dr=previous?previous[3]-r:0;
  const a=Math.max(0,Math.ceil((z+7.95-r-9.98+Math.min(0,dz-dr))/pitch-.5));
  const b=Math.min(depth-1,Math.floor((z+7.95+r+9.98+Math.max(0,dz+dr))/pitch-.5));
  if(length+stride*(b-a+1)>buf.length){const tmp=new Float32Array(buf.length*2);tmp.set(buf);buf=tmp}
  for(let k=a;k<=b;k++){
   buf[length++]=x;buf[length++]=y;buf[length++]=z;buf[length++]=r;buf[length++]=k;
   buf[length++]=dx;buf[length++]=dy;buf[length++]=dz;buf[length++]=dr;
  }
 });
 function upload(n,mode=0,original=false){
  const slot=n%2;
  const key=n+(mode+(original?3:0))*2048;
  if(keys[slot]===key)return;
  length=0;collect(n,mode,ridges[slot],original);
  gl.bindFramebuffer(gl.FRAMEBUFFER,fb);
  gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,slices[slot],0);
  gl.viewport(0,0,w,h);gl.disable(gl.DEPTH_TEST);gl.disable(gl.DITHER);
  gl.clearColor(1,1,1,1);gl.clear(gl.COLOR_BUFFER_BIT);
  if(length){
   gl.useProgram(draw.p);gl.bindVertexArray(vao);
   gl.uniform2f(draw.loc.dims,dim,depth);gl.uniform2f(draw.loc.tiles,cols,rows);
   gl.bindBuffer(gl.ARRAY_BUFFER,instance);
   gl.bufferData(gl.ARRAY_BUFFER,buf.subarray(0,length),gl.STREAM_DRAW);
   gl.enable(gl.BLEND);gl.blendEquation(gl.MIN);gl.blendFunc(gl.ONE,gl.ONE);
   gl.drawArraysInstanced(gl.TRIANGLES,0,6,length/stride);
   gl.disable(gl.BLEND);gl.blendEquation(gl.FUNC_ADD);
  }
  gl.enable(gl.DITHER);gl.bindVertexArray(null);gl.bindFramebuffer(gl.FRAMEBUFFER,null);
  keys[slot]=key;
 }
 return {upload,dim,depth,cols,rows,keys,fb,slices,ridges};
}
// Lower field in site coordinates. A 3.25 m pitch leaves space for
// surrounding blocks beyond the finer suspended-cloud volume. Every
// display frame interpolates the two enclosing complete fields.
const lowVS=`#version 300 es
precision highp float;
layout(location=0) in vec3 position;
layout(location=1) in vec3 extent;
layout(location=2) in float layer;
uniform float pitch;
out vec3 q;
flat out float d0;
void main(){
 int i=gl_VertexID;
 vec2 v=vec2(i==1||i==4||i==5?1.:-1.,i==2||i==3||i==5?1.:-1.);
 vec2 cell=vec2(mod(layer,8.),floor(layer/8.));
 float scale=pitch/3.25;
 float z=(layer+.5)*pitch-8.-position.z;
 d0=min(extent.z,min(extent.x,extent.y));
 float radius=1.+29./d0;
 float s=sqrt(max(radius*radius-pow(abs(z/extent.z),2.),0.));
 vec2 xy=clamp(position.xy+v*s*extent.xy,vec2(-416.),vec2(416.));
 q=vec3(xy-position.xy,z)/extent;
 gl_Position=vec4(2.*(cell+xy/832.+.5)/vec2(8.,10./scale)-1.,0.,1.);
}`;
const lowFS=`#version 300 es
precision highp float;
in vec3 q;
flat in float d0;
out vec4 result;
void main(){
 result=vec4(clamp(.5+(length(q)-1.)*d0/56.,0.,1.),0.,0.,1.);
}`;
function lowerField(gl,program,setupBuffer,base,ground){
 const max=Math.min(gl.getParameter(gl.MAX_TEXTURE_SIZE),...gl.getParameter(gl.MAX_VIEWPORT_DIMS));
 const pitch=max>=2560&&!(navigator.deviceMemory<=3)?3.25:6.5;
 const dim=832/pitch,depth=260/pitch,cols=8,rows=depth/cols;
 const draw=program(lowVS,lowFS),[vao,buf]=setupBuffer([3,3,1]);
 gl.bindVertexArray(vao);
 for(let k=0;k<3;k++)gl.vertexAttribDivisor(k,1);
 gl.bindVertexArray(null);
 const fb=gl.createFramebuffer(),keys=[-1,-1],tex=[],bounds=[[],[]];
 gl.bindFramebuffer(gl.FRAMEBUFFER,fb);
 for(let k=0;k<2;k++){
  const t=gl.createTexture();tex.push(t);
  gl.activeTexture(gl.TEXTURE6+k);gl.bindTexture(gl.TEXTURE_2D,t);
  gl.texStorage2D(gl.TEXTURE_2D,1,gl.R8,cols*dim,rows*dim);
  for(const f of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER])gl.texParameteri(gl.TEXTURE_2D,f,gl.LINEAR);
  gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,t,0);
  if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)throw Error('Unable to draw the ground layer.');
 }
 gl.bindFramebuffer(gl.FRAMEBUFFER,null);
 let a=new Float32Array(7*38000);
 function fill(index){
  const k=index%2;
  if(keys[k]===index)return;
  let count=0;const lim=[0,0,0];
  GroundFront.collect(ground.fronts,Math.min(1042,index*3+1),(x,y,z,u,v,w)=>{
   const r=1.+29./Math.min(u,v,w);
   const start=Math.max(0,Math.ceil((z+8-w*r)/pitch-.5));
   const end=Math.min(depth-1,Math.floor((z+8+w*r)/pitch-.5));
   const need=count+7*(end-start+1);
   if(need>a.length){const t=new Float32Array(need*2);t.set(a);a=t}
   lim[0]=Math.max(lim[0],Math.abs(x)+u);lim[1]=Math.max(lim[1],Math.abs(y)+v);lim[2]=Math.max(lim[2],z+w);
   for(let l=start;l<=end;l++){
    a[count++]=x;a[count++]=y;a[count++]=z;
    a[count++]=u;a[count++]=v;a[count++]=w;a[count++]=l;
   }
  });
  gl.bindFramebuffer(gl.FRAMEBUFFER,fb);
  gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,tex[k],0);
  gl.viewport(0,0,cols*dim,rows*dim);gl.disable(gl.DEPTH_TEST);gl.disable(gl.DITHER);
  gl.clearColor(1,1,1,1);gl.clear(gl.COLOR_BUFFER_BIT);
  if(count){
   gl.useProgram(draw.p);gl.uniform1f(draw.loc.pitch,pitch);
   gl.bindVertexArray(vao);gl.bindBuffer(gl.ARRAY_BUFFER,buf);
   gl.bufferData(gl.ARRAY_BUFFER,a.subarray(0,count),gl.STREAM_DRAW);
   gl.enable(gl.BLEND);gl.blendEquation(gl.MIN);gl.blendFunc(gl.ONE,gl.ONE);
   gl.drawArraysInstanced(gl.TRIANGLES,0,6,count/7);
   gl.disable(gl.BLEND);gl.blendEquation(gl.FUNC_ADD);
  }
  gl.enable(gl.DITHER);gl.bindVertexArray(null);gl.bindFramebuffer(gl.FRAMEBUFFER,null);
  keys[k]=index;bounds[k]=lim;
 }
 function upload(t){
  if(t<=304)return;
  const f=(t-1)/3,i=Math.floor(f);
  fill(i);if(f-i>.00001)fill(i+1);
 }
 function bind(t){
  const f=Math.max(0,(t-1)/3),i=Math.floor(f),k=i%2,blend=f-i;
  gl.uniform1i(base.loc.lowA,6+k);gl.uniform1i(base.loc.lowB,7-k);
  gl.uniform4f(base.loc.lowGrid,dim,depth,rows,blend);
  const l=bounds[k],r=blend>.00001?bounds[1-k]:l;
  gl.uniform3fv(base.loc.lowBound,l.length===3?l.map((x,k)=>Math.max(x,r[k]||0)+14):[0,0,0]);
 }
 return {upload,bind};
}
// Reference roofs use their own opaque depth pass. No hidden line or
// hatching through a roof. Detail on the walls serves only as a scale cue.
const roofVS=`#version 300 es
`+common+`
layout(location=0) in vec3 pos;
layout(location=1) in vec3 normal;
layout(location=2) in float tint;
out vec3 world;
out vec3 N;
out float pigment;
void main(){
 gl_Position=project(B*(pos-target));world=pos;N=normal;pigment=tint;
}`;
const roofFS=`#version 300 es
precision highp float;
in vec3 world;
in vec3 N;
in float pigment;
out vec4 color;
void main(){
 vec3 normal=normalize(N);
 float lit=clamp(dot(normal,vec3(.557,.296,.776)),0.,1.);
 float wall=1.-smoothstep(.1,.56,abs(normal.z));
 float x=dot(world.xy,vec2(-normal.y,normal.x));
 float h=world.z/3.78;
 float band=cos(h*6.28318)*(1.-smoothstep(.21,.65,fwidth(h)));
 float mullion=max(0.,cos(x*3.89))*(1.-smoothstep(.4,.83,fwidth(x)));
 float fade=.76+.24*smoothstep(-5.,147.,world.z);
 vec3 tone=mix(vec3(.185,.246,.309),vec3(.355,.414,.464),.76*lit+.24*pigment);
 tone*=fade*(1.+wall*(.077*band+.09*mullion)+.21*(1.-wall));
 color=vec4(tone,1.);
}`;
function blocks(gl,program,setupBuffer,geometry){
 const mesh=[];
 for(const [id,p,indices]of geometry){
  const pt=j=>[p[3*j]/10,p[3*j+1]/10,p[3*j+2]/10];
  for(let i=0;i<indices.length;i+=3){
   const a=pt(indices[i]),b=pt(indices[i+1]),c=pt(indices[i+2]);
   let n=unit(cross(diff(b,a),diff(c,a)));
   if(n[2]<-.12)n=n.map(x=>-x);
   for(const v of [a,b,c])mesh.push(...v,...n,Math.abs(id%9)/9);
  }
 }
 const prog=program(roofVS,roofFS),[vao,buf]=setupBuffer([3,3,1]);
 gl.bindBuffer(gl.ARRAY_BUFFER,buf);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(mesh),gl.STATIC_DRAW);
 return use=>{
  use(prog);gl.bindVertexArray(vao);gl.depthFunc(gl.LEQUAL);gl.drawArrays(gl.TRIANGLES,0,mesh.length/7);
 };
}


function setup(canvas,data,invalidate=()=>{}){
 const gl=canvas.getContext('webgl2',{alpha:false,antialias:false,powerPreference:'high-performance',preserveDrawingBuffer:true});
 if(!gl)throw Error('WebGL 2 is required. Turn on hardware acceleration and reload.');
 const shader=(t,s)=>{const a=gl.createShader(t);gl.shaderSource(a,s);gl.compileShader(a);return a};
 const program=(vs,fs)=>{
  const vert=shader(gl.VERTEX_SHADER,vs),frag=shader(gl.FRAGMENT_SHADER,fs);
  const p=gl.createProgram();gl.attachShader(p,vert);gl.attachShader(p,frag);gl.linkProgram(p);
  if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw Error([gl.getShaderInfoLog(vert),gl.getShaderInfoLog(frag),gl.getProgramInfoLog(p)].join(' '));
  const loc={};for(let i=0;i<gl.getProgramParameter(p,gl.ACTIVE_UNIFORMS);i++){
   const name=gl.getActiveUniform(p,i).name;loc[name]=gl.getUniformLocation(p,name);
  }
  return {p,loc};
 };
 const base=program(screenVS,surfaceFS),solid=program(hardVS,hardFS),cloud=program(cloudVS,cloudFS);
 const setupBuffer=(sizes)=>{
  const a=gl.createVertexArray(),b=gl.createBuffer();gl.bindVertexArray(a);gl.bindBuffer(gl.ARRAY_BUFFER,b);
  let pos=0;
  sizes.forEach((dim,i)=>{gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,dim,gl.FLOAT,false,sizes.reduce((a,b)=>a+b)*4,pos*4);pos+=dim});
  gl.bindVertexArray(null);return [a,b];
 };
 const drift=Spire.dust(gl,program,setupBuffer,common,data.spire);
 const structure=Spire.mount(gl,program,setupBuffer,common,data.spire);
 const lower=lowerField(gl,program,setupBuffer,base,data.ground);
 const context=blocks(gl,program,setupBuffer,data.ground.roofs);
 data.scene.turning=data.smallParts.find(r=>r.id==='M105');
 const volume=cloudField(gl,program,setupBuffer,data.scene,data.ridges,data.parts);
 const obj=setupBuffer([3,3,3]),mass=setupBuffer([3,2]);
 let cloudCount=0,cloudFrame=-1;
 gl.useProgram(base.p);gl.pixelStorei(gl.UNPACK_ALIGNMENT,1);
 function texture(id,name,a,b,d,v){
  const tex=gl.createTexture(),t=d?gl.TEXTURE_3D:gl.TEXTURE_2D;
  gl.activeTexture(gl.TEXTURE0+id);gl.bindTexture(t,tex);
  for(const f of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER])gl.texParameteri(t,f,gl.LINEAR);
  for(const f of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T,gl.TEXTURE_WRAP_R])gl.texParameteri(t,f,id===1?gl.REPEAT:gl.CLAMP_TO_EDGE);
  if(d)gl.texImage3D(t,0,gl.RG8,a,b,d,0,gl.RG,gl.UNSIGNED_BYTE,v);
  else gl.texImage2D(t,0,gl.RGBA,a,b,0,gl.RGBA,gl.UNSIGNED_BYTE,v);
  gl.uniform1i(base.loc[name],id);
 }
 let state=27461;
 const rand=()=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return state/4294967296};
 const noise=new Uint8Array(64**3*2);
 for(let k=0;k<noise.length;k+=2)noise[k]=rand()*256;
 // Periodic distance to overlapping rolling cells. A second channel in
 // the noise texture avoids an expensive cell search for every ray step.
 for(let i=0;i<665;i++){
  const x=rand()*64,y=rand()*64,z=rand()*64,r=3.8+rand()*1.65;
  for(let k=Math.floor(z-8);k<z+8;k++)for(let j=Math.floor(y-8);j<y+8;j++){
   const d=(z-k)**2+(y-j)**2;if(d>67.)continue;
   for(let m=Math.floor(x-8);m<x+8;m++){
    const v=(r+3.-Math.sqrt(d+(x-m)**2))*29.;
    const index=2*((m&63)+64*((j&63)+64*(k&63)))+1;
    if(v>noise[index])noise[index]=Math.min(255,v);
   }
  }
 }
 texture(0,'profile',226,421,0,data.profiles);texture(1,'noiseMap',64,64,64,noise);
 texture(4,'sections',218,522,0,data.hanging);
 texture(5,'outflow',404,175,0,data.outflow);
 gl.uniform1i(base.loc.probeCount,10);
 gl.uniform4f(base.loc.grid,volume.dim,volume.depth,volume.cols,volume.rows);
 const ridgeValues=new Float32Array(120);
 const northValues=new Float32Array(28);
 function northJet(u,t,hidden){
  const tr=data.parts.jets?.northJet;
  if(hidden||!tr||t<=tr.first-2||t>=tr.last+16){
   gl.uniform4f(u.northPuff,0,0,0,0);return
  }
  const tick=Math.min(tr.last-tr.first,Math.max(0,t-tr.first)),i=Math.floor(tick),frac=tick-i;
  const m=Math.min(tr.last-tr.first,i+1);
  const start=tr.points[i],end=tr.points[m],before=tr.points[Math.max(0,i-6)];
  const tail=Math.max(0,t-tr.last);
  const at=k=>start[k]+(end[k]-start[k])*frac+tail*(start[k]-before[k])/6;
  const w=Math.min(1,(t-tr.first+2)/2,(tr.last+16-t)/16);
  const growth=w*w*(3-2*w)*(1+tail*.02);
  gl.uniform4f(u.northPuff,at(0),at(1),at(2)-tail*tail*.009,at(3)*growth);
  const a=tr.lobes[i],b=tr.lobes[m];
  for(let k=0;k<28;k++)northValues[k]=(a[k]+(b[k]-a[k])*frac)*growth;
  gl.uniform4fv(u['northLobes[0]'],northValues)
 }
 function samples(n,m,s){
  // Bind nearby frames in chronological order. The pixel shader only samples
  // the left atlas while paused, regardless of the index parity.
  const slot=n%2;
  gl.uniform1i(base.loc.sliceA,2+slot);gl.uniform1i(base.loc.sliceB,3-slot);
 }
 function draw(opts){
  const {t,axes,scale,offset,target,flags,span,rows,remnants,veil}=opts;
  const use=prog=>{
   gl.useProgram(prog.p);const u=prog.loc;
   gl.uniformMatrix3fv(u.B,false,axes);gl.uniform2fv(u.scale,scale);gl.uniform2fv(u.offset,offset);gl.uniform3fv(u.target,target);
   gl.uniform3fv(u.lens,opts.lens||[0,0,0]);
   return u;
  };
  const v=Math.min(t,420),n=Math.floor(v),m=Math.min(420,n+1),s=v-n;
  const a=Math.floor(t),b=Math.min(a+1,1042),frac=t-a;
  if(flags&2){
   const mode=flags&8?2:opts.hideJets?1:0;
   if(!opts.original)lower.upload(t);
   volume.upload(a,mode,opts.original);
   if(frac>.00001&&a!==b)volume.upload(b,mode,opts.original)
  }
  gl.viewport(0,0,canvas.width,canvas.height);
  gl.bindVertexArray(null);gl.disable(gl.BLEND);gl.enable(gl.DEPTH_TEST);gl.depthMask(true);gl.depthFunc(gl.ALWAYS);
  const u=use(base);samples(a,b,frac);lower.bind(t);
  gl.uniform1i(u.originalCloud,opts.original?1:0);
  northJet(u,t,!(flags&2)||opts.hideJets||opts.original);
  if(!opts.original&&(flags&2)&&!(flags&8)&&t>153&&t<252){
   const x=volume.ridges[a%2],y=volume.ridges[b%2];
   for(let j=0;j<120;j++)ridgeValues[j]=x[j]+(y[j]-x[j])*frac;
   gl.uniform4fv(u['frameRidges[0]'],ridgeValues)
  }
  const bands=data.scene.bands;
  const band=bands[n].map((x,k)=>x+(bands[m][k]-x)*s);
  const mast=opts.mast||mastPose(data.scene,t);
  const joint=mast.roof[2]-53.2*mast.up[2]+32*(Math.abs(mast.up[0])+Math.abs(mast.up[1]));
  const f=Math.min(1,Math.max(0,(t-62)/52));
  const atTip=Math.max(0,Math.min(112,t-312)),kTip=Math.floor(atTip);
  const arc=data.scene.fork.samples,tipPos=FieldParts.blend(arc[kTip],arc[Math.min(112,kTip+1)],atTip-kTip);
  const weight=Math.min(1,Math.max(0,(t-308)/25),Math.max(0,(479-t)/65));
  gl.uniform4f(u.forkTip,tipPos[0],tipPos[1],tipPos[2],weight*weight*(3-2*weight));
  gl.uniform3fv(u.band,band);
  if(t>88&&t<211){
   const q=data.parts.jets;
   function jet(loc,tr,edge=false){
    if(!tr||opts.hideJets||opts.original||t<tr.first-4||t>tr.last+12){
     gl.uniform4f(loc,0,0,0,0);return
    }
    const h=Math.min(tr.last-tr.first,Math.max(0,t-tr.first)),k=Math.floor(h);
    const x=tr.points[k],y=tr.points[Math.min(k+1,tr.points.length-1)];
    const at=i=>x[i]+(y[i]-x[i])*(h-k);
    const w=Math.min((t-tr.first+4)/7,(tr.last+12-t)/12,1.);
    gl.uniform4f(loc,at(0)+(edge?.78*at(3):0),at(1),at(2),w*at(3))
   }
   jet(u.frontA,q.eastLobe);jet(u.frontB,q.westLobe);
   jet(u.westHook,q.short);jet(u.westTip,q.high,true);
   jet(u.westUnder,q.low,true);jet(u.frontUnder,q.north)
  }
  const pi=Math.max(0,Math.min(491,(t-60)*.5)),at=Math.min(490,Math.floor(pi)),f0=pi-at;
  const crown=data.scene.crown;
  const tip=k=>[0,1,2].map(j=>{const ix=220*at+4*k+j;return (crown[ix]+f0*(crown[ix+220]-crown[ix]))*.01-(j<2?250:0)});
  gl.uniform3fv(u.shadowTip,tip(54));
  gl.uniform3fv(u.plumeTip,tip(23));
  gl.uniform3fv(u.roofCenter,mast.roof);
  gl.uniformMatrix3fv(u.localAxis,false,mast.axes);
  const opening=data.parts.opening;
  let stripeHeight=0;
  if(opening&&t>opening.first-24&&t<opening.last+38){
   const {first,last,rows}=opening;
   const phase=Math.min(last-first,Math.max(0,t-first)),lo=Math.floor(phase);
   const a=rows[lo],b=rows[Math.min(rows.length-1,lo+1)];
   const y=k=>a[k]+(phase-lo)*(b[k]-a[k]);
   let w=Math.max(0,Math.min(1,(t-first+24)/29,(last+38-t)/43));
   w=w*w*(3-2*w);
   // Only extend the façade proxy where the stationary vertical pattern
   // remains visible above the old average height of the curtain.
   stripeHeight=w*Math.max(0,5.+Math.max(y(21),y(24),y(27),y(29),y(31)));
  }
  gl.uniform1f(u.joinZ,joint+(band[1]-joint)*f*f*(3-2*f)+stripeHeight);
  gl.uniform2f(u.res,canvas.width,canvas.height);gl.uniform1f(u.t,t/30);gl.uniform1f(u.tick,v);
  gl.uniform1f(u.crest,crestAt(t));
  gl.uniform1f(u.blendN,frac);gl.uniform1i(u.flags,flags);gl.uniform1f(u.stepSize,span/canvas.height);
  gl.drawArrays(gl.TRIANGLES,0,3);
  const mesh=[],draws=[];
  rows.forEach((row,k)=>{
   if(!row)return;
   const from=mesh.length/9,vertices=build(row,k,opts.isolated||opts.marked),[start,end]=data.parts.spans[k];
   // Lose sight of the pieces over a few samples in the combined view.
   // The strip and toe end with short, explicitly marked continuations.
   // Inspection shows every sample.
   let a=opts.isolated?1:Math.min(1,(t-start+.25)/6,(end-t+.25)/6);
   for(const x of vertices)mesh.push(x);
   draws.push([from,vertices.length/9,a*a*(3.-2.*a),!opts.isolated&&!opts.marked]);
  });
  if(opts.fragments?.length)SmallParts.emit(opts.fragments,t,mesh,draws,opts.isolated,opts.selected);
  const startBars=mesh.length/9;
  for(let i=0;i<remnants.length;i++)if(!opts.structure||i===3)bars(remnants[i],i,mesh);
  if(mesh.length/9>startBars)draws.push([startBars,mesh.length/9-startBars,1]);
  gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);
  if(mesh.length){
   const u=use(solid);gl.bindVertexArray(obj[0]);gl.bindBuffer(gl.ARRAY_BUFFER,obj[1]);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(mesh),gl.DYNAMIC_DRAW);
   const pieces=(hidden=false)=>{for(const [first,count,alpha,occlude] of draws){
    if(hidden&&occlude)continue;
    gl.uniform1f(u.visibility,alpha);gl.drawArrays(gl.TRIANGLES,first,count)
   }};
   if(flags){
    gl.depthMask(false);gl.depthFunc(gl.GREATER);gl.enable(gl.BLEND);gl.uniform1i(u.hidden,1);
    pieces(true);gl.disable(gl.BLEND);gl.depthMask(true);
   }
   gl.depthFunc(gl.LEQUAL);gl.uniform1i(u.hidden,0);pieces();
  }
  if(opts.structure)structure(t,opts.inspection,use);
  if(opts.roofs)context(use);
  if(veil&&opts.structure)drift(t,use,opts.inspection);
  const h=data.steel.hull,k=Math.floor((t-h.ns[0])/2);
  if(veil&&data.shell&&k>=0&&k<h.ns.length){
   const u=use(cloud);
   gl.bindVertexArray(mass[0]);gl.bindBuffer(gl.ARRAY_BUFFER,mass[1]);
   if(k!==cloudFrame){
    cloudFrame=k;const a=data.shell,pos=[],map=new Map();
    for(let l=0;l<=1;l++){
     for(let j=h.ptr[k+l];j<(h.ptr[k+l+1]??h.ptr[k+l]);j++){
      let i=j*4,key=a[i]*65536+a[i+1]*256+a[i+2],ii=map.get(key);
      if(ii===undefined){ii=pos.length;map.set(key,ii);pos.push(...h.base.map((z,m)=>z+a[i+m]*h.step[m]),0,0)}
      pos[ii+3+l]=a[i+3]/255;
     }
    }
    gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(pos),gl.DYNAMIC_DRAW);cloudCount=pos.length/5;
   }
   gl.uniform1f(u.softEnd,opts.structure?Math.min(1,Math.max(0,(t-916)/38)):0);
   gl.uniform1f(u.strength,opts.structure?Math.min(.72,.078+.642*Math.max(0,(t-943)/36)):1);
   gl.uniform1f(u.phase,(t-h.ns[k])/2);gl.uniform1f(u.radius,Math.min(62,Math.max(2,canvas.height/span*1.57)));
   gl.depthMask(false);gl.enable(gl.BLEND);gl.depthFunc(gl.LEQUAL);gl.drawArrays(gl.POINTS,0,cloudCount);
  }
  gl.bindVertexArray(null);gl.depthMask(true);gl.disable(gl.BLEND);gl.disable(gl.DEPTH_TEST);
 }
 return {draw,gl,volume};
}
return {setup,mastPose};
})();
