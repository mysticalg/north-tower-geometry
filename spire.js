// Moving, open remnant geometry. Five deforming centrelines carry the
// profile. The strips between them and the continuation below the visible
// silhouette are illustrations. See data/spire.csv for the extra fits.
const Spire=(()=>{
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
 function members(levels){
  const data=[];
  let seed=35874831;
  const random=()=>{seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed/4294967296};
  const rnd=(a,b)=>a+random()*(b-a);
  const index=(i,h)=>{
   let k=0;while(k+2<levels.length&&h<levels[k+1])++k;
   return i*levels.length+k+Math.max(0,Math.min(.9999,(levels[k]-h)/(levels[k]-levels[k+1])));
  };
  // A joint stores two samples on the centrelines, a weight, and a 3D offset.
  const p=(i,h,x=0,y=0,z=0,j=i,f=0)=>[index(i,h),index(j,h),f,x,y,z];
  const offset=(p,x=0,y=0,z=0)=>[p[0],p[1],p[2],p[3]+x,p[4]+y,p[5]+z];
  const dark=[.4,.48,.56],steel=[.62,.69,.74],weather=[.61,.59,.55],edge=[.79,.81,.78];
  const main=[.96,.74,.52],short=[.48,.8,.9],upright=[.68,.83,.67],inside=[.84,.78,.61],side=[.77,.69,.81];
  const height=j=>{
   const k=Math.floor(j),a=k%levels.length;
   return levels[a]+(levels[a+1]-levels[a])*(j-k);
  };
  function rod(a,b,w,d,c,tw=0){
   // Keep the reference height with the moving material, including
   // after a member bends over or drops below the initial tip.
   data.push(...a,...b,w,d,tw,...c,height(a[0]),height(b[0]),Math.floor(a[0]/levels.length));
  }
  function line(verts,w,d,col,tw=0){
   for(let i=1;i<verts.length;i++)rod(verts[i-1],verts[i],w,d,col,tw);
  }
  // Broken plates hang at intervals from a long, narrow ridge in the
  // supplied close view. They share its motion all the way down.
  function shaft(i,top,base,width,col){
   const levels0=[top,...levels.filter(x=>x<top&&x>base),base];
   let last=p(i,top);
   for(let k=1;k<levels0.length;k++){
    const h=levels0[k],v=p(i,h),w=width*(1+.2*Math.max(0,Math.min(1,(222-h)/21)));
    rod(last,v,w,w*.86,col,.07);
    const a=offset(last,-.48*w,-.17*w),b=offset(v,-.48*w,-.17*w);
    rod(a,b,w*.12,w*.97,edge,.07);
    last=v;
   }
  }
  shaft(0,285,2,.57,main);shaft(1,241,4,.45,short);
  shaft(2,241,11,.5,upright);shaft(3,230,8,.58,inside);shaft(4,219,5,.43,side);
  // Paired seams and sheared narrow flanges on the tip.
  for(const [z,drop,dx,dy] of [[282.3,4.1,-.81,-.22],[279.1,7.5,-1.0,-.46],[276,3.6,-1.13,.04],[274.5,5.9,-1.43,.2],
    [272.6,9,-.65,.5],[271.2,2.6,-.6,-.98],[269.1,3.8,.43,-.49],[266.2,4.8,-.86,.12],
    [262.5,2.5,-.47,.1],[258.2,5.4,-.9,.3],[255.2,5.5,-1.46,.48],[253.9,7.5,-1.06,-.38],
    [252.8,4.5,.42,-.44],[249.4,2.7,-.34,-.45],[246.9,3.6,-.68,.02],[243.9,4.5,.31,-.62]]){
   line([p(0,z),p(0,z-drop*.39,dx*.65,dy*.26),p(0,z-drop,dx,dy)],rnd(.09,.17),.18,steel,rnd(-.5,.5));
  }
  // A narrow open side frame. Seen almost edge-on from the north.
  for(const [h,w]of [[240.3,.48],[239.1,.29],[233.2,.18],[228,.36],[224.1,.38],[219.6,.37]]){
   rod(p(0,h),p(2,h,rnd(-.35,.38),0,rnd(-.28,.47)),w,w*.82,steel);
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
  // The supporting mass has distinct outer sheets, broken ends, deep
  // recesses and open lower bays. Irregular strips are anchored to the
  // same rails each frame, including while reversing the time slider.
  const bands=[
   [0,2,234,1.1,10],[2,3,227,.88,9],[0,3,227,1.36,14],[1,3,220,1.,9],
   [1,0,219,1.45,11],[4,1,198,1.47,8],[4,3,200,2.1,6],[2,1,217,1.05,7]
  ];
  const palette=[steel,dark,weather,steel,edge,dark,weather];
  const pick=()=>palette[Math.floor(random()*palette.length)];
  for(const [i,j,top,spread,count] of bands){
   const mid=(h,u,x,y)=>p(i,h,x,y,0,j,u);
   for(let k=0;k<count;k++){
    const u=(k+random())/count;
    const start=top-rnd(.8,10.2)-u*(i===0?3:0),thick=rnd(.24,.65),c=pick();
    const x=rnd(-spread,spread),y=rnd(-spread,spread),twist=rnd(-1.1,1.1);
    let last=mid(start,u,x,y),z=start;
    const end=(k%3===0)?rnd(1,50):rnd(65,157);
    while(z>end){
     const f=Math.min(1,Math.max(0,(start-z)/36)),len=z>158?rnd(3.3,7.8):rnd(7.,13.);
     const v=mid(z-len,u,x+rnd(-.4,.4)+.71*f*x,y+rnd(-.48,.44)+.96*f*y);
     rod(last,v,thick,thick*(k%4===2?1.65:.84),c,twist+f*.74);
     if(z>142&&random()<.72){
      const knee=mid(z-rnd(1.,3.4),Math.min(1,u+.17),x*.9,y*.47);
      rod(last,knee,rnd(.18,.5),rnd(.12,.31),pick(),-.27);
      if(random()<.7)rod(knee,v,rnd(.14,.24),rnd(.13,.48),steel,.42);
     }
     if(z>139&&random()<.57){
      const a=rnd(-1.5,1.5),b=rnd(-1.35,1.35),bend=offset(last,a*.57,b*.57,rnd(-2.,.35));
      rod(last,bend,.12,rnd(.13,.3),steel);
      rod(bend,offset(bend,a,b,rnd(-4.,.6)),rnd(.08,.18),.14,pick());
     }
     last=v;z-=len;
    }
   }
   for(let k=0;k<23;k++){
    const z=top-rnd(6.5,73.),u=rnd(.01,.85),x=rnd(-1.,1.),y=rnd(-1.2,1.2);
    const side=mid(z,u,x,y),q=mid(z+rnd(-4.,2.),u+.14,x*.86,y*.7);
    rod(side,q,rnd(.17,.42),rnd(.15,.32),pick());
   }
  }
  // Short hanging cross-members and folded material across the visible
  // break. The middle opening remains clear above the inner upright.
  for(let k=0;k<97;k++){
   const h=rnd(194,226),u=rnd(0,.96),i=k%2?0:2;
   const edge=p(i,h,rnd(-.4,.4),rnd(-.9,.9),0,3,u);
   const corner=p(i,h-rnd(.4,2.2),rnd(-.6,.6),rnd(-1.,1.),0,3,Math.min(1.,u+.35));
   rod(edge,corner,rnd(.28,.74),rnd(.24,.52),pick(),rnd(-1.1,1.1));
   rod(corner,offset(corner,rnd(-.9,.9),rnd(-1.,1.),-rnd(.5,3.1)),.13,rnd(.13,.52),pick());
  }
  for(let i=0;i<5;i++){
   const h=[240.5,222.,241.,226.,206.5][i];
   for(let k=0;k<(i===0||i===2?81:31);k++){
    const z=h-rnd(0.,i===0||i===2?85:50),a=rnd(-Math.PI,Math.PI),l=rnd(.37,2.22),x=Math.cos(a)*l,y=Math.sin(a)*l;
    const v=p(i,z-rnd(.1,1.95),.68*x,.53*y);
    rod(p(i,z),v,.14,rnd(.13,.36),pick());
    rod(v,p(i,z-rnd(1.3,4.4),x,y),.13,rnd(.09,.23),pick());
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
  return new Float32Array(data);
 }
 function mount(gl,program,setup,common,d){
  const {levels,frames,first,last}=d;
  const vertex='#version 300 es\n'+common+`
  layout(location=0) in vec3 jointA;
  layout(location=1) in vec3 shiftA;
  layout(location=2) in vec3 jointB;
  layout(location=3) in vec3 shiftB;
  layout(location=4) in vec3 size;
  layout(location=5) in vec3 tint;
  layout(location=6) in vec3 material;
  uniform vec3 axis[${levels.length*5}];
  out vec3 N,C,world;
  out vec3 samplePoint;
  vec3 at(float v){int k=int(v);return mix(axis[k],axis[k+1],fract(v));}
  vec3 joint(vec3 j){return mix(at(j.x),at(j.y),j.z);}
  void main(){
   vec3 a=joint(jointA)+shiftA,b=joint(jointB)+shiftB;
   vec3 t=b-a;float len=max(length(t),.005);t/=len;
   vec3 q=vec3(cos(size.z),sin(size.z),0.);
   if(abs(dot(q,t))>.96)q=vec3(0.,0.,1.);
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
    float top=1.-smoothstep(.1,.6,abs(samplePoint.y-1.));
    float lip=top*smoothstep(232.,240.7,h);
    float high=smoothstep(236.,268.,h);
    float seam=samplePoint.z;
    vec3 sun=B*normalize(vec3(.557,.296,.776));
    float sky=.23+.52*max(0.,dot(n,sun))+.10*(1.-abs(n.z));
    float gleam=pow(max(0.,dot(n,normalize(sun+vec3(0.,0.,1.)))),23.);
    float flank=mix(.56,1.13,seam)*(.83+.155*sin(h*1.48+seam*5.3));
    float steel=dot(C,vec3(.24,.56,.20))*flank;
    float murk=.34+.31*high+.20*(1.-smoothstep(167.,224.,depth));
    vec3 gray=vec3(.24,.27,.30);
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
   }
   float reveal=smoothstep(380.,393.,time);
   float tail=1.-smoothstep(962.,979.,time);
   float low=mix(26.,153.,inspection);
   float alpha=persistent?1.:smoothstep(low-29.,low+24.,depth)*reveal*tail;
   if(alpha<.004)discard;
   color=vec4(c,alpha);
  }`;
  const p=program(vertex,fragment);
  const [vao,buffer]=setup([3,3,3,3,3,3,3]);
  const data=members(levels),a=new Float32Array(frames[0].length);
  gl.bindVertexArray(vao);gl.bindBuffer(gl.ARRAY_BUFFER,buffer);gl.bufferData(gl.ARRAY_BUFFER,data,gl.STATIC_DRAW);
  for(let k=0;k<7;k++)gl.vertexAttribDivisor(k,1);
  gl.bindVertexArray(null);
  return function draw(t,inspection,use,persistent){
   if(!persistent&&(t<first||t>last+.999))return;
   const idx=Math.max(0,Math.min(t,last)-first),i=Math.floor(idx),u=idx-i;
   const left=frames[i],right=frames[Math.min(i+1,frames.length-1)];
   for(let k=0;k<a.length;k++)a[k]=(left[k]+u*(right[k]-left[k]))*.01;
   const loc=use(p);
   // The first fitted frame stays inside the tower. Continue the last
   // resolved descent only in the overview, settling each joint at grade.
   if(persistent&&t>last){
    const dt=(t-last)/30;
    const speed=(frames.at(-9)[2]-frames.at(-1)[2])*.01*30/8;
    for(let k=2;k<a.length;k+=3)a[k]=Math.max(.35,a[k]-dt*(speed+4.905*dt));
   }
   gl.uniform1i(loc.persistent,persistent?1:0);
   gl.uniform3fv(loc['axis[0]'],a);gl.uniform1f(loc.time,t);gl.uniform1f(loc.inspection,inspection?1:0);
   gl.enable(gl.BLEND);gl.depthFunc(gl.LEQUAL);
   gl.bindVertexArray(vao);
   gl.drawArraysInstanced(gl.TRIANGLES,0,36,data.length/21);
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

 return {decode,mount,dust};
})();
