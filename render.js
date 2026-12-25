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
// Diffuse light scattered by the same dust in the bank and the thin
// returns. Vary the amount of fill, not its colour, across the folds.
const vec3 dustFill=vec3(1.046,1.,.933);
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
// A volume in tower coordinates. Its extent is independent of the camera
// and covers the moving branches. Each slice is laid out in an atlas so
// the short light paths can be reused by every pixel, including in 4K.
const latticeGL=`
uniform vec4 lattice; // samples per side, tiles per side, metres per sample, centre height
vec3 latticePoint(){
 vec2 tile=floor(gl_FragCoord.xy/lattice.x);
 float i=tile.y*lattice.y+tile.x;
 return (vec3(gl_FragCoord.xy-tile*lattice.x,i+.5)-.5*lattice.x)*lattice.z+vec3(0.,0.,lattice.w);
}`;
const bakeMediumGL=`
`+latticeGL+`
// Estimate extinction towards the sun from the same release history.
// No projection, frame selection or camera-dependent cutouts enter here.
uniform vec3 turnOrigin,turnLong,turnCross;
uniform vec2 turnSlopes;
uniform sampler3D releaseGrid;
// Bright edge above the outer rail of A in the northeast recordings.
// The paired centres follow the same falling frame. Shape the cross-
// section once in world space, before integration and depth testing.
uniform vec4 railSamples[21]; // inner XY, outer XY, every 6 m above the rail
uniform vec2 railBase;        // rail height, support
float railSection(vec3 p,float d,out vec2 light){
 light=vec2(0.);
 float h=p.z-railBase.x;
 if(railBase.y<=0.||h<=0.||h>=120.||p.x<14.||p.x>126.||p.y<14.||p.y>124.)return d;
 float u=h/6.;
 int i=min(19,int(floor(u)));
 vec4 xy=mix(railSamples[i],railSamples[i+1],fract(u));
 vec2 right=p.xy-xy.xy,left=p.xy-xy.zw;
 vec2 outward=vec2(.567,.824);
 vec2 q=.5*(right+left);
 float across=dot(q,vec2(outward.y,-outward.x));
 float along=dot(q,outward);
 if(abs(across)>31.||along< -22.||along>59.)return d;
 float rise=smoothstep(0.,9.,h);
 float plume=railBase.y*rise*(1.-smoothstep(83.,120.,h));
 plume*=1.-smoothstep(302.,339.,p.z);
 if(plume<.001)return d;
 // Young dust clings to the actual end. Above it two thinner lit
 // borders break into separate rolls. The scallops descend more
 // slowly than the rail, as seen on the broken inner edge.
 vec3 material=vec3(p.xy,p.z+tick*.68);
 float swirl=roll(material*.32)+.43*noise1(material*.75);
 float ripple=.78*roll(material*.59)+.34*noise1(material*1.16);
 float twist=sin(material.z*.39+sin(material.z*.45)+.21*right.x+.29*right.y+2.74*swirl);
 float spread=smoothstep(3.,64.,h);
 float radius=1.86+3.07*spread+swirl*2.05+ripple*1.35;
 float finger=length(left)-max(1.36,radius);
 float curls=length(right)-(1.5+2.4*spread+1.21*twist+2.05*swirl+1.27*ripple);
 float inner=smoothstep(8.,32.,h);
 float exposed=min(finger,curls+9.*(1.-inner));
 // Restrict the broad, previously inferred infill to the trailing side
 // of the section. A low saddle of suspended dust bridges the two edges.
 float extent=smoothstep(-16.,-4.,along)*(1.-smoothstep(31.,59.,along));
 extent*=1.-smoothstep(10.,27.,abs(across)+2.*swirl);
 float shoulder=along+3.2-2.84*swirl+1.37*twist;
 float bank=max(d,shoulder);
 float veil=length(q*vec2(.72,.83)+outward*6.4)-5.6-2.33*spread-1.68*swirl;
 float core=min(bank,min(veil,exposed));
 d=mix(d,min(9.85,core),plume*max(extent,1.-smoothstep(1.,6.,exposed)));
 // In the recording the outward shoulder is sunlit all the way down
 // to the falling end. Smaller broken patches lie alongside it.
 float side=1.-smoothstep(-.5,2.8,finger);
 float other=(1.-smoothstep(-.5,2.1,curls))*inner*max(0.,.34+.32*twist+.24*swirl);
 float direct=clamp(.76+.071*left.x+.28*swirl+.21*ripple,.27,1.);
 light.x=plume*max(side*direct,other);
 light.y=plume*max(side,other);
 return d;
}

// Resolve the early, north-facing folds in the same density field as
// the later curtain. These limits travel with the leading and trailing
// edges. None of the camera transforms enter the density estimate.
float rolledBank(vec3 p,float d,bool detailRay){
 if(tick<37.||tick>=179.||p.y<17.||abs(p.x)>64.||p.z<296.||p.z>401.)return d;
 vec3 uv=(p+vec3(64.5,-16.5,-295.5))/vec3(128.,72.,106.);
 float local=(128.-255.*textureLod(releaseGrid,uv,0.).r)/21.;
 float east=p.x;
 float late=smoothstep(119.,174.,tick);
 float w=smoothstep(19.,32.,p.y)*(1.-smoothstep(43.,56.,abs(east)));
 float head=smoothstep(37.,56.,tick);
 float opening=1.-smoothstep(128.,179.,tick);
 float zone=w*head*opening;
 // Keep the dense bank close to the wall until the resolved heads
 // overtake it. Its upper surface is behind the five projecting rolls.
 float z0=341.3-3.4*smoothstep(57.,87.,tick)-.61*max(0.,tick-85.);
 float inner=29.+.142*max(tick-52.,0.)+late*25.;
 float cap=359.1+.74*sin(.58*p.x)+.16*max(0.,tick-121.);
 float top=max(p.z-cap,(p.y-inner)*.74);
 d=max(d,top-58.*(1.-zone));
 if(local<5.9){
  if(detailRay){
   vec3 q=p-vec3(2.3,8.7,3.5)*t;
   float relief=roll(q*.59)*1.86+noise1(q*.25)*1.84+noise1(q*1.16)*.83;
   local-=relief*1.17;
  }
  float merge=max(0.,tick-144.);
  local+=merge*(.15+.014*merge);
  d=unionD(d,local,1.85);
 }
 // The two lower lobes over the west half of the lit row lift clear
 // of it for several frames. The lower rim then rolls down over them.
 float gap=smoothstep(.5,12.7,-east)*(1.-smoothstep(31.,44.,-east));
 float closing=smoothstep(97.,109.,tick);
 gap*=mix(1.,smoothstep(12.,23.,-east),.59*closing);
 float drop=max(0.,tick-103.);
 float close=drop*(.63+.058*drop);
 float notch=344.26+.91*sin(.43*east-.27*t)+.137*(p.y-35.)-close;
 notch+=closing*(1.-smoothstep(.3,9.8,abs(east+22.5)))*2.96;
 float eastSide=smoothstep(9.,22.,east)*(1.-smoothstep(29.,44.,east));
 float eastReach=2.+.17*max(0.,tick-85.);
 float edge=mix(z0+eastSide*eastReach,notch,gap);
 edge+=3.1*smoothstep(93.,111.,tick)*(1.-smoothstep(4.,9.,abs(east+5.3)));
 edge+=5.1*smoothstep(78.,86.,tick)*(1.-smoothstep(93.,103.,tick))*(1.-smoothstep(.7,3.8,abs(east-3.6)));
 edge+=3.8*smoothstep(13.,28.,east)-1.74*sin(.21*east+.67*t);
 edge+=4.3*(1.-smoothstep(.9,4.7,abs(east-3.3)))*smoothstep(67.,82.,tick)*(1.-smoothstep(97.,104.,tick));
 vec3 rim=vec3(p.xy,p.z-z0);
 float atWall=smoothstep(21.,32.,p.y)*(1.-smoothstep(31.,49.,abs(east)));
 float wav=detailRay?2.03*noise1(rim*.53)+3.01*roll(rim*.36)+2.29*noise1(rim*.17):0.;
 float limit=edge-p.z+wav-61.*(1.-head*atWall);
 limit-=max(0.,312.-p.z)+.72*max(0.,tick-134.);
 // Only the low-facing side rolls up. Retain the dark smoke against
 // the openings above the lit strip and on the sides of the corner.
 limit=min(limit,345.1-p.z+.49*wav);
 return max(d,limit);
}
float shelter(vec3 p,float sx){
 // Street-front dust shares a shadow and extinction field with the
 // falling curtain. Probe the broad rolls, not the fine turbulent grain.
 float street=0.;
 if(tick>304.&&p.z<361.){
  street=1.-smoothstep(-5.,5.,groundBase(p));
  if(street>.999)return 1.;
 }
 if(tick>1042.)p=chimneySample(p);
 vec3 q=(vec3(p.xy/sx,p.z)/2.65+vec3(78.,78.,3.))/vec3(156.,156.,164.);
 if(any(greaterThan(abs(q-.5),vec3(.497))))return street;
 float d=(field(q,grid,sliceA,sliceB)*255.-128.)*(2.65/34.);
 if(tick<179.&&p.y>18.&&abs(p.x)<60.){
  float coarse=rolledBank(p,d,false);
  return 1.-smoothstep(-.91,1.33,coarse);
 }
 return max(street,1.-smoothstep(-3.,3.4,d));
}
void main(){
 vec3 p=latticePoint();
 if((p.z>431.&&tick<1042.)||p.z< -7.5||p.z<band.z-76.||tick<37.){
  color=vec4(1.,1.,1.,1.);return;
 }
 // The calibrated sections give a spatial falloff, never a visible
 // intersection. They are converted into optical depth on the view ray.
 float d=rolledBank(p,curtain(p),true);
 vec2 exposureA;
 d=railSection(p,d,exposureA);
 // The suspended atlas uses a saturated +9.9 m value for empty space.
 // Preserve that empty state as the late volume grows coarser.
 if(tick>304.){
  d+=smoothstep(5.1,9.7,d)*max(0.,lattice.z*.415-1.)*12.;
 }
 if(tick>304.&&p.z<366.){
  float street=groundCloud(p);
  d=unionD(d,street,4.5+smoothstep(11.,17.,t)*6.);
 }
 // Around the projecting west corner the outer lobe reaches below
 // the fire strip earlier than the gap on the north face closes.
 if(tick>68.&&tick<163.&&p.x< -19.){
  float grow=smoothstep(68.,108.,tick)*(1.-smoothstep(130.,163.,tick));
  vec3 box=p-vec3(-34.-.107*(tick-90.),26.,348.-.38*(tick-90.));
  float corner=length(box*vec3(1.26,.82,.72))-13.8*grow;
  d=unionD(d,corner+6.*(1.-grow),1.65);
 }
 float spread=max(1.,lattice.z*.415);
 if(d>9.7*spread){color=vec4(1.,1.,1.,1.);return;}
 float sx=1.+.30*smoothstep(431.,900.,tick);
 float a=shelter(p+sun*3.,sx);
 float b=shelter(p+sun*7.5,sx);
 float c=shelter(p+sun*15.,sx);
 float e=shelter(p+sun*28.,sx);
 float f=shelter(p+sun*52.,sx);
 float height=p.z-band.y;
 float openSide=dot(normalize(vec3(p.xy,height*.56)+vec3(.001)),sun);
 float high=smoothstep(-34.,42.,height);
 float shade=max(shelter(p+sun*88.,sx),shelter(p+sun*116.,sx));
 float light=exp(-.82*a-1.19*b-1.14*c-1.35*e-1.48*f-1.52*shade);
 // Sunlit upper crowns cast a broad shadow over downward wakes. A
 // low back-facing opening can still see diffuse light from the sky.
 float sky=smoothstep(-.6,.7,openSide);
 light*=mix(.15+.59*sky,1.,smoothstep(-16.,61.,height));
 light*=mix(.12,1.,smoothstep(-.79,.19,openSide)+high*.23);
 float bounce=1.-.47*shelter(p+vec3(-5.,3.,11.),sx)
                -.29*shelter(p+vec3(8.,-6.,18.),sx)-.24*shelter(p+vec3(1.,1.,36.),sx);
 float skyFill=.56+.21*openSide+.2*high;
 if(tick>230.&&tick<498.){
  // Estimate the solid angle of the wide shed wake above each voxel.
  // The two halves have separate slopes. The lee fills with ambient
  // skylight again with distance from the moving edge.
  vec3 delta=p-turnOrigin;
  float along=dot(turnLong,delta);
  float back=dot(turnCross,delta);
  float slope=along<0.?-turnSlopes.x:turnSlopes.y;
  float below=along*slope-dot(cross(turnLong,turnCross),delta);
  float depth=smoothstep(-3.,2.,below)*(1.-smoothstep(7.,48.,below));
  float cover=depth*(1.-smoothstep(10.,22.+.13*below,abs(along)));
  cover*=1.-smoothstep(9.,31.,abs(back-5.));
  cover*=smoothstep(230.,268.,tick)*(1.-smoothstep(451.,498.,tick));
  light*=1.-.93*cover;
  bounce*=1.-.87*cover;
  skyFill*=1.-.86*cover;
 }
 float lee=crestShade(p);
 light*=1.-.85*lee;
 bounce*=1.-.54*lee;
 skyFill*=1.-.56*lee;
 light=mix(light,1.16,exposureA.x);
 bounce=max(bounce,.92*exposureA.y);
 color=vec4(clamp(d*.05/spread+.5,0.,1.),sqrt(light),bounce,skyFill);
}`;
const sampleVolume=`
uniform sampler2D medium;
vec4 optical(vec3 p){
 vec3 xyz=(p-vec3(0.,0.,lattice.w))/lattice.z+.5*lattice.x;
 if(any(lessThan(xyz,vec3(.51)))||any(greaterThan(xyz,vec3(lattice.x-.51))))return vec4(1.);
 float z=floor(xyz.z-.5);
 float row=floor(z/lattice.y),row2=floor((z+1.)/lattice.y);
 vec2 u=xyz.xy/lattice.x;
 vec2 a=(vec2(z-row*lattice.y,row)+u)/lattice.y;
 vec2 b=(vec2(z+1.-row2*lattice.y,row2)+u)/lattice.y;
 return mix(textureLod(medium,a,0.),textureLod(medium,b,0.),fract(xyz.z-.5));
}
`;
const crestShadeGL=`
uniform vec4 westCrest,innerCrest;
// Keep the profiles in shadow in both the volume and surface passes.
// The same weights blend the moving surface texture into the main bank.
float crestShade(vec3 p){
 if(westCrest.w<=0.||p.x>44.||p.z<122.||p.z>360.)return 0.;
 vec3 a=p-westCrest.xyz,b=p-innerCrest.xyz;
 float outer=westCrest.w*(1.-smoothstep(12.,28.,length(a.xy-vec2(.16,.03)*min(0.,a.z))));
 float inner=innerCrest.w*(1.-smoothstep(11.,25.,length(b.xy+vec2(.19,.02)*min(0.,b.z))));
 return max(outer*smoothstep(-94.,-38.,a.z)*(1.-smoothstep(6.,21.,a.z)),
            inner*smoothstep(-68.,-34.,b.z)*(1.-smoothstep(6.,21.,b.z)));
}
`;
const transportGL=crestShadeGL+`
`+latticeGL+sampleVolume+`
uniform bool followSteel,windowEdge;
uniform vec3 smallCrest;
uniform vec3 brightTip;
uniform float metresPerPixel;
// Front-to-back integration. Steel, the antenna, the building and any
// foreground smoke terminate the ray at their real nearest depth.
vec3 transport(vec3 plane,vec3 front,float first,float depthScale,vec3 behind,bool panel){
 vec3 inv=sign(front+.0000001)/max(abs(front),vec3(.000001));
 float low=max(1.6,band.z-73.);
 float radius=min(224.,max(91.,min(t,14.)*11.+77.)*(1.+.3*smoothstep(431.,900.,tick)));
 if(tick>304.)radius=mix(radius,.5*lattice.z*lattice.x,smoothstep(304.,333.,tick));
 vec3 v=(vec3(-radius,-radius,low)-plane)*inv;
 vec3 w=(vec3(radius,radius,lattice.w+lattice.x*lattice.z*.5)-plane)*inv;
 vec3 nearSide=max(v,w),farSide=min(v,w);
 float s=min(nearSide.x,min(nearSide.y,nearSide.z));
 float end=max(first,max(farSide.x,max(farSide.y,farSide.z)));
 if(s<=end)return behind;
 float remain=1.,frontDepth=-5000.;
 vec3 photons=vec3(0.);
 // Advect fine grain more slowly than the lowest tips. Material shed at
 // the rim stretches vertically and becomes a broader curl farther up.
 float fall=smoothstep(2.4,6.2,t)*(1.-smoothstep(14.,20.,t));
 float carried=.40*(353.-band.y)+2.32*t;
 float push=24.*exp(-max(t-2.45,0.)*.36);
 float fine=1.-smoothstep(.14,.47,metresPerPixel);
 float stride=mix(1.73,.79,fine)*max(1.,lattice.z/2.34);
 float breadth=max(1.,lattice.z*.415);
 float rising=smoothstep(304.,531.,tick);
 float driftTime=max(0.,t-1042./30.);
 float late=1.-exp(-driftTime/55.);
 float rollTop=42.+161.*rising+89.*late;
 vec3 sunDir=vec3(.737875,-.116454,.664815);
 float phase=1.+.16*dot(front,-sunDir);
 float attached=smoothstep(37.,60.,tick)*(1.-smoothstep(132.,190.,tick));
 float upperTime=smoothstep(117.,169.,tick)*(1.-smoothstep(319.,422.,tick));
 stride*=1.-max(.39*attached,.15*upperTime);

 // The skirt moves faster than the broad cap. Densify the outward
 // curls near the window outlets without roughening the upper plume.
 float turn=smoothstep(78.,106.,tick)*(1.-smoothstep(121.,148.,tick));
 float lateFall=max(0.,tick-234.);
 float skirt=band.y-21.-.52*max(tick-200.,0.)-.00175*lateFall*lateFall;
 float windowTime=windowEdge?smoothstep(110.,145.,tick)*(1.-smoothstep(359.,393.,tick)):0.;
 for(int k=0;k<168;k++){
  if(s<=end||remain<.003)break;
  vec3 p=plane+front*s;
  vec4 cell=optical(p);
  float d=(cell.r-.5)*20.*breadth;
  // Thin dust carried over the illuminated eastern return. It spreads
  // and settles in front of the curl, leaving the upper smoke distinct.
  if(turn>.001&&p.x>13.&&p.z>284.&&p.z<365.&&p.y>17.&&d>-.9){
   vec3 u=p-vec3(37.+.13*(tick-106.),39.,331.-.33*(tick-106.));
   vec3 h=u/vec3(21.,16.,29.);
   float mist=1.-smoothstep(.07,1.,dot(h,h));
   if(mist>.001){
    vec3 local=u+vec3(-3.9,-1.87,2.74)*t;
    float grit=.72*roll(local*.51)+.37*noise1(local*1.14)+.96*noise1(local*.192);
    float opticalLength=d>6.5?max(1.9,(d-3.6)*.85):stride;
    float energy=remain*(1.-exp(-.13*min(s-end,opticalLength)*mist*turn*max(.08,.69+grit)));
    photons+=energy*vec3(.305,.284,.264)*(.81+.43*grit);
    remain-=energy;
   }
  }
  if(upperTime+attached>0.&&p.x>17.&&p.z>295.&&p.z<407.&&p.y>0.&&d>-.9){
   float lift=smoothstep(91.,181.,tick);
   float shelf=smoothstep(146.,190.,tick)*(1.-smoothstep(278.,343.,tick));
   vec3 u=p-vec3(45.+23.*lift+shelf*(6.+.24*(tick-210.)),49.+2.*lift,352.+19.*lift-shelf*13.);
   vec3 h=u/vec3(21.+17.*lift,25.+12.*lift,33.+3.*lift);
   float mist=1.-smoothstep(.22,1.1,dot(h,h));
   if(mist>.001){
    vec3 local=u-vec3(3.25,-1.52,.34)*t;
    float grit=.43*roll(local*.38)+.44*noise1(local*.51)+.32*noise1(local*1.3);
    float veil=mist*(1.-.59*shelf)*max(.03,.58+grit)*max(upperTime,attached)*smoothstep(-1.,2.9,d);
    float opticalLength=d>6.5?max(1.9,(d-3.6)*.85):stride;
    float energy=remain*(1.-exp(-.044*min(s-end,opticalLength)*veil));
    photons+=energy*vec3(.619,.589,.554)*(.87+.44*grit);
    remain-=energy;
   }
  }
  if(d>6.5*breadth){s-=max(1.9,(d-3.6)*.85);continue;}
  // Different scales of the same field. Through thin rolls keep the
  // roof depth as the end of the ray. The light source stays in world
  // space when crossing over to the reverse view.
  float street=0.;
  if(rising>0.&&p.z<rollTop+65.){
   street=rising*(1.-smoothstep(rollTop-32.,rollTop+65.,p.z));
   vec2 r=p.xy*inversesqrt(dot(p.xy,p.xy)+304.);
   vec3 u=p-vec3(r*(1.65-.57*late),1.57)*min(27.,t);
   u-=vec3(r*1.41,1.75)*driftTime;
   vec3 flow=vec3(noise1(u*.052),noise1(u.zxy*.065),noise1(u.yzx*.04));
   vec3 q=u+(3.7+2.3*late)*flow;
   float roll1=roll(q*.23)+.45*billow(q*.42);
   float grain=.71*noise1(q*.72)+.54*noise1(q*.91)+.34*noise1(q*1.33);
   float bevel=(6.54+3.53*late)*roll1+(2.3+1.06*late)*grain;
   float edge=d-bevel;
   float core=smoothstep(-1.74,1.92,-edge);
   float haze=smoothstep(-3.54*breadth,3.5*breadth,-d+bevel*.55);
   float ds=min(s-end,stride);
   float amount=street*ds*(.37*core+.009*haze)*max(.17,1.+.76*roll1+.64*grain);
   if(amount>.001){
    float energy=remain*(1.-exp(-amount));
    float direct=cell.g;
    vec3 offset=q+sunDir*1.88;
    float ahead=roll(offset*.23)+.45*billow(offset*.42);
    float crease=grain-.78*noise1(offset*.72)-.51*noise1(offset*.91);
    float grade=(optical(p+sunDir*4.7).r-cell.r)*(4.9*breadth)+(1.05+.84*late)*(roll1-ahead)+.37*crease;
    float incidence=smoothstep(-.46,.79,grade);
    float sky=cell.b;
    float crown=smoothstep(19.,161.,p.z);
    float open=clamp(.12+sky*.54+cell.a*.28+.12*crown,0.,1.);
    float backlit=clamp(.51-.5*dot(front,sunDir),0.,1.);
    float relief=clamp(.95+.37*(roll1-ahead)+.25*crease+.37*grade,.42,1.46);
    vec3 lit=vec3(.145,.155,.178)+vec3(.328,.295,.241)*open;
    lit*=.565+.397*relief+.097*incidence;
    lit+=vec3(.731,.655,.567)*phase*direct*(.17+.81*incidence)*relief;
    lit+=vec3(.29,.252,.21)*backlit*sky*(1.-core*.69);
    lit+=vec3(.078,.069,.057)*sky*crown;
    lit=min(lit,vec3(.71))+max(lit-.71,vec3(0.))/(1.+2.42*max(lit-.71,vec3(0.)));
    photons+=lit*energy;
    remain-=energy;
    if(frontDepth< -4800.&&remain<.41)frontDepth=s;
   }
   if(street>.999){s-=ds;continue;}
  }
  float h=p.z-band.y;
  float running=fall*(1.-smoothstep(-4.,48.,h));
  vec2 radial=p.xy*inversesqrt(dot(p.xy,p.xy)+49.);
  vec3 q=vec3(p.xy+push*radial-vec2(1.38,-.72)*t,p.z+carried);
  vec3 a=vec3(q.xy,q.z*.264);
  vec2 swirl=vec2(billow(a*.31),billow(a.yzx*.37+.33*t));
  a.xy+=swirl*3.9;
  float strand=noise1(a*.24)*1.49+.87*noise1(a*.65)+.50*noise1(a*1.47);
  // The upper rolls and the material falling with the steel have
  // different velocities. Mixing their coordinates stretched a hundred
  // metres of texture across a few metres of the shoulder.
  vec3 loc=p-vec3(3.8,-2.5,2.1)*t;
  float lee=crestShade(p);
  loc.z+=3.7*noise1(loc*.14);
  vec3 wake=vec3(q.xy+swirl*2.65,q.z*.73);
  float crown=roll(loc*.57)+.67*noise1(loc*.29)+.28*noise1(loc*1.27);
  float body=mix(crown,roll(wake*.55)+.54*noise1(wake*.32)+.34*strand,running);
  float ridge=mix(body,strand,.78*running);
  float curl=body*.64+ridge*.69;
  float crest=attached*smoothstep(18.,34.,p.y)*(1.-smoothstep(43.,64.,abs(p.x)));
  float wisp=crest*smoothstep(352.,370.,p.z)*smoothstep(19.,35.,p.x);
  // Keep the moving cap dense as the skirt accelerates away. Use the
  // tracked crest's coordinates for its detail across views and zooms.
  vec3 cap=p-brightTip;
  float up=upperTime*smoothstep(-86.,-29.,cap.z)*(1.-smoothstep(7.,25.,cap.z));
  up*=1.-smoothstep(46.,92.,length(cap.xy*vec2(1.,.81)));
  float west=upperTime*smoothstep(7.,27.,-p.x)*smoothstep(0.,22.,-p.y)*smoothstep(276.,337.,p.z);
  up=max(up,west);
  crest=max(crest,up);
  float edge=d+mix(1.23,.10,crest)-mix(4.67,1.04,crest)*curl;
  if(lee>0.){
   // Advect each set of curls with its crest and blend in the overlap.
   vec3 a=p-westCrest.xyz,b=p-innerCrest.xyz;
   float side=innerCrest.w>0. ? smoothstep(-4.,4.,length(a.xy)-length(b.xy)):0.;
   vec3 local=mix(a,b,side)-vec3(.72,-.54,-1.8)*t;
   float rollUp=roll(local*.43)+.63*noise1(local*.8)+.26*noise1(local*1.65);
   edge=mix(edge,d+.30-2.6*rollUp,lee);
  }
  float edgeRelief=0.;
  // Follow one moving origin through the transition. Interpolating world
  // and crest coordinates would drag the small curls through the cloud.
  vec3 boil=cap+vec3(-.86,.74,-.67)*(t-6.);
  float clumps=0.;
  if(crest>.01){
   // The next two scales of rolls affect both extinction and shading.
   clumps=1.79*billow(boil*1.41)+.77*billow(boil.yzx*2.87);
   edge-=crest*(clumps+.12);
  }
  if(up>.001){
   // Secondary rolls advect with the head. Sample the same field along
   // the sun ray below so their exposed noses can shade their bases.
   vec3 b=cap+vec3(-1.44,.86,-1.1)*(t-6.);
   edgeRelief=roll(b*.46)*2.47+noise1(b*.94)*.72;
   edge-=up*(.38+edgeRelief);
  }
  float wallRadius=max(abs(p.x),abs(p.y));
  float collar=windowTime*(1.-smoothstep(54.,92.,wallRadius))*(1.-smoothstep(13.,37.,abs(p.z-skirt)));
  float fleck=0.;
  if(collar>.01){
   // Shear initially follows the flow out of each face, then curls
   // down. The exposed lips and the shadows use this same displacement.
   vec3 jet=vec3(p.xy-4.2*radial*t,p.z+.36*(329.-skirt));
   fleck=1.41*roll(jet*.48)+.88*billow(jet*1.24)+.43*noise1(jet*2.54);
   edge-=collar*(.61+2.74*fleck);
  }
  // The west face has a short interval of clear air beneath the roll.
  // Keep the lip uneven as it overtakes the two earlier narrow jets.
  if(turn>.001&&p.x< -17.&&p.y> -12.&&p.z<344.&&p.z>294.){
   float outlet=turn*smoothstep(294.,312.,p.z)*smoothstep(17.,32.,-p.x)*(1.-smoothstep(58.,77.,-p.x))*
     smoothstep(-12.,5.,p.y)*(1.-smoothstep(50.,80.,p.y));
   float rim=328.6-.33*(tick-117.)-.012*pow(max(0.,tick-119.),2.);
   vec3 v=p+vec3(4.2,1.7,4.1)*t;
   float relief=roll(v*.28)*3.67+noise1(v*.83)*1.47;
   edge=mix(edge,max(edge,rim+relief-p.z),outlet);
  }
  float ds=min(s-end,stride+.21*clamp(edge-1.7,0.,4.));
  if(edge<3.9){
   float grain=mix(noise1(loc*1.94)+.48*noise1(loc.yzx*4.14),
                   noise1(wake*1.94)+.48*noise1(wake.yzx*4.14),running);
   float softness=1.-max(.77*crest,.62*collar);
   float fill=1.-smoothstep(-1.9*softness,2.35*softness,edge-1.66*softness*grain);
   float concentration=max(.1,.92+.87*ridge+.83*grain+.33*body);
   float tau=ds*(1.-street)*concentration*fill*(.48+.18*(1.-running)+1.58*crest+.96*collar);
   float energy=remain*(1.-exp(-tau));
   float light=cell.g*cell.g;
   float open=cell.b;
   float back=cell.a;
   float ahead=mix(roll(loc*.57+sunDir*.63)+.67*noise1(loc*.29+sunDir*.31),
                   roll(wake*.55+sunDir*.53)+.54*noise1(wake*.32+sunDir*.31)+.34*strand,running);
   float rim=clamp(1.04+1.18*(body-ahead)+.48*grain+.28*ridge,.14,1.72);
   float direct=light*rim*phase;
   float frontLight=clamp((edge+3.)*.18,0.,1.);
   vec3 sky=vec3(.095,.101,.124)+vec3(.124,.132,.148)*back+vec3(.104,.113,.128)*open;
   vec3 lit=sky*(.57+.35*rim+.13*frontLight)+vec3(.83,.758,.629)*direct;
   if(crest>.01){
    // Short rays along the sunlight direction resolve shadow in the
    // hollows, even when the larger folds share one broad shadow.
    vec4 upwind=optical(p+sunDir*1.12);
    vec4 upperRay=optical(p+sunDir*2.32);
    float grade=(upwind.r-cell.r)*17.86+.98*(body-ahead);
    if(up>.001){
     vec3 b=cap+vec3(-1.44,.86,-1.1)*(t-6.)+sunDir*1.12;
     grade+=up*(edgeRelief-roll(b*.46)*2.47-noise1(b*.94)*.72)*.81;
    }
    vec3 stepLight=boil+sunDir*.84;
    float ridgeLight=clumps-1.79*billow(stepLight*1.41)-.77*billow(stepLight.yzx*2.87);
    grade+=1.56*ridgeLight;
    float incidence=smoothstep(-.078,.81,grade);
    float cavity=smoothstep(.432,.55,upperRay.r);
    float cover=smoothstep(334.,353.,p.z)*smoothstep(28.,44.,p.y);
    float direct1=(.34+.78*cover)*(.12+.88*cavity)*(.15+.85*incidence);
    float light1=mix(sqrt(light),light,.33);
    float capTop=smoothstep(-33.,-10.,cap.z-.24*max(cap.x,0.));
    float capFace=(1.-smoothstep(19.,29.,abs(cap.x-4.)))*smoothstep(2.,12.,cap.y);
    float arcTop=smoothstep(-27.,-14.,cap.z-.24*abs(cap.x-6.));
    float tipSide=smoothstep(-4.,14.,cap.x)*smoothstep(-36.,-11.,cap.z);
    float underside=1.-smoothstep(-19.,-8.,cap.z);
    float face=smoothstep(-19.,-3.,cap.x);
    direct1=mix(direct1,(.05+.99*capTop)*(.26+.74*face)*(.09+.91*cavity)*(.06+.94*incidence),up);
    float attenuation=1.-.38*wisp-.19*smoothstep(34.,44.,p.x);
    // Cool recesses see skylight. Warm multi-scattered light reaches
    // the curved sides, while only the exposed edges receive full sun.
    float litSide=clamp(.57*incidence+.43*cavity,0.,1.);
    float reflected=(.15*open+.12*back)*(.18+.85*litSide)*(.40+.60*rim);
    vec3 early=vec3(.073,.106,.137)*(.74+.21*rim+.15*open);
    early+=vec3(1.15,1.,.84)*reflected;
    float ambient=.76+.17*smoothstep(39.,59.,p.y);
    float exposedSky=smoothstep(33.,57.,p.y)*smoothstep(335.,351.,p.z);
    vec3 sunTint=vec3(1.095,1.,.862);
    float extent=mix(exposedSky,.38+.55*capTop,up);
    early+=sunTint*(1.035*attenuation*light1*direct1)*(.55+.46*rim);
    early+=sunTint*(.068+.16*litSide)*extent*rim*(.29+.71*incidence);
    early=max(early,vec3(.117,.155,.191)*(.91+.12*rim));
    float eave=smoothstep(9.,24.,cap.x)*(1.-smoothstep(36.,54.,cap.x));
    float leg=smoothstep(-75.,-46.,cap.z)*(1.-smoothstep(-21.,-7.,cap.z));
    float stem=up*leg*smoothstep(-13.,5.,cap.y);
    // The steep side is in shadow. The narrow lip on the sunward
    // edge stays lit all the way down to the spray.
    float bend=cap.x-17.5+.16*(cap.z+32.)+2.7*noise1(cap*.26);
    float rimSun=1.-smoothstep(.4,4.,abs(bend));
    float sideLight=.22*rimSun*stem*rim*incidence;
    early*=ambient;
    early+=sunTint*sideLight;
    float daylight=.024+.043*smoothstep(.141,.31,early.g);
    early+=vec3(1.03,.91,.77)*daylight*(1.-up)*(.35+.65*open)*(.42+.58*rim);
    float top=.41+.59*capTop;
    float cut=up*(1.-.50*eave)*(.12+.21*(1.-top)+.24*stem+.31*west);
    early=mix(early,vec3(.068,.094,.13),cut);
    early*=1.-.08*up*smoothstep(.12,.48,early.g);
    early+=vec3(.021,.033,.041)*up*(1.-smoothstep(.08,.32,early.g));
    early=mix(early,vec3(.082,.117,.159)+vec3(.202,.213,.22)*(.41*open+.22*incidence+.24*rim),.88*west);
    float raking=up*capFace*(1.-west)*(.42+.58*open);
    float incidence2=smoothstep(-.32,.76,grade+.22*ridge);
    float exposed=.16+.49*cavity+.35*light1;
    float pale=incidence2*rim*exposed;
    early+=sunTint*raking*(.31*arcTop+.36*tipSide+.075*capTop)*pale;
    early+=sunTint*(.39*up*incidence*incidence*cavity*light1*capTop*face*max(0.,1.-west));
    early+=vec3(.35,.30,.232)*up*eave*leg*(.41+.44*rim)*(.16+.84*incidence2)*face;
    early+=vec3(.081,.074,.061)*up*capTop*tipSide*underside;
    early*=1.-.12*up*stem*(1.-eave);
    float rimFace=smoothstep(-28.,-14.,cap.z)*smoothstep(7.,18.,cap.y);
    early+=vec3(.48,.441,.388)*capFace*up*rimFace*max(0.,ridgeLight)*light1;
    early+=vec3(.05,.041,.035)*up*eave*(.29+.71*incidence2)*smoothstep(-32.,-21.,cap.z);
    early=mix(early,vec3(.164,.184,.207)+vec3(.37,.36,.334)*rim*(.15+.42*incidence2),.49*up*smoothstep(33.,52.,cap.x));
    early*=1.-.32*west;
    float relief=clamp(1.+.56*(body-ahead)+.25*grain+.92*ridgeLight,.53,1.55);
    early*=.13+.87*relief;
    float side=mix(.83,.88,up);
    early/=1.+side*max(0.,early.g-.412);
    early+=vec3(.01,.018,.033)*smoothstep(.32,.79,early.g);
    lit=mix(lit,early,crest);
   }
   if(collar>.01){
    vec4 facing=optical(p+sunDir*2.03);
    float nose=clamp(.28+6.81*(facing.r-cell.r)+.74*fleck,0.,1.);
    float forward=light*(.31+.81*nose)*(.38+.57*rim);
    vec3 tint=sky*(.59+.25*rim+.13*nose)+vec3(.67,.568,.48)*forward;
    lit=mix(lit,tint*(.79+.26*nose+.21*fleck+.48*grain),collar);
   }
   // Skylight falls off underneath the eastern shoulder while it still
   // overlaps the facade. The lit upper bank stays above this shadow.
   float shade=attached*smoothstep(22.,31.,p.x)*(1.-smoothstep(44.,57.,p.x));
   shade*=1.-smoothstep(325.,344.,p.z);
   lit=mix(lit,vec3(.087,.092,.098)+lit*vec3(.295,.30,.307),shade);
   float wrap=turn*smoothstep(25.,35.,-p.x)*(1.-smoothstep(49.,66.,-p.x));
   lit=mix(lit,vec3(.085,.114,.141)+lit*.29,wrap*(1.-smoothstep(336.,368.,p.z)));
   // The upper roll shades the rear of the eastern shoulder. Its
   // lower projecting edge remains in sunlight as the fold turns.
   float recess=smoothstep(93.,122.,tick)*(1.-smoothstep(271.,331.,tick));
   if(recess>0.&&p.x>26.&&p.z>304.){
    float back=smoothstep(31.,52.,p.x)*(1.-smoothstep(67.,88.,p.x));
    back*=smoothstep(304.,345.,p.z)*(1.-smoothstep(38.,60.,p.y));
    lit=mix(lit,vec3(.068,.083,.101)+lit*.22,.94*back*recess);
   }
   // The exposed section sits against a bank in shadow. Carry that
   // shadow over the moving roll as it passes below the upper plume.
   if(tick>125.&&tick<278.&&p.x< -19.&&p.z>298.){
    float shadow=smoothstep(125.,164.,tick)*(1.-smoothstep(211.,278.,tick));
    shadow*=smoothstep(19.,37.,-p.x)*(1.-smoothstep(53.,71.,-p.x))*
     smoothstep(298.,342.,p.z)*(1.-smoothstep(39.,63.,p.y));
    lit=mix(lit,vec3(.089,.109,.142)+.29*lit,shadow);
   }
   // Light on the exposed east lip drops away below the cap as
   // the taller adjoining fold develops behind the first curl.
   if(tick>111.&&tick<281.&&p.x>22.&&p.z>338.){
    float flank=smoothstep(111.,143.,tick)*(1.-smoothstep(244.,281.,tick));
    flank*=smoothstep(22.,40.,p.x)*(1.-smoothstep(58.,81.,p.x))*
     smoothstep(338.,365.,p.z)*smoothstep(25.,52.,p.y);
    lit=mix(lit,vec3(.054,.064,.074)+.29*lit,flank*.79);
   }
   // Warm reflected light from the surrounding dust. Restrict it to
   // this material and roll it off on highlights close to white.
   float bounce=clamp(1.-abs(lit.g-.41)*1.93,.0,1.);
   lit+=mix(vec3(.077,.045,.008),vec3(.018,.009,.0),crest)*bounce;
   // Skylight reaches the upper surface of the arch. Its underside
   // falls into shade below the smaller of the two tracked crests.
   if(tick>335.&&tick<464.&&p.y>23.&&p.z>193.){
    float spread=smoothstep(348.,422.,tick);
    float local=p.x-16.8+2.7*spread+.1*(p.y-94.);
    float top=smallCrest.z+3.1-4.6*spread-.037*local*local;
    float returnLip=smoothstep(367.,386.,tick)*(1.-smoothstep(410.,439.,tick));
    top-=returnLip*(1.-smoothstep(-12.,-2.,local))*2.4;
    float side=smoothstep(2.,12.,local);
    float wide=smoothstep(376.,402.,tick);
    top+=side*(2.-6.3*wide)+(1.-side)*(.6-1.25*wide);
    top-=2.8*wide*smoothstep(9.,17.,local);
    top+=mix(-.71,-.24,wide);
    float inside=smoothstep(21.,51.,p.y)*(1.-smoothstep(116.,140.,p.y));
    float under=1.-smoothstep(-4.,.6,p.z-top);
    float open=smoothstep(335.,361.,tick)*(1.-smoothstep(409.,464.,tick));
    float bank=smoothstep(361.,386.,tick);
    float across=mix(-3.2, 3.4,bank)*(1.-smoothstep(-12.,1.,local));
    float edge=abs(local)+across*smoothstep(-33.,-8.,p.z-top);
    float arc=inside*open*(1.-smoothstep(14.9+1.9*spread,18.+2.3*spread,edge))*smoothstep(-53.,-29.,p.z-top);
    lit=mix(lit,lit*.17+vec3(.235,.249,.269),arc*under);
    float rim=1.-smoothstep(1.2,6.2,abs(p.z-top-1.3));
    lit+=rim*arc*(1.-under)*vec3(.25,.215,.18);
   }
   lit=mix(lit,vec3(.122,.143,.169)+lit*vec3(.64,.71,.79),lee);
   vec3 bright=max(lit-.68,vec3(0.));
   lit=min(lit,vec3(.68))+bright/(1.+2.75*bright);
   photons+=lit*energy;
   remain-=energy;
   if(frontDepth< -4800.&&remain<.41)frontDepth=s;
  }
  s-=ds;
 }
 if(frontDepth> -4800.)gl_FragDepth=clamp(.5-frontDepth*depthScale/4800.,0.,1.);
 if(remain<.003)remain=0.;
 vec3 value=photons+behind*remain;
 if(panel&&followSteel){
  // Only the visible steel triangles receive this inspection aid. Never
  // alter the extinction, position, outline or lighting of adjacent dust.
  float attenuation=.76*(1.-smoothstep(.08,.84,remain));
  vec3 steel=clamp(behind*.42+.055*value,vec3(.018),vec3(.57));
  value=mix(value,steel,attenuation);
 }
 return value;
}`;

const surfaceFS=(trace,pack=false)=>`#version 300 es
${trace?'#define TRACE':pack?'#define BAKE_MEDIUM':''}
`+common+`
precision highp sampler3D;
uniform float tick,t,blendN,stepSize,crest,leadTime;
uniform vec2 res;
uniform vec3 band;
uniform sampler2D jetsA,jetsB;
uniform vec4 jetGrid,jetBox;
uniform bool fineJets,interiorJets;
uniform bool warm;
uniform sampler3D lightA,lightB;
uniform float jetExposure;
uniform int lightSteps,jetSteps,surfaceSteps;
uniform vec3 sprayMin,sprayMax;
uniform vec4 jetVelocity[8];
uniform vec4 pulses[27],westHead;
uniform float westTail,westDensity;

uniform vec4 frameRidges[30];
uniform vec3 plumeTip,shadowTip,capCenter;
`+crestShadeGL+`
uniform vec3 roofCenter;
uniform mat3 localAxis;
uniform float joinZ;
uniform float cornerZ;
uniform vec4 cornerMark,westRoll;
uniform int flags,probeCount;
uniform bool originalCloud,volumeDust;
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
// Keep the ray search independent of the material shader. WebGL 2
// integer attachments preserve full precision without float extensions.
uniform int rowOffset;
#ifdef TRACE
layout(location=0) out highp uvec4 surfaceData;
layout(location=1) out highp uvec4 lightingData;
#else
uniform highp usampler2D surfaceTex,lightingTex;
out vec4 color;
#endif
// Solar azimuth about 128 degrees, altitude 41.7. The site grid
// is rotated 29 degrees from true north.
#define sun (originalCloud?vec3(.557,.296,.776):vec3(.737875,-.116454,.664815))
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
 return min(spine,max((flags&16)!=0?roof:min(roof,antenna),bottom-q.z));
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
// Use a signed clock only for transport. The measured geometry and
// all collapse events stay on sample zero until motion starts.
float smokeClock(){return t+leadTime;}
vec3 stream(vec3 p,vec2 w){
 float age=smokeClock();
 vec3 fast=p-vec3(6.17,-4.18,.23)*age;
 if(originalCloud||t>=10.||w.x>=285.)return fast;
 // Roof-centred rolls rise in the middle and spill laterally. A bounded
 // travel distance across each shear prevents 50 s of texture stretch.
 float shoulder=smoothstep(24.,81.,abs(w.y+3.));
 float sweep=age*inversesqrt(1.+age*age*.009);
 float k=(1.-smoothstep(68.,285.,w.x))*(1.-smoothstep(1.1,10.,t));
 float outward=3.15*smoothstep(-63.,54.,w.y)-1.61;
 float phase=age*.37+.018*(p.z-412.);
 float windX=dot(vec2(.636078,.771625),fast.xy);
 float cell=.78*sin(.067*windX+.84*phase);
 float arc=.024*p.z-.031*w.y;
 float side=sweep*(outward-1.)+3.8*(cos(phase+arc)-cos(arc+.018*(p.z-412.)));
 float rise=sweep*(3.64-2.86*shoulder);
 // Keep rising texture moving through the shaped root during a long hold.
 float climb=(age-sweep)*3.17;
 fast.xy-=vec2(.636078,.771625)*(side+cell)*k;
 fast.z-=(rise+climb-3.4*sin(phase+.027*w.y)-1.3*cell)*k;
 return fast;
}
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
 if(tick>1042.){
  // The lower column widens around its centreline. Grow the radius
  // separately so the folds on its surface retain their proportions.
  float age=1.-exp(-(tick-1042.)/1740.);
  float base=1.-smoothstep(271.,455.,p.z);
  // The shaded foot fans across the roofs on the west side while the
  // brighter upper edge keeps drifting downwind. Use the same section.
  float skirt=base*(1.-smoothstep(195.,294.,p.z));
  float reach=smoothstep(.05,.93,-dir.x);
  side-=age*(20.+43.*base+skirt*(18.+77.*reach));
 }
 if(!originalCloud&&t<7.3){
  // The rear shoulder recedes behind the corner in the street view.
  // Keep the opposite, sunlit edge and the roof clearance unchanged.
  float back=smoothstep(36.,92.,-p.y)*smoothstep(0.,28.,-p.x);
  float high=smoothstep(383.,432.,p.z)*(1.-smoothstep(486.,540.,p.z));
  side+=6.3*high*back*(1.-smoothstep(4.8,7.3,t));
 }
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
  if(originalCloud){
   vec3 lip=vec3(p.x-4.,p.y-5.,p.z-(391.-8.*smoothstep(2.7,5.,t)));
   float shelf=length(lip*vec3(.92,1.12,1.92))-44.-5.*smoothstep(1.2,3.,t)+72.*smoothstep(3.3,6.45,t);
   d=unionD(d,shelf,7.);
  }
 }
 // Separate supports for the short dark finger and the upper puff.
 // Avoid counting their visible outline twice as the back of the plume.
 float reveal=smoothstep(5.6,7.7,t)*(1.-smoothstep(originalCloud?11.:12.87,15.6,t));
 if(reveal>.001){
  float low=smoothstep(259.,325.,p.z)*(1.-smoothstep(367.,399.,p.z));
  float rim=max(dot(p.xy,vec2(-.917,.398))+4.,dot(p.xy,vec2(-.996,-.086))-13.);
  if(!originalCloud){
   // Penn Plaza resolves a notch above the short curled lobe. Its head
   // belongs to the crown. Keep a single receding edge behind it.
   float edge=27.-21.4*smoothstep(6.55,12.9,t);
   float z=p.z+(.066*p.y-.012*p.x)+5.25*(t-9.8);
    float waviness=12.*noise1(slow*.065)+6.5*billow(fast*.24);
    low=smoothstep(269.,346.,z+waviness+.16*p.y)*(1.-smoothstep(379.,432.,z));
   rim=both(dot(p.xy,vec2(-.917,.398))-3.,dot(p.xy,vec2(-.985,-.174))-edge,6.);
  }
  d=both(d,rim-(1.-low*reveal)*86.,14.);
 }
 if(d<31.){
  // Broad rolls affect the silhouette. Finer relief is attached to each
  // moving layer to keep the edges coherent in slow motion.
  float lower=loft>.999?0.:roll(slow*.192)*16.+detail(slow*.72)*6.9;
  float upper=loft<.001?0.:roll(fast*.131)*24.5+detail(fast*.64)*7.3;
  d-=mix(lower,upper,loft);
  if(!originalCloud&&t>23.){
   // The skirt below the large overhang fans out above the distant
   // roofs. Break up the turn on the way into the rising column.
   float lift=smoothstep(23.,36.,t)*(1.-smoothstep(39.,85.,t));
   float low=smoothstep(61.,135.,p.z)*(1.-smoothstep(275.,364.,p.z));
   float whirl=roll(slow*.056)+.57*roll(slow*.092);
   float head=smoothstep(28.,57.,t)*smoothstep(136.,253.,p.z);
   d-=(12.*lift*low+whirl*(17.*lift*low+21.*head))*(1.-smoothstep(17.,31.,d));
  }
  if(!originalCloud&&t<5.8){
   // The large dark column stays behind the roof. The two exposed faces
   // have separate streams below the rim, with the corner visible between.
   vec3 m=localAxis*(p-roofCenter);
   float clear=min(max(m.y-22.,-m.x-22.),min(m.y+32.,min(m.x+61.,-.91*m.z-3.)));
   clear=min(clear,43.-m.x);
   d=both(d,clear+3.*noise1(slow*.19)-49.*smoothstep(3.2,5.8,t),4.);
  }
 }
 return d*.62;
}
// The terrain under the sky line is synthesized between measured profiles.
// The rolling lobes move with the broad flow of the matched high features.
float downwind(vec3 p,vec2 w,vec3 fast){
 // The oblique Hoboken view looks almost along the plume. It resolves
 // a broad southern shelf that is foreshortened in the side recordings.
 float fan=originalCloud?0.:smoothstep(113.,1230.,w.x);
 float bound=max(max(64.-w.x,max(w.y,-w.y-416.*fan)-334.),max(304.-p.z,p.z-1155.));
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
 float wing=fan*(1.-smoothstep(-103.,-6.,left));
 left/=1.+2.23*wing;
 up+=wing*(57.+24.*roll(fast*.059));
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
// A common rising flow carries the crown and the chimney after the
// final calibrated section. Upper material travels farther downwind.
vec3 chimneySample(vec3 p){
 float elapsed=(tick-1042.)/30.;
 if(elapsed<=0.)return p;
 float age=1.-exp(-elapsed/62.);
 // Translate the column along the wind and use a common scale for
 // its local coordinates. Keep the foot attached as the crown rises.
 float scale=1.+age*.69;
 p.z=(p.z-100.)/scale+100.;
 float transport=age*smoothstep(109.,520.,p.z);
 p.xy=(p.xy-vec2(234.,-130.)*transport)/scale;
 vec3 q=p*.022+vec3(.093,-.057,-.065)*elapsed;
 return p+transport*vec3(21.*noise1(q),19.*noise1(q.yzx),26.*noise1(q.zxy));
}
// The far end is ray-integrated while the dense end uses a surface
// normal. They share a late colour response across that boundary.
vec3 weather(vec3 lit,float z,bool gray){
 if(tick<=1042.)return lit;
 float age=1.-exp(-(tick-1042.)/1380.);
 float low=1.-smoothstep(140.,580.,z);
 float luma=dot(lit,vec3(.27,.58,.15));
 vec3 muted=mix(vec3(.58,.56,.54),vec3(.735,.69,.636),low);
 vec3 ash=mix(vec3(.09,.115,.155),vec3(1.39,1.31,1.18),clamp((luma-.157)*1.24,0.,1.));
 ash+=.23*muted;
 ash=min(ash,vec3(.75))+max(ash-.75,vec3(0.))/(1.+3.4*max(ash-.75,vec3(0.)));
 return mix(lit,ash,age*(gray?.86:.65));
}
float plume(vec3 p){
 p=chimneySample(p);
 vec2 w=windFrame(p.xy);
 vec3 slow=p-vec3(2.04,-1.42,-1.21)*smokeClock();
 vec3 fast=stream(p,w);
 float stem=suspended(p,w,slow,fast);
 float rise=downwind(p,w,fast);
 return unionD(stem,rise,14.);
}

// The underside is an opaque surface. Heights are measured from the clear
// part of the wall, in world coordinates, before any camera is applied.
uniform vec4 ribs[20];
uniform vec3 lowerGrid,turnedGrid;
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
// The dark line below the bright arc shows the tilt of the lower edge.
// It is a surface feature here. No material or identity is assigned.
uniform vec4 innerEdge,outerEdge;
float lowerLip(vec3 p){
 vec3 v=p-innerEdge.xyz;
 return dot(v,vec3(-.26,-.36,.89))+.12*noise1(p*1.25);
}
float tipDistance(vec3 p,float d,float relief){
 if(tick<312.||tick>471.)return d;
 vec3 q=p-innerEdge.xyz;
 if(dot(q,q)<625.&&innerEdge.w>0.){
  float w=innerEdge.w*(1.-smoothstep(5.6,15.7,length(q)));
  // Trim existing dust at the face. Adding a volume here would drag
  // an entire clump with the solid, bypassing the emission history.
  vec3 local=q;
  float edge=-lowerLip(p)+.009*dot(local.xy,local.xy);
  d=both(d,edge-.21*relief-14.*(1.-w),.72);
 }
 q=p-outerEdge.xyz;
 if(dot(q,q)<180.){
  float w=outerEdge.w*(1.-smoothstep(5.,13.,length(q)));
  d+=w*.53*relief;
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
// The tracer only needs the archived envelope (also used as the
// fallback when the volume target is unavailable). Evaluate the new
// airborne geometry once in the density atlas, never in the lighting
// loop for each surface ray or gradient sample.
#ifdef BAKE_MEDIUM
const bool baseEnvelope=false;
#else
const bool baseEnvelope=true;
#endif
float curtain(vec3 p){
 p=chimneySample(p);
 float sx=1.+.30*smoothstep(431.,900.,t*30.);
 float outside=max(length(p.xy)-max(89.,min(t,14.)*11.+68.)*sx,max(p.z-426.,band.z-61.-p.z));
 if(outside>14.)return outside;
 vec2 sampleXY=(!baseEnvelope&&tick>391.&&tick<690.)?foldSample(p):p.xy;
 vec3 uvw=clamp((vec3(sampleXY/sx,p.z)/2.65+vec3(78.,78.,3.))/vec3(156.,156.,164.),vec3(.0035),vec3(.9965));
 float d=(field(uvw,grid,sliceA,sliceB)*255.-128.)*(2.65/34.);
 d=max(d,outside);
 float descent=max(246.94-crest,0.);
 float zcut=max(p.z-band.x+descent,band.z-p.z);
 if(t>1.77&&t<21.&&zcut<17.&&(flags&8)==0){
  vec4 width=textureLod(profile,vec2((clamp(p.z+descent,0.,450.)*.5+.5)/226.,(min(tick,420.)+.5)/421.),0.)*255.;
  vec2 q=p.xy+vec2(1.,1.4)*min(5.,max(0.,t-2.));
  vec4 planes=abs(vec4(dot(q,vec2(-.956,-.292)),dot(q,vec2(-.588,.809)),dot(q,vec2(.253,.967)),dot(q,vec2(.682,.731))))-width;
  float l=max(max(planes.x,planes.y),max(planes.z,planes.w));
  float f=smoothstep(1.8,6.,t);
  float side=mix(l,length(q)-dot(width,vec4(.25)),.38)+mix(4.,dot(width,vec4(.076)),f);
  // In the west and north cameras the falling rolls separate below
  // the interior. The continuous bank ends several floors higher.
  if(!baseEnvelope){
   float spread=smoothstep(139.,230.,tick)*(1.-smoothstep(277.,383.,tick));
   float face=.69+.31*smoothstep(4.,35.,max(p.y,-p.x));
   float bank=band.z+(band.y-band.z)*spread*face*(.51+.052*sin(.18*p.x+.13*p.y+t));
   zcut=max(zcut,bank-p.z);
  }
  float core=max(side+150.*smoothstep(17.,21.,t),zcut+mix(4.,14.,f));
  // Both builds carry the lower edge down the wall with the same band.
  // Resolve opaque dust first. A visible jet or an exposed rib in one
  // recording must never carve a hole through the falling volume.
  if(core<18.){
   // Where the descending infill meets the hollow, keep the same
   // grain moving over the outside. The strongest coarse displacement
   // must stay inside the fold as its two sides approach one another.
   float inside=0.;
   if(!baseEnvelope){
    inside=smoothstep(2.,23.,p.x)*(1.-smoothstep(38.,62.,p.x))*
           smoothstep(32.,54.,p.y)*(1.-smoothstep(75.,104.,p.y))*
           smoothstep(9.,28.,band.y-p.z)*(1.-smoothstep(60.,99.,band.y-p.z));
   }
   // The inner bank enters from inside the tower. Keep it behind the
   // outward rolls until their returns have joined across each face.
   vec3 grain=vec3(p.xy,(p.z-band.y)*.55);
   if(!baseEnvelope&&tick<190.){
    float age=tick-59.-.18*abs(p.z-356.);
    float start=smoothstep(0.,38.,age);
    float depth=.36*age-3.1+28.*smoothstep(110.,166.,tick);
    float offset=1.8*sin(.34*p.x-.23*p.y)+1.3*sin(.51*p.y+.42*p.z);
    float bank=block(p.xy)-depth+offset;
    float lip=abs(p.z-band.y-3.)-3.-start*13.-max(0.,age-38.)*.81;
    core=both(core,max(bank,lip),4.);
    grain.xy*=1.+.44*(1.-smoothstep(62.,190.,tick));
   }
   core-=detail(grain*.61)*(6.+8.*f)*(1.-.84*inside);
  }
  d=unionD(d,baseEnvelope?max(core,(2.23-t)*55.):core,3.7);
 }
 if(d<9.35){
  float mid=band.y-1.48*descent;
  float fall=smoothstep(1.8,6.,t)*(1.-smoothstep(mid-28.,mid+51.,p.z));
  // Advection must be a translation across the whole depth of the fall.
  // A height-dependent travel distance flattened the vertical derivative
  // of the sample coordinates and then reversed it near the shoulder.
  if(!baseEnvelope){
   // Confine shear to the shoulder, retaining a little elongation.
   // 15 m over a smooth 79 m transition leaves dz'/dz above .71.
   float travel=.47*(321.-mid);
   float limit=15./sqrt(travel*travel+225.);
   fall=mix(smoothstep(1.8,6.,t),fall,limit);
  }
  vec3 pos=p+vec3(-.052*p.z,-.038*p.x,t*3.+fall*(321.-mid)*.47);
  if(!baseEnvelope&&tick<241.){
   // Carry the relief with the expanding head. The outward speed
   // peaks before the downward motion dominates.
   float travel=25.*(1.-smoothstep(20.,241.,tick));
   pos.xy+=p.xy*inversesqrt(dot(p.xy,p.xy)+225.)*travel;
   // Fine material left behind the tips descends more slowly than
   // the measured wall edge. Ease the offset to rest before 8 s.
   float remaining=max(0.,mid-258.);
   pos.z+=.52*remaining*remaining/(remaining+9.);
  }
  float f=smoothstep(4.5,9.,t)*smoothstep(band.x-descent-7.,band.x-descent+31.,p.z);
  // Blend the two displacement fields in place so their different velocities
  // cannot stretch a noise coordinate across the top of the falling curtain.
  vec3 loft=p-vec3(5.7,-3.8,-1.6)*t;
  if(!baseEnvelope&&tick<241.){
   // The lit folds move up while the skirt is already falling. Keep
   // both velocities in the relief on the single opaque surface. Use
   // a moving boundary, without distorting the noise through the turn.
   float rising=1.-smoothstep(175.,241.,tick);
   float shoulder=smoothstep(-25.,9.,p.z-mid+.07*(band.x-mid));
   f=max(f,shoulder*rising);
   // Integrate velocity back from the common coordinates at the join.
   // This avoids pulling the pattern backwards as the roll subsides.
   float left=(241.-tick)/30.;
   float span=min(1.,left/1.8);
   float age=left*(span-.333333*span*span);
   if(left>1.8)age=left-.6;
   loft.xy+=age*(p.xy*inversesqrt(dot(p.xy,p.xy)+225.)*5.8-vec2(5.7,-3.8));
   loft.z+=age*6.8;
  }
  float lower=f>.999?0.:detail(pos*1.24)*clamp(t*.85+1.,2.,6.35)+noise1(pos*1.67)*.58;
  float upper=f<.001?0.:roll(loft*.892)*3.7+detail(loft*1.92)*2.15;
  float relief=mix(lower,upper,f);
  if(!baseEnvelope&&tick>112.&&tick<286.&&p.z>300.){
   // The folds beneath the rising cap travel with it. Mixing distances
   // avoids stretching the noise across the join with the falling sheet.
   vec3 q=p-capCenter;
   float nearCap=1.-smoothstep(17.,39.,length(q*vec3(1.,.84,.66)));
   float turn=smoothstep(112.,158.,tick)*(1.-smoothstep(223.,286.,tick));
   if(nearCap>0.){
    vec3 v=q+vec3(.14*q.y,-1.5,1.1)*(t-6.);
    float curl=2.85*roll(v*.85)+1.06*detail(v*2.8)+.57*noise1(v*1.31);
    relief=mix(relief,curl,nearCap*turn);
   }
  }
  if(!baseEnvelope&&f<.999){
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
  // On the density lattice only the large folds displace the bulk.
  // The finer curls and streaks move inside it on the optical ray.
#ifdef BAKE_MEDIUM
  d-=.68*relief;
#else
  d-=relief;
#endif
  if(!baseEnvelope&&tick>324.&&tick<690.)d=foldsAt(p,d,relief);
  if(!baseEnvelope&&tick>312.&&tick<471.)d=tipDistance(p,d,relief);
  // The slender parts of the two bright streaks can be thinner than the
  // cloud atlas sampling interval. Join the original sections directly
  // in 3D, interpolated in both height and time, including the taper.
  if(!baseEnvelope&&(flags&8)==0&&tick>153.&&tick<252.&&p.x>17.&&p.y>5.&&p.x<92.&&p.y<81.){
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
 d=lowerStrands(p,d);
 // Follow the visible northwest corner with a rolled, opaque underside.
 // The recess joins the lower edge of the parent curtain as it descends.
 if(!baseEnvelope&&tick>134.&&tick<383.){
  float reach=smoothstep(134.,202.,tick)*(1.-smoothstep(322.,383.,tick));
  float run=p.y-31.;
  float lateral=p.x+30.7+.405*run;
  float across=length(vec2(lateral,.23*run));
  float curl=smoothstep(1.3,10.,across);
  float eddy=3.9*sin(lateral*.41+run*.15+t)+2.6*sin(run*.6-.9*t);
  float slope=.29*run+1.08*(sqrt(lateral*lateral+13.)-3.606)+curl*eddy;
  float arch=cornerZ+3.*smoothstep(247.,273.,tick)-slope-1.35*max(0.,-run);
  float limit=mix(band.z-59.,min(joinZ-4.,arch),reach);
  if(limit>p.z-18.){
   vec3 q=vec3(p.xy,p.z-band.y);
   limit+=reach*smoothstep(1.,11.,across)*(12.8*roll(.29*q)+4.7*noise1(q*.92)+2.*detail(q*1.78));
   d=both(d,(limit-p.z)*.42,5.6);
  }
 }
 if(!baseEnvelope&&tick>180.&&tick<363.&&p.y>31.&&p.x<0.){
  // The upper grid turns out of the bank before the lower trail
  // reaches the roofs. The space under its lip is open on both sides.
  vec3 a=p-turnedGrid;
  float across=a.x+.41*a.y;
  float side=length(vec2(across,.49*(a.y-12.)));
  float age=smoothstep(232.,265.,tick)*(1.-smoothstep(301.,340.,tick));
  if(side<27.&&abs(a.z)<51.){
   // Round the underside onto the torn edge. Keep the older outward
   // roll clear of the ribs without cutting off the fresh wake.
   float root=1.-smoothstep(2.,8.5,length(a.xy-vec2(3.,1.)));
   float cut=1.85+.45*across+.087*a.y-a.z-4.75*root;
   // The roll continues below the grid. Round the end of the wake
   // under it so the surrounding dust never ends in a flat shelf.
   float end=length(vec2(side,.69*min(0.,a.z+8.)));
   float fold=1.82*roll(a*.44)+.69*noise1(a*1.15);
   float hollow=-both(end-11.5,-cut,3.6)+fold;
   d=both(d,-both(-hollow,38.-p.y,4.)-22.*(1.-age),2.1);
  }
  vec3 v=p-lowerGrid;
  float r=length(v.xy*vec2(1.,.88));
  if(r<12.&&abs(v.z)<18.){
   float root=1.-smoothstep(1.9,6.8,length(v.xy-vec2(1.,-.6)));
   float tip=2.54+.29*v.x-.073*v.y-v.z+.78*noise1(v*.85)-6.45*root;
   float w=smoothstep(200.,225.,tick)*(1.-smoothstep(285.,320.,tick));
   float end=length(vec2(r,min(0.,v.z+4.)));
   float lip=7.9-end+.97*roll(v*.72);
   d=both(d,-both(-tip,-lip,2.3)-13.*(1.-w),.98);
  }
 }
 return d;
}
// Coarser front field with no radial dome. The four samples per depth
// interpolate neighboring heights and the two enclosing time slices.
float nearSample(sampler2D atlas,vec2 u,vec2 v,float f){
 return mix(textureLod(atlas,u,0.).r,textureLod(atlas,v,0.).r,f);
}
uniform vec2 groundScale;
float groundBase(vec3 p){
 p/=groundScale.xxy;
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
 return max((a-.5)*56.,outer)*groundScale.y;
}
float groundCloud(vec3 p){
 float d=groundBase(p);
 p/=groundScale.xxy;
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
  float then=min(t,1042./30.);
  float elapsed=t-then;
  // Advect all heights of a roll together. A velocity gradient through
  // the toe accumulates into horizontal streaks during the long view.
  vec3 drift=vec3(radial*.74,1.39)*elapsed;
  // Convert between atlas axes before sampling the surface grain.
  // Atlas padding and the physical extent have different aspect ratios.
  p.xy*=groundScale.x/groundScale.y;
  vec3 move=p-flow*(then-23.8)-drift;
  vec3 trail=p-foot*(then-21.2)-drift;
  // Move the finer grain independently of the toe at the base.
  // Warping a single noise field can stretch the grooves into long streaks.
  float body=roll(move*.19)*12.1+roll(move*.53)*4.6+detail(move*.93)*3.7;
  float ground=toe<.001?0.:roll(trail*.186)*11.8+roll(trail*.62)*5.4+detail(trail*.97)*3.6;
  float folds=mix(body,ground,toe);
  float fine=detail((p-vec3(.58,-.93,2.79)*(t-20.))*1.91)*1.04;
#ifdef BAKE_MEDIUM
  float warp=rise*(folds*.84+1.32);
#else
  float warp=rise*(folds+fine+1.23);
#endif
  float old=smoothstep(34.73,69.,t);
  float curl=roll(move*.061)+.58*roll(trail*.092);
  d-=warp+old*curl*17.2*(1.-smoothstep(4.,16.,d));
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
 if(volumeDust)return 700.;
 float d=(flags&8)!=0&&!originalCloud?700.:curtain(p);
 if(originalCloud){
  if(t>11.)d=unionD(d,originalGround(p),9.+smoothstep(14.,19.,t)*11.);
  return max(d,1.8-p.z);
 }
 if((flags&8)==0&&t>10.13334)d=unionD(d,groundCloud(p),4.5+smoothstep(11.,17.,t)*6.);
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
// In the added east, south and low north regions the eight earlier head
// velocities do not apply. Use a short local advection at the cap.
bool eastPatch(vec3 p){return p.x>(interiorJets?17.:30.)&&p.y<.0;}
// Only the two optional WCBS paths occupy the middle of the south face.
bool southPatch(vec3 p){return p.y< -11.&&abs(p.x)<16.&&p.z>307.;}
bool extraPatch(vec3 p){return southPatch(p)||eastPatch(p)||p.z<167.;}
float spray(vec3 p,float base){
 // Move eddies in the same outward direction as the parcels. Fade the
 // added detail at the opening, where the exterior shader takes over.
 if(interiorJets&&block(p.xy)<0.){
  float inside=1.-smoothstep(-1.7,0.,block(p.xy));
  // Advect away from the core, including along the negative south axis.
  float along=southPatch(p)?-p.y:abs(p.x)+p.y;
  vec3 q=vec3(.66*(along-.80*tick),.39*(p.x-p.y),1.28*p.z);
  float curl=.38*roll(q*1.7)+.23*noise1(q*3.32)+.18*billow(q.zxy*5.5);
  return base-(.085+curl)*inside;
 }
 if(extraPatch(p)){
  vec3 drift=southPatch(p)?(p.x>0.?vec3(0.,-5.28,-2.7):vec3(0.,-7.11,-3.4)):eastPatch(p)?vec3(7.3,.25,.8):vec3(0.,9.1,-2.9);
  vec3 body=(p-drift*t)*1.72;
  float curl=1.15*roll(body)+.54*noise1(body*2.37)+.33*billow(body.zxy*4.13);
  return base-max(-.29,curl)*smoothstep(.18,2.7,block(p.xy))-.072;
 }
 bool west=p.x< -29.&&p.y<32.;
 bool late=tick>188.||(tick>143.&&west&&p.y< -8.);
 vec3 flow=late?(west?vec3(-22.7,.19,-5.81):vec3(-4.,13.2,-4.6)):west?vec3(-15.7,1.22,-6.5):vec3(.44,16.,-8.1);
 vec3 v=p-flow*(t-(late?8.4:4.4));
 if(late&&west){
  if(westRoll.w>0.&&p.y>9.&&p.z>232.){
   // This material follows the descending fold. The faster outflow on
   // the other end of the same wall has a separate velocity field.
   vec3 q=p-westRoll.xyz;
   return base-(.73*roll(q*1.81)+.44*noise1(q*3.7))*smoothstep(.29,2.5,block(p.xy))-.09;
  }
  float run=max(-31.6-p.x,0.);
  float age=tick-234.;
  // Advect detail along the outlet. The jet decelerates and broadens.
  v.x=-run*(1.+.024*run)+age*2.79;
  v.y+=.063*age;
  v.z+=.16*age;
  v*=vec3(.31,.74,.89);
   if(westHead.w>.0&&p.y>0.){
    vec3 q=(p-westHead.xyz)*.83+vec3(0.,-.026,.033)*(tick-270.);
    float grain=.83*roll(q*3.1)+.66*noise1(q*2.25)+.33*noise1(q.zxy*4.75);
    return base-grain*smoothstep(.35,3.,block(p.xy))-.09;
   }
 }
 float gust=roll(v*2.14)*.76+noise1(v.yzx*3.72)*.28+.45*billow(v*4.36);
 return base-gust*smoothstep(.29,3.6,block(p.xy))-.084;
}
float shutter(vec3 p,vec3 front,float center,float feather){
 if(jetExposure<=0.)return 1.-smoothstep(-feather,feather,center);
 vec4 velocity=jetVelocity[jetId(p)];
 if(southPatch(p))velocity.xyz=p.x>0.?vec3(.0,-.176,-.09):vec3(.0,-.237,-.113);
 if(eastPatch(p))velocity.xyz=vec3(.243,.008,.027);
 if(p.z<167.)velocity.xyz=vec3(0.,.303,-.097);
 if(tick>143.&&p.x< -31.4&&p.y< -8.)velocity.xyz=vec3(-2.79,-.093,-.14);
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
   // The atlas stores only a 4.5 m border around each stream.
   // Its empty value is not a safe distance to the next stream.
   s-=min(3.15,(d-.44)*.84);
   continue;
  }
  float edge=spray(p,d);
  float ds=clamp(.285-.21*d,.166,.57);
  float cover=shutter(p,eye,edge,feather);
  if(cover>.0005){
   if(surface< -4000.)surface=s;
   float away=smoothstep(.0,4.,block(p.xy));
   float ribbon=smoothstep(143.,158.,tick)*smoothstep(29.,32.,-p.x)*(1.-smoothstep(-12.,-6.,p.y));
   // Confine the brighter scattering to the tracked lower puff and its
   // changing feed. Adjacent rows are in shade even when crossing its path.
   float head=0.,plume=0.,eddy=0.;
   if(westHead.w>.001&&p.x< -29.&&p.y>0.){
    vec3 a=vec3(-31.6,12.925,203.37)-westHead.xyz;
    float s=clamp(dot(p-westHead.xyz,a)/max(.0001,dot(a,a)),0.,1.-westTail);
    vec3 q=p-westHead.xyz-s*a;
    q.z-=.66*s*(1.-s);
    vec3 curl=(p-westHead.xyz)/max(.75,westHead.w);
    // Advect the smaller eddies with the head. Keep their contrast
    // bounded so the thinner section stays connected to the outlet.
    vec3 local=curl*7.3+vec3(.035,.012,.027)*(tick-270.);
    eddy=clamp(.7*roll(local)+.67*noise1(local*1.43),-.48,.54);
    float d0=length(curl)-.38*eddy;
    head=1.-smoothstep(.59,1.35,d0);
    plume=1.-smoothstep(2.1,5.4,length(q));
   }
   ribbon*=1.-head;
   float lobe=0.;
   if(ribbon>.01&&p.y< -13.&&p.y> -35.){
    vec3 plume=p+vec3(1.27*tick,0.,0.);
    float swirl=roll(plume*.57)+.48*noise1(p*1.47);
    float curl=roll((p+vec3(.69*tick,0.,0.))*.92);
    // Let adjacent feeds overlap. Assigning each sample to a single
    // storey produced a line at every midpoint in the close view.
    // Four of every five storeys carry a feed in the upper return.
    int level=int(floor((295.76-p.z)/3.81+.5));
    int row=level-clamp((level+1)/5,0,4);
    float bend=.69*noise1(p*.93)+1.14*swirl;
    for(int j=-2;j<=2;j++){
     int k=row+j;
     if(k<0||k>=27)continue;
     vec4 a=pulses[k];
     if(a.w<=.0)continue;
     vec3 q=p-a.xyz;
     float reach=clamp(q.x,0.,14.);
     q.x-=reach;
     q.y+=.82*swirl;
     q.z+=bend-.11*reach+.59*sin(.53*reach+float(k)*2.1);
     q*=vec3(.30,.27,.438);
     lobe+=a.w*(1.-smoothstep(.12,1.21,dot(q,q)))*(1.-.81*smoothstep(.0,12.,reach));
    }
    lobe*=smoothstep(-35.,-32.,p.y)*(1.-smoothstep(-17.,-13.,p.y));
    lobe*=ribbon*max(.0,.95+.72*swirl+.58*curl);
   }
   float density=cover*(.92-.235*away)*(.88+.41*smoothstep(-.08,1.1,-d));
   density*=clamp(.98+.61*(d-edge),.6,1.35);
   // The short feeders used to be nearly transparent at the window
   // and opaque only well beyond the corner. Keep the contact dense,
   // then allow each stream to dilute along its outward path.
   float opening=smoothstep(.45,12.,-p.x-31.75);
   float feed=mix(.64,(flags&8)!=0?.251:.274,opening);
   density*=mix(1.,feed,ribbon)+lobe*.85;
   if(extraPatch(p))density*=.53-.20*smoothstep(4.,24.,block(p.xy))
    +.26*(1.-smoothstep(.3,5.5,block(p.xy)));
   // A shaded neck on the south test can disappear against the
   // columns in plan. Blend its scattering into the daylight gradually.
   float throat=southPatch(p)?smoothstep(-1.,.8,block(p.xy))*(1.-smoothstep(3.6,7.5,block(p.xy))):0.;
   density*=1.+.34*throat;
   density*=mix(1.,westDensity*(.31+.32*head)*(1.+.78*eddy),plume);
   // Blend from the narrow throat to a turbulent pulse on the floor.
   // The cutaway uses the same light, colour and depth as the open air.
   float inside=interiorJets?1.-smoothstep(-2.,-.3,block(p.xy)):0.;
   density*=1.-.11*inside;
   float alpha=1.-exp(-min(ds,s-farS)*density);
   float q=(1.-weight)*alpha;
   float a=jetDistance(p+.69*sun);
   float b=jetDistance(p+1.73*sun);
   float soft=clamp(.54*(a-d)+.17*(b-d)+.34,0.,1.);
   soft=mix(soft,max(soft,.47),throat);
   float primary=extraPatch(p)?.86:latePuff(p);
   primary=mix(primary,max(primary,.75),inside);
   float rib=.87+.28*billow((p-vec3(1.,8.,-3.)*t)*4.14);
   float scatter=(.43+.59*soft+.53*(d-edge))*(.57+.41*primary)*rib;
   vec3 tint=mix(vec3(.77,.75,.71),vec3(1.,.94,.84),soft);
   // The grouped releases are shaded by the overhang. Keep the
   // larger, independently fitted heads distinct at the lower edge.
   float wave=smoothstep(204.,219.,tick)*smoothstep(12.,22.,p.y)*smoothstep(9.,18.,-p.x);
   tint=mix(tint,.78*dustFill,.71*wave);
   // The short rolling tips catch more light than the narrow feeds.
   scatter+=wave*(.23+.32*soft)*smoothstep(.35,2.9,block(p.xy));
   // Across the short feeds the sunlit rim and the shaded neck have
   // different brightness, even where their optical depths match.
   vec3 mist=.404*dustFill*(.66+.221*soft+.21*(d-edge)+.204*clamp(-d,0.,1.));
   mist+=.096*dustFill*lobe*(.81+.33*soft+.41*(d-edge));
   mist+=.073*dustFill*opening*(.38+.72*soft);
   // Scattered sky light on the short westward jets. A bright narrow
   // core softens into the shaded fringe well before its leading edge.
   float spill=smoothstep(147.,164.,tick)*(1.-smoothstep(281.,318.,tick))*
    smoothstep(30.5,32.6,-p.x)*(1.-smoothstep(30.,35.,abs(p.y)));
   float shaft=spill*(1.-smoothstep(4.5,18.,block(p.xy)));
   vec3 gas=vec3(.845,.86,.87)*(.5+.285*soft+.22*(d-edge)+.09*clamp(-d,0.,1.));
   mist=mix(mist,gas,.62*shaft);
   if(ribbon>.02)mist*=1.04+.73*roll(p*.71+vec3(tick*.43,0.,0.))+.51*noise1(p*1.85+vec3(.88*tick,0.,0.));
   vec3 shade=mix(tint*scatter,.44*dustFill*(.71+.44*soft+.31*(d-edge)+.13*head+.41*eddy),plume);
   if(extraPatch(p)){
    float rim=.43*smoothstep(-.46,.78,d-edge)+.64*soft;
    shade*=vec3(.96,1.,1.07)*(.93+.34*rim);
   }
   shade=mix(shade,gas,.49*shaft*(1.-plume));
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
 // Stop at the first opaque surface, even under a partially visible bank.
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
 // The bank shader uses the dense surface's position and light. Keep
 // them attached even under a translucent jet. Only the jet over an
 // unshaded background can pull the effective depth toward the eye.
 if(hit<=1)depth=mix(depth,clamp(.5-surface*zScale/4800.,0.,1.),
  interiorJets?smoothstep(.035,.38,jet.a):smoothstep(.13,.94,jet.a));
}

// The red-orange excess is a scalar estimate in tower coordinates. Its
// projection varies by viewpoint. It is not a temperature or energy scale.
void warmLight(vec3 plane,vec3 eye,float first,int hit,inout vec3 rgb){
 vec3 inv=sign(eye+vec3(.0000001))/max(abs(eye),vec3(.000001));
 vec3 base=vec3(-44.,20.,330.),volume=vec3(52.,32.,18.);
 vec3 a=(base-plane)*inv,b=(base+volume-plane)*inv;
 vec3 mn=min(a,b),mx=max(a,b);
 float lo=max(mn.x,max(mn.y,mn.z)),hi=min(mx.x,min(mx.y,mx.z));
 if(hi<=lo||eye.y<-.33)return;
 float wall=hit==1?first:(flags&1)!=0?wallDepth(plane,eye):-5000.;
 lo=max(lo,wall);
 if(hi<=lo)return;
 float total=0.,depth=0.;
 const float ds=.25;
 // The smaller return is visible first from below and to the west.
 // Estimate its directional visibility separately from the frontal glow.
 float low=smoothstep(.27,.51,-eye.z);
 float sideGain=.012+.27*smoothstep(78.,85.,tick)+.06*smoothstep(.09,.46,-eye.x)
              +low*(3.1-1.63*smoothstep(67.,87.,tick));
 float start=hi-mod(hi,ds);
 for(int i=0;i<lightSteps;i++){
  float s=start-float(i)*ds;
  if(s<lo)break;
  vec3 p=plane+eye*s;
  vec3 q=(p-base)/volume;
  float val=textureLod(lightA,q,0.).r;
  if(blendN>.00001)val=mix(val,textureLod(lightB,q,0.).r,blendN);
  float side=smoothstep(31.25,31.83,-p.x)*(1.-smoothstep(28.84,31.4,p.y));
  // The underside on the front face remains visible under the overhang.
  float frontGain=1.+.54*low*smoothstep(30.5,34.,p.y);
  val*=mix(frontGain,sideGain,side);
  total+=val;depth+=val*s;
 }
 if(total<.002)return;
 float s=depth/total;
 float back=max(0.,first-s);
 float v=exp(-back*.023)*(1.-smoothstep(22.,55.,back));
 v*=smoothstep(-.33,.39,eye.y)*(1.-smoothstep(.10,.54,eye.z));
 if(hit==3&&back>1.)v*=.2;
 float value=total*ds*.332;
 float strength=1.-exp(-2.82*value);
 vec3 light=mix(vec3(.90,.188,.058),vec3(1.28,1.03,.681),smoothstep(.09,1.20,value));
 float paneEffect=(1.-smoothstep(33.,41.,abs(s-first)))*smoothstep(.4,.76,eye.y);
 float span=(plane+eye*s).x;
 float dark=.212*(1.-smoothstep(101.,105.,tick))*(1.-smoothstep(.11,.42,abs(fract(span/1.034+.5)-.5)));
 rgb=mix(rgb,light,v*strength*(1.-dark*paneEffect));
}

// The west-facing window sequence runs from north to south. All four
// elevations use the same handedness as their exterior photographs.
uniform sampler2D fireMap;
uniform vec2 fireGain;
vec3 facadeCoord(vec2 p){
 bool side=abs(p.x)>abs(p.y);
 float n=side?p.x:p.y;
 float f=side?(n>0.?1.:3.):(n>0.?0.:2.);
 return vec3((side?p.y:-p.x)*sign(n),abs(n)-31.75,f);
}
vec2 windowIndex(vec3 face,float z){
 return vec2(face.x/1.034+29.,(z-328.03)/3.6576);
}
vec4 windowCell(vec3 face,vec2 ix){
 if(ix.x<0.||ix.x>=58.||ix.y<0.||ix.y>=19.)return vec4(0.);
 return texelFetch(fireMap,ivec2(int(ix.x),int(ix.y)+int(face.z)*19),0);
}
float groupGain(float f,float w,float z){
 if(f<.5&&z<346.){
  float gain=textureLod(fireMap,vec2(.5+w/59.972,3.5/76.),0.).a;
  return .12+gain*1.02;
 }
 if(f>2.5&&z>380.)return fireGain.y*(.26+.72*smoothstep(12.,22.,w));
 if(f>2.5)return .31+.31*smoothstep(-2.3,-.65,smokeClock());
 float flicker=clamp(.69+1.42*noise1(vec3(.34*w,.55*z,smokeClock()*1.12+17.*f)),.27,1.16);
 if(f==1.)return flicker*(.335+.34*smoothstep(-3.5,-2.,smokeClock()));
 if(f==2.)return flicker*(z<351.?.49:.39);
 return .62;
}
vec3 pane(vec3 q,vec3 ray,vec3 base){
 vec3 face=facadeCoord(q.xy);
 vec2 ix=windowIndex(face,q.z);
 if(face.y<-.4||face.y>.6||ix.y<0.||ix.y>=19.||ix.x<0.||ix.x>=58.)return base;
 vec4 info=windowCell(face,ix);
 float a=abs(q.x)>abs(q.y)?abs(ray.x):abs(ray.y);
 float beam=stepSize/max(a,.09);
 float aa=clamp(.56*beam,.01,.36);
 vec2 unit=fract(ix),p=unit-.5;
 float gap=1.-smoothstep(.29-aa,.29+aa,abs(p.x));
 float area=1.-smoothstep(.325-.26*aa,.325+.26*aa,abs(p.y));
 float mask=mix(gap,.575,smoothstep(.31,.96,beam))*mix(area,.65,smoothstep(.75,3.32,stepSize));
 float tear=0.;
 // Approximate the visible dark opening on the north elevation. Keep
 // the exposed ribs below it continuous across the burning storey.
 if(face.z<.5&&q.z>343.&&q.z<366.){
  float shift=q.z-353.67-.18*face.x;
  float hole=abs(shift+1.8)-max(0.,6.2-.27*abs(face.x+3.));
  tear=(1.-smoothstep(-.73,.78,hole+1.83*noise1(q*.51)))*(1.-smoothstep(15.,23.,abs(face.x)));
 }
 float soot=clamp(.78+.42*noise1(q*.22),.5,1.)*max(.62*tear,max(info.g,.62*info.b));
 vec3 v=base*(1.-soot*vec3(.66,.72,.77));
 float dark=clamp(max(info.b*mask,tear*(.89+.11*mask)),0.,1.);
 // Cooler cladding adjacent to the smoke above the vent openings.
 float exposed=(face.z==1.?smoothstep(347.,364.,q.z):face.z==2.?smoothstep(340.,357.,q.z):0.);
 v*=1.-exposed*clamp(.47+.51*noise1(q*.12)+.19*noise1(q*.39),.25,.73);
 v=mix(v,vec3(.027,.033,.042)+.064*base+.012*info.a,dark);
 if(face.z==0.){
  // The window row above the outflow is in shadow in the close views.
  float bank=smoothstep(41.,88.,tick)*(1.-smoothstep(127.,158.,tick));
  v*=1.-.53*bank*smoothstep(363.,372.,q.z)*(1.-smoothstep(387.,400.,q.z));
 }
 if(info.r<.01)return v;
 float age=smokeClock();
 vec3 pos=vec3(.96*face.x,face.z*17.+age*.55,q.z-2.65*age);
 float hot=roll(.89*pos)+.65*noise1(pos*1.59)+.21*noise1(pos*5.3);
 float outer=smoothstep(.68,.98,info.r);
 float height=hot*.56+.25*noise1(pos*.41)+.43+.17*info.a+.25*outer;
 float heat=smoothstep(-.13,.51,height-.70*unit.y);
 float size=info.r<.4?.33:mix(.73,1.,outer);
 float fire=mask*size*groupGain(face.z,face.x,q.z)*(.88+.23*info.a);
 vec3 flame=mix(vec3(.31,.032,.007),vec3(1.51,.25,.038),heat);
 flame+=vec3(.51,.79,.31)*smoothstep(.62,1.06,height-.58*unit.y);
 float overlap=face.z==0.&&q.z<346.&&warm?1.-.98*smoothstep(64.,95.,tick):1.;
 return v+overlap*(fire*flame+info.r*area*(1.-mask)*vec3(.16,.025,.003)*(.34+.63*heat));
}
// Local smoke is clipped against the nearest wall, plume or dust surface.
// The top two streams tilt with the roof. Lower outlets stay on the shaft.
// Sample fuel-side luminosity separately from transported smoke. Each
// sample is clipped by the same first-hit depth as the roof streams.
uniform sampler3D vents;
vec3 ventSample(vec3 world,vec3 m,vec3 local,float curl,float swirl,out float soot){
 soot=0.;
 if(fireGain.x<=0.)return vec3(0.);
 vec3 q=world.z>joinZ?m+vec3(0.,0.,417.):world;
 vec3 u=facadeCoord(q.xy);
 if(u.y<-.2||u.y>13.||abs(u.x)>34.||q.z<334.||q.z>410.)return vec3(0.);
 float d=max(0.,u.y),tm=smokeClock();
 float a=.13+.49*min(d,6.);
 vec3 fuel=vec3(u.x,16.*u.z+d-1.65*tm,q.z-3.28*tm);
 float grit=noise1(1.74*fuel)+.45*noise1(4.23*fuel)+.21*noise1(9.81*fuel);
 float opening=clamp(.31*grit+.75*curl+.58*swirl,-.8,.8);
 vec2 uv=vec2(u.x+34.,q.z-328.);
 uv+=a*vec2(.66*swirl+.45*noise1(local.yzx*.56),-1.36*opening);
 float layer=clamp(1.+2.*(d-a*opening),.3,25.);
 vec3 loc=(vec3(uv*2.,26.*u.z+layer)+.5)/vec3(136.,162.,104.);
 vec2 b=textureLod(vents,loc,0.).rg;
 float push=0.;
 // Brief north return described at 10:27:40. The diagram identifies
 // the window, while the radius and speed of this burst are estimated.
 if(u.z==0.&&q.z<350.&&abs(tm+42.)<1.95){
  float e=tm+42.-d*.126;
  float dist=length(vec2(u.x+25.34+.21*d,q.z-341.32-.186*d));
  float root=1.-smoothstep(.26,.95+.25*d,dist+opening*d*.31);
  float jet=root*smoothstep(-.18,.04,e)*(1.-smoothstep(.14,.68,e));
  push=jet*(1.-smoothstep(.3,4.,d))*.9;
  b.g+=jet*(1.-smoothstep(4.,10.,d))*.89;
 }
 // Smoke leaves the north end of the west face first, followed by two
 // smaller patches. These returns begin just before the upper motion.
 if(u.z==3.&&tm> -2.6){
  float e=tm+2.11-.102*d;
  float v=min(length(vec2((u.x+27.)*.51,q.z-367.01)),min(
    length(vec2((u.x+6.1)*.81,q.z-363.)),length(vec2((u.x-4.)*.74,q.z-363.))));
  b.g+=.79*(1.-smoothstep(.31,1.32+.23*d,v-.37*d*opening))*smoothstep(-.19,.21,e)*(1.-smoothstep(.67,1.65,e));
 }
 if(u.z==3.&&u.x>19.&&q.z<352.&&q.z>346.){
  float jet=smoothstep(-2.26,-1.62,tm)*(1.-smoothstep(.2,2.4,tm));
  push+=.47*jet*(1.-smoothstep(.67,3.7,d))*(1.-smoothstep(.12,1.61,abs(q.z-348.71-.4*d)))*smoothstep(20.,26.,u.x);
 }
 float launch=1.-smoothstep(1.7,4.95,t);
 float hot=(b.r*groupGain(u.z,u.x,q.z)+push)*launch;
 if(warm&&u.z==0.&&q.z<346.)hot*=1.-.96*smoothstep(61.,89.,tick);
 float gleam=hot*clamp(.76+.4*grit+.35*curl,.36,1.29);
 float tip=clamp(.56+.72*opening+.47*grit+.28*b.r-.104*d,0.,1.);
 float power=smoothstep(.028,.37,gleam)*(.39+.72*tip);
 // Integrate the luminous material only up to a short optical path.
 // This keeps long grazing rays from turning the whole row white.
 soot=b.g*(.63+.93*smoothstep(-.54,.43,opening+.21*grit));
 if(u.z==1.||u.z==2.){
  float back=u.z==1.?363.3:353.;
  float rise=q.z-back+opening*8.;
  float gate=smoothstep(-7.,6.,rise)*(1.-smoothstep(9.,13.,d));
  soot+=gate*clamp(.135+.35*curl+.16*swirl,.043,.36);
 }
 // The brighter, tightly rolled ends lead into the dark vent column.
 return power*gleam*(vec3(1.68,.149,.008)+vec3(.94,.66,.17)*tip*tip);
}
uniform bool westGlow;
vec3 roofSmoke(vec3 plane,vec3 front,float first,vec3 rgb){
 vec3 inv=sign(front+vec3(.0000001))/max(abs(front),vec3(.000001));
 vec3 a=(vec3(-53.,-47.,309.)-plane)*inv,b=(vec3(46.,52.,431.)-plane)*inv;
 vec3 lo=min(a,b),hi=max(a,b);
 float top=min(hi.x,min(hi.y,hi.z)),end=max(first,max(lo.x,max(lo.y,lo.z)));
 if(top<=end)return rgb;
 float trans=1.,swell=smoothstep(1.25,3.4,t);
 const float dt=.78;
 vec3 fog=vec3(0.);
 for(int i=0;i<lightSteps;i++){
  float s=top-float(i)*dt;
  if(s<=end||trans<.012)break;
  vec3 p=plane+front*(s-.5*min(dt,s-end));
  vec3 m=upper(p);
  bool north=m.y>-m.x;
  vec2 wall=north?m.xy:-m.yx;
  vec2 base=p.y>-p.x?p.xy:-p.yx;
  bool westOrNorth=min(abs(wall.y-35.),abs(base.y-35.))<=14.;
  float shell=max(abs(p.x),abs(p.y));
  if(!westOrNorth&&(fireGain.x<=0.||shell<26.||shell>47.||p.z>415.))continue;
  // Shear along each elevation, with a narrow opening at the chamfer.
  vec3 local=p-vec3(1.9,-1.26,1.37)*smokeClock();
  float curl=roll(local*.38)+.64*noise1(local*.35)+.26*noise1(local*.9);
  float swirl=roll(local*.91)+.29*noise1(local*1.81);
  float ex;
  vec3 fire=ventSample(p,m,local,curl,swirl,ex);
  float wave=4.3*curl+2.38*noise1(local*.14)+1.21*swirl;
  float u=wall.x,h=m.z-.031*(u+22.)-wave;
  float side=wall.y-34.1-wave*.63;
  float rim=length(vec2(side-.46,h+1.4))-(north?2.4:2.8);
  float layer=length(vec2(side,h+(north?10.:11.)))-(north?2.8:4.5);
  float belt=length(vec2(side-.55,h+(north?21.5:23.4)))-(north?2.1:5.1);
  if(!north){
   // A sloping bank behind the two thin layers on the western return.
   float shoulder=length(vec2(side-2.1-2.8*curl,(h+31.-.17*u)*.59))-6.7;
   belt=min(belt,max(shoulder,abs(u-11.)-21.));
  }
  float d=min(layer,belt);
  float opacity=smoothstep(-30.,-23.,u+wave)*(1.-smoothstep(21.,35.,u));
  opacity*=.92+.67*noise1(local*.063)+.41*swirl;
  float upper=(1.-smoothstep(-1.4,1.9,d))*opacity;
  float edge=(1.-smoothstep(-.7,1.45,rim))*smoothstep(-32.,-27.,u);
  float z=p.z-357.3+.085*base.x-1.1*wave;
  float y=base.y-33.7-.51*wave;
  float low=length(vec2(y-1.4*swell,(z-3.)*.67))-5.55-1.7*swell;
  float band2=length(vec2(y,z+6.3))-1.99;
  float bottom=(1.-smoothstep(-1.1,2.4,min(low,band2)))*
   smoothstep(-30.,-22.,base.x+wave)*(1.-smoothstep(17.,37.,base.x))*smoothstep(342.,346.,p.z);
  // Between the crests the western wall is seen through a thin column.
  float veil=smoothstep(-29.,-16.,u)*(1.-smoothstep(24.,36.,u))*
   (1.-smoothstep(3.,10.,abs(side)))*smoothstep(-55.,-37.,h)*(1.-smoothstep(-8.,1.,h));
  float den=(upper*.61+edge*1.43+bottom*.65+veil*(north?.059:.103))*
   clamp(.98+2.53*curl+1.51*swirl,.17,2.65);
  float segment=min(dt,s-end)*(1.-smoothstep(3.05,5.36,t));
  if(!westOrNorth||(flags&4)==0)den=0.;
  if(fireGain.x>0.){
   float above=1.-smoothstep(3.7,8.,abs(h+32.));
   float path=smoothstep(7.,13.,u)*(1.-smoothstep(26.,30.,u));
   // The west row on 104 is seen through the lower side of the bank.
   if(!north)den*=1.-.9*above*path;
   den=den*(1.-.58*bottom)+((flags&4)==0?0.:.82*ex);
   den+=.75*fire.r;
  }
  // The existing dark bank above the north return expands behind
  // the projecting rolls. It obscures the receding wall between them.
  float plumeDepth=0.;
  if((flags&4)!=0&&p.y>26.&&abs(p.x)<42.){
   float run=smoothstep(32.,85.,tick);
   float under=smoothstep(71.,101.,tick);
   float floor=343.-1.74*run-.28*max(0.,tick-86.)+.94*wave-4.5*under+1.35*sin(.39*p.x+.04*p.y+1.78*curl);
   floor-=under*(4.7+2.3*sin(.29*p.x+.3*curl)+5.6*curl+2.2*swirl);
   float roof=365.4+run*8.2+max(0.,tick-90.)*.148+1.98*wave;
   float span=abs(p.y-33.7-.49*wave-1.65*run);
   float thick=run*.64+.08;
   float height=smoothstep(-2.-1.9*under,.5+2.9*under,p.z-floor)*(1.-smoothstep(-5.,4.,p.z-roof));
   float above=1.-smoothstep(3.+3.36*run,6.5+6.55*run,span);
   plumeDepth=height*above*(1.-smoothstep(29.,39.,abs(p.x)))*thick;
   den+=plumeDepth*clamp(.96+1.23*curl+1.21*swirl,.46,2.);
  }
  float alpha=1.-exp(-den*segment);
  float light=clamp(.37+1.09*curl+.83*swirl+.053*wave+.15*max(h,0.),0.,1.);
  vec3 tint=vec3(.115,.139,.162)+vec3(.26,.28,.298)*light;
  float glancing=smoothstep(-2.,.57,h+1.5+1.8*curl+.94*swirl);
  float sunlight=north?1.-smoothstep(1.,27.,u):1.-smoothstep(-14.,5.,u);
  tint+=vec3(1.26,1.17,1.01)*edge*glancing*sunlight;
  tint+=vec3(.49,.451,.386)*upper*sunlight*smoothstep(.14,.55,curl+.41*swirl);
  // Small orange return above the lower glow in the street-level frames.
  // Its projected location is constrained, its depth in the smoke inferred.
  if(westGlow&&tick<83.){
   vec3 v=(m-vec3(-36.82,-12.6,-33.1))*vec3(.41,.58,.393);
   float dist=dot(v,v);
   float gain=(1.-smoothstep(73.,83.,tick))*(.78+.57*smoothstep(43.,71.,tick));
   tint+=vec3(2.32,1.23,.82)*gain*exp(-.47*dist)*max(.2,1.+curl+swirl);
  }
  vec3 shadow=vec3(.069,.109,.155)+(.057+.072*light)*vec3(.81,.84,.85);
  tint=mix(tint,shadow,smoothstep(.02,.44,plumeDepth));
  tint+=fire*(.14+.19*ex);
  fog+=trans*(alpha*tint+min(segment,.91)*fire*(1.-.46*alpha));
  trans*=1.-alpha;
 }
 return fog+trans*rgb;
}
// The dark column beyond the site is already visible during the
// lead-in. Its lower stem and later two shoulders are measured against
// the same set of roofs in the long northwest and aerial recordings.
// Integrate only between the eye and the nearest actual surface.
void backgroundSmoke(vec3 plane,vec3 dir,float nearest,inout vec3 rgb){
 float clock=smokeClock();
 vec3 inv=sign(dir+vec3(.0000001))/max(abs(dir),vec3(.000001));
 vec3 a=(vec3(-223.,-845.,0.)-plane)*inv;
 vec3 b=(vec3(729.,-76.,566.)-plane)*inv;
 vec3 lo=min(a,b),hi=max(a,b);
 float start=min(hi.x,min(hi.y,hi.z)),end=max(nearest,max(lo.x,max(lo.y,lo.z)));
 if(start<=end)return;
 // At zero the high return is above the low one. Continuing its
 // downwind drift takes it behind the rising central column.
 float rise=smoothstep(-65.,-5.,clock);
 float push=max(clock-1.,0.);
 float lag=max(clock-15.,0.);
 float tail=1.-exp(-lag/60.);
 vec3 stem=vec3(-39.,-327.,31.);
 vec3 peak=vec3(12.+33.*rise+2.17*push,-412.-.57*push,200.+48.*rise+.64*push);
 vec3 bend=vec3(5.+11.*rise+.64*push,-375.,169.+.35*push);
 vec3 next=vec3(-41.+128.*tail,-270.-319.*tail,92.+196.*tail);
 vec3 root=next-stem;
 float late=smoothstep(5.,41.,clock);
 float trans=1.,ds=max(7.4,(start-end)/63.);
 float base=dot(plane,dir);
 float s=start-mod(start+base,ds);
 vec3 fog=vec3(0.);
 for(int i=0;i<64;i++){
  if(s<=end||trans<.004)break;
  vec3 p=plane+s*dir;
  float h=p.z;
  float v=clamp((h-26.)/max(peak.z-26.,1.),0.,1.);
  vec2 mid=mix(mix(stem.xy,bend.xy,v),mix(bend.xy,peak.xy,v),v);
  vec3 diag=vec3(p.xy-mid,max(0.,h-peak.z));
  float r=length(diag*vec3(1.02,.91,1.04))-mix(48.,77.,v);
  float v2=clamp(dot(p-stem,root)/max(dot(root,root),1.),0.,1.);
  vec3 off=p-stem-root*v2;
  float r2=length(off*vec3(1.05,.96,.89))-mix(49.,87.+11.*tail,v2);
  // As the dark return rises the top rolls back toward the stem.
  // Resolve the connecting shoulder in the same field as the rim.
  vec3 crossfall=peak-next;
  float w=clamp(dot(p-next,crossfall)/max(dot(crossfall,crossfall),1.),0.,1.);
  vec3 across=p-next-crossfall*w;
  across.z+=18.*sin(w*3.14159);
  float bridge=length(across*vec3(1.,.96,1.13))-mix(84.,79.,w)+144.*(1.-late);
  float gap=unionD(unionD(r,r2,21.),bridge,23.);
  vec3 haze=p-vec3(234.+1.41*clock,-323.-.82*clock,237.+.72*clock);
  haze.xy+=vec2(-.68,.45)*(h-255.);
  float rim=length(haze*vec3(.74,.85,.92))-181.;
  if(gap<57.||rim<95.){
   vec3 q=p-vec3(1.74,-1.05,1.32)*clock;
   vec3 whirl=q+late*vec3(noise1(q*.026),noise1(q.zxy*.034),noise1(q.yzx*.025))*23.;
   float broad=roll(whirl*.047),fine=billow(whirl*.13)+.41*noise1(q.yzx*.27);
   float hollow=roll(whirl*.047+sun*.65)-broad;
   float edge=gap-(45.+42.*late)*broad-(18.+14.*late)*fine;
   float core=smoothstep(-16.+9.*late,42.-21.*late,-edge);
   float shadow=core*mix(.019,.059,(1.-smoothstep(-35.,28.,min(r2,bridge)))*late);
   float bank=smoothstep(-39.,104.,-rim+129.*roll(q*.028)+61.*broad+30.*fine);
   float density=shadow+bank*.0033;
   float alpha=1.-exp(-density*ds);
   // The two outward normals disagree in the saddle. Turn smoothly
   // through the concavity rather than placing a seam across it.
   vec3 slope=mix(diag,off,smoothstep(-35.,35.,r-r2));
   slope=mix(slope,across,smoothstep(-25.,25.,min(r,r2)-bridge));
   vec3 n=slope*inversesqrt(dot(slope,slope)+231.);
   // The late, darker shoulder has its own sunward rolls. Use
   // the same moving field for self-shadow and optical thickness.
   float rimLight=clamp(.49+.48*dot(n,sun)-.62*hollow+.36*broad+.33*fine,.09,1.);
   vec3 soot=mix(vec3(.076,.107,.129),vec3(.152,.188,.222),late)
             +mix(vec3(.235,.248,.27),vec3(.392,.378,.352),late)*rimLight;
   vec3 sky=vec3(.352,.389,.42)+vec3(.46,.416,.355)*clamp(.54+.42*broad+.13*fine+.0011*haze.x,0.,1.);
   vec3 color=mix(sky,soot,shadow/max(.00001,density));
   fog+=trans*alpha*color;
   trans*=1.-alpha;
  }
  s-=ds;
 }
 rgb=fog+trans*rgb;
}
vec3 surfaceLight(vec3 n,vec3 front,float light,float shadow){
 float rim=1.-max(0.,dot(n,front));
 vec3 shade=mix(vec3(.245,.287,.337),vec3(1.018,.963,.846),light*(.48+.52*shadow));
 return shade+vec3(.075+.06*n.z+.112*rim*rim);
}
#ifdef BAKE_MEDIUM
`+bakeMediumGL+`
#else
void main(){
#ifdef TRACE
 vec2 pixel=gl_FragCoord.xy+vec2(0.,float(rowOffset));
 surfaceData=uvec4(0);
 lightingData=uvec4(0);
 float rayDepth=1.;
 vec4 color;
#else
#define rayDepth gl_FragDepth
 vec2 pixel=gl_FragCoord.xy;
#endif
`+cameraRay.replace('gl_FragCoord.xy','pixel')+`
 vec3 bg=mix(vec3(.159,.207,.242),vec3(.035,.068,.092),smoothstep(0.,1.44,length((screen-offset)*vec2(.89,1.))));
 float grain=fract(52.982*fract(dot(pixel,vec2(.06711056,.00583715))))-.5;
 rayDepth=1.;
 color=vec4(bg+grain*.004,1.);
 if(flags==0)return;
 float first=-5000.;int hit=0;
 // Clip the ray to the whole scene in plume coordinates. The old fixed
 // near/far slab clipped the long plume when orbiting or following the crown.
 vec3 org=vec3(windFrame(plane.xy),plane.z);
 vec3 ray=vec3(windFrame(front.xy),front.z);
 vec3 invRay=sign(ray+vec3(.0000001))/max(abs(ray),vec3(.000001));
 float advance=1.-exp(-max(0.,t-1042./30.)/62.);
 float rangeXY=(originalCloud?480.:769.)+advance*557.;
 vec3 low=(vec3(-rangeXY,-rangeXY,-14.)-org)*invRay;
 vec3 high=(((flags&4)!=0?vec3(1680.+advance*1320.,rangeXY,1160.+advance*770.):vec3(rangeXY,rangeXY,554.+advance*226.))-org)*invRay;
 vec3 a=min(low,high),b=max(low,high);
 float s=min(b.x,min(b.y,b.z));
 float last=max(a.x,max(a.y,a.z));
 if(s<last)return;
 vec3 scatter=vec3(0.);
 float transmission=1.;
#ifdef TRACE
 bool insideHaze=false;
 // Trace the primary ray and its lighting samples through one copy of
 // the entire distance field. This also keeps the translated shader small.
 const vec2 e=vec2(1.,-1.);
 vec3 n=vec3(0.),search=vec3(0.);
 float ao=1.,shadow=.33,h=1.;
 bool surfaceFound=false;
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
   vec3 local=p-vec3(6.17,-4.18,.23)*smokeClock();
   float light=.85+.36*billow(local*.061)+.18*noise1(local*.085)+.52*clamp(.002*(p.z-756.),-.56,.47);
   scatter+=transmission*alpha*weather(vec3(.303,.379,.434)*light,p.z,true);
   transmission*=1.-alpha;
   if(transmission<.009)break;
   s-=thick;
   if(s<last)break;
   continue;
  }
  // The same moving plume distance controls both the diffuse edge
  // and the core. Grazing rays see more suspended dust, while head-on
  // rays reach the denser, shadowed centre in a much shorter distance.
  if(!originalCloud&&ds.z==d&&j<0&&t>14.&&d>=.29&&d<9.8&&extent<740.){
   float low=1.-smoothstep(393.,720.,p.z);
   float gain=smoothstep(14.,26.,t)*low*(1.-smoothstep(556.,740.,extent));
   if(gain>0.){
    vec3 q=chimneySample(p)-vec3(2.04,-1.42,-1.21)*smokeClock();
    float curl=roll(q*.124)+.64*billow(q*.32);
    float grain=noise1(q*.67);
    float fill=smoothstep(-7.,.3,-d+4.7*curl+2.17*grain);
    float stepLength=max(d*.765,.29);
    float age=smoothstep(23.,50.,t);
    float tau=stepLength*gain*fill*(1.+1.4*age)*max(.002,.034+.051*curl+.029*grain);
    float energy=transmission*(1.-exp(-tau));
    float turn=curl-roll(q*.124+sun*.77);
    float rim=clamp(.49+.91*turn+.43*grain+.0023*p.z-age*(.0021*p.z+.06-.44*turn),.03,1.);
    float light=clamp(.32+.39*rim+.00086*p.z+.001*dot(p,sun),.15,.97);
    vec3 tint=vec3(.117,.16,.216)+vec3(.49,.421,.318)*light*rim;
    scatter+=energy*weather(tint,p.z,true);
    transmission-=energy;
   }
  }
  if(d<.29){
   bool clad=ds.x==d,gray=ds.z==d;
   if(j<0){
    float fine=originalCloud?0.:1.-smoothstep(.15,.49,stepSize);
    h=clad?.17:gray?clamp(1.1-.55*fine+stepSize,.52,4.4):clamp(.48-.21*fine+stepSize*.90,.31,2.38);
    hitDistances=ds;
    n=vec3(0.);ao=1.;shadow=.33;j=0;
    continue;
   }
   j=-1;
   shadow=clamp(shadow,.22,1.);
   // At the far end of the plume, accumulate the diffuse light and
   // continue tracing the ray to the next surface behind it.
   if(gray&&extent>742.){
    vec3 shade=surfaceLight(n,front,max(0.,dot(n,sun)),shadow);
    vec3 tint=vec3(.58,.70,.797);
    vec3 lit=tint*shade*(.20+.80*ao)+vec3(.026,.039,.054);
    rayDepth=clamp(.5-s*depthScale/4800.,0.,1.);

    float mixIn=smoothstep(742.,1340.,extent+34.*billow(p*.085));
    scatter+=transmission*(1.-mixIn)*weather(lit,p.z,true);
    transmission*=mixIn;
    if(transmission<.009)break;
    insideHaze=true;
    s-=3.;
    if(s<last)break;
    continue;
   }
   surfaceFound=true;
   break;
  }
  s-=max(d*.765,.29);
  if(s<last)break;
 }
 // Positive AO and shadow leave two sign bits for the material.
 // Only the distant translucent plume needs a scattering term.
 float nearest=min(hitDistances.x,min(hitDistances.y,hitDistances.z));
 uint material=!surfaceFound?0u:hitDistances.x==nearest?1u:hitDistances.z==nearest?3u:2u;
 surfaceData=floatBitsToUint(vec4(n,surfaceFound?s:rayDepth));
 lightingData=uvec4(floatBitsToUint(abs(ao))|((material&1u)<<31),
                    floatBitsToUint(abs(shadow))|((material>>1)<<31),
                    packHalf2x16(scatter.xy),packHalf2x16(vec2(scatter.z,transmission)));
#else
 ivec2 coord=ivec2(pixel)-ivec2(0,rowOffset);
 vec4 point=uintBitsToFloat(texelFetch(surfaceTex,coord,0));
 uvec4 lighting=texelFetch(lightingTex,coord,0);
 int material=int((lighting.x>>31)|((lighting.y>>31)<<1));
 vec2 ambient=abs(uintBitsToFloat(lighting.xy));
 float ao=ambient.x,shadow=ambient.y;
 vec3 n=point.xyz;
 scatter=vec3(unpackHalf2x16(lighting.z),unpackHalf2x16(lighting.w).x);
 transmission=unpackHalf2x16(lighting.w).y;
 gl_FragDepth=material==0?point.w:gl_FragDepth;
 if(material!=0){
  s=point.w;
  vec3 p=plane+front*s;
  bool clad=material==1,gray=material==3;

  float light=max(0.,dot(n,sun));
  vec3 shade=surfaceLight(n,front,light,shadow);
  vec3 tint=gray?(originalCloud?vec3(.58,.70,.797):vec3(.68,.685,.7)):mix(vec3(.931,.755,.573),vec3(1.,.924,.805),.5+.5*n.z);
  if(!clad&&!gray){
   float age=smoothstep(5.8,10.9,t);
   float shoulder=smoothstep(232.,315.,p.z);
   float rear=(1.-smoothstep(-27.,8.,p.y))*shoulder;
   float dark=(1.-smoothstep(6.,23.,length((p-shadowTip)*vec3(1.,1.,.36))))*smoothstep(6.,7.7,t)*(1.-smoothstep(16.,20.,t));
   float cloudMix=age*(.46*rear+.27*shoulder)+.43*dark;
   tint=mix(tint,originalCloud?vec3(.61,.68,.72):vec3(.756,.667,.563),min(.92,cloudMix));
   shade*=1.-.48*dark;
   float weight=crestShade(p);
   tint=mix(tint,vec3(.51,.57,.64),weight);
   shade*=1.-.86*weight;
   // Directional lighting on the receding side and the two shoulders.
   // Preserve the dark gap behind the curled, bright surface in all views.
   float low=smoothstep(7.3,10.7,t)*(1.-smoothstep(262.,331.,p.z));
   float turn=smoothstep(-60.,56.,p.x);
   float litSide=1.-.39*low*(1.-turn)*(1.-smoothstep(14.,24.,t));
   float late=smoothstep(13.,22.,t);
   float rearBody=late*(1.-smoothstep(-6.,81.,p.y))*smoothstep(92.,230.,p.z);
   tint=mix(tint,originalCloud?vec3(.71,.78,.83):vec3(.864,.769,.653),rearBody*.8);
   shade*=litSide*(1.-rearBody*.32);
   float at=p.z-forkTip.z;
   vec2 bias=vec2(-.147,-.955)*clamp(at,0.,44.);
   float spread=length(p.xy-forkTip.xy-bias);
   float fold=(1.-smoothstep(2.2+.14*max(at,0.),5.7+.21*max(at,0.),spread))*smoothstep(-4.,2.5,at)*(1.-smoothstep(21.,46.,at));
   float valley=(1.-smoothstep(13.,42.,abs(p.x+8.)))*smoothstep(47.,83.,p.y)*smoothstep(145.,190.,p.z)*(1.-smoothstep(242.,277.,p.z));
   shade*=1.-.51*valley*(1.-fold)*forkTip.w;
   // Shadow on the recessed bank between the two moving lips.
   // Leave the near roll lit as it passes in front of the recess.
   vec3 lip=p-outerEdge.xyz;
   float inset=1.-smoothstep(-7.,2.,lip.y);
   float gap=smoothstep(-39.,-31.,lip.x)*(1.-smoothstep(-6.,3.,lip.x))
     *smoothstep(-43.,-31.,lip.z)*(1.-smoothstep(6.,18.,lip.z));
   shade*=1.-.47*inset*gap*outerEdge.w*(1.-fold);
   shade*=1.-.56*forkTip.w*(1.-smoothstep(-5.,.7,at))*(1.-smoothstep(4.,13.,spread));
   tint=mix(tint,vec3(1.,.935,.802),fold*forkTip.w);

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
    tint=mix(tint,originalCloud?vec3(.625,.67,.743):vec3(.756,.667,.563),.51*cover);
    // The very narrow rim receives light scattered through its edge.
    // Keep changes in local contrast across the shadowed continuation.
    float width=near*line;
    tint=mix(tint,vec3(1.,.954,.86),.65*width);
    shade+=vec3(.58,.579,.534)*width*(.85+.42*light)*(1.-.8*smoothstep(.52,.94,shade.g));
    ao+=.59*width*(1.-ao);
   }

   shade+=vec3(.085,.08,.067)*fold*forkTip.w;
   if(northRoll.w>0.){
    vec3 q=p-northRoll.xyz;
    float along=smoothstep(3.,24.,q.x)*(1.-smoothstep(36.,55.,q.x));
    float side=smoothstep(6.,29.,q.y)*(1.-smoothstep(62.,85.,q.y));
    float below=q.z+13.+.26*q.x;
    float foldLight=smoothstep(-23.,-4.,below)*(1.-smoothstep(4.,17.,below));
    float gain=northRoll.w*along*side*foldLight;
    shade+=vec3(.3,.292,.252)*gain*(.61+.63*light);
   }

  }
  vec3 hitLocal=vec3(0.),hitAxis=front;
  if(clad){
   vec3 q=p;
   bool moving=tick<175.&&p.z>joinZ-.3;
   vec3 viewRay=moving?localAxis*front:front;
   if(moving)q=upper(p)+vec3(0.,0.,417.);
   vec3 hit=wallHit(q,viewRay);
   q-=hit.x*viewRay;
   s-=hit.x;
   hitLocal=q;hitAxis=viewRay;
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
    // Resolve open bays only where the active west volume actually
    // meets the cladding. Do not cut through an occluding corner or
    // infer that an entire row of perimeter columns has disappeared.
    if(fineJets&&q.x< -31.5&&q.y< -7.&&q.y> -29.65&&z<300.&&z>177.&&tick>143.){
     vec3 root=vec3(-32.17,q.yz);
     float throat=1.-smoothstep(-.34,.32,jetDistance(root));
     float breaking=throat*smoothstep(.01,.23,-viewRay.x);
     shade*=1.-breaking*(.44-.29*hit.y);
    }
   }
  }
  vec3 lit=tint*shade*(.20+.80*ao)+vec3(.026,.039,.054);
  if(clad&&fireGain.x>0.&&hitLocal.z>328.&&hitLocal.z<398.)lit=pane(hitLocal,hitAxis,lit);
  if(!originalCloud&&!gray&&(flags&10)==2&&tick>168.&&tick<440.){
   float stage=smoothstep(168.,235.,tick)*(1.-smoothstep(377.,440.,tick));
   float ledge=stage*smoothstep(-21.,35.,p.y)*(1.-smoothstep(120.,164.,p.y))*
               (1.-smoothstep(42.,92.,abs(p.x+24.)));
   if(!clad){
    // Lift the shaded side with its own surface colour.
    float thin=1.-smoothstep(8.,82.,p.z-band.y);
    // Only the occluded part of the hemisphere gets diffuse fill.
    // Taper it gradually so that a sunward fold cannot get darker as
    // its direct lighting increases. The roll pattern travels with the dust.
    float sky=clamp(.55+.49*n.z+.34*n.y+.32*n.x,.04,1.19);
    float ink=(1.-smoothstep(.15,1.04,lit.g))*ledge*thin;
    vec3 local=vec3(.165*p.xy,(p.z-band.y)*.146);
    float reflected=clamp(.91+.73*roll(local)+.49*noise1(local*2.75)+.24*noise1(local*6.4),.42,1.54);
    lit*=1.+.19*ink*(.34+.94*sky)*(.28+.73*ao)*reflected;
   }else{
    // In the overhang scattered light gradually obscures the fluting.
    float haze=(1.-smoothstep(12.,34.,joinZ-p.z))*ledge;
    float corner=smoothstep(29.26,29.99,min(abs(p.x),abs(p.y)));
    float scattered=.27+.63*haze;
    lit=mix(lit,vec3(.154,.204,.266)+.16*lit,scattered*ledge);
    lit+=ledge*corner*vec3(.235,.227,.232);
   }
  }
  if(!originalCloud&&!clad&&tick<520.){
   // Oblique light picks out smaller eddies inside the shadow. Sample
   // the moving material, never screen coordinates or frame noise.
   float mid=band.y-1.48*max(246.94-crest,0.);
   float travel=.47*(321.-mid);
   float sag=smoothstep(1.8,6.,t)*travel*(1.-15.*inversesqrt(travel*travel+225.)*smoothstep(mid-28.,mid+51.,p.z));
   vec3 v=p+vec3(-.052*p.z,-.038*p.x,t*3.+sag);
   if(gray)v=stream(p,windFrame(p.xy));
   vec3 dir=.34*(sun-n*dot(n,sun));
   float facets=roll((v-dir)*.61)-roll((v+dir)*.61);
   float grainSize=1.-smoothstep(.11,.52,stepSize);
   facets+=grainSize*(.41*(noise1((v-dir)*1.31)-noise1((v+dir)*1.31))+.16*noise1(v*2.29));
   float amount=(1.-smoothstep(.32,.93,lit.g))*(gray?.46:.71)*(1.-smoothstep(415.,520.,tick));
   lit*=1.+amount*clamp(facets,-.64,.64);
  }
  if(!clad&&!gray&&!originalCloud&&tick>180.&&tick<363.){
   vec3 a=p-turnedGrid;
   float z=clamp(a.z,0.,44.);
   float line=length(a.xy-vec2(2.3+.064*z,4.6+.026*z));
   float lip=(1.-smoothstep(1.8,6.1,line))*smoothstep(-3.,8.,a.z)*(1.-smoothstep(28.,49.,a.z));
   vec3 v=p-lowerGrid;
   float toe=1.-smoothstep(3.,8.,length(v.xy-vec2(2.,.7)));
   float path=toe*smoothstep(-2.,5.,v.z)*(1.-smoothstep(37.,62.,v.z));
   float gain=smoothstep(214.,263.,tick)*(1.-smoothstep(301.,342.,tick));
   lit+=.176*dustFill*gain*(.48+.73*ao)*(.72+.31*n.z)*(.33*path+lip);
   float tip=1.-smoothstep(.62,4.6,length((v-vec3(1.,.33,3.1))*vec3(.77,.65,1.6)));
   lit*=1.-.64*tip*gain;
  }
  gl_FragDepth=clamp(.5-s*depthScale/4800.,0.,1.);
  if(!clad)lit=weather(lit,p.z,gray);
  if(gray&&!originalCloud&&tick>420.){
   float age=smoothstep(420.,836.,tick);
   float exposed=clamp(.61+.39*dot(n,sun)+.26*n.z,.0,1.);
   vec3 v=chimneySample(p)-vec3(2.04,-1.42,-1.21)*smokeClock();
   float folds=roll(v*.191)-roll(v*.191+sun*.61);
   float fill=age*(.21+.62*shadow)*(.45+.55*ao);
   float open=smoothstep(147.,360.,p.z);
   lit+=vec3(.219,.185,.132)*fill*(.31+.69*exposed)*(.62+.38*open);
   lit*=1.+.39*fill*folds;
  }
  first=s;
  hit=clad?1:gray?3:2;
  // The surface lighting pass reads the material and diffuse light from
  // the otherwise unused alpha channel of the opaque colour target.
  color=vec4(lit+grain*.006,clad?1.:gray?.86:light*.75);
 }
 if(fineJets)localDust(plane,front,first,hit,depthScale,color.rgb,gl_FragDepth);
 if(cornerMark.w>0.){
  vec3 rel=cornerMark.xyz-plane;
  float u=dot(rel,front);
  vec3 off=rel-u*front;
  float r=length(off*vec3(.75,.75,1.72));
  float cover=smoothstep(-.35,.35,u-first);
  float facing=smoothstep(.93,.99,dot(front,vec3(-.4,.87,-.28)));
  color.rgb+=vec3(1.,.989,.96)*cornerMark.w*cover*facing*(1.-smoothstep(.1,1.04,r));
 }
 if(!originalCloud&&((flags&4)!=0||fireGain.x>0.)&&t<5.36)color.rgb=roofSmoke(plane,front,first,color.rgb);
 if(warm)warmLight(plane,front,first,hit,color.rgb);
 color.rgb=scatter+transmission*color.rgb;
 if(!originalCloud&&(flags&4)!=0)backgroundSmoke(plane,front,first,color.rgb);
#endif
}
#endif
`;
// Shade the visible surface and short, tracked streaks at scene depth.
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
`+cloudNoise+transportGL+`
// Thin returns and entrained dust seen just above the rolling edge.
// The two short streaks have independent lengths, angles and opacities.
uniform vec3 firstCrest,rootTip,shortTip;
uniform vec3 eastTrack,nearTrack,aTrack,underTip,leftPiece,westLip;
uniform vec3 upperGrid,gridAxis,openGrid;
uniform vec4 point;
uniform vec3 returns[2];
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
 vec3 col=rgb*(1.-under*.40)+under*.06*dustFill;
 float aft=smoothstep(28.,68.,-p.x)*smoothstep(185.,278.,p.z);
 col=mix(col,col*.72+.07*dustFill,aft);
 float high=smoothstep(291.,329.,p.z)*(1.-smoothstep(383.,413.,p.z));
 vec3 q=p-brightTip;
 float tuft=(1.-smoothstep(10.,25.,length((q-vec3(2.,7.,-7.))*vec3(1.,.8,.61))))*
  smoothstep(-37.,-12.,q.z);
 float smoke=high*(1.-tuft)*smoothstep(2.,26.,p.x)*(1.-smoothstep(35.,69.,p.y))*
  smoothstep(1.,21.,local.z-9.);
 col=mix(col,col*.61+.086*dustFill,smoke);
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
 col=mix(col,col*.64+.096*dustFill,wake*unsunlit);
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
 col=mix(col,col*.48+.093*dustFill,into*track);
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
 col=mix(col,col*.59+.092*dustFill,nearA);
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
 col=mix(col,.156*dustFill+.44*rgb,.82*upright);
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
 col=mix(col,col*.43+.054*dustFill,outerShade*.88);
 col+=hot*vec3(.155,.141,.125)*(.54+.42*light);
 float lipLight=smoothstep(-1.35,1.8,kf.z)*(1.-smoothstep(11.,33.,kf.z));
 lipLight*=1.-smoothstep(width*.64,width*2.6,edgeDist);
 col=mix(col,rgb+vec3(.055,.051,.042),point.w*lipLight*.87);
 if(tick>285.&&p.y>57.&&p.x>-6.&&p.x<60.){
  // The light falls across the moving returns, leaving a darker
  // underside where one eddy rolls over the next.
  float wrap=smoothstep(285.,326.,tick)*(1.-smoothstep(389.,460.,tick));
  for(int i=0;i<2;i++){
   vec3 a=p-returns[i];
   float zone=wrap*smoothstep(-5.,.2,a.x)*(1.-smoothstep(11.,27.,a.x))*
     (1.-smoothstep(10.,23.,abs(a.y-3.)));
   float rel=a.z+.032*(a.x-5.)*(a.x-5.)+1.74*noise1(a*.33);
   float rimLight=(1.-smoothstep(1.5,6.9,abs(rel)))*zone;
   float shadeSide=(1.-smoothstep(1.2,6.4,abs(rel+6.)))*zone;
   col*=1.-.49*shadeSide*(1.-light);
   col+=vec3(.446,.402,.328)*rimLight*(.41+.79*light);
  }
 }
 // The side returns receive diffuse sky light below the darker mass.
 // Preserve the contrast of the small rolls in the reflected light.
 float bounce=smoothstep(29.,68.,p.y)*(1.-smoothstep(114.,161.,p.y))*
              smoothstep(6.,31.,-p.x)*(1.-smoothstep(87.,129.,-p.x));
 bounce*=1.-smoothstep(-3.,60.,p.z-band.y);
 col=mix(col,rgb,bounce*.74);
 // A pair of sunlit ridges sits above the turning frame on the left.
 // They accompany its wake through the descent and narrow at the tips.
 vec3 qg=p-openGrid;
 float riseG=smoothstep(13.,39.,qg.z)*(1.-smoothstep(55.,81.,qg.z));
 float line=qg.x-.226*qg.z+8.2+1.71*noise1(qg*.35);
 float glint=1.-smoothstep(.42,2.47,min(abs(line),abs(line+3.15)));
 float close=1.-smoothstep(6.,16.,abs(qg.y-9.2));
 float litSide=smoothstep(223.,259.,tick)*(1.-smoothstep(295.,333.,tick));
 col+=.52*dustFill*glint*riseG*close*litSide*(.46+.59*light)*(1.-smoothstep(.54,.91,col.g));
 return mix(rgb,col,on*height);
}

void main(){
`+cameraRay+`
 ivec2 uv=ivec2(gl_FragCoord.xy);
 gl_FragDepth=texelFetch(sceneDepth,uv,0).x;
 vec4 solid=texelFetch(sceneColor,uv,0);
 float first=(.5-gl_FragDepth)*4800./depthScale;
 vec3 rgb=solid.rgb;
 if(solid.a<.90){
  rgb=bankLight(plane+front*first,rgb,solid.a);
 }
 bool steel=solid.a>.913&&solid.a<.951;
 rgb=transport(plane,front,first,depthScale,rgb,steel);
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
uniform bool hidden,panel;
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
 if(hidden&&mod(gl_FragCoord.x-gl_FragCoord.y,5.)>2.6)discard;
 vec3 a=normalize(N);if(a.z<0.)a=-a;
 vec3 l=normalize(vec3(-.43,.77,.70));
 float lum=.38+.62*max(0.,dot(a,l))+.14*pow(1.-abs(a.z),3.);
 float spec=.22*smoothstep(.19,.52,C.g)*pow(max(0.,dot(a,normalize(l+vec3(0.,0.,1.)))),18.);
 color=vec4(C*lum+spec,panel&&!hidden?.93:visibility*(hidden?.81:1.));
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
// The band observations end at tick 147. The short slanted edge in the
// south view is a possible continuation. Its identity and depth are unknown.
// Fit only its projected tip and angle at 243–294. Keep this hypothesis out
// of the observations and out of the roof, smoke and camera calculations.
function shaftFlight(scene,tick){
 const t=(clamp(tick,243,294)-270)/30;
 const tip=[44.552+t*(7.443-6.1614*t),-82.-13.*t,257.908-t*(60.933+5.009*t)];
 const axis=[.4115+t*(.1423-.0679*t),-.8167+t*(-.0832+.0257*t),.4045-t*(.3119+.0364*t)];
 const speed=[7.443-12.3228*t,-13.,-60.933-10.018*t];
 const spin=[.1423-.1358*t,-.0832+.0514*t,-.3119-.0728*t];
 if(tick<243){
  const samples=scene.mast,last=samples.length-1;
  const a=samples[last],b=samples[last-1],u=a.slice(3,6),v=b.slice(3,6);
  const s=clamp((tick-last)/(243-last),0,1),duration=(243-last)/30;
  const bridge=(p,q,end,slope)=>end.map((value,j)=>p[j]+(value-p[j])*s*s*(3-2*s)+
   s*(1-s)*duration*((1-s)*30*(p[j]-q[j])-s*slope[j]));
  return {tip:bridge(plus(a,u,21.13),plus(b,v,21.13),tip,speed),up:unit(bridge(u,v,axis,spin))};
 }
 const up=unit(axis);
 if(tick<=294)return {tip,up};
 // Beyond the visible edge the centre coasts, with rotation in the
 // instantaneous plane. Hold the leading end on contact as the rest settles.
 const tangent=plus(spin,up,-FieldParts.dot(up,spin));
 const w=Math.hypot(...tangent),dt=(tick-294)/30,s=Math.min(dt,2.57728);
 const dir=plus(FieldParts.scale(up,Math.cos(w*s)),tangent,Math.sin(w*s)/w);
 const p=plus(plus(tip,plus(speed,tangent,-54.),s),diff(dir,up),54.);
 p[2]=Math.max(.25,p[2]-4.905*s*s);
 if(dt>s){
  const f=smooth01((dt-s)/1.85);
  const horizontal=unit([dir[0],dir[1],0]),z=dir[2]+f*(-1.34/109.73-dir[2]);
  return {tip:p,up:plus([0,0,z],horizontal,Math.sqrt(1-z*z))};
 }
 return {tip:p,up:dir};
}
// Use opaque steel and the same depth test as the panels. A narrow shaft
// would otherwise drop between two samples in the cloud ray marcher.
function shaftMesh({tip,up},mesh){
 const x=unit(cross([0,1,0],up)),y=cross(up,x);
 const tri=(a,b,c,k)=>{
  const normal=unit(cross(diff(b,a),diff(c,a)));
  for(const p of [a,b,c])mesh.push(...p,...normal,.676*k,.716*k,.751*k);
 };
 let prev;
 for(const [h,r,k] of [[0,1.59,.26],[10,1.57,.46],[31.8,1.44,.2],[54.4,1.21,.69],
  [77.3,1.,.2],[99.6,.93,.68],[100.5,.25,.3],[109.73,.25,.23]]){
  const center=plus(tip,up,h-109.73);
  const ring=Array.from({length:10},(_,j)=>plus(plus(center,x,r*Math.cos(j*.62831853)),y,r*Math.sin(j*.62831853)));
  for(let i=0;i<10;i++){
   const j=(i+1)%10;
   if(prev){tri(prev[i],prev[j],ring[j],k);tri(prev[i],ring[j],ring[i],k)}
   if(!prev)tri(center,ring[j],ring[i],k);
   if(h===109.73)tri(center,ring[i],ring[j],k);
  }
  prev=ring;
 }
}
const paints=[[.98,.72,.46],[.4,.88,.95],[.69,.91,.68],[.82,.72,1.]];
// Both branches use the same subframe paths for the dust, the inferred
// small leading fragments and their released wakes. Only the bright
// endpoints are constrained by multiple sightlines.
function forkHead(track,t){
 const n=Math.max(0,Math.min(track.samples.length-1,t-track.first)),i=Math.floor(n);
 return FieldParts.blend(track.samples[i],track.samples[Math.min(i+1,track.samples.length-1)],n-i);
}
// Small plates inferred from the dark tips in the south view. Reuse the
// fragment mesh and the same pose used to deposit the broad wakes.
const fingerChip={continuous:true,length:3.4,width:1.45,depth:.66,ids:[],
 profile:[[0,.41],[.09,.94],[.11,.83],[.02,.95],[0,1.],[-.19,.86],[-.11,.77],[-.16,.81],[-.08,.49]]};
const southPlates=southTips.map(q=>({
 start:q.start,end:Infinity,continuous:true,length:q.width,width:q.depth,depth:.37,ids:[36],
 profile:[[0,.72],[.035,.98],[.03,.94],[0,1.],[0,.98],[0,.99],[-.01,.92],[0,.97],[.02,.83]]
}));
// An observed tip is the leading contact of a trail. The small solid
// just ahead of it has estimated size, spin and post-track motion.
// Its last measured velocity continues into the obscured part of the fall.
const forkFlights=new WeakMap();
function forkFlight(track,index){
 let f=forkFlights.get(track);
 if(f)return f;
 const path=forkPath(track),{first,last,leave}=path,{samples}=track;
 // The central leading edge is foreshortened in ABC but wide in Onno.
 // These are illustrative dimensions in metres. Lifetimes use 30 Hz ticks.
 const [length,width,depth,lift,light,lifetime]=[
  [15.8,1.83,.65,.16,.71,79],[4.23,2.23,1.32,.16,.56,73],[7.9,2.65,1.11,.48,.74,85],
  [6.85,1.65,.61,.86,.53,80],[8.35,1.86,.68,.78,.39,78],[5.17,1.76,.54,.71,.57,78],
  [3.25,1.44,.89,0,.62,55],[3.64,1.78,.84,0,.58,59],
  [2.61,1.43,.7,0,.66,54],[1.67,1.26,.83,0,.53,58]
 ][index];
 // Vary the cut, thickness and vertical bend at each station. Keep
 // the leading edge partly enveloped rather than a straight dark rail.
 const profile=Array.from({length:9},(_,i)=>{
  const phase=2.34*index+.93*i;
  const end=i===0||i===8;
  return [.23*Math.sin(phase), (end?.4:.87)+.18*Math.cos(phase*2.3),
   .35*Math.sin(phase*1.25)+.17*Math.cos(phase*3.2)+(end?.25:0)];
 });
 const tip={depth,width,length,continuous:true,ids:[],profile};
 // The broad centre is a dust-covered edge with short, offset
 // exposures along it. Their grouping is illustrative.
 const chips=index===0?[
  [-.36,.12,.44,.19,.23],[.015,-.08,0,.42,-.08],[.35,.23,.61,.17,-.34]
 ].map(([along,side,rise,span,turn],k)=>({
  along:along*length,side,rise,turn,
  track:{...tip,length:length*span,width:width*(k===1?1.:.7),profile:k===2?[...profile].reverse():profile}
 })):null;
 // At rest, pitch and roll vanish. Use the actual low point of the
 // tapered cross-section. The two lighter tips of the wide group settle
 // independently once the lowest one touches the reference plane.
 const footprint=piece=>{
  const g=SmallParts.shape(piece,false);
  let base=-Infinity;
  for(let j=2;j<g.length;j+=7)base=Math.max(base,-g[j]);
  return base
 };
 const atRest=chips?Math.max(...chips.map(c=>footprint(c.track)-c.rise)):footprint(tip);
 if(chips)for(const c of chips)c.rest=footprint(c.track)-atRest;
 const v=leave[2],floor=lift+atRest;
 const hang=(v+Math.sqrt(v*v+19.62*(samples.at(-1)[2]-floor)))/9.81;
 f={first,last,tip,chips,path,lift,index,track,light,lifetime,fringe:track.fringe,
  hit:track.arc?track.arc.crossing(floor):last+30*hang};
 forkFlights.set(track,f);return f
}
function forkPose(f,t){
 const {path,first,lift,index,hit}=f;
 const tick=Math.min(t,hit),p=path.at(tick);
 // The leading edge, rather than the centre of the broad group, is
 // picked in profile. Keep its outermost chip at the measured lip.
 if(index===0)p[1]-=6.3;
 else if(!f.fringe)p[1]+=1.08;
 p[2]-=lift;
 const angle=.051*(tick-first)+index*1.76;
 const yaw=index===0?1.69+.08*Math.cos(angle)+.27*smooth01((tick-349)/43):.41*Math.sin(angle*.73)+.21;
 const level=smooth01((hit-tick)/18.);
 const tilt=(index===0?.145+.097*Math.sin(angle):index===9?1.04+.25*Math.sin(angle):
  (f.fringe?.43:.26)*Math.sin(angle))*level;
 const roll=level*(.29*Math.sin(.86*angle)+.08);
 const c=Math.cos(yaw),s=Math.sin(yaw),h=Math.sin(tilt),d=Math.cos(tilt);
 const y=[-s,c,0.],z=[-h*c,-h*s,d],r=Math.sin(roll),a=Math.cos(roll);
 return {track:f.tip,p,x:[c*d,s*d,h],y:y.map((v,i)=>a*v+r*z[i]),z:z.map((v,i)=>a*v-r*y[i])}
}
// A short exposed section in Sauret, separate from the much faster
// tumbling fleck beyond it. The camera never enters the pose calculation.
function shoulderAxis(t){
 const turn=smooth01((t-174)/61);
 return unit([.475-.034*turn,-.13-1.26*turn,-1]);
}
function shoulderPose(t){
 const x=shoulderAxis(t),y=unit(cross(x,[0,1,0]));
 return {p:shoulderEnd(t),x,y,z:cross(x,y)}
}
function leaningEdge({p:head,x:axis,y:across},mesh){

 const normal=cross(across,axis);
 const at=(h,u,v)=>plus(plus(plus(head,axis,h),across,u),normal,v);
 const member=(a,b,w,k)=>bars([[...a,...b],0,0,0,0,w],0,mesh,[k,k*1.06,k*1.12]);
 for(const side of [-1,1]){
  member(at(side*.27-.39,.71*side,0),at(17.1+.55*side,.71*side,0),.53,.125);
  member(at(0,.74*side,-.36),at(17,.74*side,-.36),.45,.148);
 }
 member(at(.13,0,-.18),at(17.3,0,-.18),1.18,.175);
 member(at(.35,-.9,0),at(.35,.9,0),1.27,.09);
}
// The projected width changes as the piece turns end-on. Rotate a
// fixed span by the fitted rotation vector from the two camera views.
function tumblingPose(n){
 // The spin slows in the last single-view samples.
 const late=Math.max(0,(n-244)/30);
 const t=(n-210)/30-.34*(late+.13*Math.expm1(-late/.13)),h=.5*t*t;
 const v=[.9377*t+.20707*h,2.06685*t-.75437*h,-.21115*t+.35729*h];
 const span=[-2.00428,3.34928,-.18989],angle=Math.hypot(...v);
 const w=cross(v,span);
 const axis=angle<1e-8?span:plus(plus(span,w,Math.sin(angle)/angle),cross(v,w),
  (1.-Math.cos(angle))/(angle*angle));
 return OriginFit.frame(tumblingCenter(n),axis,[0,0,1])
}
function tumblingStrip({p,x},mesh){
 const a=plus(p,x,-1.956),b=plus(p,x,1.956);
 bars([[...a,...b],0,0,0,0,.57],0,mesh,[.122,.139,.161])
}
// Reuse the same geometry for both the contact solver and the actual draw.
function edgeVertices(draw){
 const mesh=[],out=[];
 draw({p:[0,0,0],x:[1,0,0],y:[0,1,0]},mesh);
 for(let i=0;i<mesh.length;i+=9)out.push(...mesh.slice(i,i+3),0,0,0,0);
 return out
}
// The camera follows a visible rim. Its backing pieces are estimates.
// Finish each approach before its first trail sample so dirt is always
// shed from the moving face, including on a direct seek to a late frame.
function leadingPieces(scene){
 const heads=[
  {id:'Shoulder',title:'Sauret · Leaning edge',face:3,u:27,h:358,vertical:true,
   width:3.35,length:19.75,mid:8.55,start:107,join:158,end:270,firstSeen:166,lastSeen:236,
   raw:shoulderPose,draw:leaningEdge,vertices:edgeVertices(leaningEdge)},
  {id:'Turn',title:'Sauret · Tumbling strip',face:3,u:13,h:355,
   width:.71,length:3.99,start:96,join:175,end:290,firstSeen:186,lastSeen:244,
   raw:tumblingPose,draw:tumblingStrip,vertices:edgeVertices(tumblingStrip)},
  {id:'Finger',title:'ABC · Early finger',face:0,u:7,h:340,
   width:1.8,length:3.66,start:103,join:184,end:294,firstSeen:210,lastSeen:270,
   raw:fingerPose,track:fingerChip,vertices:SmallParts.shape(fingerChip,false)}
 ];
 for(const [i,q] of southTips.entries()){
  const track=southPlates[i];
  heads.push({id:'South'+(i+1),title:'WCBS · '+['Upper','Middle','Lower','Low edge'][i],
   face:3,u:q.origin[1],h:q.origin[2],length:q.width+.5,width:q.depth*1.07,
   start:q.start,join:q.first,end:q.last,firstSeen:q.first,lastSeen:q.last,
   raw:n=>southFace(i,n),stop:q.contact,attach:q,track})
 }
 const titles=['Broad edge','Outer hook','Opposite shoulder','East curtain 1','East curtain 2',
  'East curtain 3','Upper step','Second step','Inside tip','Lowest tip'];
 for(const [i,track] of forkBranches(scene).entries()){
  const branch=forkFlight(track,i),{first,last,tip,hit}=branch;
  const east=i>=3&&i<=5;
  const [u,h,start]=[[-11,325,189],[-11,311,259],[-19,320,254],[-4,330,222],
   [-6,329,220],[-8,329,218],[-11,305,258],[-13,303,257],[-11,300,260],[-12,297,259]][i];
  heads.push({id:'Fork'+(i+1),title:'Fork · '+titles[i],face:east?1:0,u,h,start,
   join:i?first:first-25,end:last,firstSeen:i===0?325:i===1?373:null,lastSeen:i===0?401:i===1?421:null,
   width:1.32*tip.width,length:tip.length+.16*tip.width,
   raw:n=>forkPose(branch,n),stop:hit,settle:branch.chips?10:0,branch,track:tip})
 }
 return heads
}
function edgeRows(q,t){
 const pose=q.pose(t),chips=q.branch?.chips;
 if(!chips)return [{...pose,track:q.track}];
 const {p,x,y,z}=pose,open=smooth01((t-q.start)/(q.join-q.start));
 return chips.map(({along,side,rise,turn,track,rest})=>{
  const height=rise+(rest-rise)*smooth01((t-q.stop)/10);
  const c=Math.cos(turn*open),s=Math.sin(turn*open);
  return {track,p:p.map((v,i)=>v+along*x[i]+open*(side*y[i]+height*z[i])),
   x:x.map((v,i)=>c*v+s*y[i]),y:y.map((v,i)=>c*v-s*x[i]),z}
 })
}
function drawEdges(heads,t,mesh,draws,plates,solid,banks,selected){
 const rows=[];
 for(const q of heads){
  if(solid&&t<=q.start)continue;
  const alpha=solid?smooth01((t-q.start)/6):1;
  const active=q.id===selected;
  if(q.draw){
   const from=mesh.length/9;
   q.draw(q.pose(t),mesh);
   if(active)studyTint(mesh,from,true);
   draws.push([from,mesh.length/9-from,alpha,true])
  }else for(const row of edgeRows(q,t))rows.push({...row,alpha,active})
 }
 if(!rows.length)return;
 const first=draws.length;
 SmallParts.emit(rows,t,mesh,draws,false,null,true);
 if(banks)for(let i=first;i<draws.length;i++)plates.add(draws[i][0])
}
function studyTint(mesh,from,active){
 const rgb=active?[1.35,.79,.24]:[.4,.54,.62];
 const values=mesh.data||mesh;
 for(let i=from*9+6;i<mesh.length;i+=9){
  const shade=.63+.42*values[i+1];
  for(let j=0;j<3;j++)values[i+j]=rgb[j]*shade
 }
}
function bars(rec,i,mesh,tint=paints[i]){
 if(!rec||rec[0].length<6)return;
 const line=rec[0],r=rec[5]*(i===2?.44:.53),col=tint;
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
// Airborne fines are continuous in 3D. Each deposit expands transverse
// to the relative flow, then rolls up. Intersect its actual ellipsoid and
// integrate only the chord in front of the first opaque hit (including
// steel). A grazing ray never makes the underlying bank transparent.
// North wall, first outward rolls. Positive x runs towards the east.
// The five shoulders and the low curl have separate paths. Their centres
// are fitted to Sauret, Penn Plaza and CBS, with inferred depths where
// the profiles merge. Coordinates are metres on the tower axes.
function releaseField(gl,program){
 const X=128,Y=72,Z=106,mass=new Uint8Array(X*Y*Z);
 const tex=gl.createTexture();
 gl.activeTexture(gl.TEXTURE11);gl.bindTexture(gl.TEXTURE_3D,tex);
 gl.texStorage3D(gl.TEXTURE_3D,1,gl.R8,X,Y,Z);
 for(const f of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER])gl.texParameteri(gl.TEXTURE_3D,f,gl.LINEAR);
 for(const f of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T,gl.TEXTURE_WRAP_R])gl.texParameteri(gl.TEXTURE_3D,f,gl.CLAMP_TO_EDGE);
 gl.uniform1i(program.loc.releaseGrid,11);
 // Union of ellipsoids in a local distance grid. Keep the centre solid
 // when a small curl rolls over the edge of the larger parent.
 function add(x,y,z,rx,ry,rz){
  if(Math.min(rx,ry,rz)<.18)return;
  x+=64;y-=17;z-=296;
  const r=Math.min(rx,ry,rz),a=1/rx,b=1/ry,c=1/rz;
  const ext=1+Math.min(6/r,2.8),w=ext*ext;
  for(let k=Math.max(0,Math.ceil(z-rz*ext));k<=Math.min(Z-1,z+rz*ext);k++){
   const d=(k-z)*c,span=Math.sqrt(Math.max(0,w-d*d))*ry;
   for(let j=Math.max(0,Math.ceil(y-span));j<=Math.min(Y-1,y+span);j++){
    const u=(j-y)*b,q=u*u+d*d,length=Math.sqrt(Math.max(0,w-q))*rx;
    const off=(k*Y+j)*X,n=Math.min(X-1,x+length);
    for(let i=Math.max(0,Math.ceil(x-length));i<=n;i++){
     const v=(i-x)*a;
     const target=128+(1-Math.sqrt(q+v*v))*r*21;
     if(target>mass[off+i])mass[off+i]=Math.min(255,target+.5);
    }
   }
  }
 }
 // time, east, north, height, three radii
 const paths=[
  [[32,27,31,362,.1,.1,.1],[50,28,36,362,4,3,2],[72,31,40,362,5,4,3],[86,32,42,364,5,5,5],[104,35,46,365,7,6,6],[125,37,51,365,8,9,8],[166,47,59,354,12,15,17]],
  [[47,18,31,363,.1,.1,.1],[66,20,34,363,3,4,3],[79,19,38,360,4,5,4],[96,20,43,362,4,5,5],[108,19,48,361,5,6,6],[123,19,54,359,6,7,8],[162,29,59,343,10,13,21]],
  [[66,0,31,357,.1,.1,.1],[75,1,38,355,3,4,3],[85,1,42,359,4,6,5],[96,2,47,363,6,6,6],[105,3,49,365,7,7,7],[122,6,53,369,8,8,8],[152,9,61,370,10,11,11],[184,13,66,363,15,16,15]],
  [[65,-14,31,355,.1,.1,.1],[76,-13,38,355,2,4,3],[86,-12,39,362,4,5,6],[96,-12,42,367,5,6,6],[105,-11,43,370,6,7,6],[122,-8,47,373,8,9,7],[144,-3,50,376,10,11,9],[184,2,58,373,12,14,12]],
  [[69,-23,31,358,.1,.1,.1],[79,-24,35,361,3,4,4],[96,-25,38,365,5,6,7],[105,-25,40,367,6,7,7],[122,-24,45,366,7,9,9],[159,-22,56,361,12,15,14]],
  [[67,1,31,353,.1,.1,.1],[76,1,40,352,3,4,4],[85,1,47,350,5,6,5],[96,1,53,350,7,6,7],[106,3,57,350,8,8,8],[121,6,62,351,9,9,9],[151,12,65,350,12,13,15],[193,17,72,339,15,18,23]],
  [[77,2,38,352,.2,.3,.2],[84,2,45,350,3,5,5],[96,4,55,345,4,6,6],[105,5,59,344,5,6,6],[121,8,63,344,6,7,8],[142,13,68,336,8,9,11],[175,21,76,313,13,14,18]],
  [[80,22,38,355,.2,.2,.2],[96,21,48,354,3,5,5],[105,21,52,349,4,6,6],[120,24,58,348,6,8,7],[163,40,65,326,11,13,15]],
  [[46,23,31,375,.1,.1,.1],[59,22,34,375,3,3,3],[73,24,40,375,4,5,5],[96,27,42,370,3,4,3],[114,30,46,366,4,6,5],[147,35,54,361,9,11,10]]
 ];
 return n=>{
  if(n>=179)return;
  mass.fill(0);
  const fall=smooth01((n-78)/59),lag=crestOffset(n);
  for(let k=0;k<paths.length;k++){
   const path=paths[k];
   if(n<=path[0][0])continue;
   const [x,y,h,a,b,c]=knot(path,n);
   const z=h-lag*(1.-smooth01((Math.abs(x)-18.)/26.));
   add(x,y,z,a,b,c);
   // Eddies move around the upper and sunward margins, with a lip
   // below the two strongest upward returns.
   for(let j=0;j<7;j++){
    const age=(n-90)/30;
    const t=j*2.4+k*1.2+age*.61;
    const phi=j*4.03+k*1.44-.77*age;
    const r=.359+.079*Math.sin(3.27*j+1.84*k);
    const s=.913*Math.cos(t),q=.86*Math.sin(t);
    const xx=x+a*s*Math.sin(phi),yy=y+b*(.15+s*Math.cos(phi)),zz=z+c*q;
    add(xx,yy,zz,a*r,b*r,c*r);
    const phase=.75*age+2.54*j+k;
    const hand=Math.sin(phase),wing=Math.cos(phase);
    add(xx+a*r*hand,yy+.75*b*r,zz+c*r*wing,.51*a*r,.61*b*r,.59*c*r);
    add(xx+.63*a*r*wing,yy+.82*b*r,zz-.69*c*r*hand,.49*a*r,.52*b*r,.57*c*r);
   }
   if(k<5){
    const width=a*(1.16+.33*fall);
    add(x,y-.44*b,352-fall*5,width,b*1.21,Math.min(c*2.89,12+fall*6));
    add(x-.21*a,y-.18*b,.5*(z+353),a*.99,b*.93,c*1.6);
    add(x+.36*a,y+.23*b,z-.25*c,.67*a,.86*b,.55*c);
    add(x-.38*a,y+.43*b,z+.36*c,.69*a,.86*b,.73*c);
   }
   if(k===2||k===3||k===1){
    add(x+.25*a,y+2,z-.94*c,.91*a,.95*b,1.05*c);
    add(x-.44*a,y+b*.61,z-.91*c,.76*a,.71*b,.88*c);
   }
  }
  const advance=smooth01((n-46)/39);
  // Confined, optically thick interior. Penetration and downward reach
  // advance separately from east to west along the exposed storey.
  const grow=smooth01((n-63)/31);
  // Stagger the shorter returns behind the lobes. The central crest is
  // seen above a smaller forward curl whose edge hangs over the glow.
  if(grow>0){
   const step=4.3*fall;
   for(let j=0;j<8;j++){
    const side=29.1-j*8.6;
    const along=37.8+2.71*Math.cos(j*2.09)+step+.58*grow;
    const cap=358.8+2.89*Math.sin(j*3.72)+step*.42;
    add(side,along,cap,(5.4+step)*grow,5.89*grow,(6.6+step)*grow);
   }
   add(21.3+step*.6,47.+step*1.5,355.-step,4.7*grow,4.37*grow,7.78*grow);
   add(30.4,39.+step,358.,5.2*grow,6.8*grow,9.6*grow);
   add(26.2,40.+step,360.,4.2*grow,6.8*grow,5.6*grow);
   const turn=smooth01((n-75)/48);
   const near=47.+14.7*turn;
   add(20.+turn*3.2,near,354.-turn*5.,2.81*grow,4.8*grow,4.1*grow);
   add(17.+turn*3.3,near-1.3,355.-turn*3.4,2.75*grow,3.88*grow,3.65*grow);
   add(15.+turn*3.4,near-2.2,357.-turn*1.5,3.13*grow,3.38*grow,3.49*grow);
   add(29.+turn*4.7,near-6.,359.-turn*6.,3.01*grow,4.4*grow,4.67*grow);
   add(5.3+turn*4.,near+4.,350.-turn,3.75*grow,5.17*grow,4.*grow);
   add(-23.,40.4+step*.84,357.4+step*.47,8.9*grow,7.7*grow,(8.4+step)*grow);
   add(-16.,42.4+step,358.+step,7.3*grow,6.8*grow,(9.1+step)*grow);
   add(11.+step*.46,44.8+step*1.3,352.-step,6.5*grow,5.78*grow,9.1*grow);
  }
  for(let i=0;i<10;i++){
   const x=30.-6.67*i;
   const age=n-44-2.1*i;
   if(age<=0)continue;
   const g=smooth01(age/19);
   const r=(4.3+advance*2.4+fall*4.7)*g;
   const out=30+.8*g+advance*2.7+fall*4.5;
   const z0=341.8-1.2*Math.sin(i*1.73)-fall*(i<3?16:i<6?23:12);
   const z1=361.6+1.72*Math.cos(i*2.76)-advance*3.3;
   add(x,out,(z0+z1)*.5,6.1*g+fall*4.1,r,.55*(z1-z0)*g);
   if(i<4)add(x+.5,out+.15*r,361.4+.63*Math.sin(i*2.)-advance*6.,4.4*g,.76*r,3.8*g);
  }
  gl.activeTexture(gl.TEXTURE11);gl.bindTexture(gl.TEXTURE_3D,tex);
  gl.texSubImage3D(gl.TEXTURE_3D,0,0,0,0,X,Y,Z,gl.RED,gl.UNSIGNED_BYTE,mass);
 };
}

function fineWakePass(gl,program,setupBuffer,data,facade){
 const vs=`#version 300 es
`+common+`
uniform vec4 lattice;
`+sampleVolume+`
layout(location=0) in vec4 origin;
layout(location=1) in vec4 stream;
layout(location=2) in vec4 emission;
out vec2 offsetXY;
flat out vec4 flow,source,info;
void main(){
 vec3 q=B*(origin.xyz-target);
 vec4 clip=project(q);
 vec2 side=vec2((gl_VertexID&1)==0?-1.:1.,gl_VertexID<2?-1.:1.);
 // Projection of a prolate spheroid, with off-centre camera support.
 vec2 shear=lens.xy+(q.xy+q.z*lens.xy)*lens.z/max(clip.w,.001);
 vec3 a=B*stream.xyz;
 vec2 v=a.xy+a.z*shear;
 float r2=origin.w*origin.w;
 vec2 extent=sqrt(r2*(1.+shear*shear)+max(0.,stream.w*stream.w-r2)*v*v);
 offsetXY=side*extent*(1.+stream.w*abs(lens.z)/max(.08,clip.w-stream.w*abs(lens.z)));
 clip.xy+=scale*offsetXY;
 clip.z-=clip.w*stream.w/2400.;
 gl_Position=clip;
 flow=stream;source=emission;
 // A wake in the shadow of the rolling head receives the same diffuse
 // light as its surroundings. Sample the atlas once per vertex.
 vec4 site=optical(origin.xyz);
 float sun=site.g*site.g;
 float shadow=clamp(.62*site.b+.38*site.a,0.,1.);
 source.w=mix(source.w,.126+.16*shadow+.57*sun,.61*(1.-smoothstep(.63,.99,site.r)));
 info=vec4(shear,q.z,origin.w);
}`;
 const fs=`#version 300 es
`+common+`
precision highp sampler3D;
uniform sampler3D noiseMap;
uniform highp sampler2D sceneDepth;
in vec2 offsetXY;
flat in vec4 flow,source,info;
out vec4 color;
`+cloudNoise+`
void main(){
 vec3 p=vec3(offsetXY,0.)*B;
 vec3 ray=vec3(-info.xy-offsetXY*lens.z/(1.-info.z*lens.z),1.)*B;
 vec3 axis=flow.xyz;
 float rp=dot(p,axis),rd=dot(ray,axis),r=info.w;
 float k=(r*r)/(flow.w*flow.w)-1.;
 float a=dot(ray,ray)+k*rd*rd;
 float b=dot(p,ray)+k*rd*rp;
 float c=dot(p,p)+k*rp*rp-r*r;
 float rr=b*b-a*c;
 if(rr<=0.)discard;
 float span=sqrt(rr)/a,mid=-b/a;
 float opaque=(.5-texelFetch(sceneDepth,ivec2(gl_FragCoord.xy),0).x)*4800.-info.z;
 float lo=max(mid-span,opaque),hi=mid+span;
 if(hi<=lo)discard;
 // Material coordinates travel with the shed parcel. Stretch the very
 // young grain along its wake. Turn it into broken eddies as it ages.
 // A signed age distinguishes the compact rolling surface from fine spray.
 bool dense=source.y<0.;
 float age=dense?-source.y-1.:source.y,seed=source.z;
 vec3 offset=seed*vec3(.613,.275,.173);
 float mass=0.,light=0.;
 float len=hi-lo;
 for(int i=0;i<3;i++){
  vec3 rel=p+ray*(lo+len*(float(i)+.5)/3.);
  float along=dot(rel,axis);
  vec3 m=(rel-axis*(along*(1.-r/flow.w)))/r;
  vec3 local=offset+m*2.2+axis*(age*2.6);
  float large=billow(local*1.7);
  float breakup=noise1(local*2.42)+.49*noise1(local*5.25-offset);
  float amount=(1.-dot(m,m))*(1.04+.64*large)+.66*breakup;
  if(dense)amount=.98-dot(m,m)+.55*large+.62*breakup;
  float rho=max(0.,amount)*(.81+.45*large+.43*breakup);
  float sun=dot(m,vec3(.737875,-.116454,.664815));
  light+=rho*(.93+.38*sun+.44*breakup+.24*large);
  mass+=rho;
 }
 float tau=source.x*mass*len/(3.*r);
 if(tau<.001)discard;
 float fill=source.w*(light/max(.001,mass));
 if(dense){
  // Shade the illuminated rim and the underside of each rounded lobe.
  vec3 edge=p+ray*hi;
  vec3 normal=normalize(edge+k*dot(axis,edge)*axis);
  float facing=dot(normal,vec3(.737875,-.116454,.664815));
  fill*=.69+.44*smoothstep(-.58,.84,facing);
  tau*=1.16;
 }
 color=vec4(mix(vec3(.98,1.,1.04),dustFill,smoothstep(.26,.72,fill))*fill,1.-exp(-tau));
}`;
 const pass=program(vs,fs),[vao,buffer]=setupBuffer([4,4,4]);
 gl.bindVertexArray(vao);
 for(let i=0;i<3;i++)gl.vertexAttribDivisor(i,1);
 gl.bindVertexArray(null);
 const {basis,dot,diff,unit,plus}=FieldParts;
 const capacity=32768,packets=new Float32Array(12*capacity),order=[],depth=new Float32Array(capacity);
 const packed=new Float32Array(packets.length);
 let count=0,eye;
 function deposit(p,v,r,l,mass,age,seed,light,dense=false){
  if(mass<.003||r<.055||p[2]+l<1||count>=depth.length)return;
  const i=count++,j=i*12;
  packets[j]=p[0];packets[j+1]=p[1];packets[j+2]=p[2];packets[j+3]=r;
  packets[j+4]=v[0];packets[j+5]=v[1];packets[j+6]=v[2];packets[j+7]=Math.max(l,r);
  packets[j+8]=mass;packets[j+9]=dense?-1-age:age;packets[j+10]=seed;packets[j+11]=light;
  order[i]=i;depth[i]=dot(eye,p)
 }
 // Each lane starts on a real rail or on a small inferred face. The
 // support plane is evaluated at release, never once for the whole wake.
 // The tilted panel I spans two separated runs on either side of its slot.
 const sections=[
  // part, onset, lanes, x bounds, y bounds, relative density, width
  [0,121,10,.32,14.1,1.1,7.5,.86,1.07],
  [1,174,6,-2.5,2.5,-.51,.53,.88,.91],
  [2,153,9,.44,9.8,-4.32,4.33,.83,.96],
  [3,185,6,.29,7.32,4.9,14.,.73,1.13],
  [4,153,3,-.17,.18,1.8,6.9,.46,.68],
  [5,177,5,-2.78,2.83,.64,2.2,.8,.93],
  [6,187,6,-3.71,1.34,1.82,7.38,.84,1.21],
  [7,190,8,-9.32,4.96,.1,7.88,1.03,.91],
  [8,184,17,-14.52,15.71,-10.2,.16,.9,1.06],
  [9,163,17,-16.35,20.72,1.41,7.16,1.07,1.13],
  [13,196,28,-17.27,17.27,.06,4.03,1.82,1.47],
  ...southTips.map(({start,width,depth},j)=>[14+j,start+22,j===3?11:6,-width*.46,width*.46,-depth*.43,depth*.43,.9,1.06])
 ];
 const tracks=sections.map(([i,start,n,lo,hi,bottom,top,power,size])=>{
  const lanes=[];
  for(let j=0;j<n;j++){
   const u=(j+.26+.19*Math.sin(j*1.77+i*1.11))/(n-.51),s=i*3.17+j*1.86;
   const x=lo+(hi-lo)*u,side=j%2?1:-1;
   let y=bottom+(top-bottom)*(.5+.46*side*Math.cos(.39*j));
   if(i===9)y+=.103*Math.pow(Math.max(0,-x-7.3),2);
   if(i===8)y+=.93*Math.sin(s);
   if(i===0&&j>=8)y*=.52;
   lanes.push({x,y,z:.32*side,s,side,size:size*(1.05+.245*Math.sin(s*1.47)),power:power*(.92+.19*Math.sin(s*2.23))})
  }
  return {i,start,lanes};
 });
 // These small tracks pass the photographed edge. The two ends of
 // each long fold already have a dense wake, so only the separated
 // smaller fragments get additional filaments. Density is inferred.
 const streamIds=new Set(['M009','M013','M043','M047','M049','M051','M053','M059',
  'M086','M100','M103','M115','S068','S089','S104','S112']);
 for(const part of data.smallParts)if(streamIds.has(part.id)){
  const i=tracks.length+29,filament=part.length<4.1;
  const lanes=Array.from({length:filament?2:3},(_,j)=>({
   x:part.length*((filament?.53:.36)*j-.31),y:.1*part.width,z:0,
   s:i*.28+j*1.44,side:j&1?-1:1,size:filament?.405:.54,power:filament?.32:.38
  }));
  tracks.push({i,start:part.start-13,lanes,fragment:part});
 }
 for(const [index,branch] of forkBranches(data.scene).entries()){
  const f=forkFlight(branch,index),count=index===0?18:index===2?10:6;
  // Sample the exposed faces of the same three chips that are drawn.
  // Their gaps must stay empty at release, even when seen end-on.
  const lanes=[];
  const faces=f.chips||[{track:f.tip,along:0,side:0,rise:0,turn:0}];
  for(const [k,face] of faces.entries()){
   const {along,side,rise,turn,track}=face,c=Math.cos(turn),s=Math.sin(turn);
   const n=f.chips?(k===1?10:4):count;
   for(let j=0;j<n;j++){
    const x=track.length*.91*(j/(n-1)-.5),y=(j&1?.31:-.31)*track.width;
    lanes.push({x:along+c*x-s*y,y:side+s*x+c*y,z:rise+track.depth*.4,
     s:17.3+f.first*.27+1.43*lanes.length+index*3.8,side:j&1?-1:1,
     size:branch.fringe?.75:index===1?.71:index===0?.89:1.,power:index===0?.94:.87});
   }
  }
  tracks.push({i:f.first,start:index?f.first:f.first-25,lanes,branch:f});
 }
 tracks.push({i:184,start:184,finger:true,lanes:Array.from({length:6},(_,j)=>({
  x:(j-2.5)*.55,y:j%2?.35:-.35,z:.24,s:2.36*j,side:j%2?-1:1,size:.58,power:.86
 }))});
 for(const track of tracks)track.history=[];
 function turningFace(n){
  const pose=FieldParts.lipPose(n);
  return {pose,p:pose}
 }
 function release(track,stamp){
  const history=track.history;
  if(history[stamp]!==undefined)return history[stamp];
  const {i,lanes,fragment,branch}=track;
  const pose=n=>track.finger?fingerPose(n):fragment?SmallParts.carry(fragment,n):branch?forkPose(branch,n):
   i===13?turningFace(n):
   i>=14?southFace(i-14,n):basis(data.parts,n,i);
  const face=pose(stamp);
  if(!face||face.p[2]<1.1)return history[stamp]=null;
  const next=pose(stamp+1);
  if(!next)return history[stamp]=null;
  const radial=unit([face.p[0],face.p[1],0]);
  const parcels=[];
  // A parcel is fixed in world coordinates at release. Cache its
  // position and the velocity of this point on the rotating face.
  for(let j=stamp&1;j<lanes.length;j+=2){
   const lane=lanes[j],s=lane.s;
   const point=q=>i===13?FieldParts.lipPoint(q.pose,lane.x,lane.y,lane.z):
    plus(plus(plus(q.p,q.x,lane.x),q.y,lane.y),q.z,lane.z);
   const a=point(face),v=diff(point(next),a),fall=-v[2];
   const flow=smooth01((fall-.035)/.57);
   if(!flow||a[2]<.35)continue;
   const pulse=.27*stamp+.87*Math.sin(stamp*.078+s);
   const phase=s+pulse*.65;
   const gain=smooth01((stamp-track.start)/13)*smooth01((a[2]-.3)/7);
   // The narrow B strip turns almost edge-on. Dust leaves its two
   // shoulders unevenly. Once detached, these packets turn much more
   // slowly than the front edge of the steel.
   const breadth=i===1?Math.abs(face.x[2]):0;
   const pulseB=i===1?.47*Math.sin(.39*stamp+lane.side)+.31*Math.cos(.67*stamp+.28*s)+.22*Math.sin(.23*stamp+s):0;
   const rate=i===1?(.32+1.16*smooth01(.34+1.21*pulseB))*(1.+.2*breadth*lane.side):1.;
   const strength=gain*flow*rate*lane.power*(.93+.37*Math.sin(phase)+.1*Math.cos(phase*2.5));
   const light=branch?branch.light+.11*Math.sin(phase):
    (i===13?.356:.355)+.124*Math.max(-.54,.84*radial[0]+.53*radial[1])+.082*Math.cos(s+phase*.51);
   parcels.push({a,v,flow,strength,light,lane,radial,fall,pulseB,breadth,
     seed:s+stamp*.732,baseAngle:s+.25*Math.sin(pulse),turn:.47+.38*Math.cos(phase),
     size:lane.size*(.91+.27*Math.sin(phase)+.13*Math.cos(pulse*1.46+s)),
     length:.79+.22*Math.sin(phase*2.14),gust:1.31+4.57*Math.sin(.81*s),
     crosswind:3.24*Math.cos(s*2.04)+1.24*Math.sin(phase),lift:Math.cos(phase)});
  }
  return history[stamp]=parcels.length?parcels:null;
 }
 // Emission times and axes stay fixed when changing playback direction.
 // A small edge first draws a narrow streak. The slower, widening part
 // curls away from the falling end and breaks into rounder eddies.
 const center=[0,0,0],direction=[0,0,0];
 // A's original fill and its resolved bright margins describe the same
 // dust. Shift the fine material from the generic fan to these margins.
 // Sample by the time of release so the eddies travel with the fall.
 function fan(t,rail){
  const {xy,z,gain}=rail;
  const pt=[0,0,0],up=[0,0,0];
  const top=Math.floor(t);
  for(let j=top;j>t-112;j--){
   const age=t-j;
   const h=age*(1.18-.0015*age);
   if(h>119.9)break;
   const k=4*Math.min(19,Math.floor(h/6)),f=h/6-k/4;
   const start=smooth01(h/5),s=smooth01(h/56);
   const leading=gain*start*(1.-smooth01((h-78)/42))*(1.-smooth01((z+h-301)/38));
   if(leading<.001)continue;
   for(let i=0;i<2;i++){
    const b=k+2*i;
    const x=xy[b+4]-xy[b],y=xy[b+5]-xy[b+1];
    const mag=1./Math.max(6,Math.hypot(x,y,6));
    up[0]=x*mag;up[1]=y*mag;up[2]=6*mag;
    const phase=j*.36+Math.sin(.156*j)+i*4.7;
    const spin=phase+.068*age+.79*Math.sin(j*.51);
    const curl=Math.cos(spin),wave=Math.sin(spin*1.64);
    const width=start*(1.91+2.77*s);
    const puff=.53+.32*Math.sin(phase*.82)+.19*wave;
    const r=i?1.04+width*(.41+.16*wave+.13*curl):1.5+width*(.205+.44*puff);
    const material=i?.44+.09*curl:smooth01((h-8)/16)*(.03+.87*puff*puff);
    const mass=leading*material*(1.-.47*s);
    if(mass<.003)continue;
    pt[0]=xy[b]+f*x+width*(.44+.25*curl);
    pt[1]=xy[b+1]+f*y+width*(.68+.35*wave);
    pt[2]=z+h+.49*width*wave;
    const light=i?1.27+.27*curl-.13*s:.43+.98*puff;
    deposit(pt,up,r,r*(i?1.67-.56*s:1.09),mass,age/30,j*.275+3*i,light);
    // The thin, steam-like edge breaks into shorter, uneven turrets.
    pt[0]+=r*(.77+.34*wave);pt[1]+=r*(.33+.53*curl);
    pt[2]+=.33*r*curl;
    deposit(pt,up,.63*r,r*(1.71-.86*s),mass*.83,age/30,j*.34+6*i,light*1.08)
   }
  }
 }
 // The lowest bright end descends into the shadow of the curtain.
 const centralExposure=h=>.23+.77*smooth01((h-185)/45);
 // The outside of the broad leading chip catches light in profile.
 // Its exposed margin sheds a narrow, fast stream. Drag and the
 // delayed inward turn of the released material preserve the arc.
 function sunlitRim(t,track){
  for(let stamp=Math.max(track.start,Math.ceil(t-66));stamp<=t;stamp++){
   const row=release(track,stamp);
   if(!row?.length)continue;
   const {a,v}=row.at(-1),dt=(t-stamp)/30;
   const curl=1.-Math.exp(-dt*2.4);
   const phase=.61*stamp+.54*Math.sin(.43*stamp)+dt*3.1;
   const fade=smooth01(dt/.16)*(1.-smooth01((dt-1.1)/1.1))*smooth01((a[2]-188)/36)*smooth01((stamp-track.start)/19);
   if(!fade)continue;
   const drag=forkDrift(dt,0),flow=forkFlow(0,dt,stamp);
   center[0]=a[0]+v[0]*drag+flow[0]+curl*(.78*Math.sin(phase)-1.4);
   const drift=smooth01((stamp-352)/21);
   center[1]=a[1]+v[1]*drag+flow[1]*(1.38-.63*drift)+curl*(1.35+2.5*drift+.55*Math.cos(phase));
   center[2]=a[2]+v[2]*drag+flow[2]+curl*(1.3+.94*Math.sin(phase));
   direction[0]=0;direction[1]=0;direction[2]=1;
   const width=.68+curl*(1.7+.45*Math.sin(phase))+.64*dt;
   deposit(center,direction,width,width*1.18,1.17*fade,dt,stamp*.21,1.38+.13*Math.cos(phase),true);
  }
 }
 // Entrainment breaks the compact part of the spray into overlapping
 // lobes. Sample the actual emitting faces at staggered intervals.
 // The short ridges turn over within a few frames, before the larger
 // volume diffuses. Keep their phase locked to emission, not playback.
 // Haze passing the exposed section. Leave the very end clear at
 // first. Once the end tips over, older folds overtake its lower half.
 // A wispy margin travels with the low, west-facing edge visible
 // in Air 11. Follow existing histories through the turn. The pieces
 // retain their individual motion, and only shed dust hangs behind.
 const margin=data.smallParts.filter(p=>['M004','M012','M024','M029','M100'].includes(p.id));
 function driftMargin(t){
  for(const [j,part] of margin.entries()){
   const last=Math.min(262,part.end);
   for(let tick=part.start;tick<=Math.min(last,t);tick+=3){
    const age=(t-tick)/30;
    if(age>1.87)continue;
    const p=part.poses[tick-part.start],prev=part.poses[Math.max(0,tick-part.start-1)];
    const roll=1.-Math.exp(-age*3.1),spin=tick*.58+j*2.83+age*1.6;
    const weight=smooth01((tick-part.start)/6)*(1.-smooth01((tick-last+8)/10))*
      smooth01(age/.17)*(1.-smooth01((age-.77)/1.1));
    if(weight<.015)continue;
    const stretch=4.2*roll;
    const center=[p[0]+stretch*(p[0]-prev[0])-roll*(1.5+Math.cos(spin)),
     p[1]+stretch*(p[1]-prev[1])+roll*(2.8+Math.sin(spin)),
     p[2]+stretch*(p[2]-prev[2])-1.93*age*age+2.4*roll];
    const r=2.2+5.1*roll+4.5*age+.64*Math.cos(spin);
    deposit(center,[0,.36,.933],r,1.52*r,.095*weight/(.65+age),age,tick*.23+j,.305+.037*Math.sin(spin))
   }
  }
 }
 function shoulderHaze(t){
  for(let stamp=Math.max(150,Math.ceil(t-31));stamp<=Math.min(t,249);stamp+=1){
   const age=(t-stamp)/30,flow=-Math.expm1(-3.8*age);
   const gain=smooth01((stamp-150)/17)*(1.-smooth01((stamp-242)/7))*
    (1.-smooth01((age-.46)/.55));
   const cover=smooth01((stamp-197)/37);
   const axis=shoulderAxis(stamp),head=shoulderEnd(stamp);
   for(let j=0;j<3;j++){
    const phase=2.4*j+.63*stamp+age*2.4;
    const h=3.5+j*5.8+1.44*Math.sin(phase)-3.1*cover;
    const p=plus(head,axis,h);
    p[0]+=flow*(.41+Math.sin(phase));
    p[1]+=1.4+flow*(1.29+.8*Math.cos(phase));
    p[2]+=flow*(.73+.69*Math.sin(phase));
    const width=1.31+.39*j+flow*(1.26+cover);
    const weight=gain*(.032+.044*j+.049*cover);
    deposit(p,axis,width,1.31*width,weight,age,j*1.17+.18*stamp,.208+.071*cover);
   }
  }
 }
 function rollers(t,track){
  const i=track.branch.index,fan=i===2;
  const step=fan?6:5;
  for(let lane=0;lane<(fan?5:2);lane++){
   const side=fan?(lane-2)*.5:lane-.5;
   const start=track.start+[0,3,1,5,2][lane];
   for(let stamp=start;stamp<=t;stamp+=step){
    const dt=(t-stamp)/30;
    if(dt>2.27)continue;
    const row=release(track,stamp);
    if(!row?.length)continue;
    const b=row[Math.round((row.length-1)*lane/(fan?4:1))],{a,v}=b;
    const drift=forkDrift(dt,i),flow=forkFlow(i,dt,stamp);
    const amp=smooth01(dt/.22)*(1.-smooth01((dt-1.47)/.8));
    const phase=stamp*(fan?.24:.68)+lane*1.13;
    const turn=phase+(fan?1.47:3.37)*dt-1.31*Math.expm1(-3.1*dt);
    const roll=-Math.expm1(-dt*2.8);
    const width=(fan?3.81:1.74)*(.51+.62*roll+.11*Math.cos(phase));
    const push=roll*(fan?14.2:5.1);
    center[0]=a[0]+v[0]*drift+flow[0]+push*(side+.15*Math.cos(turn)+(fan?.12:0.));
    center[1]=a[1]+v[1]*drift+flow[1]+push*(1.32-.27*side*side+.17*Math.sin(turn));
    center[2]=a[2]+v[2]*drift+flow[2]+width*(.54*Math.sin(turn)+.32*Math.cos(phase));
    direction[0]=1;direction[1]=0;direction[2]=0;
    const density=amp*(1.7+.55*Math.sin(phase))*(fan?1.:.72*centralExposure(a[2]));
    const light=(fan?.81:.68)+.081*Math.cos(turn)+.103*Math.sin(phase);
    deposit(center,direction,width,width*1.24,density,dt,phase,light,true);
   }
  }
 }
 function shed(t,track,rail){
  const {start,fragment}=track;
  if(t<start)return;
  // Limit the fine spray to the low portion of each fork. The older,
  // rounded sections already live in the cloud volume.
  if(track.branch?.index===0)sunlitRim(t,track);
  if(track.branch&&(track.branch.index===0||track.branch.index===2))rollers(t,track);
  if(track.finger){
   for(let stamp=Math.max(start,Math.ceil(t-56));stamp<=Math.min(t,284);stamp++){
    const dt=(t-stamp)/30,lag=forkDrift(dt,0),flow=-Math.expm1(-3.6*dt);
    const fade=smooth01((284-stamp)/18)*(1.-smooth01((dt-.7)/1.15));
    for(const {a,v,strength,lane,seed} of release(track,stamp)||[]){
     const spin=.78*stamp+.3*lane.s+3.*dt;
     center[0]=a[0]+v[0]*lag+flow*(.36+1.4*Math.cos(spin));
     center[1]=a[1]+v[1]*lag+flow*(5.1+1.36*Math.sin(spin));
     center[2]=a[2]+v[2]*lag+flow*(.8+Math.sin(spin));
     direction[0]=0;direction[1]=0;direction[2]=1;
     const r=.86+flow*(1.48+.55*Math.sin(spin));
     deposit(center,direction,r,r*1.24,fade*strength*1.29,dt,seed,1.22+.16*Math.cos(spin),true);
    }
   }
   return;
  }
  const lifetime=track.branch?.lifetime??(fragment?46:74);
  const fadeStart=track.branch?.54:.66;
  const last=Math.floor(t);
  for(let stamp=last;stamp>=Math.max(start,Math.ceil(t-lifetime));stamp--){
   const history=release(track,stamp);
   if(!history)continue;
   const dt=(t-stamp)/30,dd=dt*dt;
   const drag=-Math.expm1(-dt/.48),spin=-Math.expm1(-dt*1.28);
   const advect=track.branch?forkDrift(dt,track.branch.index):30*(.14*dt+.45*.48*drag);
   const transport=track.branch?forkFlow(track.branch.index,dt,stamp):null;
   const fade=1.-smooth01(((t-stamp)/lifetime-fadeStart)/(1.-fadeStart));
   const film=fade*(track.branch?smooth01(dt/.045):smooth01((dt+.02)/.078))/(.81+.52*dt+.59*dd);
   for(const b of history){
    const {a,v,flow,strength,light,lane,radial,fall}=b;
    const tau=strength*film*(track.branch?.index===0?centralExposure(a[2]):1.)*(track.i===0?1.-.977*rail.gain:1.)*(track.i===13?1.-.7*smooth01((dt-.44)/1.5):1.);
    if(tau<.003)continue;
    const side=lane.side;
    const curvature=side*dt*(2.12+b.turn)+b.baseAngle;
    const arc=Math.sin(curvature),roll=Math.cos(curvature);
    const r=b.size*(.87+.71*drag+1.53*dt+(track.branch?.38:track.i===13?.54:1.27)*dd);
    const l=(.4+(.48+dt*1.65)*flow+1.04*drag)*b.length+.65*r;
    const curl=(fragment?1.64:3.08)*spin;
    const push=dt*b.gust+curl*.55*arc;
    const cross=dt*b.crosswind+curl*roll;
    const x=center[0]=a[0]+(transport?transport[0]:0)+v[0]*advect+push*radial[0]+cross*radial[1]+.36*curl*b.lift;
    const y=center[1]=a[1]+(transport?transport[1]:0)+v[1]*advect+push*radial[1]-cross*radial[0]-.44*curl*arc+(track.i===13?spin*5.74:0);
    const z=center[2]=a[2]+(transport?transport[2]:0)+v[2]*advect+(track.i===13?.61:.28)+.61*drag+curl*(.73*arc+.67*b.lift)+.64*dd;
    const dx=-v[0]+.27*spin*arc,dy=-v[1]+.31*spin*roll;
    const norm=1/Math.sqrt(dx*dx+dy*dy+fall*fall);
    direction[0]=dx*norm;direction[1]=dy*norm;direction[2]=fall*norm;
    // Rolling parcels break up the axial streaks. A few neighbouring
    // releases share a vortex and turn back into the larger fold.
    const south=track.i>=14&&track.i<=16&&!fragment&&!track.branch;
    if((south||track.branch)&&dt<1.84){
     const i=track.branch?.index,fan=i===2,hook=i===1||track.branch?.fringe;
     const cycle=stamp*.49+1.83*track.i+.6*Math.cos(.31*stamp);
     const swell=1.-Math.exp(-dt*5.4);
     const fade=1.-smooth01((dt-.74)/1.1);
     const bulge=.5+.5*Math.sin(cycle+.44*Math.sin(8.9*dt+.38*cycle));
     const scale=south?1.12:hook?.76:fan?.94:i===0?.64:1.12;
     const width=scale*(1.06+swell*(1.83+1.5*bulge)+dt*1.21);
     // Small curls turn quickly inside a slower, widening envelope.
     // Adjacent releases share the phase. The jitter is spatially
     // coherent and decelerates as each eddy entrains air.
     const turn=.57*cycle+side*(1.59*dt-1.53*Math.expm1(-3.1*dt))+lane.x*.37;
     const reach=swell*width;
     const sun=south?.51:fan?.88:hook?.61:light;
     center[0]=x+reach*(.7*Math.sin(turn)+(hook?.45:0.));
     center[1]=y+reach*(.83*Math.cos(turn)+.31);
     center[2]=z+reach*.61*Math.sin(turn*1.73);
     deposit(center,direction,width,width,tau*fade*(.34+.72*bulge),dt,b.seed+.82,
      sun*(.76+.32*bulge+.19*Math.cos(turn)),true);
     center[0]=x;center[1]=y;center[2]=z;
    }
    if(track.branch){
     const {index,fringe}=track.branch,fan=index===2,main=index===0;
     // The release tick sets the spacing between ridges. Rotation and
     // spreading continue after the inherited velocity dies away.
     const phase=.41*stamp+index*1.37+.9*Math.sin(.26*stamp)+lane.x*.14;
     const lobe=.5+.5*Math.cos(phase);
     if(fan&&lane.side>0){
      const roll=phase*.55+dt;
      center[0]=x+spin*(9.*Math.cos(roll)-2.);
      center[1]=y+spin*(11.+4.*Math.sin(roll));
      center[2]=z+spin*4.5*Math.cos(roll);
      deposit(center,direction,r*(1.1+.73*lobe),l*.86,tau*spin*(.64+.95*lobe),dt,b.seed+.4,light*(.82+.57*lobe),true);
      center[0]=x;center[1]=y;center[2]=z;
     }
     if(fringe){
      const fold=smooth01(dt/.32);
      const turn=phase+1.42*dt;
      const size=1.35+2.35*fold+.55*Math.cos(turn);
      center[0]=x+fold*(3.65+.94*Math.sin(turn));
      center[1]=y+fold*(1.9+.69*Math.cos(turn));
      center[2]=z+1.6*fold*Math.sin(turn*.7);
      deposit(center,direction,size,size*1.12,tau*.41*(1.-smooth01((dt-.35)/.83)),dt,b.seed+.89,.62,true);
      center[0]=x;center[1]=y;center[2]=z;
     }
     const shade=light*(.92+.14*roll+.12*b.lift+.17*lobe)*(fan?1.13:1.);
     // Fine streaks are confined to the fresh end. Behind the lip the
     // rolling volume takes over from the elongated spray.
     const fresh=1.-smooth01((dt-.12)/(fringe?.35:fan?.41:main?.38:.76));
     const width=fan?1.22:main?.93:fringe?.91:1.03;
     deposit(center,direction,r*width*(.94+.22*lobe),l*(.49+.41*fresh),tau*(.13+.87*fresh),dt,b.seed,shade,true);
     const curl=spin*(fan?9.:fringe?1.25:main?1.1:index===1?2.7:4.1);
     center[0]=x+curl*(fringe?.76+.32*arc:side*(.76+.32*arc));
     center[1]=y+spin*(.93+1.84*roll);
     center[2]=z+curl*.47*b.lift;
     deposit(center,direction,r*width*(.9+.48*lobe),l*.62,tau*spin*(.17+.65*lobe),dt,
      b.seed+.29,shade*(.74+.43*lobe),true);
     if(fan||main){
      // Compact fresh spray trails the lip, with no boost towards a
      // particular camera. Older dust breaks into separate rolls.
      center[0]=x;center[1]=y;center[2]=z+.52;
      deposit(center,direction,width*r,l*.91,tau*(1.-smooth01((dt-.12)/.39)),dt,b.seed+.19,shade+.09);
     }
     continue;
    }
    if(track.i===1){
     const join=spin*(.68+.39*b.breadth);
     const puff=r*(1.13+.47*b.pulseB);
     center[0]+=.94*side*join+1.15*spin*b.lift;
     center[2]+=spin*.83*b.pulseB;
     const lightB=(.673+.217*arc+.194*b.pulseB)*light;
     const density=tau/(1.+.36*dt);
     deposit(center,direction,puff,.65*l,density,dt,b.seed,lightB);
     if(b.pulseB>-.28){
      center[0]+=puff*side*(.61+.29*roll);
      center[1]+=puff*(.64+.28*b.lift);
      center[2]+=puff*arc*.64;
      deposit(center,direction,puff*.54,.64*l,density*.8,dt,lane.s+.33*stamp,lightB+.094);
     }
     continue;
    }
    deposit(center,direction,r,l,tau,dt,b.seed,light);
    if(fragment)continue;
    const reach=spin*lane.size*(6.31+4.78*dt);
    const slope=reach*(.35+.65*side);
    center[0]=x+slope*radial[0]+.46*reach*b.lift;
    center[1]=y+slope*radial[1]+.38*reach*roll;
    center[2]=z+.45*reach*arc;
    deposit(center,direction,r*1.51,l*1.34,tau*.43,dt,lane.s+stamp*.155,light+.07);
    if(dt<1.25){
     center[0]=x+.87*side*r*radial[0];center[1]=y+.87*side*r*radial[1];center[2]=z;
     deposit(center,direction,.46*r+.13,l*1.41,tau*.92*(1.-smooth01((dt-1.02)/.23)),dt,stamp*.381+lane.s,light+.115)
    }
   }
  }
 }
 return function draw(opts,use,depthBuffer,pitch,dim,tiles,origin,rail){
  const {axes,t}=opts;
  if(opts.isolated||opts.original||t<=78||t>=675)return;
  count=0;eye=[axes[2],axes[5],axes[8]];
  if(opts.trails&&opts.showHeads){
   if(rail.gain>0)fan(t,rail);
   if(t>121)for(const track of tracks)shed(t,track,rail);
   if(t>150&&t<280)shoulderHaze(t);
   if(t>206&&t<319)driftMargin(t);
   if(opts.windows&&!opts.hideJets)facade.trail(t,deposit)
  }
  if(!opts.hideJets){
   facade.early(t,deposit,data.parts.jets,opts.candidates&&data.scene.jetTraces);
   if(opts.windows)facade.breathe(t,deposit)
  }
  if(!count)return;
  order.length=count;
  order.sort((a,b)=>depth[a]-depth[b]);
  for(let i=0;i<count;i++){
   const k=order[i]*12;
   for(let j=0;j<12;j++)packed[12*i+j]=packets[k+j]
  }
  const u=use(pass);
  gl.uniform1i(u.sceneDepth,15);gl.uniform1i(u.noiseMap,1);
  gl.uniform1i(u.medium,10);gl.uniform4f(u.lattice,dim,tiles,pitch,origin);
  gl.activeTexture(gl.TEXTURE0+15);gl.bindTexture(gl.TEXTURE_2D,depthBuffer);
  gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);
  gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LEQUAL);gl.depthMask(false);
  gl.bindVertexArray(vao);gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
  gl.bufferData(gl.ARRAY_BUFFER,packed,gl.STREAM_DRAW,0,count*12);
  gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,4,count);
  gl.bindVertexArray(null);gl.bindTexture(gl.TEXTURE_2D,null);
  gl.enable(gl.DEPTH_TEST);gl.depthMask(true);gl.disable(gl.BLEND)
 }
}
function trailPass(gl,program,setupBuffer,data){
 const samples=data.parts.glints||[],survey=data.parts.glintSurvey||{};
 const faint=new Set(survey.faint),turnIndices=new Set(survey.turn),groups=new Map();
 const feed=id=>survey.feeds?.[id]||id;
 for(const group of survey.shared||[])for(const i of group)groups.set(i,group[0]);
 // The observation table is ordered by time. Only a few exposures can
 // contribute to a given frame, including when seeking backwards.
 function startSample(time){
  let a=0,b=samples.length;
  while(a<b){const m=(a+b)>>>1;if(samples[m][0]<time)a=m+1;else b=m}
  return a
 }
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
 // Keep the distant signal inside a three-CSS-pixel square. A physical
 // radius by itself can disappear at skyline scale, and stretching a
 // minimum-sized sprite by the source aspect can make it much too large.
 float aspect=max(.1,abs(pigment.a)),detail=1.;
 float r=max(sizeAlpha.x,(pigment.a<0.?1.95:1.)*pixel.y*p.w/scale.y);
 if(pigment.a<0.&&pixel.x>0.){
  float metre=pixel.x*p.w/scale.y;
  detail=smoothstep(1.85,6.2,1./metre);
  float large=max(sizeAlpha.x,(sizeAlpha.z>0.?17.575:9.5)*metre);
  r=mix(1.5*metre,large,detail);
  aspect=mix(1.,aspect,detail*smoothstep(.24,1.1,sizeAlpha.x/large));
 }
 vec2 stretch=vec2(aspect,1.);
 p.xy+=side*scale*r*stretch;
 gl_Position=p;coord=side;
 dye=pigment;params=vec4(r,sizeAlpha.yz,detail);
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
 if(dye.a<0.&&params.w<=.001){
  // Both triangles together cover just the core. No halo or rim here.
  if(params.z>0.||optical.y<0.)discard;
  gl_FragDepth=gl_FragCoord.z;
  color=vec4(dye.rgb,params.y);
  return;
 }
 if(r2>=1.)discard;
 float h=sqrt(1.-r2);
 gl_FragDepth=gl_FragCoord.z-(params.x*h+optical.x)/4800.;
 if(dye.a<0.){
  float f=.81*exp(-10.2*r2)+.19*exp(-3.41*r2);
  f=params.z>0.?f*params.w:mix(1.,f,smoothstep(0.,.21,params.w));
  if(optical.y<0.){
   float rim=smoothstep(.034,.155,r2)*(1.-smoothstep(.16,.49,r2));
   color=vec4(.105,.132,.16,.73*rim*params.y*params.w);
  }else color=vec4(dye.rgb,params.y*f);
 }else{
  float k=params.z;
  float t=sin(5.*coord.x+2.62*coord.y+k)+sin(8.4*coord.y-3.4*coord.x-k*1.7);
  float air=h*(1.-r2)*max(0.,1.+.139*t);
  float opacity=1.-exp(-params.y*air*optical.y);
  color=vec4(dye.rgb*(.99+.024*t+.07*coord.y-.051*coord.x),opacity);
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
 // Two early peaks are the same moving highlight in different views.
 // Interpolate its centre and principal direction in 3D. The apparent
 // contrast differs between exposures, including where the mark fades.
 function turningHighlight(track,t,eye,recording,allAngles,pixelsPerMetre){
  const u=t-track.first,k=Math.floor(u);
  if(k<0||k+1>=track.rows.length)return;
  const view=track.views.indexOf(recording);
  if(!allAngles&&recording&&view<0)return;
  const a=track.rows[k],b=track.rows[k+1],f=u-k;
  const center=blend(a,b,f),arm=blend(a.slice(3,6),b.slice(3,6),f);
  const abc=dot(eye,[-.20941,.97783,-.00222]);
  const cbs=dot(eye,[-.38791,.90575,-.17073]);
  const toward=view<0?ease(.5+15.7*(cbs-abc)):view;
  const gain=ease(((view<0?Math.max(abc,cbs):view?cbs:abc)-.902)/.091);
  const left=a[6]+f*(b[6]-a[6]),right=a[7]+f*(b[7]-a[7]);
  const power=allAngles?Math.max(left,right):gain*((1.-toward)*left+toward*right);
  const tint=[.964,.982,1.];
  const resolve=allAngles?ease((pixelsPerMetre-1.85)/4.35):1;
  if(resolve<1)seed(center,1.36,power*(1.-resolve),0,tint,-1);
  if(!resolve)return;
  for(let j=-3;j<=3;j++){
   const pos=plus(center,arm,j*.56);
   seed(pos,1.36,power*resolve*(.56-.021*j*j),0,tint,-1);
  }
  seed(center,3.12,power*.145,1,tint,-1)
 }
 function streak(t,row,index,gain){
  const track=data.parts.tipTrails[index-10];
  const it=t-data.parts.spans[index][0],lo=Math.floor(it),f=it-lo;
  const a=track[lo],b=track[lo+1]||a,tip=row[0];
  const at=(q,l)=>q<0?l===3?1:tip[l]:a[q+l]+(b[q+l]-a[q+l])*f;
  const short=index===11,secondary=index===12;
  // Phase follows the material left above the moving end. Scrubbing and
  // reverse playback sample the same wisps without accumulating particles.
  // Keep optical depth per metre as the sample spacing decreases. The
  // narrow bright ends are only a few sensor samples across at CBS.
  const length=short?16:secondary?22:28,samples=8,step=3/samples;
  for(let i=0;i<length*samples;i++){
   const h=.37+i/samples,level=Math.min(13.999,h*.5),bin=Math.floor(level)*4;
   const value=l=>at(bin-4,l)+(level%1)*(at(bin,l)-at(bin-4,l));
   const center=[value(0),value(1),value(2)];
   const rate=secondary?1.57:short?1.02:.94;
   const phase=(t-h/rate)*.34+index*1.92;
   const w=phase*1.76+.36*Math.cos(phase*2.8)+h*.096;
   const width=(short?1.44:secondary?1.31:1.08)*(.7+.35*ease(h/2.)+.021*h);
   const pulse=.68+.21*Math.sin(2.23*phase)+.16*Math.cos(1.29*w);
   const flare=short?1.18:secondary?.91:.76+.38*ease((t-245)/18);
   const alpha=step*value(3)*gain*flare*(1.-ease((h/length-.26)/.74));
   const glow=short?.96:secondary?.94:1.;
   const root=ease((h-.24)/.76);
   const r=width*(.92+.22*Math.cos(1.16*w)+.146*Math.sin(2.17*w));
   const p=plus(center,[.24*Math.sin(w),.31*Math.sin(1.23*w),.24*Math.cos(1.32*w)],r);
   seed(p,r,.62*alpha*root*pulse,w,[glow,.99*glow,.975*glow]);
   if(i%2===0){
    const q=plus(p,[.79*Math.sin(1.53*w),.97*Math.cos(w*2.1),-.25*Math.cos(w)],r);
    seed(q,1.49*r,.136*alpha*root,w+.92,[.72,.718,.71]);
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
 // A fainter diagonal is visible below the bright pair in the CBS and
 // helicopter recordings. Fit the lower highlight relative to I. A lit
 // streak between these positions need not imply a solid connection.
 function lowerStreak(t,rows){
  if(!rows[8]||!(rows[10]||rows[12])||t<=237||t>=301)return;
  const a=rows[8][0];
  const tip=plus(a,knot([[237,4.4,5.9,4.5],[254,5,5.7,3.8],[261,5.2,6.7,3.5],
   [267,5.2,5.5,3.3],[272,5.5,4.1,3.3],[277,5.7,3.7,3.1],[282,5.2,4.2,3.],
   [294,6.2,3.,2.8],[301,6.4,2.8,2.7]],t));
  const w=ease((t-237)/19)*(1.-ease((t-282)/19));
  const head=rows[10]&&rows[12]?blend(rows[10][0],rows[12][0],ease((t-260)/9)):(rows[12]||rows[10])[0];
  const scale=Math.hypot(...tip.map((v,i)=>head[i]-v))/16.;
  for(let j=0;j<96;j++){
   const s=j/96,v=s*9.-(t-265)*.09;
   const p=blend(tip,head,s);
   const drift=4.*s*(1.-s);
   p[0]+=(.19*Math.cos(v)-.52)*drift;
   p[1]+=(.43*Math.sin(v*.82)+.96)*drift;
   const r=.77+.21*Math.cos(1.5*v)+.13*Math.sin(2.84*v);
   const alpha=w*scale*(.14+.064*Math.sin(v))*(1.-ease((s-.86)/.14));
   seed(p,r,alpha,v,[.932,.948,.961]);
  }
  seed(tip,1.59,2.36*w,t*.13,[.99,.985,.966]);
  seed(plus(tip,[.64,.19,.43]),1.29,1.39*w,t*.17,[.935,.942,.957]);
 }
 return function draw(opts,use,height){
  const {t,rows,flags,axes}=opts;
  dust.length=bright.length=points.length=0;
  const eye=[axes[2],axes[5],axes[8]];
  active=dust;
  if(opts.trails!==false&&!opts.original&&((flags&10)===2||opts.isolated)&&data.parts.tipTrails&&t>=219&&t<=308){
   active=eye[1]>=0&&(flags&10)===2?bright:dust;
   lowerStreak(t,rows);
   for(let k=10;k<=12;k++)if(rows[k]){
    const [a,b]=data.parts.spans[k];
    const w=ease((t-a)/6)*(1.-ease((t-b+10)/10));
    streak(t,rows[k],k,w);
   }
  }
  // A dark band adjoins the lowest crosspiece as the openings fill.
  // Drop its contrast along with the rest of the wake behind the roofs.
  if(!opts.original&&!opts.isolated&&rows[0]&&(flags&10)===2&&t>231&&t<309){
   const q=rows[0][0],edge=q.slice(3,6),up=q.slice(6);
   const depth=ease((t-231)/23)*(1.-ease((t-284)/25));
   for(let j=0;j<=42;j++){
    const a=j/42,r=.92+.13*Math.cos(j*.43+t*.21);
    const pos=plus(plus(q,edge,a),up,.049+.052*a);
    seed(pos,r,.64*depth,j*.11,[.112,.129,.147]);
   }
  }
  // Observed luminance is directional. The optional all-angle overlay
  // projects each estimate at the same instant in any camera, even behind
  // dust. It adds no illumination to the tower or the surrounding cloud.
  const clock=t+30*(opts.leadTime||0),overlay=opts.allAngles;
  const glints=opts.glints&&(!opts.original||overlay);
  const turn=glints&&data.parts.turningGlint;
  const camera=feed(opts.recording);
  if(turn)turningHighlight(turn,clock,eye,camera,overlay,height/(opts.span*(opts.pixelRatio||1)));
  const paired=new Map();
  function highlight(p,radius,power,tint,aspect){
   seed(p,radius*1.13,power,0,tint,-aspect);
   seed(p,radius*2.45,power*.26,1,tint,-Math.sqrt(aspect))
  }
  if(glints)for(let i=startSample(clock-2);i<samples.length;i++){
   const sample=samples[i],n=sample[0],source=sample[1],dt=clock-n;
   if(n>clock+2.)break;
   if(Math.abs(dt)>=2.||(!overlay&&camera&&feed(source)!==camera))continue;
   if(turnIndices.has(i)||faint.has(i)&&opts.faint===false)continue;
   const angle=overlay?1:ease((dot(eye,sample.slice(5,8))-.875)/.112);
   if(!angle)continue;
   const [radius,aspect,strength,prev,next,warm]=sample.slice(8);
   const p=sample.slice(2,5),side=dt<0?prev:next,d=Math.abs(dt);
   const floor=overlay?(faint.has(i)?.42:.76):0;
   const gain=Math.max(floor,warm?strength:Math.min(1.22,.095+strength*1.56));
   const power=angle*gain*(d<1.?1.-(1.-side)*ease(d):side*(1.-ease(d-1.)));
   const tint=warm?[1.,.856,.53]:[1.,.995,.984];
   // Use the strongest observed profile per shared position. Stacking
   // coincident points in the overlay would invent another brighter peak.
   const group=groups.get(i);
   if(group===undefined)highlight(p,radius,power,tint,aspect);
   else if(power>(paired.get(group)?.[2]||0))paired.set(group,[p,radius,power,tint,aspect]);
  }
  for(const args of paired.values())highlight(...args);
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
  if(points.length){
   // The marker floor is in CSS pixels so changing resolution or backing
   // away cannot erase a peak. Parent and halo keep distinct diameters.
   gl.uniform2f(u.pixel,overlay?2*(opts.pixelRatio||1)/height:0,2.75/height);
   if(overlay){
    gl.disable(gl.DEPTH_TEST);
    // Subtle contrast on pale skies and sunlit dust. Draw all backings
    // first so a neighbour's halo can never erase another core.
    gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);
    gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(points.flat()),gl.DYNAMIC_DRAW);
    gl.uniform2f(u.optical,0,-1);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,4,points.length);
   }
   send(points,gl.ONE);
   if(overlay)gl.enable(gl.DEPTH_TEST);
  }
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
 // The old atlas cut off at X +38 m and Z 175 m. Extend it by
 // whole cells, keeping the old pitch and west/north lattice points.
 // Shift by 16 fine cells (9 coarse) for the south tail. Existing
 // outlets retain the same voxel centres in both resolutions.
 const box=small?[-5.5,7.5,131.5,145]:[0,0,-7.95,413.4];
 const pad=small?4.5:9.98;
 const unit=small?8:2;
 const max=Math.min(gl.getParameter(gl.MAX_TEXTURE_SIZE),...gl.getParameter(gl.MAX_VIEWPORT_DIMS));
 const fine=max>=(small?7040:5928)&&!(navigator.deviceMemory<=3);
 const dim=small?(fine?320:180):(fine?312:156);
 const depth=small?(fine?464:261):(fine?328:164),cols=Math.ceil(Math.sqrt(depth)),rows=Math.ceil(depth/cols);
 const w=dim*cols,h=dim*rows;
 const normal={dim,depth,cols,rows,box,pad,pitch:box[3]/dim};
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
 const collect=makeField(scene,ridge,1,(x,y,z,r,previous,air)=>{
  r=denseRadius(r,air);
  const dx=previous?previous[0]-x:0,dy=previous?previous[1]-y:0;
  const dz=previous?previous[2]-z:0,dr=previous?denseRadius(previous[3],air)-r:0;
  const {pitch,box,pad,depth}=normal;
  if(small){
   range[0]=Math.min(range[0],x-r);range[1]=Math.min(range[1],y-r);range[2]=Math.min(range[2],z-r);
   range[3]=Math.max(range[3],x+r);range[4]=Math.max(range[4],y+r);range[5]=Math.max(range[5],z+r);
   x-=box[0];y-=box[1];
  }
  const a=Math.max(0,Math.ceil((z-box[2]-r-pad+Math.min(0,dz-dr))/pitch-.5));
  const b=Math.min(depth-1,Math.floor((z-box[2]+r+pad+Math.max(0,dz+dr))/pitch-.5));
  if(length+stride*(b-a+1)>buf.length){const tmp=new Float32Array(buf.length*2);tmp.set(buf);buf=tmp}
  for(let k=a;k<=b;k++){
   buf[length++]=x;buf[length++]=y;buf[length++]=z;buf[length++]=r;buf[length++]=k;
   buf[length++]=dx;buf[length++]=dy;buf[length++]=dz;buf[length++]=dr;
  }
 });
 function upload(n,mode=0,original=false){
  const slot=n%2;
  const key=n+(mode+(original?3:0)+(small&&scene.showWindows?6:0)+(small&&scene.showCandidates?12:0)+(small&&scene.showInterior?24:0)+(small&&scene.showSouthTest?48:0))*2048;

  if(keys[slot]===key)return;
  if(small){
   bounds[slot]=range=[500,500,500,-500,-500,-500];
  }
  length=0;collect(n,mode,ridges[slot],original);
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
 return {upload,dim,depth,cols,rows,box,ridges,bounds};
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
 // A very small roll has no fully dense interior yet. Keep a positive
 // distance as it enters the grid so relief cannot inflate the entire
 // first slice into a visible cloud. Mature rolls keep their full size.
 float air=17.5*(1.-smoothstep(1.35,6.9,d0));
 result=vec4(clamp(.5+((length(q)-1.)*d0+air)/56.,0.,1.),0.,0.,1.);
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
  GroundFront.collect(ground.fronts,index*3+1,(x,y,z,u,v,w)=>{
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
 function bind(t,loc){
  const f=Math.max(0,(t-1)/3),i=Math.floor(f),k=i%2,blend=f-i;
  gl.uniform1i(loc.lowA,6+k);gl.uniform1i(loc.lowB,7-k);
  gl.uniform4f(loc.lowGrid,dim,depth,rows,blend);
  gl.uniform2f(loc.groundScale,GroundFront.scaleAt(t),1.+.48*(1.-Math.exp(-Math.max(0,t-1042)/1320.)));
  const l=bounds[k],r=blend>.00001?bounds[1-k]:l;
  gl.uniform3fv(loc.lowBound,l.length===3?l.map((x,k)=>Math.max(x,r[k]||0)+14):[0,0,0]);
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
 float lit=clamp(dot(normal,vec3(.737875,-.116454,.664815)),0.,1.);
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
 const surface=link(screenVS,surfaceFS(false)),trace=link(screenVS,surfaceFS(true)),bank=link(screenVS,bankFS),bake=link(screenVS,surfaceFS(false,true));
 gl.flush();
 async function wait(){
  if(!parallel)return;
  while(!gl.getProgramParameter(surface.p,parallel.COMPLETION_STATUS_KHR)||
        !gl.getProgramParameter(trace.p,parallel.COMPLETION_STATUS_KHR)||
        !gl.getProgramParameter(bake.p,parallel.COMPLETION_STATUS_KHR)||
        !gl.getProgramParameter(bank.p,parallel.COMPLETION_STATUS_KHR)){
   if(gl.isContextLost())throw Error('The graphics context was lost. Reload the study to retry.');
   await new Promise(resolve=>setTimeout(resolve,32));
  }
 }
 return {gl,wait,base:()=>finish(trace),light:()=>finish(surface),bank:()=>finish(bank),bake:()=>finish(bake),program:(vs,fs)=>finish(link(vs,fs))};
}
// Late in the Hoboken recording the right side of the suspended column
// folds in above the roofs. The old fit spans a gap in the shadow by
// holding a broad horizontal shelf until tick 800. Preserve the measured
// crown and the later narrow foot. Vary both radii and the centreline.
function suspendedSections(source){
 const out=new Float32Array(source.length);
 for(let i=0;i<source.length;i++)out[i]=source[i]/255;
 const stride=218*4;
 const channels=[0,1,2,436,437];
 const ease=x=>x<=0?0:x>=1?1:x*x*(3-2*x);
 for(let row=213;row<442;row++){
  const n=row*2,open=ease((n-426)/129),close=1.-ease((n-792)/84);
  // The last clear contours are staggered in height. Use a common
  // temporal window through the change of support (~26–27 s).
  const smooth=ease((n-690)/61)*(1.-ease((n-842)/42));
  const heel=row*stride+11*4; // 178 m, below the break in coverage
  for(let z=134,j=0;z<334;z+=4,j++){
   const i=row*stride+4*j;
   const blur=smooth*(1.-ease((z-265)/69));
   const start=183.+44.*ease((n-482)/206)+6.*ease((n-700)/110);
   const foot=open*close*(1.-ease((z-start)/61));
   if(blur+foot===0)continue;
   const lift=ease((z-141)/91);
   const base=[-3.-2.*lift,-7.8-1.8*lift,9.+10.3*lift,-6.*lift,0];
   for(let k=0;k<channels.length;k++){
    const c=channels[k],b=i+c;
    let v=source[b];
    if(blur>0){
     let total=0;
     for(let h=-30;h<=30;h++)total+=source[b+h*stride]*(31-Math.abs(h));
     v+=blur*(total/961-v)
    }
    out[b]=(v+foot*(source[heel+c]+base[k]-v))/255
   }
  }
 }
 return out
}
// The four silhouette measurements include tips crossing the body. A
// narrow one can add several metres of apparent width at just one height.
// Only the recessed fill uses this estimate. Average along the motion of
// the dust, so one crossing does not extrude an entire horizontal shelf.
// Keep sub-metre precision through the final interpolation on the GPU.
const smooth01=x=>x<=0?0:x>=1?1:x*x*(3-2*x);
function interiorWidths(bytes,bands){
 const wide=226,stride=wide*4,src=new Uint8Array(bytes),vertical=new Float32Array(src.length);
 const out=new Float32Array(src.length);
 const taps=(sigma,r)=>Array.from({length:2*r+1},(_,i)=>Math.exp(-.5*((i-r)/sigma)**2));
 const axial=taps(2.8,8),temporal=taps(4.9,14);
 const sum=v=>v.reduce((a,b)=>a+b,0),scale=sum(axial)*sum(temporal);
 for(let n=0;n<bands.length;n++){
  for(let i=0;i<wide;i++){
   const to=n*stride+4*i;
   for(let j=0;j<axial.length;j++){
    const from=n*stride+4*Math.max(0,Math.min(wide-1,i+j-8));
    for(let c=0;c<4;c++)vertical[to+c]+=src[from+c]*axial[j];
   }
  }
 }
 for(let n=0;n<bands.length;n++){
  for(let j=0;j<temporal.length;j++){
   const k=Math.max(0,Math.min(bands.length-1,n+j-14));
   const dz=.5*(bands[k][1]-bands[n][1]);
   for(let i=0;i<wide;i++){
    const h=Math.max(0,Math.min(wide-1,i+dz)),lo=Math.floor(h),a=h-lo;
    const first=k*stride+4*lo,next=first+(lo+1<wide?4:0),to=n*stride+4*i;
    for(let c=0;c<4;c++)out[to+c]+=temporal[j]*((1-a)*vertical[first+c]+a*vertical[next+c]);
   }
  }
  const mix=smooth01((n-135)/64)*(1-smooth01((n-385)/35));
  for(let i=n*stride;i<(n+1)*stride;i++)out[i]=((1-mix)*src[i]+mix*out[i]/scale)/255;
 }
 return out;
}
// Exterior views, left to right. The unknown cells in the NIST maps
// never become flame sources. Alter brightness only in tracked groups.
function fireMap(gl,texture,data){
 const faces=['north','east','south','west'],rows=19,pitch=58;
 const cells=new Uint8Array(rows*4*pitch*4);
 faces.forEach((face,index)=>{
  const {fire,smoke}=data.faces[face];
  for(let y=0;y<rows;y++)for(let x=0;x<pitch;x++){
   const i=4*(x+pitch*(y+rows*index)),a=fire[y][x],b=smoke[y][x];
   cells[i]=({s:60,i:139,x:255})[a]||0;
   cells[i+1]=b==='+'?255:b==='o'?89:0;
   cells[i+2]=a==='+'||cells[i]||cells[i+1]?255:0;
   cells[i+3]=(x*97+y*127+index*23+(x*y*x)%157)&255;
  }
 });
 const atlas=texture(15,'fireMap',pitch,4*rows,0,cells);
 // Two channels of local density, swept out from the mapped openings.
 // Samples are spaced 0.5 m across, vertically and signed wall-normal.
 // This small field contains no timeline. Wind and roll are sampled on
 // the signed scene clock so the texture travels through the field.
 const W=136,H=162,D=26,stack=W*H,vox=new Uint8Array(stack*4*D*2);
 function swell(face,c,x,z,d,rx,rz,k){
  const ix=(x+34)*2,iy=(z-328)*2,ax=.25/(rx*rx),ay=.25/(rz*rz);
  const x0=Math.max(0,Math.floor(ix-2*rx)),x1=Math.min(W-1,Math.ceil(ix+2*rx));
  const low=Math.max(0,Math.floor(iy-2*rz)),high=Math.min(H-1,Math.ceil(iy+2*rz));
  for(let v=low;v<=high;v++){
   const row=2*((face*D+d)*stack+v*W)+c,y=1-(v-iy)*(v-iy)*ay;
   for(let u=x0;u<=x1;u++){
    const b=y-(u-ix)*(u-ix)*ax;
    if(b<=0)continue;
    const i=row+2*u;
    vox[i]=Math.min(255,vox[i]+Math.round(k*b*b*(3.-2.*b)));
   }
  }
 }
 for(let f=0;f<4;f++)for(let y=0;y<rows;y++)for(let j=0;j<pitch;j++){
  const at=4*(j+pitch*(y+rows*f)),heat=cells[at],smoke=cells[at+1];
  if(!smoke&&!heat)continue;
  const x=(j-28.5)*data.pitch,z=data.baseZ+(y+.5)*data.height;
  const u=cells[at+3]/255,vent=heat===255;
  const length=(f===3?3.85:f===0?1.9:2.8)*(.73+.5*u);
  const flow=Math.max(smoke,vent?124:heat*.17);
  const slope=[-.32,.16,.39,-.18][f];
  for(let l=1;l<D-1;l++){
   const d=(l-1)*.5,m=d/length;
   if(vent&&m<1.18){
    const extent=Math.max(.01,1-m*.73);
    swell(f,0,x+slope*d*.38,z+.11+.29*d+.16*d*d,l,.65+.52*m,
          (.82+.67*u)*extent+.42,238*(1.-smooth01((m-.42)/.74)));
   }
   const path=Math.max(0,d-(vent?length*.41:0));
   const up=z+.74+(.45+.29*u)*path+.146*path*path;
   if(up>415)break;
   const radius=1.+.38*path;
   swell(f,1,x+slope*path,up,l,.72+.26*path,radius*(.91+.57*u),
         flow*(.65+.45*u)*Math.exp(-.17*path)/(1+.18*path));
  }
 }
 texture(14,'vents',W,H,D*4,vox);
 const {first,step,signals}=data.north92,signal=cells.subarray(12*pitch,16*pitch);
 const initial=signals[0].map((v,i)=>signals.slice(0,32).reduce((sum,row)=>sum+row[i],0)/32);
 function windowGain(n){
  const k=Math.min(signals.length-1,Math.max(-1,(n-first)/step)),lo=Math.floor(k);
  const a=lo<0?initial:signals[lo],b=signals[Math.min(lo+1,signals.length-1)];
  for(let j=0;j<pitch;j++){
   const v=a[j]+(b[j]-a[j])*(k-lo);
   signal[4*j+3]=Math.round(v*1.48);
  }
  gl.texSubImage2D(gl.TEXTURE_2D,0,0,3,pitch,1,gl.RGBA,gl.UNSIGNED_BYTE,signal);
 }
 function strength(n,floor){
  let weight=0,sum=0;
  for(const r of data.contrast){
   if(floor!==r.floor)continue;
   const x=n-r.first,i=Math.floor(x),last=r.values.length-1;
   if(i<0||i>=last)continue;
   const w=Math.min(1,x/8,(last-x)/8);
   const delta=(r.values[i]+(r.values[i+1]-r.values[i])*(x-i))*.01-1;
   weight+=w;sum+=w*delta;
  }
  return 1+sum/Math.max(1,weight);
 }
 return (u,opts)=>{
  const n=opts.t+30*(opts.leadTime||0),on=opts.fires&&n<172;
  gl.uniform1i(u.fireMap,15);gl.uniform1i(u.vents,14);
  gl.uniform2f(u.fireGain,on?1:0,on?strength(n,104):0);
  gl.activeTexture(gl.TEXTURE0+15);gl.bindTexture(gl.TEXTURE_2D,atlas);
  if(on)windowGain(n);
 };
}
function setup(canvas,data,invalidate=()=>{},job=prepare(canvas)){
 const {gl,program}=job;
 const base=job.base(),light=job.light(),banks=job.bank(),bake=job.bake(),solid=program(hardVS,hardFS),cloud=program(cloudVS,cloudFS);
 const setupBuffer=(sizes)=>{
  const a=gl.createVertexArray(),b=gl.createBuffer();gl.bindVertexArray(a);gl.bindBuffer(gl.ARRAY_BUFFER,b);
  let pos=0;
  sizes.forEach((dim,i)=>{gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,dim,gl.FLOAT,false,sizes.reduce((a,b)=>a+b)*4,pos*4);pos+=dim});
  gl.bindVertexArray(null);return [a,b];
 };
 // Apply reflected light to the nearest solid surface, including steel.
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
 const facade=windowFront(data.windows);
 const fineWakes=fineWakePass(gl,program,setupBuffer,data,facade);
 const accents=trailPass(gl,program,setupBuffer,data);
 const drift=Spire.dust(gl,program,setupBuffer,common,data.spire);
 const structure=Spire.mount(gl,program,setupBuffer,common,data.spire);
 const core=CoreFrame.mount(gl,program,setupBuffer,common,data);
 const wallGuide=CoreFrame.reference(gl,program,setupBuffer,common,data.parts.assembly.used);
 const frameGuide=CoreFrame.reference(gl,program,setupBuffer,common,[data.parts.assembly.panels[0].box]);
 const lower=lowerField(gl,program,setupBuffer,base,data.ground);
 const context=blocks(gl,program,setupBuffer,data.ground.roofs);
 data.scene.turning=data.smallParts.find(r=>r.id==='M105');
 prepareWakes(data.scene,data.parts);
 const slices=program(sliceVS,sliceFS);
 const volume=cloudField(gl,slices,setupBuffer,data.scene,data.ridges);
 const jets=cloudField(gl,slices,setupBuffer,data.scene,data.ridges,true);
 const fogBuffer=gl.createFramebuffer(),fog=gl.createTexture();
 const resolution=volume.dim>200?196:121,tiles=Math.round(Math.sqrt(resolution));
 const atlasSize=tiles*resolution;
 let fogTime=-1;
 gl.bindFramebuffer(gl.FRAMEBUFFER,fogBuffer);
 gl.activeTexture(gl.TEXTURE10);gl.bindTexture(gl.TEXTURE_2D,fog);
 gl.texStorage2D(gl.TEXTURE_2D,1,gl.RGBA8,atlasSize,atlasSize);
 for(const k of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER])gl.texParameteri(gl.TEXTURE_2D,k,gl.LINEAR);
 gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,fog,0);
 const canScatter=gl.checkFramebufferStatus(gl.FRAMEBUFFER)===gl.FRAMEBUFFER_COMPLETE;
 gl.bindTexture(gl.TEXTURE_2D,null);gl.bindFramebuffer(gl.FRAMEBUFFER,null);
 gl.useProgram(bake.p);
 gl.uniform1i(bake.loc.profile,0);gl.uniform1i(bake.loc.noiseMap,1);
 gl.uniform1i(bake.loc.sections,4);gl.uniform1i(bake.loc.outflow,5);
 gl.uniform4f(bake.loc.grid,volume.dim,volume.depth,volume.cols,volume.rows);
 const northBank=releaseField(gl,bake);
 // The long section uses height relative to the moving top of the outer
 // crosspiece. Interpolate on the study clock, including fractional frames.
 const railValues=new Float32Array(84),rail={xy:railValues,z:0,gain:0};
 function setRail(t){
  const curve=data.edgeWake;
  const u=bake.loc;
  if(!curve||t<=curve.start||t>=386){
   rail.gain=0;gl.uniform2f(u.railBase,0,0);return;
  }
  const {start,every,positions}=curve;
  const last=positions.length-1,end=start+every*last;
  const j=Math.min(last,(t-start)/every),k=Math.min(last-1,Math.floor(j)),a=positions[k],b=positions[k+1];
  for(let i=0;i<railValues.length;i++)railValues[i]=a[i]+(b[i]-a[i])*(j-k);
  const pose=FieldParts.panelPose(data.parts,t,0)[0];
  const z=pose[2]+pose[5];
  // Behind the foreground roofs continue with the panel. Older dust
  // lags the acceleration and joins the spreading ground cloud.
  if(t>end){
   const old=FieldParts.panelPose(data.parts,end,0)[0];
   const drop=old[2]+old[5]-z;
   for(let k=0;k<=20;k++){
    const w=smooth01(k/17),v=Math.max(0,k-drop*w*.121);
    const l=Math.floor(v),f=v-l;
    for(let c=0;c<4;c++){
     const i=c%2,scale=c<2?.33:1;
     const tip=pose[i]+pose[i+3]*scale;
     const shift=tip-old[i]-old[i+3]*scale;
     const lag=b[l*4+c]*(1.-f)+b[Math.min(20,l+1)*4+c]*f;
     railValues[4*k+c]=k?lag+shift*(1.-w)+w*(i?-.053:.084)*(t-end):tip;
    }
   }
  }
  const gain=smooth01((t-start)/24)*(1.-smooth01((t-325)/61));
  rail.z=z;rail.gain=gain;
  gl.uniform2f(u.railBase,z,gain);
  gl.uniform4fv(u['railSamples[0]'],railValues)
 }
 function depositDust(t,pitch,origin){
  if(t===fogTime)return;
  gl.bindFramebuffer(gl.FRAMEBUFFER,fogBuffer);
  gl.viewport(0,0,atlasSize,atlasSize);
  gl.disable(gl.SCISSOR_TEST);gl.disable(gl.DEPTH_TEST);gl.disable(gl.DITHER);
  gl.useProgram(bake.p);
  northBank(t);setRail(t);
  gl.uniform4f(bake.loc.lattice,resolution,tiles,pitch,origin);
  gl.drawArrays(gl.TRIANGLES,0,3);
  gl.enable(gl.DEPTH_TEST);gl.enable(gl.DITHER);
  gl.bindFramebuffer(gl.FRAMEBUFFER,null);
  gl.viewport(0,0,canvas.width,canvas.height);
  fogTime=t;
 }
 const obj=setupBuffer([3,3,3]),mass=setupBuffer([3,2]);
 let cloudCount=0,cloudFrame=-1;
 gl.useProgram(base.p);gl.pixelStorei(gl.UNPACK_ALIGNMENT,1);
 function texture(id,name,a,b,d,v){
  const tex=gl.createTexture(),t=d?gl.TEXTURE_3D:gl.TEXTURE_2D;
  gl.activeTexture(gl.TEXTURE0+id);gl.bindTexture(t,tex);
  for(const f of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER])gl.texParameteri(t,f,gl.LINEAR);
  for(const f of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T,gl.TEXTURE_WRAP_R])gl.texParameteri(t,f,id===1?gl.REPEAT:gl.CLAMP_TO_EDGE);
  if(d)gl.texImage3D(t,0,gl.RG8,a,b,d,0,gl.RG,gl.UNSIGNED_BYTE,v);
  else if(v instanceof Float32Array)gl.texImage2D(t,0,gl.RGBA16F,a,b,0,gl.RGBA,gl.FLOAT,v);
  else gl.texImage2D(t,0,gl.RGBA,a,b,0,gl.RGBA,gl.UNSIGNED_BYTE,v);
  gl.uniform1i(base.loc[name],id);
  return tex;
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
 const fireUniforms=fireMap(gl,texture,data.fires);
 const legacyWidth=texture(0,'profile',226,421,0,data.profiles);
 const fillWidth=texture(0,'profile',226,421,0,interiorWidths(data.profiles,data.scene.bands));
 texture(1,'noiseMap',64,64,64,noise);
 const oldSections=texture(4,'sections',218,522,0,data.hanging);
 const plumeSections=texture(4,'sections',218,522,0,suspendedSections(data.hanging));
 texture(5,'outflow',404,175,0,data.outflow);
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
 data.scene.jetTraces=(data.jetObservations?.records||[]).filter(r=>r.path);
 data.scene.jetPaths=JetInterior.build(data.parts.jets,data.windows,data.scene.jetTraces);
 const tracks=['eastLobe','westLobe','short','high','low','north','northJet'].map(k=>data.parts.jets[k]).concat(data.windows.westJet);
 function wallDust(u,opts,active,a,b){
  const {t,flags}=opts;
  if(!active)return;
  gl.uniform1i(u.interiorJets,opts.interiorJets?1:0);
  gl.uniform1i(u.jetSteps,opts.interiorJets?152:104);
  const x=jets.bounds[a%2],y=jets.bounds[b%2];
  if(x[0]>x[3]&&y[0]>y[3]){gl.uniform1i(u.fineJets,0);return}
  gl.uniform3f(u.sprayMin,Math.min(x[0],y[0])-1.4,Math.min(x[1],y[1])-1.4,Math.min(x[2],y[2])-1.4);
  gl.uniform3f(u.sprayMax,Math.max(x[3],y[3])+1.4,Math.max(x[4],y[4])+1.4,Math.max(x[5],y[5])+1.4);
  gl.uniform4fv(u.jetBox,jets.box);
  const release=westRelease(t,data.windows.westJet);
  gl.uniform4f(u.westHead,release[0],release[1],release[2],release[3]);
  gl.uniform1f(u.westTail,release[4]);
  const fade=Math.min(1,Math.max(0,(t-data.windows.westJet.last+3)/21));
  gl.uniform1f(u.westDensity,1.-fade*fade*(3.-2.*fade));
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

 // Only two light fields are resident on the GPU. The 25 cm spacing
 // across the wall and in height is sampling density, not precision.
 const lightKeys=[-1,-1];
 gl.uniform1i(base.loc.lightSteps,258);
 gl.uniform1i(base.loc.surfaceSteps,196);
 gl.uniform1i(base.loc.jetSteps,104);
 gl.useProgram(light.p);
 gl.uniform1i(light.loc.surfaceTex,10);gl.uniform1i(light.loc.lightingTex,11);
 gl.uniform1i(light.loc.noiseMap,1);
 gl.uniform1i(light.loc.lightSteps,258);gl.uniform1i(light.loc.jetSteps,104);
 gl.uniform4f(light.loc.jetGrid,jets.dim,jets.depth,jets.cols,jets.rows);
 gl.useProgram(base.p);
 const lightStride=208*64*72;
 for(let k=0;k<2;k++){
  const slot=gl.TEXTURE0+12+k;
  gl.activeTexture(slot);gl.bindTexture(gl.TEXTURE_3D,gl.createTexture());
  gl.texStorage3D(gl.TEXTURE_3D,1,gl.R8,208,64,72);
  for(const f of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER])gl.texParameteri(gl.TEXTURE_3D,f,gl.LINEAR);
  for(const f of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T,gl.TEXTURE_WRAP_R])gl.texParameteri(gl.TEXTURE_3D,f,gl.CLAMP_TO_EDGE);
 }
 function setLight(u,opts,a,b){
  const on=!!(data.light&&opts.flashes&&!opts.original&&a>=47&&a<113);
  gl.uniform1i(u.warm,on?1:0);
  gl.uniform1i(u.westGlow,opts.flashes&&!opts.original?1:0);
  gl.uniform1i(u.lightA,12+a%2);
  gl.uniform1i(u.lightB,13-a%2);
  if(!on)return;
  for(let n=a;n<=b;n++){
   const k=n%2;
   if(lightKeys[k]===n)continue;
   gl.activeTexture(gl.TEXTURE0+12+k);
   gl.texSubImage3D(gl.TEXTURE_3D,0,0,0,0,208,64,72,gl.RED,gl.UNSIGNED_BYTE,data.light,(n-47)*lightStride);
   lightKeys[k]=n
  }
 }

 function samples(u,n){
  // Bind nearby frames in chronological order. The pixel shader only samples
  // the left atlas while paused, regardless of the index parity.
  const slot=n%2;
  gl.uniform1i(u.sliceA,2+slot);gl.uniform1i(u.sliceB,3-slot);
  gl.uniform1i(u.jetsA,8+slot);gl.uniform1i(u.jetsB,9-slot);
 }
 // Work in strips so the extra storage stays under 64 MiB even in 4K.
 // Each draw uses the same screen coordinates as the original full ray.
 const hits=gl.createFramebuffer(),planes=[];
 let hitWidth=0,rowsPerStrip=0;
 function lightSurface(target){
  const w=canvas.width,h=canvas.height;
  if(hitWidth!==w||!rowsPerStrip){
   hitWidth=w;
   rowsPerStrip=Math.max(1,Math.min(gl.getParameter(gl.MAX_TEXTURE_SIZE),Math.floor(2097152/w)));
   gl.bindFramebuffer(gl.FRAMEBUFFER,hits);
   for(let k=0;k<2;k++){
    if(planes[k])gl.deleteTexture(planes[k]);
    gl.activeTexture(gl.TEXTURE10+k);
    const tex=planes[k]=gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D,tex);
    gl.texStorage2D(gl.TEXTURE_2D,1,gl.RGBA32UI,w,rowsPerStrip);
    for(const mode of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER])gl.texParameteri(gl.TEXTURE_2D,mode,gl.NEAREST);
    gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0+k,gl.TEXTURE_2D,tex,0);
   }
   gl.drawBuffers([gl.COLOR_ATTACHMENT0,gl.COLOR_ATTACHMENT1]);
   if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)throw Error('Could not prepare surface buffers.');
  }
  for(let y=0;y<h;y+=rowsPerStrip){
   const size=Math.min(h-y,rowsPerStrip);
   gl.bindFramebuffer(gl.FRAMEBUFFER,hits);
   gl.viewport(0,0,w,size);
   gl.useProgram(base.p);gl.uniform1i(base.loc.rowOffset,y);
   gl.drawArrays(gl.TRIANGLES,0,3);
   gl.bindFramebuffer(gl.FRAMEBUFFER,target);
   gl.viewport(0,y,w,size);
   gl.useProgram(light.p);gl.uniform1i(light.loc.rowOffset,y);
   gl.drawArrays(gl.TRIANGLES,0,3);
  }
  gl.viewport(0,0,w,h);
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
 // Stream each frame straight into the upload buffer. The open grid
 // alone used to be copied through more than 128,000 boxed numbers.
 const mesh={
  data:new Float32Array(262144),length:0,
  grow(end){
   if(end<=this.data.length)return;
   const larger=new Float32Array(Math.max(end,this.data.length*2));
   larger.set(this.data);this.data=larger;
  },
  reserve(count){
   const start=this.length;
   this.grow(start+count);this.length+=count;
   return this.data.subarray(start,this.length);
  },
  push(value){
   const end=this.length+arguments.length;
   if(end>this.data.length)this.grow(end);
   this.data[this.length++]=value;
   for(let i=1;i<arguments.length;i++)this.data[this.length++]=arguments[i];
  }
 };
 function draw(opts){
  const {t,axes,scale,offset,target,flags,span,rows,remnants,veil}=opts;
  const use=prog=>{
   gl.useProgram(prog.p);const u=prog.loc;
   gl.uniformMatrix3fv(u.B,false,axes);gl.uniform2fv(u.scale,scale);gl.uniform2fv(u.offset,offset);gl.uniform3fv(u.target,target);
   gl.uniform3fv(u.lens,opts.lens||[0,0,0]);
   return u;
  };
  const v=Math.min(t,420),n=Math.floor(v),m=Math.min(420,n+1),s=v-n;
  const sampled=Math.min(1042,t),a=Math.floor(sampled),b=Math.min(a+1,1042),frac=sampled-a;
  const fineJets=(flags&2)&&!opts.original&&!opts.hideJets&&JetInterior.inRange(t,opts.interiorJets,opts.southTest);
  let banksVisible=canScatter&&!opts.original&&(flags&10)===2&&t>=37;
  const expansion=smooth01((t-421.)/469.);
  const driftScale=1.-Math.exp(-Math.max(0,t-1042.)/1860.);
  // Place the sampling volume around the active floors. The bounding
  // cube expands continuously as the down-going front approaches grade.
  const side=155.+300.*smooth01((t-96)/141.);
  const origin=211.+(455.-side)*.458;
  // Cover the toe of the widening street front in the same optical
  // atlas. Keep the early close-up voxel spacing unchanged.
  const reach=130*smooth01((t-357)/327)+120*smooth01((t-590)/359);
  const pitch=(side+103.*expansion+reach+681.*driftScale)/resolution;
  if(banksVisible){
   const ok=targetForDust(canvas.width,canvas.height);
   banksVisible=banksVisible&&ok;
   gl.bindFramebuffer(gl.FRAMEBUFFER,null);
  }
  if(flags&2){
   const mode=opts.original?(flags&8?2:opts.hideJets?1:0):1;
   const tween=frac>.00001&&a!==b;
   if(!opts.original&&!(flags&8))lower.upload(t);
   if(!(flags&8)||opts.original){
    volume.upload(a,mode,opts.original);
    if(tween)volume.upload(b,mode,opts.original);
   }
   if(fineJets){
    data.scene.showWindows=opts.windows!==false;
    data.scene.showCandidates=!!opts.candidates;
    data.scene.showSouthTest=!!opts.southTest;
    data.scene.showInterior=!!opts.interiorJets;
    jets.upload(a,2);
    if(tween)jets.upload(b,2)
   }
  }
  gl.viewport(0,0,canvas.width,canvas.height);
  // Comparison covers one side with an opaque video stage. Keep every
  // visible pixel at the requested resolution and skip only the hidden
  // rays. All off-screen volume uploads above need the complete atlas.
  if(opts.visible){
   const left=Math.max(0,Math.floor(opts.visible[0]*canvas.width)-6);
   const right=Math.min(canvas.width,Math.ceil(opts.visible[1]*canvas.width)+6);
   gl.enable(gl.SCISSOR_TEST);gl.scissor(left,0,right-left,canvas.height)
  }
  gl.bindVertexArray(null);gl.disable(gl.BLEND);gl.enable(gl.DEPTH_TEST);gl.depthMask(true);gl.depthFunc(gl.ALWAYS);
  const bands=data.scene.bands;
  gl.activeTexture(gl.TEXTURE4);gl.bindTexture(gl.TEXTURE_2D,opts.original||t<=426||t>=884?oldSections:plumeSections);
  gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,opts.original?legacyWidth:fillWidth);
  const band=bands[n].map((x,k)=>x+(bands[m][k]-x)*s);
  const mast=opts.mast||mastPose(data.scene,t);
  const joint=mast.roof[2]-53.2*mast.up[2]+32*(Math.abs(mast.up[0])+Math.abs(mast.up[1]));
  const f=Math.min(1,Math.max(0,(t-62)/52));
  const curves=!opts.original?forkBranches(data.scene):null;
  const tipPos=curves?curves[0].arc.at(t):forkHead(data.scene.fork,t);
  const rise=opts.original?(t-308)/25:(t-298)/29;
  const weight=Math.min(1,Math.max(0,rise),Math.max(0,(479-t)/65));
  const pi=Math.max(0,Math.min(491,(t-60)*.5)),at=Math.min(490,Math.floor(pi)),f0=pi-at;
  const crown=data.scene.crown;
  const tip=k=>[0,1,2].map(j=>{const ix=220*at+4*k+j;return (crown[ix]+f0*(crown[ix+220]-crown[ix]))*.01-(j<2?250:0)});
  const westCrest=opts.original?[0,0,0,0]:crestPose(false,t);
  const innerCrest=opts.original?[0,0,0,0]:crestPose(true,t);
  for(const pass of banksVisible?[base,light,bake]:[base,light]){
   const u=use(pass);samples(u,a);if(pass===base||pass===bake)lower.bind(t,u);
   gl.uniform1i(u.originalCloud,opts.original?1:0);gl.uniform1i(u.volumeDust,banksVisible?1:0);
   gl.uniform1i(u.fineJets,fineJets?1:0);
   if(pass===bake&&t>230&&t<498){
    const q=FieldParts.lipPose(t);
    gl.uniform3fv(u.turnOrigin,q.slice(0,3));
    gl.uniform3fv(u.turnLong,q.slice(3,6));
    gl.uniform3fv(u.turnCross,q.slice(6,9));
    gl.uniform2f(u.turnSlopes,q[9],q[10]);
   }
   if(pass===light){
    fireUniforms(u,opts);
    wallDust(u,opts,fineJets,a,frac>.00001?b:a);
    setLight(u,opts,a,frac>.00001?b:a);
   }
   if(!opts.original&&(flags&2)){
    registerRim(t,u);
    if(t>180&&t<363){
     gl.uniform3fv(u.lowerGrid,dustAt(data.parts,6,t));
     gl.uniform3fv(u.turnedGrid,dustAt(data.parts,7,t));
    }
   }
   if(!opts.original&&(flags&2)&&!(flags&8)&&t>153&&t<252){
    const x=volume.ridges[a%2],y=volume.ridges[b%2];
    for(let j=0;j<120;j++)ridgeValues[j]=x[j]+(y[j]-x[j])*frac;
    gl.uniform4fv(u['frameRidges[0]'],ridgeValues)
   }
   gl.uniform4f(u.forkTip,tipPos[0],tipPos[1],tipPos[2],weight*weight*(3-2*weight));
   const arc2=data.scene.counterArc;
   const edge=curves?curves[1].arc.at(t):forkHead(arc2,t);
   if(!curves&&t>arc2.last){
    const dt=t-arc2.last;
    edge[0]+=.235*dt;edge[1]+=.49*dt;edge[2]-=1.23*dt;
   }
   const ease=k=>k*k*(3.-2.*k);
   const w1=ease(Math.max(0,Math.min(1,(t-312)/13,(420-t)/27)));
   const w2=ease(Math.max(0,Math.min(1,(t-arc2.first)/6,(449-t)/18)));
   gl.uniform4f(u.innerEdge,tipPos[0]+.25,tipPos[1]-.7,tipPos[2]+.08,w1);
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
   gl.uniform3fv(u.shadowTip,tip(54));
   gl.uniform4fv(u.westCrest,westCrest);
   gl.uniform4fv(u.innerCrest,innerCrest);
   gl.uniform3fv(u.capCenter,tip(0));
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
   gl.uniform1f(u.cornerZ,cornerHeight(t));
   if(t>205&&t<263)gl.uniform4fv(u.westRoll,knot(westReturn,t));
   else gl.uniform4f(u.westRoll,0,0,0,0);
   const mark=opts.glints&&!opts.original&&!opts.isolated&&(flags&11)===3&&t>=206&&t<311;
   if(mark){
    const [x,y,z,gain]=knot(fallingMark,t),a=Math.min(1,(t-206)/4);
    gl.uniform4f(u.cornerMark,x,y,z,gain*a*a*(3-2*a));
   }else gl.uniform4f(u.cornerMark,0,0,0,0);
   gl.uniform2f(u.res,canvas.width,canvas.height);gl.uniform1f(u.t,t/30);gl.uniform1f(u.tick,opts.original?v:t);
   gl.uniform1f(u.crest,crestAt(t));
   gl.uniform1f(u.leadTime,opts.leadTime||0);
   gl.uniform1f(u.blendN,frac);gl.uniform1i(u.flags,opts.carryMast?flags|16:flags);gl.uniform1f(u.stepSize,span/canvas.height);
  }
  if(banksVisible){
   depositDust(t,pitch,origin);
   if(opts.visible)gl.enable(gl.SCISSOR_TEST);
  }
  lightSurface(banksVisible?under:null);
  const frameA=!opts.original&&(opts.persistent||opts.inspection&&opts.structure&&opts.openFrame);
  if(opts.structure&&!opts.original){
   const stop=joint+(band[1]-joint)*f*f*(3-2*f);
   core(t,opts.inspection,use,mast,stop,opts.inspectHat,frameA&&opts.openFrame?.kind==='core');
  }
  mesh.length=0;
  const draws=[],plates=new Set();
  // The intact wall is already opaque here. Keep the fitted meshes in
  // the assembly, but avoid rendering a second skin at the same depth.
  const covered=opts.persistent&&!!(flags&1);
  const assembly=data.parts.assembly;
  rows.forEach((row,k)=>{
   const piece=k===0&&opts.openFrame?opts.openFrame:assembly.panels[k];
   if(k===0&&opts.inspection&&!frameA)return;
   if(k===0&&(frameA||row&&!opts.original))row=FieldParts.panelPose(data.parts,t,0,piece);
   if(covered&&t<=piece.start)return;
   if(opts.persistent&&(!row||k===9))row=FieldParts.panelPose(data.parts,t,k);
   if(!row)return;
   const from=mesh.length/9,[start,end]=data.parts.spans[k];
   if(banksVisible&&(k<10&&t>=(k===1?185:start-22)||k===13&&t>=start))plates.add(from);
   build(row,k,opts.inspectWall||opts.isolated||opts.marked&&!!rows[k],mesh,opts.persistent);
   if(opts.inspectWall||opts.inspection&&k===0)studyTint(mesh,from,opts.originPiece===piece.id);
   // Lose sight of the pieces over a few samples in the combined view.
   // The open frame and strip end with explicitly marked continuations.
   // Inspection shows every sample.
   const loss=k===0?21:k===1?8:k===9?16:6;
   let a=opts.isolated||opts.persistent||k===0&&frameA?1:Math.min(1,(t-start+.25)/6,(end-t+.25)/loss);
   if(covered)a=Math.min(a,(t-piece.start)/7);
   draws.push([from,mesh.length/9-from,a*a*(3.-2.*a),!opts.isolated&&(!opts.marked||!rows[k])]);
  });
  if(opts.showHeads&&!opts.original&&opts.windows&&!opts.hideJets)facade.steel(t,mesh,draws);
  if(opts.fragments?.length)SmallParts.emit(opts.fragments,t,mesh,draws,opts.isolated,opts.selected,
   opts.persistent,opts.persistent&&span/canvas.height>.105,covered,opts.originPiece);
  if(opts.inspectWall||opts.showHeads&&!opts.original)
   drawEdges(assembly.edges,t,mesh,draws,plates,covered,banksVisible,opts.originPiece);
  if(opts.falling?.length&&opts.inspectHat!==2)FallingSections.emit(opts.falling,mesh,draws,opts.inspection||opts.marked);
  if(opts.carryMast){
   const first=mesh.length/9;
   shaftMesh(shaftFlight(data.scene,t),mesh);
   draws.push([first,mesh.length/9-first,1,true]);
  }
  const startBars=mesh.length/9;
  for(let i=0;i<remnants.length;i++)if(opts.inspectHat!==2&&(!opts.structure||i===3&&!opts.carryFrame))bars(remnants[i],i,mesh);
  if(mesh.length/9>startBars)draws.push([startBars,mesh.length/9-startBars,1]);
  gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);
  // Measured contrast varies along the two moving sections. Apply it
  // after the optical pass, only to the triangles that project into the
  // near side of the dust. An opaque foreground roof still covers them.
  const sectionContrast=()=>{
   if(t<=735&&opts.falling?.length&&(flags&6)&&!opts.marked&&!opts.original){
    const u=use(solid);gl.bindVertexArray(obj[0]);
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
      for(const [distance,weight] of [[87,.057],[68,.094],[55,.127],[48,.131],[42,.136],[37,.147],[32,.138],[27,.112],[22,.105],[16,.092],[9,.079]]){
      gl.uniform2f(u.reach,distance,weight);
      gl.drawArrays(gl.TRIANGLES,first,count)
     }
    }
    gl.uniform2f(u.reach,0,0);gl.disable(gl.CULL_FACE);gl.disable(gl.BLEND);gl.depthMask(true)
   }
  };
  if(mesh.length){
   const u=use(solid);gl.bindVertexArray(obj[0]);gl.bindBuffer(gl.ARRAY_BUFFER,obj[1]);
   gl.bufferData(gl.ARRAY_BUFFER,mesh.data,gl.DYNAMIC_DRAW,0,mesh.length);
   const pieces=(hidden=false,fading=false)=>{for(const [first,count,alpha,occlude] of draws){
    if(alpha<=0.||(hidden?occlude:(alpha<1.)!==fading))continue;
    gl.uniform1i(u.panel,plates.has(first)?1:0);
    gl.uniform1f(u.visibility,alpha);gl.drawArrays(gl.TRIANGLES,first,count)
   }};
   if(flags){
    gl.depthMask(false);gl.depthFunc(gl.GREATER);gl.enable(gl.BLEND);gl.uniform1i(u.hidden,1);
    pieces(true);gl.disable(gl.BLEND);gl.depthMask(true);
   }
   gl.depthFunc(gl.LEQUAL);gl.uniform1i(u.hidden,0);pieces();
   if(draws.some(d=>d[2]>0&&d[2]<1)){
    // Keep the nearest face of a folded grid. Drawing both sides of
    // every bar with alpha makes the intersections darken several
    // times over. Screen-door thinning made them shimmer instead.
    gl.colorMask(false,false,false,false);pieces(false,true);
    gl.colorMask(true,true,true,true);gl.depthFunc(gl.EQUAL);
    gl.depthMask(false);gl.enable(gl.BLEND);
    gl.blendFuncSeparate(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA,gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
    pieces(false,true);
    gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);
    gl.disable(gl.BLEND);gl.depthMask(true);gl.depthFunc(gl.LEQUAL);
   }
  }
  // Treat nearby roofs as occluders before integrating the dust.
  // Dust this side of a roof still softens its outline.
  if(opts.roofs&&banksVisible)context(use);
  // Shade only the nearest surface after the solid fragments have drawn.
  if(banksVisible){
   gl.bindFramebuffer(gl.FRAMEBUFFER,null);
   gl.bindVertexArray(null);gl.disable(gl.BLEND);gl.enable(gl.DEPTH_TEST);
   gl.depthMask(true);gl.depthFunc(gl.ALWAYS);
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
   gl.uniform3fv(u.eastTrack,dustAt(data.parts,2,t));
   gl.uniform3fv(u.nearTrack,dustAt(data.parts,10,t));
   gl.uniform3fv(u.aTrack,dustAt(data.parts,0,t));
   gl.uniform3fv(u.leftPiece,dustAt(data.parts,3,t));
   gl.uniform3fv(u.westLip,dustAt(data.parts,9,t));
   gl.uniform3fv(u.upperGrid,dustAt(data.parts,7,t));
   gl.uniform3fv(u.openGrid,dustAt(data.parts,8,t));
   const [head,tail]=data.parts.spans[7];
   gl.uniform3fv(u.gridAxis,read(data.parts,Math.max(head,Math.min(t,tail)),7)[0].slice(3,6));
   gl.uniform3fv(u.underTip,tip(54));
   gl.uniform4fv(u.westCrest,westCrest);
   gl.uniform4fv(u.innerCrest,innerCrest);
   gl.uniform4f(u.point,tipPos[0],tipPos[1],tipPos[2],weight*weight*(3-2*weight));
   gl.uniform3fv(u['returns[0]'],shoulderCurls(t));
   gl.activeTexture(gl.TEXTURE10);gl.bindTexture(gl.TEXTURE_2D,fog);
   gl.uniform1i(u.medium,10);
   gl.uniform4f(u.lattice,resolution,tiles,pitch,origin);
   gl.uniform1f(u.metresPerPixel,span/canvas.height);
   gl.uniform1i(u.followSteel,opts.through?1:0);
   gl.uniform1i(u.windowEdge,opts.windows&&!opts.hideJets?1:0);
   composite();
   fineWakes(opts,use,back[1],pitch,resolution,tiles,origin,rail);
   gl.activeTexture(gl.TEXTURE10);gl.bindTexture(gl.TEXTURE_2D,planes[0]);
   gl.depthFunc(gl.LEQUAL);
  }
  sectionContrast();
  if(opts.structure&&opts.inspectHat!==2)structure(t,opts.inspection,use,!opts.original);
  if(opts.inspectWall&&opts.guides)wallGuide(use);
  else if(opts.openFrame?.box&&opts.guides&&opts.structure)frameGuide(use);
  if(opts.roofs&&!banksVisible)context(use);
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
  accents(opts,use,canvas.height);
  if(opts.visible)gl.disable(gl.SCISSOR_TEST);
  gl.bindVertexArray(null);gl.depthMask(true);gl.disable(gl.BLEND);gl.disable(gl.DEPTH_TEST);
 }
 return {draw,gl,volume};
}
return {prepare,setup,mastPose,leadingPieces,edgeRows};
})();
