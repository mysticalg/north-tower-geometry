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
`;
const surfaceFS=`#version 300 es
`+common+`
precision highp sampler3D;
uniform float tick,t,blendN,stepSize;
uniform vec2 res;
uniform vec3 band;
uniform int flags;
uniform sampler2D profile;
uniform sampler3D noiseMap,sliceA,sliceB,fineSlice;
uniform bool fineMode;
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
 float spine=max(block(p.xy),max(-p.z,p.z-z));
 if(t>5.1)return spine;
 vec3 q=upper(p);
 float roof=max(block(q.xy),abs(q.z-26.6)-26.6);
 float antenna=max(length(q.xy)-mix(1.55,.61,smoothstep(71.,158.,q.z)),abs(q.z-108.)-55.);
 return min(spine,max(min(roof,antenna),(t-5.)*138.));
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
 float d=unionD(unionD(main,back,43.),tail,11.);
 if(d<36.)d-=detail((p-vec3(drift*4.,2.)*t)*.48)*33.;
 return d;
}
float dust(vec3 p){
 if(t<1.25)return 700.;
 float outside=max(length(p.xy)-max(68.,t*11.+46.),max(p.z-400.,band.z-61.-p.z));
 if(outside>14.)return outside;
 vec3 uvw=clamp((p/2.65+vec3(78.,78.,3.))/vec3(156.,156.,164.),vec3(.0035),vec3(.9965));
 float s=fineMode?textureLod(fineSlice,uvw,0.).r:mix(textureLod(sliceA,uvw,0.).r,textureLod(sliceB,uvw,0.).r,blendN);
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
vec3 normal(vec3 p,float h){
 const vec2 e=vec2(1.,-1.);
 return normalize(e.xyy*nearest(p+h*e.xyy)+e.yyx*nearest(p+h*e.yyx)+e.yxy*nearest(p+h*e.yxy)+e.xxx*nearest(p+h*e.xxx)+.00001);
}
void main(){
 vec2 screen=gl_FragCoord.xy/res*2.-1.;
 vec2 xy=(screen-offset)/scale;
 vec3 front=vec3(0.,0.,1.)*B;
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
   vec3 n=normal(p,h);
   float light=max(0.,dot(n,sun)),rim=1.-max(0.,dot(n,front));
   float ao=1.;
   vec3 search=normalize(n*.58+sun*.75);
   for(int j=1;j<=4;j++){
    float u=float(j*j)*1.22;
    float oc=nearest(p+search*u);
    ao-=.145*clamp(1.-oc/min(u,8.1),0.,1.);
   }
   float shadow=clamp(.33+.035*nearest(p+sun*20.)+.023*nearest(p+sun*45.),.22,1.);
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
   gl_FragDepth=clamp(.5-s/1800.,0.,1.);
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
void main(){vec3 q=B*(p-target);gl_Position=vec4(q.xy*scale+offset,-q.z/900.,1.);N=B*normal;C=tint;}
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
void main(){vec3 q=B*(p-target);a=mix(w.x,w.y,phase);gl_Position=vec4(q.xy*scale+offset,-q.z/900.,1.);gl_PointSize=radius*(.65+.48*a);}`;
const cloudFS=`#version 300 es
precision highp float;
in float a;
out vec4 color;
void main(){float d=length(gl_PointCoord-vec2(.5));if(d>.5)discard;color=vec4(mix(vec3(.26,.38,.46),vec3(.75,.83,.86),a),.39*a*(1.-smoothstep(.06,.5,d)));}`;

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
function fields(scene,ridge,parts){
 // Tie the northeast wake to the broad object's observed motion.
 scene.wake=[];
 for(let k=0;k<=95;k+=5){
  const q=parts.frames[k][0][0],p=plus(plus(q,q.slice(3,6),.52),q.slice(6),.85);
  scene.wake.push([(k+175)/30,...p,6.25+.014*k]);
 }
 const buffer=new Map(),pending=new Set(),sync=makeField(scene,ridge);
 let worker=null,last=0;
 try{
  const code=makeField.toString()+'\nlet fn;onmessage=({data:k})=>{if(typeof k!=="number"){fn=makeField(k.scene,k.ridge);return}const field=fn(k);postMessage([k,field],[field.buffer])}';
  const url=URL.createObjectURL(new Blob([code],{type:'text/javascript'}));
  worker=new Worker(url);URL.revokeObjectURL(url);
  worker.postMessage({scene,ridge});
  worker.onerror=()=>{worker.terminate();worker=null;pending.clear()};
  worker.onmessage=({data:[n,v]})=>{pending.delete(n);if(n>=last-1&&n<=last+7)buffer.set(n,v)};
 }catch(e){worker=null}
 return (n)=>{
  last=n;
  for(const k of buffer.keys())if(k<n-2||k>n+7)buffer.delete(k);
  if(worker&&pending.size<6)for(let k=n+1;k<=n+4&&k<=420;k++){
    if(!pending.has(k)&&!buffer.has(k)){pending.add(k);worker.postMessage(k)}
  }
  if(!buffer.has(n))buffer.set(n,sync(n));
  return buffer.get(n);
 }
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
 const src=fields(data.scene,data.ridges,data.parts),vols=[-1,-1],obj=setupBuffer([3,3,3]),mass=setupBuffer([3,2]);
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
 texture(2,'sliceA',156,156,164,null);texture(3,'sliceB',156,156,164,null);
 // Compute a denser volume for a paused sample away from the playback queue.
 // One texture is retained. A moving playhead cancels stale requests.
 let detailWorker=null,detailFrame=-1,desired=-1,working=-1,delay=0,allocated=false;
 try{
  if(gl.getParameter(gl.MAX_3D_TEXTURE_SIZE)>=328){
   texture(4,'fineSlice',1,1,1,null);
   const code=makeField.toString()+'\nlet solve;onmessage=({data:k})=>{if(typeof k!=="number"){solve=makeField(k.scene,k.ridge,2);return}const a=solve(k);postMessage([k,a],[a.buffer])}';
   const url=URL.createObjectURL(new Blob([code],{type:'text/javascript'}));
   detailWorker=new Worker(url);URL.revokeObjectURL(url);
   detailWorker.postMessage({scene:data.scene,ridge:data.ridges});
   detailWorker.onmessage=({data:[n,vol]})=>{
    working=-1;
    if(desired!==n){ask();return}
    gl.activeTexture(gl.TEXTURE4);
    if(!allocated){gl.texImage3D(gl.TEXTURE_3D,0,gl.R8,312,312,328,0,gl.RED,gl.UNSIGNED_BYTE,vol);allocated=true}
    else gl.texSubImage3D(gl.TEXTURE_3D,0,0,0,0,312,312,328,gl.RED,gl.UNSIGNED_BYTE,vol);
    detailFrame=n;invalidate();
   };
   detailWorker.onerror=()=>{detailWorker.terminate();detailWorker=null;working=-1};
  }else gl.uniform1i(base.loc.fineSlice,2);
 }catch(e){detailWorker=null;gl.uniform1i(base.loc.fineSlice,2)}
 function ask(){
  if(!detailWorker||desired<0||working>=0||detailFrame===desired)return;
  working=desired;detailWorker.postMessage(desired);
 }
 function upload(n){
  const k=n%2;if(vols[k]===n)return;
  const v=src(n);gl.activeTexture(gl.TEXTURE2+k);gl.texSubImage3D(gl.TEXTURE_3D,0,0,0,0,156,156,164,gl.RED,gl.UNSIGNED_BYTE,v);vols[k]=n;
 }
 function draw(opts){
  const {t,axes,scale,offset,target,flags,span,rows,remnants,veil}=opts;
  const use=prog=>{
   gl.useProgram(prog.p);const u=prog.loc;
   gl.uniformMatrix3fv(u.B,false,axes);gl.uniform2fv(u.scale,scale);gl.uniform2fv(u.offset,offset);gl.uniform3fv(u.target,target);
   return u;
  };
  gl.viewport(0,0,canvas.width,canvas.height);
  gl.bindVertexArray(null);gl.disable(gl.BLEND);gl.enable(gl.DEPTH_TEST);gl.depthMask(true);gl.depthFunc(gl.ALWAYS);
  const u=use(base),v=Math.min(t,420),n=Math.floor(v),m=Math.min(420,n+1),s=v-n;
  const goal=opts.precise&&(flags&2)&&s<.0001?n:-1;
  if(goal!==desired){desired=goal;clearTimeout(delay);if(goal>=0)delay=setTimeout(ask,115)}
  const detailed=goal>=0&&detailFrame===goal;
  gl.uniform1i(u.fineMode,detailed?1:0);
  if((flags&2)&&!detailed){upload(n);if(s>.0001&&n!==m)upload(m)}
  const bands=data.scene.bands;
  gl.uniform3fv(u.band,bands[n].map((x,k)=>x+(bands[m][k]-x)*s));
  gl.uniform2f(u.res,canvas.width,canvas.height);gl.uniform1f(u.t,v/30);gl.uniform1f(u.tick,v);
  gl.uniform1f(u.blendN,n%2?1-s:s);gl.uniform1i(u.flags,flags);gl.uniform1f(u.stepSize,span/canvas.height);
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
 return {draw,gl,get fineFrame(){return detailFrame}};
}
return {setup};
})();
