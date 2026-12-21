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
 return vec4((q.xy+q.z*lens.xy)*scale+offset*w,-q.z/900.*w,w);
}
`;
const surfaceFS=`#version 300 es
`+common+`
precision highp sampler3D;
uniform float tick,t,blendN,stepSize,crest;
uniform vec2 res;
uniform vec3 band;
uniform int flags,probeCount;
uniform sampler2D profile,sections;
uniform sampler3D noiseMap;
uniform sampler2D sliceA,sliceB;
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
 float a=radians(min(17.,1.13*t*t));
 float c=cos(a),s=sin(a);
 p.z-=363.8-2.67*min(25.,t*t);
 p.yz=mat2(c,-s,s,c)*p.yz;
 return p;
}
float tower(vec3 p){
 float z=t<2.?363.8-2.67*t*t:min(363.8-2.67*min(25.,t*t),band.y);
 z-=max(0.,t-14.)*44.;
 float spine=max(block(p.xy),max(-p.z,p.z-z));
 if(t>5.1)return spine;
 vec3 q=upper(p);
 float roof=max(block(q.xy),abs(q.z-26.6)-26.6);
 float antenna=max(length(q.xy)-mix(1.55,.61,smoothstep(71.,158.,q.z)),abs(q.z-108.)-55.);
 return min(spine,max(min(roof,antenna),(t-5.)*138.));
}
// Fitted drift of the suspended column. Each height row contains the centre,
// mean support radius and two coefficients of directional variation.
float suspended(vec3 p){
 float h=clamp((p.z-134.)*.25,0.,82.);
 vec2 uv=(vec2(h,clamp(t*15.-155.,0.,366.))+.5)/vec2(166.,367.);
 vec4 sec=textureLod(sections,uv,0.)*255.;
 vec2 corr=(textureLod(sections,uv+vec2(.5,0.),0.).rg*255.-128.)*.25;
 vec2 center=(sec.xy-vec2(20.,154.))/vec2(1.5,1.25);
 vec2 q=p.xy-center;
 vec2 dir=q/max(length(q),.05);
 float dr=dot(vec2(dir.x*dir.x-dir.y*dir.y,2.*dir.x*dir.y),corr);
 float tangent=dot(vec2(-dir.x*dir.y*2.,dir.x*dir.x-dir.y*dir.y),corr)*2.;
 float side=length(q)-sec.z*.5-dr+.46*tangent*tangent/max(22.,sec.z*.5);
 float bottom=105.+26.*smoothstep(15.,20.,t);
 float dist=max(side,max(bottom-p.z,p.z-490.)*.8);
 if(dist<30.){
  vec3 travel=vec3(p.xy-vec2(1.82,-.94)*t,p.z+1.15*t);
  dist-=detail(travel*.54)*16.+detail(travel*1.64)*3.2;
 }
 return dist*.62;
}
float plume(vec3 p){
 vec2 drift=vec2(.71,-.94);
 float high=clamp((p.z-358.)/172.,0.,1.65);
 float spread=clamp((t-2.)*.12,0.,1.);
 vec2 q=p.xy-drift*(45.+high*84.+spread*22.);
 float width=48.+high*52.+spread*11.;
 q+=vec2(14.*sin(.043*p.z+t*.14),10.*cos(.062*p.z));
 float main=max(length(q)-width,max((p.z-590.)*.7,(353.-p.z)*.7));
 float back=length((p-vec3(134.,-170.,506.))*vec3(.78,.79,1.14))-98.;
 float zmin=mix(376.,band.y+32.,smoothstep(2.,7.,t));
 vec2 mid=p.xy-drift*(9.+clamp(p.z-300.,0.,140.)*.23);
 float tail=max(length(mid)-mix(32.,54.,spread),max(p.z-423.,zmin-p.z));
 if(t>7.8){
  float f=smoothstep(7.8,11.9,t);
  float later=suspended(p);
  float stem=mix(tail,later,f);
  main=max(main,((353.+f*78.)-p.z)*.71);
  float cap=unionD(main,back,43.);
  if(cap<36.)cap-=detail((p-vec3(drift*4.,2.)*t)*.48)*33.;
  if(f<1.&&stem<36.)stem-=detail((p-vec3(drift*4.,2.)*t)*.48)*33.*(1.-f);
  return unionD(cap,stem,11.+19.*f);
 }
 float d=unionD(unionD(main,back,43.),tail,11.);
 if(d<36.)d-=detail((p-vec3(drift*4.,2.)*t)*.48)*33.;
 return d;
}
float curtain(vec3 p){
 float outside=max(length(p.xy)-max(68.,min(t,14.)*11.+46.),max(p.z-400.,band.z-61.-p.z));
 if(outside>14.)return outside;
 vec3 uvw=clamp((p/2.65+vec3(78.,78.,3.))/vec3(156.,156.,164.),vec3(.0035),vec3(.9965));
 float s=field(uvw);
 float d=max((s*255.-128.)*(2.65/34.),outside);
 float zcut=max(p.z-band.x,band.z-p.z);
 if(t>1.77&&zcut<17.){
  vec4 width=textureLod(profile,vec2((clamp(p.z,0.,450.)*.5+.5)/226.,(tick+.5)/421.),0.)*255.;
  vec2 q=p.xy+vec2(1.,1.4)*min(5.,max(0.,t-2.));
  vec4 planes=abs(vec4(dot(q,vec2(-.956,-.292)),dot(q,vec2(-.588,.809)),dot(q,vec2(.253,.967)),dot(q,vec2(.682,.731))))-width;
  float l=max(max(planes.x,planes.y),max(planes.z,planes.w));
  float f=smoothstep(1.8,6.,t);
  float side=mix(l,length(q)-dot(width,vec4(.25)),.38)+mix(4.,dot(width,vec4(.076)),f);
  float core=max(side,zcut+mix(4.,14.,f));
  if(core<18.)core-=detail(vec3(p.xy,(p.z-band.y)*.55)*.61)*(6.+8.*f);
  d=unionD(d,max(core,(2.23-t)*55.),3.7);
 }
 if(d<9.35){
  float fall=smoothstep(1.8,6.,t)*(1.-smoothstep(band.y-28.,band.y+51.,p.z));
  vec3 pos=p+vec3(-.052*p.z,-.038*p.x,t*3.+fall*(321.-band.y)*.47);
  d-=detail(pos*1.24)*clamp(t*.85+1.,2.,7.3)+noise1(pos*1.67)*.58;
 }
 return d;
}
// The advancing ground-level mass is largely hidden by nearer roofs. Its
// spread and folds below the last measured crest are illustrative.
float groundCloud(vec3 p){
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
 float age=max(0.,t-14.);
 float dx=1.+age*.041;
 float high=max(crest+68.,255.);
 if(t>9.7&&p.z>high)return (p.z-high)*.78+15.;
 vec3 q=vec3(p.xy/dx,p.z+(246.9-crest)*step(14.,t));
 float d=curtain(q);
 if(t<=9.7)return max(d,1.8-p.z);
 float cap=crest-p.z;
 float trim=-cap+max(0.,length(q.xy)-72.)*.22;
 if(abs(trim)<35.)trim+=detail(q*.54)*20.;
 d=max(d,trim-110.*(1.-smoothstep(9.7,13.1,t)));
 if(t>11.)d=unionD(d,groundCloud(p),9.+smoothstep(14.,19.,t)*11.);
 return max(d,1.8-p.z);
}
vec3 scene(vec3 p){
 vec3 d=vec3(1000.);
 if((flags&1)!=0)d.x=tower(p);
 if((flags&2)!=0)d.y=dust(p);
 if((flags&4)!=0)d.z=plume(p);
 return d;
}
float nearest(vec3 p){vec3 s=scene(p);return min(s.x,min(s.y,s.z));}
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
 float s=482.;
 for(int k=0;k<151;k++){
  vec3 p=plane+front*s;
  vec3 ds=scene(p);
  float d=min(ds.x,min(ds.y,ds.z));
  if(d<.29){
   bool clad=ds.x==d,gray=ds.z==d;
   float h=clad?.17:clamp(.49+stepSize*.67,.53,1.52);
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
   vec3 tint=gray?vec3(.47,.63,.77):mix(vec3(.95,.73,.52),vec3(1.,.9,.76),.5+.5*n.z);
   if(clad){
    vec3 q=p;
    if(t<5.1&&p.z>363.8-2.67*t*t)q=upper(p)+vec3(0.,0.,363.8);
    float rib=cos((abs(q.x)>abs(q.y)?q.y:q.x)*6.079);
    float window=smoothstep(-.78,.27,rib);
    float facade=mix(.67,.44+.46*window,1.-smoothstep(.27,.87,stepSize));
    float z=q.z;
    float stripe=min(min(abs(z-154.),abs(z-282.)),abs(z-395.));
    float tone=facade*(1.-.39*(1.-smoothstep(2.7,5.,stripe)));
    if(z>417.)tone=1.;
    tint=mix(vec3(.36,.54,.66),vec3(.83,.90,.94),tone);
    shade=vec3((.44+.44*light)*(.52+.67*tone));
   }
   gl_FragDepth=clamp(.5-s*depthScale/1800.,0.,1.);
   color=vec4(tint*shade*(.20+.80*ao)+vec3(.026,.039,.054)+grain*.006,1.);
   break;
  }
  s-=max(d*.765,.29);
  if(s< -498.)break;
 }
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
void main(){
 if(hidden&&mod(gl_FragCoord.x-gl_FragCoord.y,5.)>2.6)discard;
 vec3 a=normalize(N);if(a.z<0.)a=-a;
 vec3 l=normalize(vec3(-.43,.77,.70));
 float lum=.38+.62*max(0.,dot(a,l))+.14*pow(1.-abs(a.z),3.);
 float spec=.22*pow(max(0.,dot(a,normalize(l+vec3(0.,0.,1.)))),18.);
 color=vec4(C*lum+spec,hidden?.81:1.);
}`;
const cloudVS=`#version 300 es
`+common+`
layout(location=0) in vec3 p;
layout(location=1) in vec2 w;
uniform float radius,phase;
out float a;
void main(){vec3 q=B*(p-target);a=mix(w.x,w.y,phase);gl_Position=project(q);gl_PointSize=radius*(.65+.48*a);}`;
const cloudFS=`#version 300 es
precision highp float;
in float a;
out vec4 color;
void main(){float d=length(gl_PointCoord-vec2(.5));if(d>.5)discard;color=vec4(mix(vec3(.26,.38,.46),vec3(.75,.83,.86),a),.115*a*(1.-smoothstep(.06,.5,d)));}`;

const {plus,unit,diff,cross,center,read,build}=FieldParts;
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
uniform vec2 dims;
uniform vec2 tiles;
out vec3 local;
flat out float radius;
void main(){
 float idx=float(gl_VertexID);
 vec2 vertex=vec2((idx==1.||idx==4.||idx==5.)?1.:-1.,(idx==2.||idx==3.||idx==5.)?1.:-1.);
 float pitch=413.4/dims.x;
 vec2 origin=vec2(mod(slice,tiles.x),floor(slice/tiles.x));
 float height=(slice+.5)*pitch-7.95-ball.z;
 float support=ball.w+9.98;
 float halfSize=sqrt(max(support*support-height*height,0.));
 vec2 xy=clamp(ball.xy+halfSize*vertex,vec2(-206.7),vec2(206.7));
 vec2 uv=(origin+xy/413.4+.5)/tiles;
 local=vec3(xy-ball.xy,height);radius=ball.w;
 gl_Position=vec4(uv*2.-1.,0.,1.);
}`;
const sliceFS=`#version 300 es
precision highp float;
in vec3 local;
flat in float radius;
out vec4 value;
void main(){
 float v=(128.+(length(local)-radius)*(34./2.65))/255.;
 value=vec4(clamp(v,0.,1.),0.,0.,1.);
}`;
function cloudField(gl,program,setupBuffer,scene,ridge,parts){
 scene.wake=[];
 for(let k=0;k<=95;k+=5){
  const q=parts.frames[k][0][0],p=plus(plus(q,q.slice(3,6),.52),q.slice(6),.85);
  scene.wake.push([(k+175)/30,...p,6.25+.014*k]);
 }
 const max=Math.min(gl.getParameter(gl.MAX_TEXTURE_SIZE),...gl.getParameter(gl.MAX_VIEWPORT_DIMS));
 const fine=max>=5928&&!(navigator.deviceMemory<=3);
 const dim=fine?312:156,depth=fine?328:164,cols=fine?19:13,rows=Math.ceil(depth/cols);
 const w=dim*cols,h=dim*rows,pitch=413.4/dim;
 const draw=program(sliceVS,sliceFS),[vao,instance]=setupBuffer([4,1]),fb=gl.createFramebuffer(),slices=[];
 const keys=[-1,-1];
 gl.bindVertexArray(vao);gl.vertexAttribDivisor(0,1);gl.vertexAttribDivisor(1,1);gl.bindVertexArray(null);
 gl.bindFramebuffer(gl.FRAMEBUFFER,fb);
 for(let slot=0;slot<2;slot++){
  const tex=gl.createTexture();slices.push(tex);gl.activeTexture(gl.TEXTURE2+slot);gl.bindTexture(gl.TEXTURE_2D,tex);
  gl.texStorage2D(gl.TEXTURE_2D,1,gl.R8,w,h);
  for(const f of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER])gl.texParameteri(gl.TEXTURE_2D,f,gl.LINEAR);
  gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,tex,0);
  if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)throw Error('Insufficient graphics memory for the cloud atlas.');
 }
 gl.bindFramebuffer(gl.FRAMEBUFFER,null);
 let buf=new Float32Array(5*150000),length=0;
 const collect=makeField(scene,ridge,1,(x,y,z,r)=>{
  const a=Math.max(0,Math.ceil((z+7.95-r-9.98)/pitch-.5));
  const b=Math.min(depth-1,Math.floor((z+7.95+r+9.98)/pitch-.5));
  if(length+5*(b-a+1)>buf.length){const tmp=new Float32Array(buf.length*2);tmp.set(buf);buf=tmp}
  for(let k=a;k<=b;k++){
   buf[length++]=x;buf[length++]=y;buf[length++]=z;buf[length++]=r;buf[length++]=k;
  }
 });
 function upload(n){
  const slot=n%2;
  if(keys[slot]===n)return;
  length=0;collect(n);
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
   gl.drawArraysInstanced(gl.TRIANGLES,0,6,length/5);
   gl.disable(gl.BLEND);gl.blendEquation(gl.FUNC_ADD);
  }
  gl.enable(gl.DITHER);gl.bindVertexArray(null);gl.bindFramebuffer(gl.FRAMEBUFFER,null);
  keys[slot]=n;
 }
 return {upload,dim,depth,cols,rows,keys,fb,slices};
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
 const volume=cloudField(gl,program,setupBuffer,data.scene,data.ridges,data.parts);
 const obj=setupBuffer([3,3,3]),mass=setupBuffer([3,2]);
 let cloudCount=0,cloudFrame=-1;
 gl.useProgram(base.p);gl.pixelStorei(gl.UNPACK_ALIGNMENT,1);
 function texture(id,name,a,b,d,v){
  const tex=gl.createTexture(),t=d?gl.TEXTURE_3D:gl.TEXTURE_2D;
  gl.activeTexture(gl.TEXTURE0+id);gl.bindTexture(t,tex);
  for(const f of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER])gl.texParameteri(t,f,gl.LINEAR);
  for(const f of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T,gl.TEXTURE_WRAP_R])gl.texParameteri(t,f,id===1?gl.REPEAT:gl.CLAMP_TO_EDGE);
  if(d)gl.texImage3D(t,0,gl.R8,a,b,d,0,gl.RED,gl.UNSIGNED_BYTE,v);
  else gl.texImage2D(t,0,gl.RGBA,a,b,0,gl.RGBA,gl.UNSIGNED_BYTE,v);
  gl.uniform1i(base.loc[name],id);
 }
 let state=27461;
 const noise=new Uint8Array(64**3);for(let k=0;k<noise.length;k++){state=(Math.imul(state,1664525)+1013904223)>>>0;noise[k]=state>>>24}
 texture(0,'profile',226,421,0,data.profiles);texture(1,'noiseMap',64,64,64,noise);
 texture(4,'sections',166,367,0,data.hanging);
 gl.uniform1i(base.loc.probeCount,10);
 gl.uniform4f(base.loc.grid,volume.dim,volume.depth,volume.cols,volume.rows);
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
  if(flags&2){volume.upload(n);if(s>.00001&&n!==m)volume.upload(m)}
  gl.viewport(0,0,canvas.width,canvas.height);
  gl.bindVertexArray(null);gl.disable(gl.BLEND);gl.enable(gl.DEPTH_TEST);gl.depthMask(true);gl.depthFunc(gl.ALWAYS);
  const u=use(base);samples(n,m,s);
  const bands=data.scene.bands;
  gl.uniform3fv(u.band,bands[n].map((x,k)=>x+(bands[m][k]-x)*s));
  gl.uniform2f(u.res,canvas.width,canvas.height);gl.uniform1f(u.t,t/30);gl.uniform1f(u.tick,v);
  // Median edge estimates from seven views up to frame 520, then an
  // inferred continuation into the foreground obstruction.
  const edge=[293.5,290,284.8,280.4,277.3,275.2,271.6,268,263.1,257.8,252.3,246.9,240.4,235.6,233.1,229.4,224.8,218.1,212,207.5,203.2,199.4];
  const u0=Math.max(0,(t-310)*.1),k0=Math.min(Math.floor(u0),edge.length-2),frac=u0-k0;
  gl.uniform1f(u.crest,t<=520?edge[k0]+(edge[k0+1]-edge[k0])*frac:199.4-Math.min(95,(t-520)*.416));
  gl.uniform1f(u.blendN,s);gl.uniform1i(u.flags,flags);gl.uniform1f(u.stepSize,span/canvas.height);
  gl.drawArrays(gl.TRIANGLES,0,3);
  let mesh=rows.flatMap((row,k)=>build(row,k));
  for(let i=0;i<remnants.length;i++)bars(remnants[i],i,mesh);
  gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);
  if(mesh.length){
   const u=use(solid);gl.bindVertexArray(obj[0]);gl.bindBuffer(gl.ARRAY_BUFFER,obj[1]);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(mesh),gl.DYNAMIC_DRAW);
   if(flags){
    gl.depthMask(false);gl.depthFunc(gl.GREATER);gl.enable(gl.BLEND);gl.uniform1i(u.hidden,1);
    gl.drawArrays(gl.TRIANGLES,0,mesh.length/9);gl.disable(gl.BLEND);gl.depthMask(true);
   }
   gl.depthFunc(gl.LEQUAL);gl.uniform1i(u.hidden,0);gl.drawArrays(gl.TRIANGLES,0,mesh.length/9);
  }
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
   gl.uniform1f(u.phase,(t-h.ns[k])/2);gl.uniform1f(u.radius,Math.min(22,Math.max(2,canvas.height/span*1.51)));
   gl.depthMask(false);gl.enable(gl.BLEND);gl.depthFunc(gl.LEQUAL);gl.drawArrays(gl.POINTS,0,cloudCount);
  }
  gl.bindVertexArray(null);gl.depthMask(true);gl.disable(gl.BLEND);gl.disable(gl.DEPTH_TEST);
 }
 return {draw,gl,volume};
}
return {setup};
})();
