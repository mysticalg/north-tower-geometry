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
const cloudNoise=`
float noise1(vec3 p){return textureLod(noiseMap,p/64.,0.).r-.5;}
float billow(vec3 p){return textureLod(noiseMap,p/64.,0.).g-.5;}
float roll(vec3 p){
 vec3 r=p.yzx*vec3(-.57,.81,-.66)+p.zxy*vec3(.81,.66,.57);
 float b=billow(p)+.58*billow(r*2.13)+.25*billow(p.zxy*4.43);
 return b;
}
`;
const cameraRay=`
 vec2 screen=gl_FragCoord.xy/res*2.-1.;
 vec2 xy=(screen-offset)/scale;
 vec3 front=normalize(vec3(-lens.xy-xy*lens.z,1.))*B;
 float depthScale=dot(front,vec3(0.,0.,1.)*B);
 vec3 plane=target+vec3(xy,0.)*B;
`;
const surfaceFS=`#version 300 es
`+common+`
precision highp sampler3D;
uniform float tick,t,blendN,stepSize,crest;
uniform vec2 res;
uniform vec3 band;
uniform sampler2D jetsA,jetsB;
uniform vec4 jetGrid,jetBox;
uniform bool fineJets,dispersing,joined;
uniform vec4 sweepBox;
uniform sampler2D sceneColor;
uniform highp sampler2D sceneDepth;
uniform sampler3D wallEdge;
uniform sampler2D openingEdge;
uniform vec4 wallScale,openingScale;
uniform vec3 openProjection;
uniform bool warm;
uniform sampler3D lightA,lightB;
uniform float jetExposure;
uniform int lightSteps,jetSteps,surfaceSteps;
uniform vec3 sprayMin,sprayMax;
uniform vec4 jetVelocity[8];
uniform vec4 pulses[27],westHead;
uniform float westTail;

uniform vec4 frameRidges[30];
uniform vec3 plumeTip,shadowTip;
uniform float earlyRim,bankWeight;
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
float field(vec3 coord,vec4 grid,sampler2D before,sampler2D after){
 float z=coord.z*grid.y-.5;
 float k=floor(z);
 vec2 local=clamp(coord.xy,vec2(.5/grid.x),vec2(1.-.5/grid.x));
 float cols=floor(grid.z);
 vec2 xy=(local+vec2(mod(k,cols),floor(k/cols)))/grid.zw;
 vec2 other=(local+vec2(mod(k+1.,cols),floor((k+1.)/cols)))/grid.zw;
 vec2 d=vec2(textureLod(before,xy,0.).r,textureLod(before,other,0.).r);
 if(blendN>.00001){
  vec2 b=vec2(textureLod(after,xy,0.).r,textureLod(after,other,0.).r);
  d=mix(d,b,blendN);
 }
 return mix(d.x,d.y,fract(z));
}
out vec4 color;
const vec3 sun=vec3(.557,.296,.776);
`+cloudNoise+`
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
 // Floor bands at the estimated pitch. A thin section closes the
 // recess at each spandrel, while retaining the upright rib spacing.
 float rise=.16*near/along;
 if(!originalCloud){
  float z=q.z-base*eye.z;
  float h=abs(mod(z-280.52+1.905,3.81)-1.905);
  float lintel=smoothstep(1.25-aa,1.35+aa,h)*near;
  solid+=.18*(1.-solid)*lintel;
  rise*=1.-.65*lintel;
 }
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
  if(!originalCloud){
   // Turn the smoke behind the short finger. It is partly separate
   // from the northeast, seen against the plume from the north.
   vec3 q=p-vec3(-14.,-45.,343.-6.*smoothstep(8.,13.,t));
   vec3 edge=q+vec3(6.,-3.,11.);
   float neck=length(vec3(q.x+.26*q.z,q.y*.84,q.z*.65))-24.;
   float side=length(vec3(edge.x,edge.y*1.23,edge.z*.71))-18.;
   d=unionD(d,min(neck,side)+52.*(1.-reveal),8.);
  }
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

// The underside is an opaque surface. Heights are measured from the clear
// part of the wall, in world coordinates, before any camera is applied.
uniform vec4 ribs[20];
float hangingFold(vec3 p,int k){
 float h=p.z-ribs[k].z;
 float u=clamp(h*.25,0.,8.999);
 int q=k+int(u);
 vec4 a=mix(ribs[q],ribs[q+1],fract(u));
 float width=a.w*(.61+.31*smoothstep(-2.,14.,h))*(1.-smoothstep(39.,67.,h));
 float v=length((p.xy-a.xy)*vec2(1.04,.86))-width;
 float cap=max(-h-(k==0?4.7:3.1),h-61.);
 return max(max(4.6-width*2.95,1.46-width*1.2),both(v,cap,2.2));
}
// The narrow falling ridges are resolved separately below the overhang.
float lowerStrands(vec3 p,float d){
 if(originalCloud||tick<=181.||tick>=362.||p.y<33.||p.y>142.||p.z>345.||p.x>0.||p.x< -93.)return d;
 float tube=min(hangingFold(p,0),hangingFold(p,10));
 if(tube>13.)return min(d,tube-2.);
 float strength=smoothstep(205.,230.,tick)*(1.-smoothstep(319.,352.,tick));
 vec3 q=vec3(p.x+.043*p.z,p.y,(p.z-band.y)*.67+tick*.22);
 float twist=roll(.68*q)*1.36+.56*noise1(q*1.28)+.43*billow(q*2.61);
 return unionD(d,tube+1.-twist-1.34*strength,1.36);
}
float rimHeight(vec3 p,float d,float relief){
 if(tick<76.||tick>=401.||p.y< -182.||p.y>166.||p.z>375.)return d;
 float below=band.z-17.;
 float low=below;
 // The last north-face stripes and the continuing NW highlight overlap
 // at 302–310. Continue falling from this track after the stripes vanish.
 float dt=tick-310.;
 float high=earlyRim;
 if(tick<215.&&p.x> -87.&&p.x<57.){
  vec3 g=vec3((-p.x-wallScale.x)/wallScale.z,(p.y-wallScale.y)/wallScale.z,(tick-wallScale.w)/3.);
  float z=240.+127.5*textureLod(wallEdge,(g+.5)/vec3(textureSize(wallEdge,0)),0.).r;
  float span=smoothstep(-87.,-47.,p.x)*(1.-smoothstep(11.,57.,p.x));
  float front=smoothstep(5.,32.,p.y)*(1.-smoothstep(68.,95.,p.y));
  float west=smoothstep(16.,38.,-p.x)*smoothstep(-28.,7.,p.y)*(1.-smoothstep(42.,69.,p.y));
  float body=smoothstep(76.,99.,tick)*(1.-smoothstep(164.,215.,tick));
  float lift=1.3+2.42*smoothstep(105.,134.,tick);
  lift+=4.3*smoothstep(34.,62.,p.y)*smoothstep(116.,144.,tick);
  float rib=1.23*sin(.34*p.x+.159*p.y+.044*tick)+.68*sin(.67*p.x-.128*p.y-.063*tick);
  low=mix(below,min(z+lift+rib,band.y+2.7),span*max(front,west)*body);
 }
 float fold=100.;
 if(tick>111.){
  float v=p.y-31.75,w=1.+openProjection.z*v;
  float u=(openProjection.x*v-p.x)/w;
  vec2 uv=(vec2((u-openingScale.x)/openingScale.y,tick-openingScale.z)+.5)/vec2(textureSize(openingEdge,0));
  float edge=(255.*textureLod(openingEdge,uv,0.).r-128.)*openingScale.w;
  float prev=-21.3+clamp(u,-31.,31.)*.156;
  float z=(band.y+mix(prev,edge,smoothstep(161.,218.,tick)))*w-openProjection.y*v;
  float flank=smoothstep(-80.,-30.,u)*(1.-smoothstep(54.,119.,u));
  float chamfer=smoothstep(20.,34.,u)*smoothstep(157.,206.,tick);
  float deep=smoothstep(-28.-40.*chamfer,12.-38.*chamfer,p.y)*(1.-smoothstep(118.,166.,p.y));
  float enter=smoothstep(111.,161.,tick);
  // Continue the oblique edge, easing out its cross-slope. Fading a
  // height to band.z here accelerated the dust by an extra 40–55 m/s.
  float offset=-1.5-20.5*(1.-smoothstep(-35.,19.,u))-14.*(1.-smoothstep(-26.,-4.,u));
  z=mix(z,(high+offset)*w-openProjection.y*v,smoothstep(273.,312.,tick));
  // Projected stripes constrain the upper limit of the opening.
  // Let the two descending rolls turn into it from either side.
  float gap=z+3.65-.00110*(v-28.)*(v-28.);
  gap-=min(43.,.010*max(0.,u-43.)*max(0.,u-43.));
  // The vertical corner highlight continues above the highest discernible
  // flutes. Carry it through the turn, with the next roll down the side.
  float h=smoothstep(16.,31.,u)*(1.-smoothstep(35.,50.,u));
  gap+=h*smoothstep(205.,254.,tick)*(1.-smoothstep(275.,316.,tick))*7.8;
  gap+=smoothstep(252.,279.,tick)*(1.-smoothstep(283.,308.,tick))*3.1;
  gap-=3.5*(1.-smoothstep(260.,279.,tick))*(1.-smoothstep(14.,29.,u))*smoothstep(2.,14.,u);
  float ripple=3.2*sin(.23*p.x+.152*v-.053*tick)+3.16*sin(.32*p.x-.15*v+.075*tick);
  ripple+=roll(vec3(p.xy*.262,(p.z-band.y)*.139))*5.33;
  float side=smoothstep(38.,68.,u);
  ripple+=side*(3.44*sin(.12*v+.226*u+.038*tick)+5.51*sin(.17*u-.103*v-.061*tick));
  ripple+=side*5.34*noise1(vec3(p.xy*.168,(p.z-band.y)*.10));
  gap-=1.8*smoothstep(274.,292.,tick)*(1.-smoothstep(292.,310.,tick))*
       smoothstep(12.,29.,u)*(1.-smoothstep(39.,54.,u));
  low=max(low,mix(below,gap+ripple,flank*deep*enter));
  if(tick>181.&&tick<363.&&u> -33.&&u<72.)fold=min(hangingFold(p,0),hangingFold(p,10));
 }
 if(tick>180.&&p.y<47.){
  // The far skirt is visible behind the west face. Its lower edge slopes
  // over the adjoining street. The drop is steeper later in the sequence.
  float side=-dot(p.xy,vec2(.9172,.39846));
  float gain=smoothstep(180.,215.,tick);
  float foot=smoothstep(29.,45.,side)*(1.-smoothstep(62.,88.,side));
  foot*=smoothstep(-182.,-118.,p.y)*(1.-smoothstep(-4.,47.,p.y));
  float age=tick-234.;
  float h=222.4-1.149*age-.0063*age*age;
  h+=.074*p.x-.24*p.y-.0026*(side-56.)*(side-56.);
  h+=2.68*noise1(p*.243)+2.2*sin(.143*p.x+.139*p.y-.064*age);
  low=max(low,mix(below,h,foot*gain));
 }
 // The corner light continues below the last clear view of the
 // north flutes. Keep a descending lip here as the two faces disappear.
 // Fit of the disappearing highlight in the oblique NW view, samples
 // 302–373. Width, depth and the runout behind the roofs are inferred.
 if(tick>271.){
  vec2 dir=vec2(-.7014,.71275);
  vec2 local=p.xy-vec2(-30.7,30.7);
  float lateral=dot(local,vec2(-.71275,-.7014));
  float outwards=dot(local,dir);
  float s=outwards*.033;
  float a=lateral-.47*sin(s+.083*dt);
  float width=smoothstep(271.,306.,tick);
  float bend=outwards*(68.-high)/594.;
  float left=max(0.,-a-18.),right=max(0.,a-9.);
  float hollow=.60*left+1.91*right+.93*max(0.,abs(a)-47.);
  hollow+=5.4*(1.-smoothstep(5.,14.,abs(a+1.8)));
  float edge=high+7.+bend-hollow-.0015*(outwards-32.)*(outwards-32.);
  edge+=3.8*smoothstep(315.,340.,tick)*(1.-smoothstep(357.,377.,tick));
  float rip=1.53*sin(.34*a+.091*dt+.84*s)+2.24*cos(.143*a-.067*dt-1.7*s);
  rip+=3.09*roll(vec3(p.xy*.20,.152*(p.z-high)+.038*dt));
  float face=smoothstep(-77.,-22.,outwards)*(1.-smoothstep(85.,134.,outwards));
  low=max(low,mix(below,edge+rip,width*face));
 }
 float underside=min(.72*(low-p.z)-relief*.94,fold-.53*relief);
 return both(d,clamp(underside,-13.,3.6),2.35);
}

// The dark line below the bright arc shows the tilt of the lower edge.
// It is a surface feature here. No material or identity is assigned.
uniform vec4 innerEdge,outerEdge;
float lowerLip(vec3 p){
 vec3 v=p-innerEdge.xyz;
 return dot(v,vec3(.588,.118,.768))+.16*noise1(p*1.25);
}
float tipDistance(vec3 p,float d,float relief){
 if(tick<312.||tick>471.)return d;
 vec3 q=p-innerEdge.xyz;
 if(dot(q,q)<160.){
  float w=innerEdge.w*(1.-smoothstep(5.4,11.,length(q)));
  d+=w*.89*relief;
  float lip=lowerLip(p);
  // Roll the underside into the measured lower edge at a shallow angle.
  vec3 a=q-vec3(0.,-.71,1.66);
  a-=vec3(-.844,-.046,.538)*clamp(dot(a,vec3(-.844,-.046,.538)),-2.8,2.8);
  float rim=length(a*vec3(1.,1.,.8))-2.03;
  vec3 axis=vec3(-.118,-.68,.724);
  float t=clamp(dot(q,axis),2.,13.);
  float strip=length(q-axis*t)-(2.23+.13*t);
  d=unionD(d,unionD(rim,strip,1.1)+6.5*(1.-w),1.23);
  d=both(d,lip-15.*(1.-w),.57);
 }
 q=p-outerEdge.xyz;
 if(dot(q,q)<180.){
  float w=outerEdge.w*(1.-smoothstep(5.,13.,length(q)));
  d+=w*.7*relief;
  vec3 a=vec3(-.418,-.658,.625);
  float t=clamp(dot(q,a),0.,10.);
  float r=length(q-t*a)-(.94+.147*t);
  d=unionD(d,r+12.*(1.-w),.62);
  d=both(d,dot(q,vec3(-.43,-.51,.56))*(-1.)-.87-14.*(1.-w),.6);
 }
 return d;
}

// The same world-space profiles guide the local inward folds and the
// reflected light, including when the camera is moved to the far side.
uniform vec2 foldAxis[16];
uniform vec3 foldAmount;
vec2 axisAt(float z,int b,float lo,float stepZ,int count){
 float u=clamp((z-lo)/stepZ,0.,float(count-1));
 int i=min(int(u),count-2);
 return mix(foldAxis[b+i],foldAxis[b+i+1],u-float(i));
}
vec2 alongFold(vec3 p){
 vec2 a=axisAt(p.z,5,213.,18.,6);
 vec2 q=p.xy-a;
 return vec2(dot(q,vec2(.91745,-.39783)),dot(q,vec2(.39783,.91745)));
}
vec2 flankOfLip(vec3 p){
 vec2 q=p.xy-axisAt(p.z,0,209.,12.,5);
 return vec2(dot(q,vec2(-.58335,.81222)),dot(q,vec2(.81222,.58335)));
}
// Bend the occupied volume into the broad, recessed slope. Transport the
// density in depth, retaining the back of the plume across the crease.
vec2 foldSample(vec3 p){
 vec2 xy=p.xy;
 if(p.z<168.||p.z>335.)return xy;
 if(foldAmount.y>0.&&p.y<72.&&p.x>22.){
  vec2 q=alongFold(p);
  float h=smoothstep(175.,217.,p.z)*(1.-smoothstep(263.,333.,p.z));
  float side=16.7+.138*(p.z-249.);
  float shift=(1.-smoothstep(1.3,17.7,abs(q.x-side)))*foldAmount.y*h;
  xy+=vec2(.39783,.91745)*(shift*10.2*smoothstep(-39.,-6.,q.y)*(1.-smoothstep(22.,53.,q.y)));
 }
 return xy;
}
float foldsAt(vec3 p,float d,float relief){
 if(p.z<165.||p.z>325.)return d;
 if(foldAmount.x>.0001&&p.y>73.&&p.z<267.){
  vec2 q=flankOfLip(p);
  float mask=foldAmount.x*smoothstep(187.,215.,p.z)*(1.-smoothstep(235.,257.,p.z));
  float dx=abs(q.x-11.25+.07*(p.z-224.)+.62*relief);
  float groove=min(6.16-dx, q.y+1.7)-.74*relief;
  d=both(d,groove-15.*(1.-mask),2.18);
 }
 if(foldAmount.y>.0001&&p.x>23.&&p.y<62.){
  vec2 q=alongFold(p);
  float side=17.1+.138*(p.z-246.)+1.3*sin(.075*p.z-t);
  float rise=smoothstep(198.,230.,p.z)*(1.-smoothstep(281.,315.,p.z));
  d+=.54*relief*(1.-smoothstep(17.,50.,length(q-vec2(side,8.))))*foldAmount.y*rise;
 }
 return d;
}

// Site coordinates relative to two moving crests.
uniform vec4 spine[4];
uniform float spineFade;
vec2 edgeAt(float z){
 float h=clamp((z-225.)/18.,0.,7.);
 int i=min(6,int(h));
 vec4 a=spine[i/2];
 if((i&1)==0)return mix(a.xy,a.zw,h-float(i));
 return mix(a.zw,spine[min(3,i/2+1)].xy,h-float(i));
}
uniform vec4 spurTip;
uniform vec4 northRoll;
uniform vec4 splitCap;
uniform vec4 fineRim;
uniform vec4 hook;
uniform vec4 eastLine[10];
uniform float eastGain;
vec3 localHook(vec3 p){
 vec3 q=p-hook.xyz;
 return vec3(dot(q.xy,vec2(.9523,-.3051)),dot(q.xy,vec2(.3051,.9523)),q.z);
}
// X and Y of the contrasting outer edge at the height of this sample.
// Keep the two adjacent ridges separate as the crest opens out.
vec3 eastSection(vec3 p){
 float h=eastLine[0].z-p.z;
 float u=clamp(h<10.?.2*h:h<28.?2.+(h-10.)/6.:h<42.?5.+(h-28.)/7.:7.+(h-42.)/8.,0.,9.);
 int i=min(8,int(u));
 vec4 s=mix(eastLine[i],eastLine[i+1],u-float(i));
 return vec3(p.xy-s.xy,h);
}

// Reuse the window field for the late outer branches. The sampling
// pitch is the same as the solid dust. Only the number of slices differs.
float sheet(vec3 uvw){
 uvw.z*=grid.y/jetGrid.y;
 if(uvw.z>.996)return 9.88;
 return (field(uvw,jetGrid,jetsA,jetsB)*255.-128.)*(2.65/34.);
}
float curtain(vec3 p){
 float sx=1.+.30*smoothstep(431.,900.,t*30.);
 float outside=max(length(p.xy)-max(89.,min(t,14.)*11.+68.)*sx,max(p.z-426.,band.z-61.-p.z));
 if(outside>14.)return outside;
 vec2 sampleXY=(!originalCloud&&tick>391.&&tick<690.)?foldSample(p):p.xy;
 vec3 uvw=clamp((vec3(sampleXY/sx,p.z)/2.65+vec3(78.,78.,3.))/vec3(156.,156.,164.),vec3(.0035),vec3(.9965));
 float d=dispersing?sheet(uvw):(field(uvw,grid,sliceA,sliceB)*255.-128.)*(2.65/34.);
 // Preserve the combined surface and its shadow at the handoff. The
 // independent layer is still opaque when the duplicate leaves the field.
 if(joined){
  float bias=.41*smoothstep(448.,455.,tick)+21.*smoothstep(468.,494.,tick);
  d=min(d,sheet(uvw)+bias);
 }
 d=max(d,outside);
 float descent=max(246.94-crest,0.);
 float zcut=max(p.z-band.x+descent,band.z-p.z);
 if(!dispersing&&t>1.77&&t<21.&&zcut<17.&&(flags&8)==0){
  vec4 width=textureLod(profile,vec2((clamp(p.z+descent,0.,450.)*.5+.5)/226.,(min(tick,420.)+.5)/421.),0.)*255.;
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
   // Keep the broad infill above the two separate folds around A and C.
   float bank=earlyRim-36.+.29*(p.x-42.)-.143*p.y;
   float east=smoothstep(10.,39.,p.x)*(1.-smoothstep(22.,63.,p.y));
   float lift=max(0.,bank-toe)*east*bankWeight;
   core=both(core,toe+lift-p.z,7.+6.*interior);
  }
  if(core<18.)core-=detail(vec3(p.xy,(p.z-band.y)*.55)*.61)*(6.+8.*f);
  d=unionD(d,max(core,(2.23-t)*55.),3.7);
 }
 if(d<9.35){
  float mid=band.y-1.48*descent;
  float fall=smoothstep(1.8,6.,t)*(1.-smoothstep(mid-28.,mid+51.,p.z));
  // Advection must be a translation across the whole depth of the fall.
  // A height-dependent travel distance flattened the vertical derivative
  // of the sample coordinates and then reversed it near the shoulder.
  if(!originalCloud){
   // Confine shear to the shoulder, retaining a little elongation.
   // 15 m over a smooth 79 m transition leaves dz'/dz above .71.
   float travel=.47*(321.-mid);
   float limit=15./sqrt(travel*travel+225.);
   fall=mix(smoothstep(1.8,6.,t),fall,limit);
  }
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
  d-=relief;
  if(!originalCloud&&tick>324.&&tick<690.)d=foldsAt(p,d,relief);
  if(!originalCloud&&tick>312.&&tick<471.)d=tipDistance(p,d,relief);
  if(!originalCloud&&d<4.)d=rimHeight(p,d,relief);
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
 return lowerStrands(p,d);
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
 float d=(flags&8)!=0&&!originalCloud?700.:curtain(p);
 if(originalCloud){
  if(t>11.)d=unionD(d,originalGround(p),9.+smoothstep(14.,19.,t)*11.);
  return max(d,1.8-p.z);
 }
 if(!dispersing&&(flags&8)==0&&t>10.13334)d=unionD(d,groundCloud(p),4.5+smoothstep(11.,17.,t)*6.);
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

// Slab intersection in the same coordinates as the tower. A grazing ray
// that misses the face never receives an artificial wall background.
float wallDepth(vec3 p,vec3 eye){
 vec2 inv=sign(eye.xy+vec2(.0000001))/max(abs(eye.xy),vec2(.000001));
 vec2 u=(-31.75-p.xy)*inv,v=(31.75-p.xy)*inv;
 vec2 hi=max(u,v),lo=min(u,v);
 float s=min(hi.x,hi.y);
 vec2 r=vec2(eye.x+eye.y,eye.x-eye.y);
 vec2 origin=vec2(p.x+p.y,p.x-p.y);
 vec2 v2=sign(r+vec2(.0000001))/max(abs(r),vec2(.000001));
 u=(-61.4-origin)*v2;v=(61.4-origin)*v2;
 hi=max(u,v);lo=max(lo,min(u,v));
 s=min(s,min(hi.x,hi.y));
 vec3 q=p+s*eye;
 if(s<max(lo.x,lo.y)||q.z>joinZ||q.z<1.)return -5000.;
 return s;
}
// The jet atlas holds swept material sections and fitted head outlines.
// Kernels move at their own rate. A short exposure uses the velocity
// near the local tip, with zero displacement at the wall.
int jetId(vec3 p){
 if(tick>202.)return p.x< -29.&&p.y<31.?7:6;
 if(p.x> -25.)return p.z<293.?5:p.x> -10.7?0:1;
 return p.z<303.?4:p.y>22.?2:3;
}
float jetDistance(vec3 p){
 vec3 uvw=(p-jetBox.xyz)/jetBox.w+vec3(.5,.5,0.);
 uvw.z*=jetGrid.x/jetGrid.y;
 if(max(max(abs(uvw.x-.5),abs(uvw.y-.5)),abs(uvw.z-.5))>.495)return 4.;
 return (field(uvw,jetGrid,jetsA,jetsB)*255.-128.)*(2.65/34.);
}
float spray(vec3 p,float base){
 bool late=tick>188.,west=p.x< -29.&&p.y<32.;
 vec3 flow=late?(west?vec3(-22.7,.19,-5.81):vec3(-4.,13.2,-4.6)):west?vec3(-15.7,1.22,-6.5):vec3(.44,16.,-8.1);
 vec3 v=p-flow*(t-(late?8.4:4.4));
 if(late&&west){
  float run=max(-31.6-p.x,0.);
  float age=tick-234.;
  // Advect detail along the outlet. The jet decelerates and broadens.
  v.x=-run*(1.+.024*run)+age*2.79;
  v.y+=.063*age;
  v.z+=.16*age;
  v*=vec3(.31,.74,.89);
 }
 float gust=roll(v*2.14)*.76+noise1(v.yzx*3.72)*.28+.45*billow(v*4.36);
 return base-gust*smoothstep(.29,3.6,block(p.xy))-.084;
}
float shutter(vec3 p,vec3 front,float center,float feather){
 if(jetExposure<=0.)return 1.-smoothstep(-feather,feather,center);
 vec4 velocity=jetVelocity[jetId(p)];
 if(tick>205.&&p.x< -31.4&&p.y>15.&&p.y<35.)velocity.xyz=vec3(-2.79,.093,-.14);
 vec3 blur=velocity.xyz-front*dot(velocity.xyz,front);
 vec3 dx=blur*jetExposure*.39*smoothstep(.25,4.,block(p.xy));
 float prev=spray(p-dx,jetDistance(p-dx));
 float next=spray(p+dx,jetDistance(p+dx));
 return 1.-dot(smoothstep(vec3(-feather),vec3(feather),vec3(prev,center,next)),vec3(.28,.44,.28));
}
// Pale suspended grains on the larger tips contrast with the shorter,
 // shaded jets just beneath the overhang.
 float latePuff(vec3 p){
  float x=tick>215.?(p.x< -29.?abs(p.z-202.):abs(p.z-210.)):min(abs(p.z-317.),abs(p.z-279.));
  float scale=tick>202.&&p.x< -29.&&p.z>207.?0.32:1.;
  return max(scale*smoothstep(3.,10.,block(p.xy)),1.-smoothstep(1.,8.,x));
 }
// A short volume march bounded by the actual moving geometry. Accumulate
// lighting and opacity continuously so a narrow stem can be translucent.
vec4 integrateJet(vec3 plane,vec3 eye,float nearS,float farS,out float surface){
 float s=nearS,weight=0.,first=0.;
 vec3 light=vec3(0.);
 float feather=.16+min(.49,stepSize*.84);
 surface=-5000.;
 for(int k=0;k<jetSteps;k++){
  if(s<=farS||weight>.977)break;
  vec3 p=plane+eye*s;
  float d=jetDistance(p);
  if(d>1.28){
   s-=max(.46,(d-.44)*.84);
   continue;
  }
  float edge=spray(p,d);
  float ds=clamp(.285-.21*d,.166,.57);
  float cover=shutter(p,eye,edge,feather);
  if(cover>.0005){
   if(surface< -4000.)surface=s;
   float away=smoothstep(.0,4.,block(p.xy));
   float ribbon=smoothstep(188.,202.,tick)*smoothstep(29.,32.,-p.x)*(1.-smoothstep(32.,36.,p.y));
   // Confine the brighter scattering to the tracked lower puff and its
   // changing feed. Adjacent rows are in shade even when crossing its path.
   float head=0.;
   if(westHead.w>.001&&ribbon>.0){
    vec3 a=vec3(-31.6,12.925,203.37)-westHead.xyz;
    float s=clamp(dot(p-westHead.xyz,a)/max(.0001,dot(a,a)),0.,1.-westTail);
    vec3 q=p-westHead.xyz-s*a;
    q.z-=.66*s*(1.-s);
    float scale=.31+westHead.w*(1.2-.73*s);
    head=(1.-smoothstep(.56,1.32,length(q)/scale))*smoothstep(.0,.94,westHead.w)*(.90-.41*s);
   }
   ribbon*=1.-head;
   float lobe=0.;
   if(ribbon>.01&&p.y>14.&&p.y<30.){
    int k=int(clamp(floor((280.52-p.z)/3.81+.5),0.,26.));
    vec4 a=pulses[k];
    vec3 q=p-a.xyz;
    float reach=clamp(q.x,0.,14.);
    q.x-=reach;
    vec3 plume=p+vec3(1.27*tick,0.,0.);
    float swirl=roll(plume*.57)+.48*noise1(p*1.47);
    float curl=roll((p+vec3(.69*tick,0.,0.))*.92);
    q.y+=.67*swirl;
    q.z+=.22*noise1(p*.93)+.20*swirl-.037*reach;
    float dist=dot(q*vec3(.215,.319,.56),q*vec3(.215,.319,.56));
    lobe=a.w*(1.-smoothstep(.13,1.21,dist))*(1.-.61*smoothstep(0.,12.,reach))*ribbon*(.95+.46*swirl+.37*curl);
   }
   float density=cover*(.92-.235*away)*(.88+.41*smoothstep(-.08,1.1,-d));
   density*=clamp(.98+.61*(d-edge),.6,1.35);
   density*=mix(1.,((flags&8)!=0?.165:.104)*(1.-.30*away),ribbon)+lobe*.354;
   float alpha=1.-exp(-min(ds,s-farS)*density);
   float q=(1.-weight)*alpha;
   float a=jetDistance(p+.69*sun);
   float b=jetDistance(p+1.73*sun);
   float soft=clamp(.54*(a-d)+.17*(b-d)+.34,0.,1.);
   float primary=latePuff(p);
   float rib=.87+.28*billow((p-vec3(1.,8.,-3.)*t)*4.14);
   float scatter=(.43+.59*soft+.53*(d-edge))*(.57+.41*primary)*rib;
   vec3 tint=mix(vec3(.77,.75,.71),vec3(1.,.94,.84),soft);
   // The grouped releases are shaded by the overhang. Keep the
   // larger, independently fitted heads distinct at the lower edge.
   float wave=smoothstep(204.,219.,tick)*smoothstep(15.,23.,p.y)*smoothstep(22.,29.,-p.x);
   tint=mix(tint,vec3(.73,.79,.83),.71*wave);
   scatter*=1.-wave*(.16+.09*smoothstep(0.,13.,block(p.xy)));
   vec3 mist=vec3(.35,.394,.447)*(.65+.17*soft+.15*(d-edge)+.19*clamp(-d,0.,1.));
   mist+=vec3(.091,.092,.092)*lobe*(.91+.23*soft+.49*(d-edge));
   if(ribbon>.02)mist*=.98+.17*roll(p*.71+vec3(tick*.43,0.,0.));
   vec3 shade=mix(tint*scatter,vec3(.48,.54,.59)*(.84+.43*soft+.23*(d-edge)),head);
   light+=q*mix(shade,mist,ribbon);
   first+=s*q;
   weight+=q;
  }
  s-=ds;
 }
 if(weight<.001)return vec4(0.);
 surface=mix(surface,first/weight,.29);
 return vec4(light/weight,weight);
}
void localDust(vec3 plane,vec3 eye,float first,int hit,float zScale,inout vec3 rgb,inout float depth){
 // Stop at the first opaque surface. A covered jet cannot reveal the wall.
 vec3 inv=sign(eye+vec3(.0000001))/max(abs(eye),vec3(.000001));
 vec3 a=(sprayMin-plane)*inv,b=(sprayMax-plane)*inv;
 vec3 mn=min(a,b),mx=max(a,b);
 float nearS=min(mx.x,min(mx.y,mx.z));
 float farS=max(first,max(mn.x,max(mn.y,mn.z)));
 if(hit==1&&first> -4000.){
  vec3 q=plane+eye*first;
  if(all(greaterThan(q,sprayMin-vec3(3.,2.,6.)))&&all(lessThan(q,sprayMax))){
   // Only near-field light blocked by the jets falls on the wall.
   float light=1.;
   for(int i=0;i<6;i++){
    float v=.19+float(i)*.23;
    float h=jetDistance(q+sun*v*v);
    light=min(light,mix(smoothstep(-.3,.26+.12*v*v,h),1.,.41*v));
   }
   rgb*=.86+.14*light;
  }
 }
 if(nearS<=farS)return;
 float surface;
 vec4 jet=integrateJet(plane,eye,nearS,farS,surface);
 if(jet.a<.001)return;
 rgb=mix(rgb,jet.rgb,jet.a);
 if(jet.a>.29)depth=clamp(.5-surface*zScale/4800.,0.,1.);
}

// The red-orange excess is a scalar estimate in tower coordinates. Its
// projection varies by viewpoint. It is not a temperature or energy scale.
void warmLight(vec3 plane,vec3 eye,float first,int hit,inout vec3 rgb){
 vec3 inv=sign(eye+vec3(.0000001))/max(abs(eye),vec3(.000001));
 vec3 base=vec3(-44.,20.,328.),volume=vec3(64.,32.,24.);
 vec3 a=(base-plane)*inv,b=(base+volume-plane)*inv;
 vec3 mn=min(a,b),mx=max(a,b);
 float lo=max(mn.x,max(mn.y,mn.z)),hi=min(mx.x,min(mx.y,mx.z));
 if(hi<=lo||eye.y<-.33)return;
 float wall=hit==1?first:(flags&1)!=0?wallDepth(plane,eye):-5000.;
 lo=max(lo,wall);
 if(hi<=lo)return;
 float total=0.,depth=0.;
 const float ds=.47;
 float start=hi-mod(hi,ds);
 for(int i=0;i<lightSteps;i++){
  float s=start-float(i)*ds;
  if(s<lo)break;
  vec3 q=(plane+eye*s-base)/volume;
  float val=textureLod(lightA,q,0.).r;
  if(blendN>.00001)val=mix(val,textureLod(lightB,q,0.).r,blendN);
  total+=val;depth+=val*s;
 }
 if(total<.002)return;
 float s=depth/total;
 float back=max(0.,first-s);
 float v=exp(-back*.023)*(1.-smoothstep(22.,55.,back));
 v*=smoothstep(-.33,.39,eye.y)*(1.-smoothstep(.10,.54,eye.z));
 if(hit==3&&back>1.)v*=.2;
 float value=total*.154;
 float strength=1.-exp(-2.28*value);
 vec3 light=mix(vec3(.89,.221,.076),vec3(1.17,.76,.39),smoothstep(.11,1.38,value));
 rgb=mix(rgb,light,v*strength);
}

// Sample both sides of each expanding roll along the ray. The depth
// buffer ends the integration at the first dense surface, including
// narrow pieces of steel visible through gaps in the nearer folds.
vec4 scatterSheet(vec3 p,vec3 front,float depth,vec3 background,float jitter){
 float sx=1.+.30*smoothstep(431.,900.,tick);
 vec3 inv=1./vec3(sx*413.4,sx*413.4,434.6);
 vec3 origin=vec3(.5,.5,3./164.);
 vec3 flow=vec3(0.,0.,t*3.+.47*(321.-band.y+1.48*max(246.94-crest,0.)));
 float travel=0.,transmit=1.;
 float age=tick-483.;
 // The rim clears more slowly at first. Match the later thin haze by 20.7 s.
 float dilution=mix(.045,.0475,smoothstep(563.,621.,tick));
 float k=exp(-dilution*age)*(1.-smoothstep(630.,693.,tick));
 float width=mix(1.71,3.29,smoothstep(518.,607.,tick));
 vec3 scattered=vec3(0.);
 for(int i=0;i<98;i++){
  if(travel>=depth-.01||transmit<.006)break;
  float ds=min(depth-travel,width);
  vec3 at=p-(travel+ds*(.5+.53*jitter))*front;
  vec3 uv=at*inv+origin;
  float d=sheet(uv);
  d=max(d,max(abs(at.x),abs(at.y))-204.*sx);
  if(d>6.){
   travel+=max(ds,d-3.3);
   continue;
  }
  vec3 v=at+vec3(-.052*at.z,-.038*at.x,0.)+flow;
  float relief=detail(v*1.24)+.118*noise1(v*1.67);
  float grain=relief+.89*billow(v*.079);
  float skin=d-grain*6.6;
  float fill=1.-smoothstep(-3.3,1.5,skin);
  if(fill>.001){
   // The slow shoulder retains more contrast than the exposed ends.
   float shoulder=smoothstep(86.,133.,at.y)*(1.-smoothstep(36.,79.,abs(at.x)));
   float local=fill*(.92+.38*shoulder)*(1.-.24*smoothstep(139.,190.,length(at.xy)));
   float exposed=clamp(.73+1.31*noise1(v*.049)+1.1*grain,.045,1.84);
   // Light catches the uneven outer roll. Keep its shadow on the
   // inside as it opens, without making the outer boundary opaque.
   float fringe=smoothstep(-8.,-1.5,skin);
   float alpha=1.-exp(-local*k*ds*exposed*(.78+1.26*fringe));
   float light=sheet(uv+9.6*sun*inv);
   float above=sheet(uv+21.5*sun*inv);
   float eddy=grain-.74*noise1(v*.103+sun*.39);
   float litFace=relief-detail((v+sun*2.8)*1.24);
   float bright=smoothstep(-4.4,4.3,.66*light+.34*above+eddy*7.6+litFace*5.8);
   float face=clamp((light-d)*.104+litFace*.65,0.,1.);
   float cap=smoothstep(.05,.91,face)*fringe;
   bright*=.68+.28*face;
   vec3 tint=mix(vec3(.206,.204,.201),vec3(1.,.918,.785),bright);
   tint+=vec3(.21,.193,.154)*cap;
   tint*=clamp(.975+.23*eddy+.14*litFace,.81,1.18);
   tint*=clamp(1.+.47*relief+.88*litFace+.224*noise1(v*1.14),.235,1.67);
   scattered+=transmit*alpha*tint;
   transmit*=1.-alpha;
  }
  travel+=ds;
 }
 return vec4(scattered+background*transmit,1.-transmit);
}
void main(){
`+cameraRay+`
 vec3 bg=mix(vec3(.159,.207,.242),vec3(.035,.068,.092),smoothstep(0.,1.44,length((screen-offset)*vec2(.89,1.))));
 float grain=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))-.5;
 gl_FragDepth=1.;
 color=vec4(bg+grain*.004,1.);
 if(flags==0)return;
 float first=-5000.;int hit=0;
 float backS=-5000.;
 vec3 through=vec3(0.);
 if(dispersing){
  ivec2 uv=ivec2(gl_FragCoord.xy);
  through=texelFetch(sceneColor,uv,0).rgb;
  color.rgb=through;
  gl_FragDepth=texelFetch(sceneDepth,uv,0).x;
  backS=(.5-gl_FragDepth)*4800./depthScale;
 }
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
 if(dispersing){
  vec3 inv=sign(front+vec3(.0000001))/max(abs(front),vec3(.000001));
  float sx=1.+.30*smoothstep(431.,900.,tick);
  vec3 start=(vec3(vec2(-sweepBox.x*sx),1.8)-plane)*inv;
  vec3 stop=(vec3(vec2(sweepBox.x*sx),sweepBox.y)-plane)*inv;
  vec3 lo=min(start,stop),hi=max(start,stop);
  s=min(hi.x,min(hi.y,hi.z));
  last=max(backS,max(lo.x,max(lo.y,lo.z)));
  // Intersect two nested conical bounds before sampling the atlas.
  // All times and camera angles use the same three-dimensional bounds.
  for(int j=0;j<3;j++){
   vec3 q=plane+s*front;
   float r=length(q.xy)/sx;
   float d=max(r-sweepBox.x,max(.868*(q.z+.57*r-sweepBox.z),.60*(q.z+1.32*r-sweepBox.w)));
   if(d<.3)break;
   s-=d;
  }
 }
 if(s<last)return;
 float dissolve=smoothstep(500.,581.,tick);
 vec4 veil=vec4(through,0.);
 if(dispersing&&dissolve>0.){
  veil=scatterSheet(plane+s*front,front,s-last,through,grain);
  color.rgb=mix(through,veil.rgb,dissolve);
  if(dissolve>=1.)return;
 }
 vec3 scatter=vec3(0.);
 float transmission=1.;
 bool insideHaze=false;
 // Trace the primary ray and its lighting samples through one copy of
 // the entire distance field. This also keeps the translated shader small.
 const vec2 e=vec2(1.,-1.);
 vec3 n=vec3(0.),search=vec3(0.);
 float ao=1.,shadow=.33,h=1.;
 int j=-1,left=surfaceSteps;
 vec3 hitDistances=vec3(1000.);
 for(int k=0;k<surfaceSteps+2*probeCount;k++){
  vec3 p=plane+front*s;
  vec3 dir=j==0?e.xyy:j==1?e.yyx:j==2?e.yxy:e.xxx;
  float u=float((j-3)*(j-3))*1.22;
  vec3 stepVec=j<0?vec3(0.):j<4?dir*h:j<8?search*u:sun*(j==8?20.:45.);
  vec3 ds=scene(p+stepVec);
  float d=min(ds.x,min(ds.y,ds.z));
  if(j>=0){
   if(j<4){
    n+=dir*d;
    if(j==3){n=normalize(n+.00001);search=normalize(n*.58+sun*.75);}
   }else if(j<8)ao-=.145*clamp(1.-d/min(u,8.1),0.,1.);
   else shadow+=(j==8?.035:.023)*d;
   if(++j<probeCount)continue;
   ds=hitDistances;
   d=min(ds.x,min(ds.y,ds.z));
  }else if(--left<0)break;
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
   if(j<0){
    h=clad?.17:gray?clamp(1.1+stepSize,.93,4.4):clamp(.48+stepSize*.90,.53,2.38);
    hitDistances=ds;
    n=vec3(0.);ao=1.;shadow=.33;j=0;
    continue;
   }
   j=-1;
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
    float fold=(1.-smoothstep(2.2+.14*max(at,0.),5.7+.21*max(at,0.),spread))*smoothstep(-4.,2.5,at)*(1.-smoothstep(21.,46.,at));
    float valley=(1.-smoothstep(13.,42.,abs(p.x+8.)))*smoothstep(47.,83.,p.y)*smoothstep(145.,190.,p.z)*(1.-smoothstep(242.,277.,p.z));
    shade*=1.-.51*valley*(1.-fold)*forkTip.w;
    tint=mix(tint,vec3(1.,.935,.802),fold*forkTip.w);
    if(!originalCloud&&p.z>160.&&p.z<342.){
     if(foldAmount.x>.0&&p.y>71.&&p.z<269.){
      vec2 q=flankOfLip(p);
      float v=foldAmount.x*smoothstep(191.,215.,p.z)*(1.-smoothstep(237.,257.,p.z));
      float near=(1.-smoothstep(2.1,6.9,abs(q.x)))*smoothstep(-4.,3.,q.y)*(1.-smoothstep(9.,26.,q.y));
      float inside=(1.-smoothstep(5.3,16.2,abs(q.x-13.1)))*(1.-smoothstep(-2.,8.,q.y));
      shade*=1.-.39*v*inside;
      shade+=v*near*vec3(.162,.148,.131)*(.51+.69*light);
     }
     if(foldAmount.y+foldAmount.z>.001&&p.y<64.&&p.x>22.){
      float z=p.z;
      vec2 q=alongFold(p);
      float level=smoothstep(179.,218.,z)*(1.-smoothstep(277.,308.,z));
      float reach=(1.-smoothstep(24.,50.,abs(q.y)));
      float outer=(1.-smoothstep(1.,9.5,abs(q.x)))*smoothstep(2.,9.,q.y)*reach;
      float dip=abs(q.x-16.7-.138*(z-249.));
      float trough=(1.-smoothstep(5.,24.,dip))*reach;
      vec2 q2=p.xy-axisAt(z,11,207.,18.,5);
      float under=abs(dot(q2,vec2(.91745,-.39783)));
      float high=foldAmount.y*level;
      float low=foldAmount.z*smoothstep(178.,226.,z)*(1.-smoothstep(248.,282.,z));
      float second=(1.-smoothstep(3.,12.,under))*(1.-smoothstep(14.,26.,length(q2)));
      float narrow=(1.-smoothstep(4.,10.,abs(q.x+9.4)))*reach;
      shade*=(1.-high*(.41*trough+.28*narrow))*(1.-low*.26*(1.-second)*(1.-smoothstep(12.,22.,length(q2))));
      float u=dot(p.xy,vec2(.91745,-.39783));
      float rim=(1.-smoothstep(2.,14.,abs(u-108.-.42*(z-247.))))*level;
      rim*=1.-smoothstep(0.,28.,abs(q.y));
      shade+=vec3(.29,.273,.217)*high*rim;
      shade+=vec3(.371,.354,.30)*(high*outer+.55*low*second)*(.64+.63*light);
     }
    }

    if(!originalCloud&&eastGain>0.&&p.x>69.&&p.y<89.&&p.z>86.&&p.z<318.){
     vec3 q=eastSection(p);
     float age=smoothstep(396.,461.,tick);
     float high=smoothstep(-.7,12.,q.z)*(1.-smoothstep(37.,61.,q.z));
     float dark=1.-smoothstep(2.6,6.8,abs(q.x+2.+.12*q.y));
     float support=smoothstep(-11.,1.,q.y)*(1.-smoothstep(10.,19.,q.y));
     float near=eastGain*high*support;
     float back=1.-smoothstep(2.5,6.,abs(q.x+16.+.1*q.y));
     float stripe=1.-smoothstep(.8,3.1,abs(q.x+8.6+.08*q.y));
     float lower=smoothstep(27.,65.,q.z)*smoothstep(105.,142.,p.x);
     float darkening=(.05+.22*dark+.24*back)*(1.-.52*age);
     shade*=1.-near*darkening;
     shade+=near*stripe*vec3(.22,.21,.17)*(.6+.61*light);
     float outside=1.-smoothstep(1.,4.1,abs(q.x-5.9+.15*q.y));
     shade+=near*outside*vec3(.38,.37,.33)*(.65+.54*light);
     shade*=1.-.19*lower*eastGain;
    }
    if(!originalCloud&&hook.w>0.&&abs(p.z-hook.z)<37.){
     vec3 q=localHook(p);
     float r=length(vec2(q.x+.9+.066*(q.z+10.),(q.z+16.)*.763));
     float k=hook.w*smoothstep(-13.,.6,q.y)*(1.-smoothstep(21.,35.,q.y));
     float inside=(1.-smoothstep(4.7,13.1,r))*smoothstep(-34.,-16.,q.z+.65*q.x);
     float rim=(1.-smoothstep(1.,5.8,abs(r-13.44)))*smoothstep(3.,9.,q.y)*smoothstep(-20.,-6.,q.z+.62*q.x);
     shade*=1.-k*.19*inside;
     shade+=vec3(.185,.174,.144)*rim*k*(.59+.66*light);
     float f=smoothstep(382.,438.,tick)*(1.-smoothstep(495.,546.,tick));
     float lip=abs(length(vec2(.94*q.x,.81*(q.z+15.)))-10.6);
     float roll=(1.-smoothstep(.65,4.6,lip))*smoothstep(-19.,-7.,q.z+.68*q.x);
     float reach=f*k*smoothstep(5.,15.,q.y);
     shade+=vec3(.33,.312,.287)*roll*reach*(.73+.47*light)*(1.-.81*smoothstep(.55,1.,shade.g));
    }
    if(hook.w>0.&&tick>379.&&tick<539.&&p.y>23.){
     // The short, returning tip curls towards the light above the
     // recessed side. The underside picks up some light from below.
     vec3 q=localHook(p);
     float top=1.-smoothstep(.6,4.25,abs(q.z+.047*q.x*q.x+1.3));
     float side=1.-smoothstep(.8,4.4,abs(q.x-10.-.06*q.z));
     float t0=smoothstep(379.,433.,tick)*(1.-smoothstep(485.,539.,tick));
     float span=t0*smoothstep(1.,11.,q.y)*(1.-smoothstep(25.,41.,q.y))*
      (1.-smoothstep(11.,18.,abs(q.x-1.)))*smoothstep(-28.,-20.,q.z)*(1.-smoothstep(2.,7.,q.z));
     float arc=span*max(top,side);
     float ambient=span*(1.-smoothstep(4.,21.,abs(q.z+13.)));
     shade+=vec3(.4,.39,.343)*(.73*arc+.34*ambient)*(1.-.8*smoothstep(.5,.97,shade.g));
     ao+=.38*arc*(1.-ao);
     float below=span*smoothstep(2.,13.,q.x)*smoothstep(-33.,-13.,q.z);
     shade+=vec3(.23,.206,.168)*below*(1.-smoothstep(.48,.86,shade.g));
    }
    if(northRoll.w>0.){
     vec3 q=p-northRoll.xyz;
     // Wrap light round the rough crest, with the deep bank behind it
     // still in shade. All cameras share the same moving surface.
     float phase=(tick-390.)*.052;
     float h=q.z+.036*pow(abs(q.x),2.);
     float back=smoothstep(-24.,7.,-q.x-.27*q.y)*(1.-smoothstep(-16.,8.,q.y))*
      smoothstep(-100.,-28.,q.z)*(1.-smoothstep(3.,23.,q.z));
     shade*=1.-.33*northRoll.w*back;
     float sx=q.x+.115*q.y-1.45*sin(phase+.31*q.z);
     float edge=length(vec3(sx*.043,(q.y-13.)*.047,(q.z+15.)*.035));
     float face=1.-smoothstep(.79,1.37,edge);
     float wrap=smoothstep(-11.,2.,q.y)*(1.-smoothstep(26.,39.,q.y));
     float signA=sin(.33*sx-.21*q.z+phase*.4)+.54*cos(.63*q.z-.17*q.y+.81*phase);
     float litBand=wrap*face*northRoll.w;
     float fleck=max(.0,.42+.29*signA+.21*n.x+.16*n.z);
     float fill=litBand*(.83+.49*light)*(.47+fleck);
     shade+=vec3(.32,.309,.264)*fill*(1.-.87*smoothstep(.37,.91,shade.g));
     tint=mix(tint,vec3(.99,.93,.8),.55*litBand);
     float cheek=northRoll.w*(1.-smoothstep(12.,28.,abs(q.x)))*smoothstep(-12.,6.,q.y)*(1.-smoothstep(22.,40.,q.y));
     float lift=(1.-smoothstep(1.,21.,abs(h+4.)))*(.38+.42*light);
     lift+=.63*(1.-smoothstep(14.,42.,abs(h+6.)))*(.47+.71*light);
     shade+=vec3(.27,.249,.216)*cheek*lift*(1.-.57*smoothstep(.51,1.,shade.g));
     float streak=abs(q.x-3.-.32*q.z-.85*sin(.62*q.z-.12*tick));
     float second=abs(q.x+6.-.28*q.z-1.1*sin(.47*q.z-.067*tick));
     float ridge=1.-smoothstep(1.,5.,min(streak,second));
     shade+=vec3(.25,.23,.195)*cheek*ridge*smoothstep(-49.,-32.,q.z)*(1.-smoothstep(-10.,-4.,q.z))*(.44+.8*light);
     shade*=1.-.15*cheek*(1.-smoothstep(3.,13.,abs(h+22.)));
    }
    if(splitCap.w>0.){
     vec3 q=p-splitCap.xyz;
     float cap=1.-smoothstep(4.,12.,abs(q.x+.49*q.z));
     float fall=(1.-smoothstep(3.,12.,abs(q.y)))*smoothstep(-18.,-1.,q.z)*(1.-smoothstep(1.,6.,q.z));
     shade+=vec3(.3,.29,.24)*splitCap.w*cap*fall*(.42+.48*light);
    }
    if(spurTip.w>0.){
     vec3 q=p-spurTip.xyz;
     float h=q.z+.06*q.y;
     float off=clamp(h/36.,0.,1.);
     float curl=2.7*sin(off*3.8)-.3;
     float lateral=q.x-.34*q.y-curl;
     float fall=spurTip.w*smoothstep(-1.7,1.7,h)*(1.-smoothstep(9.,25.,h));
     float area=fall*(1.-smoothstep(9.,19.,abs(q.y)));
     float edge=1.-smoothstep(.55,2.91,abs(lateral));
     float tip=area*edge*(1.-.36*smoothstep(6.,24.,h));
     float hollow=area*(1.-smoothstep(1.8,7.5,abs(lateral+5.9)));
     shade*=1.-.26*hollow;
     tint=mix(tint,vec3(1.,.973,.91),.75*tip);
     shade+=vec3(.6,.586,.548)*tip*(.81+.34*light)*(1.-.8*smoothstep(.56,.97,shade.g));
     ao+=.46*tip*(1.-ao);
    }
    if(fineRim.w>0.){
     vec3 q=p-fineRim.xyz;
     float side=abs(q.x+.123*q.z);
     float near=fineRim.w*(1.-smoothstep(10.,32.,side))*(1.-smoothstep(15.,37.,abs(q.y)));
     float core=near*smoothstep(-57.,-36.,q.z)*(1.-smoothstep(13.,29.,q.z));
     float cap=length(vec2(q.x+.69*q.z,.75*q.z));
     float fine=(1.-smoothstep(2.1,6.9,cap))*smoothstep(-.1,4.,q.y);
     float ridges=.5+.5*sin(q.z*.85-.17*q.x+.019*tick);
     shade*=1.-core*(1.-fine)*(.31+.099*ridges);
     float ridge=1.-smoothstep(1.3,6.,side);
     float stem=ridge*core*smoothstep(-48.,-24.,q.z)*smoothstep(-3.,4.,q.y);
     float edge=stem*(.41+.59*ridges);
     shade+=vec3(.46,.444,.394)*max(fine*core,edge)*(.88+.55*light)*(1.-.64*smoothstep(.54,.92,shade.g));
     ao+=.26*edge*(1.-ao);
     float tread=near*smoothstep(-87.,-64.,q.z)*(1.-smoothstep(-54.,-39.,q.z));
     shade+=vec3(.23,.215,.19)*(1.-ridges)*tread*(1.-smoothstep(1.,8.,side))*(.6+.43*light);
    }
    if(spineFade>0.&&p.z>216.&&p.z<355.&&p.x>8.&&p.y<58.){
     vec2 q=p.xy-edgeAt(p.z);
     float at=spineFade*smoothstep(216.,246.,p.z)*(1.-smoothstep(318.,355.,p.z));
     float v=q.x-.036*q.y;
     float near=at*(1.-smoothstep(18.,39.,abs(q.y)));
     float lightEdge=(1.-smoothstep(.75,5.95,abs(v-1.4)))*(1.-smoothstep(6.,18.,abs(q.y)));
     float second=1.-smoothstep(.2,3.8,abs(v+8.-.18*q.y));
     float behind=smoothstep(-33.,-2.,p.y)*(1.-smoothstep(16.,38.,p.y));
     float cover=at*behind*(1.-smoothstep(-16.,-1.,v))*smoothstep(8.,42.,p.x);
     float trough=1.-smoothstep(2.,13.,abs(v+14.));
     float line=lightEdge+.38*second;
     float low=smoothstep(211.,245.,p.z)*(1.-smoothstep(314.,357.,p.z));
     float dark=low*(1.-smoothstep(13.,36.,p.y))*smoothstep(18.,49.,p.x)*(1.-smoothstep(-36.,-15.,v))*at;
     shade*=1.-.14*dark;
     shade*=1.-.26*cover-.16*near*trough;
     float root=(1.-smoothstep(215.,282.,p.z))*at;
     shade+=vec3(.068,.067,.054)*root*(.47+.53*light);
     tint=mix(tint,vec3(.625,.67,.743),.51*cover);
     // The very narrow rim receives light scattered through its edge.
     // Keep changes in local contrast across the shadowed continuation.
     float width=near*line;
     tint=mix(tint,vec3(1.,.954,.86),.65*width);
     shade+=vec3(.58,.579,.534)*width*(.85+.42*light)*(1.-.8*smoothstep(.52,.94,shade.g));
     ao+=.59*width*(1.-ao);
    }
    if(!originalCloud&&tick>328.&&tick<518.&&p.y>87.){
     float age=tick-382.;
     vec3 q=p-vec3(14.+.064*age,105.+.15*age,259.3-.411*age);
     float top=q.z+.033*(q.x-3.)*(q.x-3.);
     float gain=smoothstep(328.,369.,tick)*(1.-smoothstep(423.,518.,tick));
     float side=gain*smoothstep(-21.,6.,q.y)*(1.-smoothstep(22.,39.,q.y));
     float crest=(1.-smoothstep(.6,6.,abs(top+1.4)))*(1.-smoothstep(8.,17.,abs(q.x-2.)));
     float edge=smoothstep(-71.,-49.,q.z)*(1.-smoothstep(-23.,-9.,q.z))*(1.-smoothstep(3.,11.,abs(q.x-15.)));
     shade+=vec3(.315,.301,.252)*side*(crest+edge)*(.63+.82*light);
    }

    shade+=vec3(.22,.213,.194)*fold*forkTip.w;
    if(northRoll.w>0.){
     vec3 q=p-northRoll.xyz;
     float along=smoothstep(3.,24.,q.x)*(1.-smoothstep(36.,55.,q.x));
     float side=smoothstep(6.,29.,q.y)*(1.-smoothstep(62.,85.,q.y));
     float below=q.z+13.+.26*q.x;
     float foldLight=smoothstep(-23.,-4.,below)*(1.-smoothstep(4.,17.,below));
     float gain=northRoll.w*along*side*foldLight;
     shade+=vec3(.3,.292,.252)*gain*(.61+.63*light);
    }
    if(!originalCloud&&tick>312.&&tick<458.){
     vec3 q=p-innerEdge.xyz;
     float edge=(1.-smoothstep(.12,.91,abs(lowerLip(p))))*(1.-smoothstep(3.25,7.2,length(q)));
     shade*=1.-.64*edge*innerEdge.w;
     vec3 a=p-outerEdge.xyz;
     float v=clamp(dot(a,vec3(-.38,-.68,.634)),0.,30.);
     float thin=length(a-v*vec3(-.38,-.68,.634));
     float flank=(1.-smoothstep(2.8,6.4+.12*v,thin))*outerEdge.w;
     shade*=1.-flank*(.15+.45*(1.-smoothstep(1.3,6.3,v)));
     float under=length(vec2(p.x+19.,p.y-forkTip.y+21.)*vec2(.69,1.));
     float rollBack=(1.-smoothstep(9.,26.,under))*(1.-smoothstep(-4.,23.,at))*forkTip.w;
     shade*=1.-.44*rollBack;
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
    if(!originalCloud&&(flags&10)==2&&!moving){
     // Soft shadow cast on the cladding under the projecting rim.
     float canopy=band.y-mix(12.,-6.,smoothstep(170.,246.,tick));
     float dist=clamp(canopy-p.z,0.,78.);
     shade*=1.-.42*(1.-smoothstep(0.,72.,dist))*smoothstep(69.,105.,tick);
     float bevel=smoothstep(29.48,29.96,min(abs(q.x),abs(q.y)));
     shade*=1.+.51*bevel;
    }
   }
   if(dispersing){
    // Larger-scale light and occlusion follow the moving rolls. Preserve
    // the finer normal and its contrast on either side of the lip.
    float sx=1.+.30*smoothstep(431.,900.,tick);
    vec3 u=(vec3(p.xy/sx,p.z)/2.65+vec3(78.,78.,3.))/vec3(156.,156.,164.);
    vec3 ray=vec3(sun.xy/sx,sun.z)/(2.65*vec3(156.,156.,164.));
    float a=sheet(u+ray*7.1),b=sheet(u+ray*15.3);
    float exposed=smoothstep(-2.2,5.8,.56*a+.44*b);
    float exposedLip=smoothstep(-2.9,4.8,a);
    float gain=smoothstep(448.,502.,tick);
    float rollLight=(exposed-.74)*.47+(exposedLip-.66)*.24;
    rollLight*=1.-.97*smoothstep(.41,.73,shade.g);
    shade*=1.+gain*rollLight;
    tint=mix(tint,vec3(.7,.7,.73),.26*gain*(1.-exposed));
    ao*=1.-.23*gain*(1.-exposedLip);
   }
   vec3 lit=tint*shade*(.20+.80*ao)+vec3(.026,.039,.054);
   if(dispersing){
    float peak=max(0.,lit.r-.86);
    lit*=1.-.7*smoothstep(448.,497.,tick)*peak*peak/(peak+.24)/max(.86,lit.r);
    // Fine relief belongs to the near lip. Reduce it with the opacity of
    // the material immediately behind the hit, especially at grazing angles.
    vec3 dense=mix(through,lit+grain*.006,smoothstep(448.,465.,tick));
    float nearRoll=0.;
    if(dissolve>0.){
     float sx=1.+.30*smoothstep(431.,900.,tick);
     vec3 inv=1./vec3(sx*413.4,sx*413.4,434.6);
     vec3 u=p*inv+vec3(.5,.5,3./164.);
     float mass=.59*sheet(u-front*inv*5.)+.41*sheet(u-front*inv*13.);
     float facing=smoothstep(.0,.81,dot(n,front));
     float depth=(1.-smoothstep(-6.2,1.,mass))*smoothstep(0.,8.,s-backS);
     float contrast=1.-smoothstep(531.,581.,tick);
     nearRoll=depth*contrast*facing*veil.a;
     // Once the dust thins, its lit surface must let the same
     // background through as the volume along this ray.
     dense=mix(through,dense,mix(1.,veil.a,smoothstep(513.,566.,tick)));
    }
    color.rgb=mix(dense,veil.rgb,dissolve*(1.-nearRoll));
    return;
   }
   gl_FragDepth=clamp(.5-s*depthScale/4800.,0.,1.);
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
   first=s;
   hit=clad?1:gray?3:2;
   // The early veil pass reads the material and diffuse light from
   // the otherwise unused alpha channel of the opaque colour target.
   color=vec4(lit+grain*.006,clad?1.:gray?.86:light*.75);
   break;
  }
  s-=max(d*.765,.29);
  if(s<last)break;
 }
 if(fineJets){
  float opaqueDepth=gl_FragDepth;
  localDust(plane,front,first,hit,depthScale,color.rgb,gl_FragDepth);
  if(opaqueDepth!=gl_FragDepth)color.a=1.;
 }
 if(warm)warmLight(plane,front,first,hit,color.rgb);
 color.rgb=scatter+transmission*color.rgb;
}`;
// Integrate the two margins only for the short interval before the
// fork opens. Reuse the colour and depth pair needed by the later dust.
// The same camera rays stop at the nearest wall, jet or opaque billow.
const bankFS=`#version 300 es
`+common+`
precision highp sampler3D;
uniform sampler3D noiseMap;
uniform sampler2D sceneColor;
uniform highp sampler2D sceneDepth;
uniform vec2 res;
uniform float tick,t;
uniform vec3 band;
out vec4 color;
`+cloudNoise+`
// Thin returns and entrained dust seen just above the rolling edge.
// The two short streaks have independent lengths, angles and opacities.
uniform vec3 smallCrest,firstCrest,brightTip,rootTip,shortTip;
uniform vec3 eastTrack,nearTrack,aTrack,underTip,leftPiece;
uniform vec4 point;
uniform int steps;
vec2 curlDust(vec3 base,vec3 dir,vec3 vector,float r,float first){
 float sq=dot(vector,vector),h=dot(dir,vector);
 float u=clamp(dot(base,vector-dir*h)/max(.0001,sq-h*h),0.,1.);
 vec3 seed=vec3(u*9.1,vector.x*1.4,1.33*t);
 float side=noise1(seed)+.36*billow(seed*1.94);
 vec3 bend=vec3(2.1*side,1.28*noise1(seed.yzx),0.)+.084*vec3(vector.xy,0.);
 vec3 a=base-u*vector-bend*(4.*u*(1.-u));
 float s=-dot(a,dir);
 vec3 p=a+s*dir;
 float d=dot(p,p);
 if(d>r*r*4.||s<first-r*2.)return vec2(0.);
 float turn=noise1((p+u*vector)*.47+vec3(.37,-.46,-1.2)*t);
 float soft=1.+.41*turn+.38*noise1(p*1.08+u*vector*.57)+.49*side;
 float width=r*max(.61,soft)*(.97-.5*u+.53*smoothstep(.77,1.,u));
 float amount=(1.-smoothstep(0.,1.51,d/(width*width)))*(.95+.49*turn);
 float thick=mix(width,min(width*3.6,sqrt(sq)),pow(min(1.,abs(h)*inversesqrt(sq)),4.));
 float mass=amount*max(0.,min(s-first+thick,2.*thick))*.124;
 return vec2(mass,mass*(.87+.33*turn));
}
vec3 thinCurls(vec3 plane,vec3 dir,float first,vec3 rgb){
 vec3 start=shortTip+vec3(4.,5.,-15.);
 vec2 a=curlDust(plane-start,dir,shortTip-start,2.9,first);
 vec2 b=curlDust(plane-start-vec3(-1.,2.,-5.),dir,vec3(-11.,1.,9.),2.87,first);
 // Two brief fans arc back into the darker flank. The first is most
 // visible as the return separates, the other follows its rolling base.
 vec3 foot=plane-start;
 vec2 fan=curlDust(foot,dir,vec3(-9.,4.,-11.),7.7,first);
 fan+=curlDust(foot-vec3(-7.,3.,-10.),dir,vec3(-10.,1.,-1.),3.1,first);
 fan+=curlDust(foot-vec3(-4.,1.,-6.),dir,vec3(-9.,5.,-14.),3.5,first);
 float pulse=smoothstep(193.,260.,tick)*(1.-smoothstep(308.,352.,tick));
 float weight=smoothstep(182.,222.,tick)*(1.-smoothstep(346.,392.,tick));
 vec2 v=(a+.51*b+fan*vec2(.77,.69)*pulse)*weight;
 return mix(rgb,vec3(.99,.945,.854)*v.y/max(.001,v.x),1.-exp(-v.x));
}
// Integrate along the moving eastern margin. The overhang spreads
// with height behind C. Each ray ends at the nearest opaque surface.
vec3 sideDust(vec3 plane,vec3 dir,float first,vec3 background){
 float weight=smoothstep(154.,218.,tick)*(1.-smoothstep(334.,436.,tick));
 float age=t-7.7;
 vec3 inv=sign(dir+vec3(.0000001))/max(abs(dir),vec3(.000001));
 float stop=eastTrack.z-22.;
 vec3 a=(vec3(21.,-92.,stop)-plane)*inv,b=(vec3(219.,83.,457.)-plane)*inv;
 vec3 mn=min(a,b),mx=max(a,b);
 float top=min(mx.x,min(mx.y,mx.z));
 float end=max(first,max(mn.x,max(mn.y,mn.z)));
 if(top<=end)return background;
 float delta=(top-end)/float(steps),mass=0.,lit=0.;
 for(int i=0;i<steps;i++){
  vec3 p=plane+dir*(top-(float(i)+.5)*delta);
  float h=p.z-eastTrack.z;
  float high=smoothstep(band.x-42.,band.x+45.,p.z);
  vec2 q=p.xy-eastTrack.xy;
  q+=vec2(.18,-.069)*h-vec2(21.,3.)*high;
  vec3 local=p-vec3(4.1,-3.4,-8.5)*age;
  local.z*=.72;
  float shape=1.-length((q+vec2(4.,-3.))*mix(vec2(.030,.026),vec2(.018,.017),high));
  float bank=shape+.81*billow(local*.10)+.45*noise1(local*.232)+.22*noise1(local*.47);
  float fog=smoothstep(-15.,25.,h)*smoothstep(-.09,.69,bank)*(1.-smoothstep(372.,438.,p.z));
  float bright=.54+.17*high+.23*billow(local*.133)+.21*noise1(local*.284);
  // In the north views a shadow still connects the two tips just
  // after C clears the roll. Keep their separate lower edges visible.
  float duration=smoothstep(-4.,10.,h)*(1.-smoothstep(76.,153.,h));
  vec2 foot=p.xy-eastTrack.xy+vec2(16.+.2*h,-10.-.15*h);
  float pocket=length(foot*vec2(.042,.051))-.31*billow(local*.23);
  float shade=(1.-smoothstep(.25,1.1,pocket))*duration;
  float dense=2.8*shade;
  mass+=fog+dense;
  lit+=fog*bright+dense*(.51*bright+.11);
 }
 float optical=weight*delta*mass*.0169;
 return mix(background,vec3(.23,.24,.26)+vec3(.68,.609,.518)*lit/max(.01,mass),1.-exp(-optical));
}

// This shadowed return appears above the west shoulder in both northern
// views. Its crest moves back toward the column as the lower edge spreads.
uniform vec3 westPeak;
vec3 westDust(vec3 plane,vec3 dir,float first,vec3 background){
 vec3 inv=sign(dir+vec3(.0000001))/max(abs(dir),vec3(.000001));
 vec3 corner=vec3(westPeak.x-74.,-78.,westPeak.z-114.);
 vec3 a=(corner-plane)*inv,b=(vec3(westPeak.x+94.,51.,westPeak.z+23.)-plane)*inv;
 vec3 mn=min(a,b),mx=max(a,b);
 float top=min(mx.x,min(mx.y,mx.z));
 float end=max(first,max(mn.x,max(mn.y,mn.z)));
 if(top<=end)return background;
 float ease=smoothstep(211.,284.,tick);
 float late=smoothstep(328.,436.,tick);
 float fan=smoothstep(207.,262.,tick);
 float mass=0.,lit=0.,delta=(top-end)/float(steps);
 for(int i=0;i<steps;i++){
  vec3 p=plane+dir*(top-(float(i)+.5)*delta);
  vec3 v=p-westPeak;
  vec3 seed=v+vec3(-.4,.3,.8)*(t-9.);
  float lean=v.x-(.44+.19*fan)*min(0.,v.z+10.);
  float r=length(vec3((v.x-1.)*.96,v.y*.82,v.z+10.))-11.-3.*late;
  float body=length(vec3((lean-11.)*.88,v.y+2.,(v.z+37.)*.78))-24.-6.*late;
  float lip=length(vec3((v.x-19.)*.68,v.y*.89,(v.z+22.)*1.6))-21.+8.*ease;
  float inner=length(vec3((v.x-39.)*.79,v.y+12.,(v.z+41.)*.71))-30.;
  float d=min(min(r,body),min(lip,inner));
  if(d>14.)continue;
  float eddy=roll(seed*.142)+.51*noise1(seed*.37)+.28*noise1(seed*.71);
  float dens=(1.-smoothstep(-7.,1.+late*9.,d-8.1*eddy))*smoothstep(-112.,-68.,v.z);
  float shine=.56+.65*eddy+.46*noise1(seed*.116)+.31*smoothstep(-70.,-8.,v.z);
  mass+=dens;
  lit+=dens*shine;
 }
 float weight=smoothstep(178.,239.,tick)*(1.-smoothstep(356.,444.,tick));
 float optical=weight*delta*mass*.063;
 return mix(background,vec3(.104,.128,.162)+vec3(.196,.217,.241)*lit/max(.01,mass),1.-exp(-optical));
}

// Cool interior below the hanging smoke and the two lips in sunlight.
// Lighting follows the moving folds in world space, including in orbit.
vec3 bankLight(vec3 p,vec3 rgb,float material){
 float on=smoothstep(157.,218.,tick)*(1.-smoothstep(348.,444.,tick));
 if(material>.8){
  float low=smoothstep(193.,254.,p.z)*(1.-smoothstep(342.,401.,p.z));
  float inner=1.-smoothstep(64.,141.,length(p.xy));
  return mix(rgb,rgb*.39+vec3(.096,.104,.119),on*low*inner);
 }
 float light=material/.75;
 float h=band.x+5.+.42*max(0.,tick-316.);
 float height=smoothstep(115.,160.,p.z)*(1.-smoothstep(398.,420.,p.z));
 float upper=smoothstep(h-3.,h+19.,p.z);
 float depth=1.-smoothstep(24.,63.,p.y);
 float side=smoothstep(41.,78.,p.x-.13*p.y);
 float loft=depth*mix(upper,1.,side)*smoothstep(h-50.,h-11.,p.z);
 float behind=1.-smoothstep(-14.,17.,p.x+.075*(p.z-h));
 float crown=smoothstep(29.,75.,p.y);
 float near=smoothstep(5.,32.,p.x)*(1.-smoothstep(41.,76.,p.x));
 float fold=smoothstep(5.,23.,p.y-45.)*(1.-smoothstep(63.,96.,p.y));
 float shade=clamp(.51*loft+behind*(.64-.21*crown)+.55*near*fold,0.,1.);
 vec3 local=p-smallCrest;
 float arc=local.x-16.-.14*local.z+.07*local.y;
 float recess=(1.-smoothstep(4.,17.,abs(arc)))*smoothstep(-61.,-18.,local.z)*
  (1.-smoothstep(2.,15.,local.z))*(1.-smoothstep(23.,63.,abs(local.y+16.)));
 float nearTop=1.-smoothstep(3.,13.,abs(local.z+3.+.008*local.x*local.x));
 float rim=nearTop*smoothstep(31.,61.,p.y)*(1.-smoothstep(8.,20.,local.x))*smoothstep(-49.,-26.,local.x);
 float curl=clamp(-local.z/69.,0.,1.);
 float lead=6.5+4.5*sin(3.14159*curl)+2.7*smoothstep(292.,349.,tick);
 float edge=1.-smoothstep(.9,6.4,abs(local.x-lead+1.5*noise1(local*.27)));
 float fall=edge*smoothstep(0.,12.,local.y)*(1.-smoothstep(28.,46.,local.y))*
  smoothstep(-82.,-57.,local.z)*(1.-smoothstep(-5.,4.,local.z))*smoothstep(205.,268.,tick);
 float penumbra=(1.-smoothstep(-2.,22.,local.x))*smoothstep(50.,85.,p.y)*
  (1.-smoothstep(-4.,11.,local.z))*smoothstep(210.,266.,tick);
 float under=clamp(shade+.53*recess+.55*penumbra,0.,1.)*(1.-max(rim,fall)*.82);
 vec3 col=rgb*(1.-under*vec3(.61,.54,.48))+under*vec3(.042,.061,.084);
 float aft=smoothstep(28.,68.,-p.x)*smoothstep(185.,278.,p.z);
 col=mix(col,col*.35+vec3(.123,.153,.18),aft);
 float high=smoothstep(291.,329.,p.z)*(1.-smoothstep(383.,413.,p.z));
 vec3 q=p-brightTip;
 float tuft=(1.-smoothstep(10.,25.,length((q-vec3(2.,7.,-7.))*vec3(1.,.8,.61))))*
  smoothstep(-37.,-12.,q.z);
 float smoke=high*(1.-tuft)*smoothstep(2.,26.,p.x)*(1.-smoothstep(35.,69.,p.y))*
  smoothstep(1.,21.,local.z-9.);
 col=mix(col,col*.32+vec3(.122,.141,.16),smoke);
 float outer=smoothstep(59.,79.,p.x)*(1.-smoothstep(114.,147.,p.x));
 float lip=outer*smoothstep(303.,321.,p.z)*(1.-smoothstep(368.,389.,p.z))*smoothstep(7.,25.,p.y);
 float foldEdge=smoothstep(6.,19.,p.y)*(1.-smoothstep(38.,55.,p.y))*
  smoothstep(10.,21.,p.x)*(1.-smoothstep(41.,49.,p.x));
 float early=smoothstep(147.,187.,p.z)*(1.-smoothstep(234.,258.,p.z));
 // The narrow highlight runs down the existing tuft. Its near side is
 // seen against smoke from the north and in profile from the northeast.
 vec3 w=p-rootTip;
 float u=w.x+2.5-.184*w.z-1.4*noise1(p*.7);
 float stripe=(1.-smoothstep(.7,3.8,abs(u)))*(1.-smoothstep(5.,14.,abs(w.y-10.)));
 stripe*=smoothstep(-18.,-7.,w.z)*(1.-smoothstep(10.,18.,w.z))*smoothstep(212.,252.,tick);
 float shine=.33*high*tuft+.28*lip+.19*early*foldEdge+.26*rim+.39*fall;
 col+=vec3(1.,.945,.827)*(shine*(.38+.54*light)+.43*stripe*(.63+.44*light));
 // Broad shadow on the lower side of C and a separate brighter rim
 // just inside it. Both incline with the fall, as seen from the east.
 float z0=firstCrest.z-19.,z1=min(eastTrack.z+11.,firstCrest.z-40.);
 float s=clamp((z0-p.z)/(z0-z1),0.,1.);
 float x=mix(firstCrest.x+22.,eastTrack.x-14.,s*(1.6-.6*s));
 float y=mix(firstCrest.y+13.,eastTrack.y+16.+10.*smoothstep(232.,347.,tick),s);
 float crossDist=p.x-x+1.65*noise1((p-firstCrest)*.214);
 float wake=(1.-smoothstep(14.,40.,abs(p.y-y)))*smoothstep(z1-14.,z1+1.,p.z)*
  (1.-smoothstep(z0-6.,z0+8.,p.z))*(1.-smoothstep(305.,379.,tick));
 float unsunlit=1.-smoothstep(4.,15.,abs(crossDist-1.));
 col=mix(col,col*vec3(.59,.64,.68)+vec3(.082,.097,.109),wake*unsunlit);
 float strip=1.-smoothstep(1.,5.,abs(crossDist+9.));
 float outerRim=1.-smoothstep(1.,6.,abs(crossDist-8.));
 col+=vec3(.23,.22,.19)*(strip+.79*outerRim)*wake*(.48+.61*light);
 // The brighter, narrower edge follows K down the front. The adjacent
 // side is in partial shadow until it turns out at the bottom.
 vec3 k=p-nearTrack;
 float turn=smoothstep(234.,291.,tick)*(1.-smoothstep(310.,358.,tick));
 float crest=k.x+.27*k.y+.035*k.z+2.1*noise1(k*.25);
 float track=smoothstep(-9.,3.,k.z)*(1.-smoothstep(67.,105.,k.z))*
  (1.-smoothstep(11.,32.,abs(k.y-7.)))*turn;
 float narrow=1.-smoothstep(.8,4.9,abs(crest-1.));
 float into=1.-smoothstep(4.,22.,abs(crest+5.));
 col=mix(col,col*.48+vec3(.082,.094,.102),into*track);
 col+=narrow*track*vec3(.31,.305,.27)*(.61+.54*light);
 // Light wraps around the forward edge of the faster fold, leaving
 // the hollow above it in shadow.
 col+=vec3(.19,.184,.165)*fall*(.77+.92*noise1(local*.51));
 // The two thin light returns either side of the wake above the
 // rotating frame move as it falls behind the foreground roofs.
 vec3 frame=p-aTrack;
 float up=smoothstep(1.,16.,frame.z)*(1.-smoothstep(57.,105.,frame.z));
 float nearA=up*(1.-smoothstep(8.,27.,abs(frame.y-6.-.2*frame.z)))*
  smoothstep(184.,225.,tick)*(1.-smoothstep(255.,298.,tick));
 float branch=frame.x+.18*frame.y-.079*frame.z+1.73*noise1(frame*.29);
 float rims=1.-smoothstep(.6,3.9,min(abs(branch-13.6),abs(branch-2.6)));
 col=mix(col,col*.59+vec3(.08,.093,.104),nearA);
 col+=vec3(.35,.341,.301)*rims*nearA*(.61+.54*light);
 vec3 dart=p-leftPiece;
 float fringe=1.-smoothstep(3.,15.,length(dart.xy+vec2(.25,-.04)*dart.z));
 fringe*=smoothstep(0.,17.,dart.z)*(1.-smoothstep(69.,108.,dart.z))*
  smoothstep(209.,261.,tick)*(1.-smoothstep(342.,393.,tick));
 col+=vec3(.24,.234,.19)*fringe*(.63+.61*light);
 vec3 rollTop=p-firstCrest;
 rollTop.z-=4.1*smoothstep(240.,284.,tick)*(1.-smoothstep(307.,353.,tick));
 float litLip=1.-smoothstep(2.,6.8,abs(rollTop.z+1.+.14*abs(rollTop.x)+.006*rollTop.x*rollTop.x));
 litLip*=smoothstep(-21.,-4.,rollTop.x)*(1.-smoothstep(22.,37.,rollTop.x))*
  (1.-smoothstep(6.,27.,abs(rollTop.y-6.)));
 col+=vec3(.32,.307,.269)*litLip*(.5+.51*light);
 vec3 curlSide=p-shortTip;
 float turnBack=length((curlSide-vec3(1.,10.,-19.))*vec3(.74,.59,.93));
 float pale=(1.-smoothstep(7.,18.,turnBack))*smoothstep(208.,247.,tick)*(1.-smoothstep(308.,359.,tick));
 col+=vec3(.309,.281,.23)*pale*(.54+.65*light);
 // The short upright is seen against the shadow of the smoke. Keep
 // indirect light in that shadow when the upper lobes overlap.
 float upright=1.-smoothstep(9.,26.,length((p-underTip)*vec3(1.,1.,.48)));
 col=mix(col,vec3(.132,.16,.18)+.44*rgb,.82*upright);
 // Follow the moving tip of the fork and the curl which feeds it.
 vec3 kf=p-point.xyz;
 float rise=clamp(kf.z,0.,45.);
 float edgeDist=length(kf.xy+vec2(.147,.955)*rise);
 float width=2.3+.12*rise;
 float lip2=1.-smoothstep(width*.69,width*1.93,edgeDist);
 float reach=smoothstep(-5.,2.,kf.z)*(1.-smoothstep(27.,57.,kf.z));
 float hot=lip2*reach*point.w;
 vec3 p2=p-vec3(20.,112.,firstCrest.z+3.);
 float outerShade=smoothstep(319.,387.,tick)*(1.-smoothstep(41.,72.,abs(p2.y)))*
  (1.-smoothstep(4.,16.,abs(p2.x-1.+.06*p2.z)))*
  smoothstep(-89.,-46.,p2.z)*(1.-smoothstep(-15.,-4.,p2.z));
 col=mix(col,col*.43+vec3(.031,.057,.077),outerShade*.88);
 col+=hot*vec3(.34,.328,.29)*(.54+.42*light);
 return mix(rgb,col,on*height);
}

void main(){
`+cameraRay+`
 ivec2 uv=ivec2(gl_FragCoord.xy);
 gl_FragDepth=texelFetch(sceneDepth,uv,0).x;
 vec4 solid=texelFetch(sceneColor,uv,0);
 float first=(.5-gl_FragDepth)*4800./depthScale;
 vec3 rgb=solid.rgb;
 if(solid.a<.95)rgb=bankLight(plane+front*first,rgb,solid.a);
 if(tick>178.)rgb=westDust(plane,front,first,rgb);
 rgb=sideDust(plane,front,first,rgb);
 if(tick>182.&&tick<392.)rgb=thinCurls(plane,front,first,rgb);
 color=vec4(rgb,1.);
}`;
const hardVS=`#version 300 es
`+common+`
layout(location=0) in vec3 p;
layout(location=1) in vec3 normal;
layout(location=2) in vec3 tint;
out vec3 N,C;
out float distanceAlong;
uniform vec4 sectionAxis;
uniform vec2 reach;
void main(){
 vec3 q=B*(p-target);
 gl_Position=project(q);
 gl_Position.z-=gl_Position.w*reach.x/2400.;
 distanceAlong=dot(p,sectionAxis.xyz)+sectionAxis.w;
 N=B*normal;C=tint;
}
`;
const hardFS=`#version 300 es
precision highp float;
in vec3 N,C;
in float distanceAlong;
out vec4 color;
uniform vec2 reach;
uniform float sectionLight[8];
uniform bool hidden;
uniform float visibility;
void main(){
 if(reach.y>0.){
  float u=clamp(distanceAlong,0.,6.999);
  int i=int(u);
  float opacity=mix(sectionLight[i],sectionLight[i+1],fract(u));
  vec3 gray=C.g>.75?vec3(1.,.986,.919):C*.52;
  color=vec4(gray,1.-exp(-opacity*reach.y*visibility));
  return;
 }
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
uniform float extent,baseZ,pad;
uniform vec2 tiles;
out vec3 local;
flat out float radius;
flat out vec4 sweep;
void main(){
 float idx=float(gl_VertexID);
 vec2 vertex=vec2((idx==1.||idx==4.||idx==5.)?1.:-1.,(idx==2.||idx==3.||idx==5.)?1.:-1.);
 float pitch=extent/dims.x;
 vec2 origin=vec2(mod(slice,floor(tiles.x)),floor(slice/floor(tiles.x)));
 float height=(slice+.5)*pitch+baseZ-ball.z;
 float support=ball.w+max(toPrevious.w,0.)+pad;
 vec3 mid=toPrevious.xyz*.5;
 float dz=max(0.,abs(height-mid.z)-abs(mid.z));
 float halfSize=sqrt(max(support*support-dz*dz,0.));
 vec2 xy=clamp(ball.xy+mid.xy+(halfSize+abs(mid.xy))*vertex,vec2(-extent*.5),vec2(extent*.5));
 vec2 uv=(origin+xy/extent+.5)/tiles;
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
// Fine airborne detail shares the solid pass's world space and depth buffer.
// Integrate the chord through each soft sphere. A mesh can cover part of its
// own wake and nearby volumes continue to overlap when the camera moves.
function trailPass(gl,program,setupBuffer,data){
 const vs=`#version 300 es
`+common+`
layout(location=0) in vec3 xyz;
layout(location=1) in vec4 sizeAlpha;
layout(location=2) in vec4 pigment;
uniform vec2 pixel;
out vec2 coord;
flat out vec4 dye,params;
void main(){
 vec3 q=B*(xyz-target);
 vec4 p=project(q);
 vec2 side=vec2((gl_VertexID&1)==0?-1.:1.,gl_VertexID<2?-1.:1.);
 float r=max(sizeAlpha.x,pixel.y*p.w/scale.y);
 vec2 stretch=vec2(max(.1,abs(pigment.a)),1.);
 p.xy+=side*scale*r*stretch;
 gl_Position=p;coord=side;
 dye=pigment;params=vec4(r,sizeAlpha.yzw);
}
`;
 const fs=`#version 300 es
precision highp float;
in vec2 coord;
flat in vec4 dye,params;
out vec4 color;
uniform vec2 optical;
void main(){
 float r2=dot(coord,coord);
 if(r2>=1.)discard;
 float h=sqrt(1.-r2);
 gl_FragDepth=gl_FragCoord.z-(params.x*h+optical.x)/4800.;
 if(dye.a<0.){
  float f=.81*exp(-10.2*r2)+.19*exp(-3.41*r2);
  color=vec4(dye.rgb,params.y*f);
 }else{
  float k=params.z;
  float t=sin(5.*coord.x+2.62*coord.y+k)+sin(8.4*coord.y-3.4*coord.x-k*1.7);
  float air=h*max(0.,1.-r2+.097*t);
  float opacity=1.-exp(-params.y*air*optical.y);
  color=vec4(dye.rgb*(.99+.07*t+.07*coord.y-.051*coord.x),opacity);
 }
}
`;
 const pass=program(vs,fs),[vao,buf]=setupBuffer([3,4,4]);
 gl.bindVertexArray(vao);
 for(let i=0;i<3;i++)gl.vertexAttribDivisor(i,1);
 gl.bindVertexArray(null);
 const {plus,scale,dot,unit,blend}=FieldParts;
 const ease=x=>x<=0?0:x>=1?1:x*x*(3.-2.*x);
 const dust=[],bright=[],points=[];
 let active=dust;
 function seed(p,r,a,k,tint,ratio=1){
  if(a<.002||r<.01)return;
  (ratio<0?points:active).push([p[0],p[1],p[2],r,a,k,0,...tint,ratio])
 }
 function streak(t,row,index,gain){
  const track=data.parts.tipTrails[index-10];
  const it=t-data.parts.spans[index][0],lo=Math.floor(it),f=it-lo;
  const a=track[lo],b=track[lo+1]||a,tip=row[0];
  const at=(q,l)=>q<0?l===3?1:tip[l]:a[q+l]+(b[q+l]-a[q+l])*f;
  const short=index===11,secondary=index===12;
  // Phase follows the material left above the moving end. Scrubbing and
  // reverse playback sample the same wisps without accumulating particles.
  const length=short?16:secondary?22:28;
  for(let i=0;i<length*3;i++){
   const h=.37+i/3,level=Math.min(13.999,h*.5),bin=Math.floor(level)*4;
   const value=l=>at(bin-4,l)+(level%1)*(at(bin,l)-at(bin-4,l));
   const center=[value(0),value(1),value(2)];
   const rate=secondary?1.57:short?1.02:.94;
   const phase=(t-h/rate)*.52+index*1.92;
   const w=phase*1.76+.36*Math.cos(phase*2.8)+h*.096;
   const width=(short?1.44:secondary?1.31:1.08)*(.7+.35*ease(h/2.)+.021*h);
   const pulse=.68+.21*Math.sin(2.23*phase)+.16*Math.cos(1.29*w);
   const flare=short?1.18:secondary?.91:.76+.38*ease((t-245)/18);
   const alpha=value(3)*gain*flare*(1.-ease((h/length-.26)/.74));
   const glow=short?.96:secondary?.94:1.;
   const root=ease((h-.24)/.76);
   const r=width*(.92+.22*Math.cos(1.16*w)+.146*Math.sin(2.17*w));
   const p=plus(center,[.24*Math.sin(w),.31*Math.sin(1.23*w),.24*Math.cos(1.32*w)],r);
   seed(p,r,.49*alpha*root*pulse,w,[glow,.99*glow,.975*glow]);
   if(i%2===0){
    const q=plus(p,[.79*Math.sin(1.53*w),.97*Math.cos(w*2.1),-.25*Math.cos(w)],r);
    seed(q,1.57*r,.15*alpha*root,w+.92,[.72,.718,.71]);
    seed(q,.72*r,.42*alpha*root*pulse,w*2.4,[.91,.903,.899]);
    if(!short&&!secondary){
     const rolling=.5+.5*Math.cos(.83*phase);
     const shear=ease(h/5.)*(.49+rolling);
     const b=plus(center,[-1.06-.36*Math.sin(w*1.91),-.49,.87*Math.sin(w)],shear);
     seed(b,1.5*r,.37*alpha*rolling,w*2.31,[.85,.847,.824])
    }
   }
  }
  seed(plus(tip,[0,0,.93]),short?1.59:1.32,(short?2.65:1.97)*gain,3.+t*.13,[1.,.993,.975]);
  if(secondary)seed(plus(tip,[.8,.13,2.36]),1.31,1.31*gain,t*.17,[.87,.85,.813]);
  if(!short&&!secondary){
   const p=plus(tip,[.55,.22,2.16]);
   seed(p,1.58,gain*(.56+1.32*ease((t-256)/12)),t*.31,[1.,.989,.964])
  }
 }
 return function draw(opts,use,height){
  const {t,rows,flags,axes}=opts;
  dust.length=bright.length=points.length=0;
  const eye=[axes[2],axes[5],axes[8]];
  active=dust;
  if(opts.trails!==false&&!opts.original&&((flags&10)===2||opts.isolated)&&data.parts.tipTrails&&t>=219&&t<=308){
   for(let k=10;k<=12;k++)if(rows[k]){
    const [a,b]=data.parts.spans[k];
    const w=ease((t-a)/6)*(1.-ease((t-b+10)/10));
    active=eye[1]>=0&&(flags&10)===2?bright:dust;
    streak(t,rows[k],k,w);
   }
  }
  // These are short-lived highlights in particular recordings. Only the
  // sightline and exposure are observed. Taper them as the viewing angle
  // departs from that direction. Do not cast a light on nearby surfaces.
  if(opts.glints&&!opts.original)for(const sample of data.parts.glints||[]){
   const n=sample[0],source=sample[1],dt=t-n;
   if(n>t+2.)break;
   if(Math.abs(dt)>=2.||opts.recording&&source!==opts.recording)continue;
   const ray=sample.slice(5,8);
   const angle=ease((dot(eye,ray)-.875)/.112);
   if(!angle)continue;
   const [radius,aspect,strength,prev,next,warm]=sample.slice(8);
   const p=sample.slice(2,5),side=dt<0?prev:next,d=Math.abs(dt);
   const power=angle*strength*(d<1.?1.-(1.-side)*ease(d):side*(1.-ease(d-1.)));
   const tint=warm?[1.,.856,.53]:[1.,.989,.945];
   seed(p,radius,power,0,tint,-aspect);
   seed(p,radius*2.39,power*.19,0,tint,-Math.sqrt(aspect))
  }
  if(!dust.length&&!points.length&&!bright.length)return;
  const u=use(pass);
  gl.uniform2f(u.pixel,0,2.75/height);
  gl.bindVertexArray(vao);gl.bindBuffer(gl.ARRAY_BUFFER,buf);
  gl.depthFunc(gl.LEQUAL);gl.depthMask(false);gl.enable(gl.BLEND);
  function send(list,mode,light=false){
   gl.blendFunc(gl.SRC_ALPHA,mode);
   gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(list.flat()),gl.DYNAMIC_DRAW);
   const pass=(depth,weight)=>{
    gl.uniform2f(u.optical,depth,weight);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,4,list.length)
   };
   if(!light){pass(0,1);return}
   // Only integrate the narrow bright wakes into the sunlit north dust.
   // Depth tests sample the path to the near surface. Farther material
   // contributes progressively less. No change to the cloud or its depth.
   const forward=ease(eye[1]/.81);
   for(const d of [90,86,81,75,68,59,46,30,12])pass(d*forward,.097);
   pass(0,.127)
  }
  if(dust.length){
   dust.sort((a,b)=>dot(a,eye)-dot(b,eye));send(dust,gl.ONE_MINUS_SRC_ALPHA)
  }
  if(bright.length){
   bright.sort((a,b)=>dot(a,eye)-dot(b,eye));send(bright,gl.ONE_MINUS_SRC_ALPHA,true)
  }
  if(points.length)send(points,gl.ONE);
  gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA)
 }
}
function prepareWakes(scene,parts){
 scene.parts=parts;
 scene.wake=[];
 for(let k=0;k<=95;k+=5){
  const q=parts.frames[175+k-parts.lo][0][0],p=plus(plus(q,q.slice(3,6),.52),q.slice(6),.85);
  scene.wake.push([(k+175)/30,...p,6.25+.014*k]);
 }
}
function cloudField(gl,draw,setupBuffer,scene,ridge,small=false){
 const box=small?[-20,25,175,112]:[0,0,-7.95,413.4];
 const pad=small?4.5:9.98;
 const unit=small?8:2;
 const max=Math.min(gl.getParameter(gl.MAX_TEXTURE_SIZE),...gl.getParameter(gl.MAX_VIEWPORT_DIMS));
 const fine=max>=5928&&!(navigator.deviceMemory<=3);
 const dim=small?(fine?256:144):(fine?312:156);
 const depth=small?(fine?400:225):(fine?328:164),cols=Math.ceil(Math.sqrt(depth)),rows=Math.ceil(depth/cols);
 const w=dim*cols,h=dim*rows;
 // Façade jets end before the crown starts to disperse. Reuse their
 // two textures for the latter, at the same pitch and origin as the
 // dense field. No additional full-size atlas is allocated.
 const normal={dim,depth,cols,rows,box,pad,pitch:box[3]/dim};
 const size=fine?312:156,nx=Math.floor(w/size),ny=Math.floor(h/size);
 const late={dim:size,depth:nx*ny,cols:w/size,rows:h/size,box:[0,0,-7.95,413.4],pad:9.98,pitch:413.4/size};
 let layout=normal;
 const [vao,instance]=setupBuffer([4,1,4]),fb=gl.createFramebuffer(),slices=[];
 const keys=[-1,-1],ridges=[new Float32Array(120),new Float32Array(120)];
 gl.bindVertexArray(vao);
 for(let i=0;i<3;i++)gl.vertexAttribDivisor(i,1);
 gl.bindVertexArray(null);
 gl.bindFramebuffer(gl.FRAMEBUFFER,fb);
 for(let slot=0;slot<2;slot++){
  const tex=gl.createTexture();slices.push(tex);gl.activeTexture(gl.TEXTURE0+unit+slot);gl.bindTexture(gl.TEXTURE_2D,tex);
  gl.texStorage2D(gl.TEXTURE_2D,1,gl.R8,w,h);
  for(const f of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER])gl.texParameteri(gl.TEXTURE_2D,f,gl.LINEAR);
  gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,tex,0);
  if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)throw Error('Insufficient graphics memory for the cloud atlas.');
 }
 gl.bindFramebuffer(gl.FRAMEBUFFER,null);
 const stride=9;
 let buf=new Float32Array(stride*(small?40000:150000)),length=0;
 const bounds=[[],[]];let range;
 // Top and radial supports of the dispersed dust. Two sloped planes
 // follow its shoulders. Include the swept radius at both endpoints.
 const envelope=[[0,0,0,0],[0,0,0,0]];
 let limit;
 const collect=makeField(scene,ridge,1,(x,y,z,r,previous)=>{
  const dx=previous?previous[0]-x:0,dy=previous?previous[1]-y:0;
  const dz=previous?previous[2]-z:0,dr=previous?previous[3]-r:0;
  const {pitch,box,pad,depth}=layout;
  if(small&&layout===normal){
   range[0]=Math.min(range[0],x-r);range[1]=Math.min(range[1],y-r);range[2]=Math.min(range[2],z-r);
   range[3]=Math.max(range[3],x+r);range[4]=Math.max(range[4],y+r);range[5]=Math.max(range[5],z+r);
   x-=box[0];y-=box[1];
  }else if(small){
   const d=Math.sqrt(x*x+y*y);
   limit[0]=Math.max(limit[0],d+r);
   limit[1]=Math.max(limit[1],z+r);
   limit[2]=Math.max(limit[2],z+.57*d+1.152*r);
   limit[3]=Math.max(limit[3],z+1.32*d+1.657*r);
  }
  const a=Math.max(0,Math.ceil((z-box[2]-r-pad+Math.min(0,dz-dr))/pitch-.5));
  const b=Math.min(depth-1,Math.floor((z-box[2]+r+pad+Math.max(0,dz+dr))/pitch-.5));
  if(length+stride*(b-a+1)>buf.length){const tmp=new Float32Array(buf.length*2);tmp.set(buf);buf=tmp}
  for(let k=a;k<=b;k++){
   buf[length++]=x;buf[length++]=y;buf[length++]=z;buf[length++]=r;buf[length++]=k;
   buf[length++]=dx;buf[length++]=dy;buf[length++]=dz;buf[length++]=dr;
  }
 });
 function upload(n,mode=0,original=false,layer=0){
  layout=layer===2?late:normal;
  const {dim,depth,box,pad,cols,rows}=layout;
  const slot=n%2;
  const key=n+(mode+(original?3:0)+(small&&!layer&&scene.showWindows?6:0)+12*layer)*2048;

  if(keys[slot]===key)return;
  if(small){
   bounds[slot]=range=[500,500,500,-500,-500,-500];
   limit=envelope[slot];limit.fill(0);
  }
  length=0;collect(n,mode,ridges[slot],original,layer);
  gl.bindFramebuffer(gl.FRAMEBUFFER,fb);
  gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,slices[slot],0);
  gl.viewport(0,0,w,h);gl.disable(gl.DEPTH_TEST);gl.disable(gl.DITHER);
  gl.clearColor(1,1,1,1);gl.clear(gl.COLOR_BUFFER_BIT);
  if(length){
   gl.useProgram(draw.p);gl.bindVertexArray(vao);
   gl.uniform1f(draw.loc.baseZ,box[2]);gl.uniform1f(draw.loc.pad,pad);
   gl.uniform1f(draw.loc.extent,box[3]);gl.uniform2f(draw.loc.dims,dim,depth);gl.uniform2f(draw.loc.tiles,cols,rows);
   gl.bindBuffer(gl.ARRAY_BUFFER,instance);
   gl.bufferData(gl.ARRAY_BUFFER,buf.subarray(0,length),gl.STREAM_DRAW);
   gl.enable(gl.BLEND);gl.blendEquation(gl.MIN);gl.blendFunc(gl.ONE,gl.ONE);
   gl.drawArraysInstanced(gl.TRIANGLES,0,6,length/stride);
   gl.disable(gl.BLEND);gl.blendEquation(gl.FUNC_ADD);
  }
  gl.enable(gl.DITHER);gl.bindVertexArray(null);gl.bindFramebuffer(gl.FRAMEBUFFER,null);
  keys[slot]=key;
 }
 return {upload,dim,depth,cols,rows,box,ridges,bounds,envelope,late};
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


function prepare(canvas){
 const gl=canvas.getContext('webgl2',{alpha:false,antialias:false,powerPreference:'high-performance',preserveDrawingBuffer:true});
 if(!gl)throw Error('WebGL 2 is required. Turn on hardware acceleration and reload.');
 const shader=(t,s)=>{const a=gl.createShader(t);gl.shaderSource(a,s);gl.compileShader(a);return a};
 const link=(vs,fs)=>{
  const vert=shader(gl.VERTEX_SHADER,vs),frag=shader(gl.FRAGMENT_SHADER,fs);
  const p=gl.createProgram();gl.attachShader(p,vert);gl.attachShader(p,frag);gl.linkProgram(p);
  return {p,vert,frag};
 };
 const finish=({p,vert,frag})=>{
  if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw Error([gl.getShaderInfoLog(vert),gl.getShaderInfoLog(frag),gl.getProgramInfoLog(p)].join(' '));
  const loc={};for(let i=0;i<gl.getProgramParameter(p,gl.ACTIVE_UNIFORMS);i++){
   const name=gl.getActiveUniform(p,i).name;loc[name]=gl.getUniformLocation(p,name);
  }
  return {p,loc};
 };
 // Submit the expensive surface shader while the geometry is loading.
 // Reading LINK_STATUS or uniforms before completion stalls the page.
 const parallel=gl.getExtension('KHR_parallel_shader_compile');
 const surface=link(screenVS,surfaceFS),bank=link(screenVS,bankFS);
 gl.flush();
 async function wait(){
  if(!parallel)return;
  while(!gl.getProgramParameter(surface.p,parallel.COMPLETION_STATUS_KHR)||
        !gl.getProgramParameter(bank.p,parallel.COMPLETION_STATUS_KHR)){
   if(gl.isContextLost())throw Error('The graphics context was lost. Reload the study to retry.');
   await new Promise(resolve=>setTimeout(resolve,32));
  }
 }
 return {gl,wait,base:()=>finish(surface),bank:()=>finish(bank),program:(vs,fs)=>finish(link(vs,fs))};
}
function setup(canvas,data,invalidate=()=>{},job=prepare(canvas)){
 const {gl,program}=job;
 const base=job.base(),banks=job.bank(),solid=program(hardVS,hardFS),cloud=program(cloudVS,cloudFS);
 const setupBuffer=(sizes)=>{
  const a=gl.createVertexArray(),b=gl.createBuffer();gl.bindVertexArray(a);gl.bindBuffer(gl.ARRAY_BUFFER,b);
  let pos=0;
  sizes.forEach((dim,i)=>{gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,dim,gl.FLOAT,false,sizes.reduce((a,b)=>a+b)*4,pos*4);pos+=dim});
  gl.bindVertexArray(null);return [a,b];
 };
 // Composite only the dispersing layer after steel, the site, and the
 // dense cloud. Use their actual depth for each ray, including at a gap
 // between two columns. The other frames render directly to the canvas.
 const under=gl.createFramebuffer(),back=[];
 let bw=0,bh=0;
 function targetForDust(w,h){
  gl.bindFramebuffer(gl.FRAMEBUFFER,under);
  if(w===bw&&h===bh)return true;
  bw=w;bh=h;
  for(let i=0;i<2;i++){
   if(back[i])gl.deleteTexture(back[i]);
   gl.activeTexture(gl.TEXTURE0+14+i);
   gl.bindTexture(gl.TEXTURE_2D,back[i]=gl.createTexture());
   gl.texStorage2D(gl.TEXTURE_2D,1,i?gl.DEPTH_COMPONENT24:gl.RGBA8,w,h);
   for(const hint of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER])gl.texParameteri(gl.TEXTURE_2D,hint,gl.NEAREST);
   gl.framebufferTexture2D(gl.FRAMEBUFFER,i?gl.DEPTH_ATTACHMENT:gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,back[i],0);
   gl.bindTexture(gl.TEXTURE_2D,null);
  }
  if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)===gl.FRAMEBUFFER_COMPLETE)return true;
  bw=bh=0;gl.bindFramebuffer(gl.FRAMEBUFFER,null);
  return false;
 }
 const accents=trailPass(gl,program,setupBuffer,data);
 const drift=Spire.dust(gl,program,setupBuffer,common,data.spire);
 const structure=Spire.mount(gl,program,setupBuffer,common,data.spire);
 const lower=lowerField(gl,program,setupBuffer,base,data.ground);
 const context=blocks(gl,program,setupBuffer,data.ground.roofs);
 data.scene.turning=data.smallParts.find(r=>r.id==='M105');
 prepareWakes(data.scene,data.parts);
 const slices=program(sliceVS,sliceFS);
 const volume=cloudField(gl,slices,setupBuffer,data.scene,data.ridges);
 const jets=cloudField(gl,slices,setupBuffer,data.scene,data.ridges,true);
 const obj=setupBuffer([3,3,3]),mass=setupBuffer([3,2]);
 let cloudCount=0,cloudFrame=-1;
 gl.useProgram(base.p);gl.pixelStorei(gl.UNPACK_ALIGNMENT,1);
 function texture(id,name,a,b,d,v,scalar=false){
  const tex=gl.createTexture(),t=d?gl.TEXTURE_3D:gl.TEXTURE_2D;
  gl.activeTexture(gl.TEXTURE0+id);gl.bindTexture(t,tex);
  for(const f of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER])gl.texParameteri(t,f,gl.LINEAR);
  for(const f of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T,gl.TEXTURE_WRAP_R])gl.texParameteri(t,f,id===1?gl.REPEAT:gl.CLAMP_TO_EDGE);
  if(d)gl.texImage3D(t,0,scalar?gl.R8:gl.RG8,a,b,d,0,scalar?gl.RED:gl.RG,gl.UNSIGNED_BYTE,v);
  else gl.texImage2D(t,0,scalar?gl.R8:gl.RGBA,a,b,0,scalar?gl.RED:gl.RGBA,gl.UNSIGNED_BYTE,v);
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
 const wall=data.parts.early,lip=data.parts.opening;
 texture(10,'wallEdge',wall.nu,wall.ny,wall.floor.length,new Uint8Array(wall.floor.flat()),true);
 gl.uniform4f(base.loc.wallScale,wall.left,wall.back,wall.step,wall.first);
 texture(11,'openingEdge',lip.rows[0].length,lip.rows.length,0,
  Uint8Array.from(lip.rows.flat(),x=>Math.round(128+2*x)),true);
 gl.uniform4f(base.loc.openingScale,-32,2,lip.first,.5);
 gl.uniform3f(base.loc.openProjection,lip.P[1],lip.P[5],lip.P[9]);
 gl.uniform1i(base.loc.probeCount,10);
 gl.uniform4f(base.loc.grid,volume.dim,volume.depth,volume.cols,volume.rows);
 const ridgeValues=new Float32Array(120);
 gl.uniform4f(base.loc.jetGrid,jets.dim,jets.depth,jets.cols,jets.rows);
 // Direction and speed of the fitted ends, in metres per track interval.
 // Shutter samples use the same pose and motion even after a random seek.
// The two hanging folds have their own measured profiles in the gap.
// Keep their coordinates independent of the broader underside.
const rimRows=new Float32Array(2*10*4);
function registerRim(t,u){
 const {spans,frames,lo,nearWakes}=data.parts;
 if(t<180||t>363)return;
 for(let j=0;j<2;j++){
  const k=6+j,[start,end]=spans[k],n=Math.max(start,Math.min(t,end)),i=Math.min(end-1,Math.floor(n));
  const e=i-start,f=n-i;
  const at=(r,s,h)=>r[h]+(s[h]-r[h])*f;
  const a=frames[i-lo][k][0],b=frames[i+1-lo][k][0];
  const x=nearWakes[j][e],y=nearWakes[j][e+1];
  const delta=t-n;
  const p=[0,1,2].map(h=>at(a,b,h)+delta*(b[h]-a[h])-(h===2?.0038*delta*delta:0));
  let v=Math.max(0,Math.min(1,(t-start+21)/22,(end+40-t)/39));
  v=v*v*(3.-2.*v);
  for(let s=0;s<10;s++){
   const q=4*s,m=j*40+q;
   rimRows[m]=p[0]+at(x,y,q);
   rimRows[m+1]=p[1]+at(x,y,q+1);
   rimRows[m+2]=p[2]+6.+s*4.;
   rimRows[m+3]=v*(at(x,y,q+2)*(.8+.12*at(x,y,q+3))+1.72)
  }
 }
 gl.uniform4fv(u['ribs[0]'],rimRows)
}

 const pulses=new Float32Array(27*4);
 const speeds=new Float32Array(32);
 data.scene.windows=data.windows;
 const tracks=['eastLobe','westLobe','short','high','low','north','northJet'].map(k=>data.parts.jets[k]).concat(data.windows.westJet);
 function wallDust(u,opts,active,a,b){
  const {t,flags}=opts;
  if(!active)return;
  const x=jets.bounds[a%2],y=jets.bounds[b%2];
  if(x[0]>x[3]&&y[0]>y[3]){gl.uniform1i(u.fineJets,0);return}
  gl.uniform3f(u.sprayMin,Math.min(x[0],y[0])-1.4,Math.min(x[1],y[1])-1.4,Math.min(x[2],y[2])-1.4);
  gl.uniform3f(u.sprayMax,Math.max(x[3],y[3])+1.4,Math.max(x[4],y[4])+1.4,Math.max(x[5],y[5])+1.4);
  gl.uniform4fv(u.jetBox,jets.box);
  const release=westRelease(t,data.windows.westJet);
  gl.uniform4f(u.westHead,release[0],release[1],release[2],release[3]);
  gl.uniform1f(u.westTail,release[4]);
  pulses.fill(0);
  if(opts.windows!==false)cornerProfiles(t,data.windows.wave,(i,x,y,z,r,strength)=>{
   const k=i*4;
   pulses[k]=x;pulses[k+1]=y;pulses[k+2]=z;pulses[k+3]=strength;
  });
  gl.uniform4fv(u['pulses[0]'],pulses);
  const exposure=opts.precise?0:opts.jetExposure??.36;
  gl.uniform1f(u.jetExposure,exposure);
  if(!exposure)return;
  for(let k=0;k<tracks.length;k++){
   const {first,last,points}=tracks[k];
   const h=Math.min(last-first,Math.max(0,t-first)),i=Math.floor(h);
   const p=points[Math.max(0,i-1)],q=points[Math.min(last-first,i+2)];
   const count=Math.min(last-first,i+2)-Math.max(0,i-1);
   for(let j=0;j<3;j++)speeds[4*k+j]=(q[j]-p[j])/count;
   speeds[4*k+3]=points[i][3]+(h-i)*(points[Math.min(last-first,i+1)][3]-points[i][3]);
  }
  gl.uniform4fv(u['jetVelocity[0]'],speeds)
 }

 // Cache just the two half-metre light fields enclosing this tick on the GPU.
 const lightKeys=[-1,-1];
 gl.uniform1i(base.loc.lightSteps,162);
 gl.uniform1i(base.loc.surfaceSteps,196);
 gl.uniform1i(base.loc.jetSteps,104);
 const lightStride=128*64*48;
 for(let k=0;k<2;k++){
  const slot=gl.TEXTURE0+12+k;
  gl.activeTexture(slot);gl.bindTexture(gl.TEXTURE_3D,gl.createTexture());
  gl.texStorage3D(gl.TEXTURE_3D,1,gl.R8,128,64,48);
  for(const f of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER])gl.texParameteri(gl.TEXTURE_3D,f,gl.LINEAR);
  for(const f of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T,gl.TEXTURE_WRAP_R])gl.texParameteri(gl.TEXTURE_3D,f,gl.CLAMP_TO_EDGE);
 }
 function setLight(u,opts,a,b){
  const on=!!(data.light&&opts.flashes&&!opts.original&&a>=63&&a<113);
  gl.uniform1i(u.warm,on?1:0);
  gl.uniform1i(u.lightA,12+a%2);
  gl.uniform1i(u.lightB,13-a%2);
  if(!on)return;
  for(let n=a;n<=b;n++){
   const k=n%2;
   if(lightKeys[k]===n)continue;
   gl.activeTexture(gl.TEXTURE0+12+k);
   gl.texSubImage3D(gl.TEXTURE_3D,0,0,0,0,128,64,48,gl.RED,gl.UNSIGNED_BYTE,data.light,(n-63)*lightStride);
   lightKeys[k]=n
  }
 }

 function samples(n,m,s){
  // Bind nearby frames in chronological order. The pixel shader only samples
  // the left atlas while paused, regardless of the index parity.
  const slot=n%2;
  gl.uniform1i(base.loc.sliceA,2+slot);gl.uniform1i(base.loc.sliceB,3-slot);
  gl.uniform1i(base.loc.jetsA,8+slot);gl.uniform1i(base.loc.jetsB,9-slot);
 }
 function composite(){
   for(let i=0;i<2;i++){
    gl.activeTexture(gl.TEXTURE0+14+i);gl.bindTexture(gl.TEXTURE_2D,back[i])
   }
   gl.drawArrays(gl.TRIANGLES,0,3);
   for(let i=0;i<2;i++){
    gl.activeTexture(gl.TEXTURE0+14+i);gl.bindTexture(gl.TEXTURE_2D,null)
   }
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
  const fineJets=(flags&2)&&!opts.original&&!opts.hideJets&&t>88&&t<315;
  let disperse=!opts.original&&(flags&10)===2&&t>=448&&t<694;
  let banksVisible=!opts.original&&(flags&10)===2&&t>154&&t<444;
  if(disperse||banksVisible){
   const ok=targetForDust(canvas.width,canvas.height);
   disperse=disperse&&ok;
   banksVisible=banksVisible&&ok;
   gl.bindFramebuffer(gl.FRAMEBUFFER,null);
  }
  if(flags&2){
   const mode=opts.original?(flags&8?2:opts.hideJets?1:0):1;
   const tween=frac>.00001&&a!==b;
   if(!opts.original&&!(flags&8))lower.upload(t);
   if(!(flags&8)||opts.original){
    const layer=disperse?1:0;
    volume.upload(a,mode,opts.original,layer);
    if(tween)volume.upload(b,mode,opts.original,layer);
    if(disperse){
     jets.upload(a,1,false,2);
     if(tween)jets.upload(b,1,false,2)
    }
   }
   if(fineJets){
    data.scene.showWindows=opts.windows!==false;
    jets.upload(a,2);
    if(tween)jets.upload(b,2)
   }
  }
  gl.viewport(0,0,canvas.width,canvas.height);
  gl.bindVertexArray(null);gl.disable(gl.BLEND);gl.enable(gl.DEPTH_TEST);gl.depthMask(true);gl.depthFunc(gl.ALWAYS);
  const u=use(base);samples(a,b,frac);lower.bind(t);
  gl.uniform1i(u.originalCloud,opts.original?1:0);
  gl.uniform1i(u.fineJets,fineJets?1:0);
  gl.uniform1i(u.dispersing,0);
  gl.uniform1i(u.joined,disperse&&t<494?1:0);
  gl.uniform1i(u.sceneColor,14);gl.uniform1i(u.sceneDepth,15);
  if(disperse||fineJets){
   const g=disperse?jets.late:jets;
   gl.uniform4f(u.jetGrid,g.dim,g.depth,g.cols,g.rows);
   if(disperse){
    const hull=jets.envelope[a%2],other=jets.envelope[frac>.00001?b%2:a%2];
    // The equivalent surface can extend beyond the interpolated sample
    // due to displacement. Reserve a whole filtering and relief band.
    gl.uniform4fv(u.sweepBox,hull.map((d,i)=>d+(other[i]-d)*frac+15.))
   }
  }
  wallDust(u,opts,fineJets,a,frac>.00001?b:a);
  setLight(u,opts,a,frac>.00001?b:a);
  if(!opts.original&&(flags&2))registerRim(t,u);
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
  if(!opts.original){
   gl.uniform1f(u.earlyRim,rimCorner(t));
   const w=Math.max(0,Math.min(1,(t-151)/55,(379-t)/52));
   gl.uniform1f(u.bankWeight,w*w*(3-2*w));
  }
  const arc2=data.scene.counterArc;
  const loc=Math.max(0,Math.min(arc2.last-arc2.first,t-arc2.first)),ix=Math.floor(loc);
  const edge=FieldParts.blend(arc2.samples[ix],arc2.samples[Math.min(arc2.samples.length-1,ix+1)],loc-ix);
  const ease=k=>k*k*(3.-2.*k);
  const w1=ease(Math.max(0,Math.min(1,(t-317)/14,(399-t)/18)));
  const w2=ease(Math.max(0,Math.min(1,(t-368)/15,(449-t)/18)));
  const late=ease(Math.min(1,Math.max(0,(t-341)/41)));
  gl.uniform4f(u.innerEdge,tipPos[0]-.53,tipPos[1]-(2.4-1.44*late),tipPos[2]-.5-1.67*late,w1);
  gl.uniform4f(u.outerEdge,edge[0],edge[1],edge[2],w2);

  const newRoll=!opts.original&&t>311&&t<632;
  gl.uniform1f(u.eastGain,newRoll?Math.max(0,Math.min(1,(t-311)/32,(559-t)/82)):0);
  const bright=newRoll?rimPower(t):0;
  gl.uniform1f(u.spineFade,bright);
  if(bright>0)gl.uniform4fv(u['spine[0]'],knot(litSpine,t));
  gl.uniform4fv(u.spurTip,newRoll?spurAt(t):[0,0,0,0]);
  gl.uniform4fv(u.hook,newRoll?hookAt(t):[0,0,0,0]);
  gl.uniform4fv(u.northRoll,newRoll?[...knot(rightRoll,t),Math.max(0,Math.min(1,(t-317)/33,(584-t)/69))]:[0,0,0,0]);
  gl.uniform4fv(u.splitCap,newRoll?[...knot(splitCrest,t),Math.max(0,Math.min(1,(t-315)/29,(450-t)/25))]:[0,0,0,0]);
  gl.uniform4fv(u.fineRim,newRoll?[...knot(highFringe,t),Math.max(0,Math.min(1,(t-431)/44,(618-t)/45))]:[0,0,0,0]);
  if(newRoll){
   const line=knot(eastRoll,t),vals=new Float32Array(40);
   for(let i=0;i<10;i++){
    vals[i*4]=line[1+i*2];vals[i*4+1]=line[2+i*2];vals[i*4+2]=line[0];
   }
   gl.uniform4fv(u['eastLine[0]'],vals);
  }
  const profiles=movingFolds(t);
  gl.uniform3f(u.foldAmount,profiles.inside,profiles.high,profiles.low);
  if(profiles.inside+profiles.high+profiles.low>0){
   const axis=new Float32Array(32);
   function marks(list,k){for(const [x,y] of list){axis[k++]=x;axis[k++]=y}}
   marks(profiles.inner,0);marks(profiles.rising,10);marks(profiles.other,22);
   gl.uniform2fv(u['foldAxis[0]'],axis);
  }
  gl.uniform3fv(u.band,band);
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
  gl.uniform2f(u.res,canvas.width,canvas.height);gl.uniform1f(u.t,t/30);gl.uniform1f(u.tick,opts.original?v:t);
  gl.uniform1f(u.crest,crestAt(t));
  gl.uniform1f(u.blendN,frac);gl.uniform1i(u.flags,flags);gl.uniform1f(u.stepSize,span/canvas.height);
  if(disperse||banksVisible)gl.bindFramebuffer(gl.FRAMEBUFFER,under);
  gl.drawArrays(gl.TRIANGLES,0,3);
  if(banksVisible){
   gl.bindFramebuffer(gl.FRAMEBUFFER,null);
   const u=use(banks);
   gl.uniform1i(u.sceneColor,14);gl.uniform1i(u.sceneDepth,15);gl.uniform1i(u.noiseMap,1);
   gl.uniform2f(u.res,canvas.width,canvas.height);
   gl.uniform1f(u.tick,t);gl.uniform1f(u.t,t/30);
   gl.uniform3fv(u.band,band);
   gl.uniform3fv(u.smallCrest,knot(smallLip,t));
   gl.uniform3fv(u.firstCrest,knot(firstLip,t));
   gl.uniform3fv(u.brightTip,tip(0));
   gl.uniform3fv(u.rootTip,tip(23));
   gl.uniform3fv(u.shortTip,knot(shortCurl,t));
   gl.uniform3fv(u.westPeak,knot(shadowRidge,t));
   gl.uniform3fv(u.eastTrack,dustAt(data.parts,2,t));
   gl.uniform3fv(u.nearTrack,dustAt(data.parts,10,t));
   gl.uniform3fv(u.aTrack,dustAt(data.parts,0,t));
   gl.uniform3fv(u.leftPiece,dustAt(data.parts,3,t));
   gl.uniform3fv(u.underTip,tip(54));
   gl.uniform4f(u.point,tipPos[0],tipPos[1],tipPos[2],weight*weight*(3-2*weight));
   gl.uniform1i(u.steps,20);
   composite();
  }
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
  if(opts.falling?.length)FallingSections.emit(opts.falling,mesh,draws,opts.inspection||opts.marked);
  const startBars=mesh.length/9;
  for(let i=0;i<remnants.length;i++)if(!opts.structure||i===3)bars(remnants[i],i,mesh);
  if(mesh.length/9>startBars)draws.push([startBars,mesh.length/9-startBars,1]);
  gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);
  if(mesh.length){
   const u=use(solid);gl.bindVertexArray(obj[0]);gl.bindBuffer(gl.ARRAY_BUFFER,obj[1]);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(mesh),gl.DYNAMIC_DRAW);
   // The cloud has a solid render surface even where the recordings
   // show light passing through it. Test small increments in front of the
   // actual steel triangles. An intervening surface blocks the more distant
   // contributions. Only the triangles receive contrast, with no alteration
   // of the dust texture or its depth buffer.
   if(opts.falling?.length&&(flags&6)&&!opts.marked&&!opts.original){
    const eye=[axes[2],axes[5],axes[8]];
    gl.depthMask(false);gl.depthFunc(gl.LEQUAL);gl.enable(gl.BLEND);gl.enable(gl.CULL_FACE);
    for(const [first,count,alpha,,row] of draws){
     if(!row)continue;
     const light=FallingSections.contrast(row,t,eye);
     if(!light.some(x=>x>.003))continue;
     const d=row.tr.contrast?.spacing||6;
     gl.uniform1fv(u['sectionLight[0]'],light);
     gl.uniform4f(u.sectionAxis,row.x[0]/d,row.x[1]/d,row.x[2]/d,-FieldParts.dot(row.x,row.p)/d);
     gl.uniform1f(u.visibility,alpha);
     for(const [distance,weight] of [[55,.046],[48,.103],[42,.136],[37,.155],[32,.171],[27,.15],[22,.131],[16,.12],[9,.095]]){
      gl.uniform2f(u.reach,distance,weight);
      gl.drawArrays(gl.TRIANGLES,first,count)
     }
    }
    gl.uniform2f(u.reach,0,0);gl.disable(gl.CULL_FACE);gl.disable(gl.BLEND);gl.depthMask(true)
   }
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
  if(disperse){
   gl.bindFramebuffer(gl.FRAMEBUFFER,null);
   gl.bindVertexArray(null);gl.disable(gl.BLEND);gl.enable(gl.DEPTH_TEST);
   gl.depthMask(true);gl.depthFunc(gl.ALWAYS);
   gl.useProgram(base.p);
   gl.uniform1i(u.joined,0);gl.uniform1i(u.dispersing,1);gl.uniform1i(u.flags,2);
   composite();
  }
  accents(opts,use,canvas.height);
  gl.bindVertexArray(null);gl.depthMask(true);gl.disable(gl.BLEND);gl.disable(gl.DEPTH_TEST);
 }
 return {draw,gl,volume};
}
return {prepare,setup,mastPose};
})();
