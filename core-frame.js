// Complement the observed northern frame with the remaining column intervals.
// core-stock.json contains profile changes [floor,width,depth] and the HA
// joints and members [a,b,width,depth,area] in mm and mm² from Tower A.
// Regular storey ties and all motion behind the dust are reconstruction aids.
const CoreFrame=(()=>{
 function build(stock,sections,open){
  // The same GPU buffer serves the upright and horizontal hypotheses.
  // Reserve only the exact posts and ties assigned to A. The horizontal
  // alternative restores these spans rather than leaving a hole.
  const bay=new Map((open?.cuts||[]).map(row=>[row.column,row]));
  const inside=(id,h)=>{const q=bay.get(id);return !!q&&h>=q.lo&&h<=q.hi};
  const data=[],cuts=new Map(),z=CoreLayout.z;
  const rod=(a,b,w,d,kind,wait=0)=>{
   const len=Math.hypot(b[0]-a[0],b[1]-a[1],b[2]-a[2]);
   if(len>.005)data.push(...a,...b,w,d,kind,wait)
  };
  const rows=[];
  for(const [id,x,y] of CoreLayout.plan){
   const base=Spire.tops[id]||0,sec=sections.find(s=>s.column===id);
   const spans=sec?[[base,sec.lo,sections.indexOf(sec)+1],[sec.hi,z[106],0]]:[[base,z[106],0]];
   cuts.set(id,spans);
   const dims=stock.columns[id];
   for(const [lo,hi,wait] of spans){
    let a=lo,index=0;
    for(let f=2;f<=106&&a<hi;f++){
     if(z[f]<=lo)continue;
     while(index+1<dims.length&&dims[index+1][0]<f)index++;
     const [,w,d]=dims[index],b=Math.min(z[f],hi);
     rod([x,y,a],[x,y,b],.001*w,.001*d,inside(id,.5*(a+b))?4:0,wait);
     a=b
    }
   }
   (rows[Math.floor(id/100)-5]??=[]).push([id,x,y])
  }
  const columnCount=data.length/10;
  // Nearest neighbours within a row and across the six core rows.
  // Skip ties wholly inside the independently articulated surviving mesh.
  function tie(a,b){
   for(let f=2;f<=106;f++){
    const h=z[f]-.26;
    if(h<=Math.min(Spire.tops[a[0]]||0,Spire.tops[b[0]]||0))continue;
    const plant=f===42||f===43||f===75||f===76||f===106;
    const w=plant?.29:.18,d=plant?.56:.31;
    const A=[a[1],a[2],h],B=[b[1],b[2],h];
    // A few short floor connections remain on the leaning supports.
    // Split the original tie instead of adding a second overlapping bar.
    const hook=(q,p,r)=>{
     const i=sections.findIndex(s=>q[0]===s.column&&h<s.lo&&h>(Spire.tops[q[0]]||0));
     if(i<0||f<12||(f+q[0])%3===0)return p;
     const u=.18+.055*((f+q[0])%4),k=FieldParts.blend(p,r,u);
     rod(p,k,w,d,3,i+1);
     return k
    };
    rod(hook(a,A,B),hook(b,B,A),w,d,inside(a[0],z[f])&&inside(b[0],z[f])?5:1)
   }
  }
  rows.forEach((row,i)=>row.forEach((a,j)=>{
   if(j)tie(row[j-1],a);
   if(!i)return;
   const b=rows[i-1].reduce((p,q)=>Math.abs(p[1]-a[1])<Math.abs(q[1]-a[1])?p:q);
   if(Math.abs(a[1]-b[1])<3.3)tie(a,b)
  }));
  const joints=stock.joints.map(p=>p.map(x=>.001*x));
  for(const [a,b,w,d] of stock.hat)rod(joints[a],joints[b],.001*w,.001*d,2);
  return {data:new Float32Array(data),cuts,columnCount}
 }
 function mount(gl,program,setup,common,d){
  const vertex='#version 300 es\n'+common+`
  layout(location=0) in vec3 A;
  layout(location=1) in vec3 D;
  layout(location=2) in vec4 section;
  uniform vec3 roof;
  uniform mat3 tilt;
  uniform float front,time,focusHat,openBay,top;
  uniform vec4 heel[5];
  uniform vec4 root[5];
  uniform float seat[5];
  out vec3 normal;
  out float tone;
  // Attached steel follows the measured block tilt. Transfer each level to
  // the descending front as the tilted block becomes obscured. The short
  // compression zone lets adjacent levels fold in sequence. Only the five
  // inferred heels retain support beyond the passage of the broad front.
  vec3 moveJoint(vec3 p){
   if(section.z==2.)return p; // Updated joint positions in the dynamic buffer.
   float t=time,h=p.z;
   float slot=.11*p.x+.09*p.y;
   float phase=.128*h+slot;
   if(h<.001)return p;
   float base=1.04+.011*h+.46*sin(.079*h+slot);
   float wave=front+smoothstep(90.,177.,t)*(1.52*sin(slot)+.09*p.y);
   float depth=max(0.,h-wave),k=smoothstep(0.,27.,depth);
   if(section.w>0.){
    int j=int(section.w)-1;
    vec4 r=root[j],q=heel[j];
    float age=clamp(r.w,0.,10.);
    float u=clamp((h-r.z)/(q.w-r.z),0.,1.);
    float drop=4.905*age*age;
    vec2 offset=p.xy-A.xy;
    // This is the same endpoint used by the fitted piece. While attached
    // it can lean outward, but it cannot slide off the top of its post.
    p.xy+=mix(r.xy,q.xy,u);
    p.z+=mix(seat[j],q.z,u);
    p.xy+=min(1.,age*.36)*vec2(.075*p.x+1.68*age,.10*p.y-.77*age)*min(1.,h/65.);
    p.z=max(base,p.z-drop);
    if(section.z>2.5){
     float deflect=k*(.47+.82*sin(phase));
     p.z=max(base,p.z-length(offset)*sin(deflect));
     p.xy+=offset*(cos(deflect)-1.);
    }
    return p;
   }
   // Through loss of the antenna, the top joints share the rigid pose
   // of the lower truss nodes. Transfer the shortening to the storeys
   // passing the moving front. Use one continuous field on both sides
   // of the old handoff instead of letting adjacent floors separate.
   vec3 cap=roof+tilt*vec3(p.xy,h-417.);
   cap=mix(p,cap,smoothstep(0.,6.,t));
   float engaged=smoothstep(0.,max(6.,top-wave),depth);
   vec3 carried=mix(p,cap,engaged);
   float ceiling=cap.z+(top-h)*tilt[2].z;
   float clampZ=min(wave,ceiling);
   carried.z=min(h,max(cap.z,clampZ+.12*max(0.,ceiling-clampZ)*engaged));
   float blend=smoothstep(108.+39.*smoothstep(355.,top,h),188.,t);
   // Older folded levels move behind the front. Limit the depth of
   // this layer so an expanding vertical stack does not outrun the
   // truss. Lateral spread accumulates with drop, independently of fps.
   float fall=smoothstep(0.,max(h,1.),depth);
   float layer=.028*depth+4.48*(1.-exp(-.205*depth));
   float roll=sin(phase*.48)+.55*sin(.031*h-.14*p.y);
   vec3 bank=p;
   bank.z=min(h,max(base,wave+layer+1.5*k*roll));
   bank.xy+=k*vec2(.17*p.x+.016*h*sin(slot),.19*p.y-.024*h)
     +fall*vec2(6.8*sin(.049*h+slot),6.1*cos(.042*h-slot))
     +k*vec2(1.55*cos(.55*phase),1.69*sin(.061*h-slot));
   return mix(carried,bank,blend);
  }
  void main(){
   if((focusHat>1.5&&section.z!=2.)||(openBay>.5&&section.z>3.5)){gl_Position=vec4(2.,0.,0.,1.);return;}
   vec3 a=moveJoint(A),b=moveJoint(D);
   vec3 p=.5*(a+b),d=b-a;
   float L=length(D-A),len=length(d);
   // A shortened upright still meets the same floor joints. Construct a
   // knee perpendicular to the chord and draw two equal half-lengths.
   // For a separating span keep the lower seat and let its top pull free.
   if(section.z<.5||section.z==4.){
    float k=dot(A.xy,vec2(.62,.37))+.34*A.z;
    vec3 face=vec3(cos(k),sin(k),0.);
    vec3 axis=len>.0001?d/len:vec3(0.,0.,1.);
    vec3 bow=face-axis*dot(axis,face);
    if(length(bow)<.001)bow=vec3(-axis.y,axis.x,0.);
    vec3 mid=a+.5*min(len,L)*axis+.5*sqrt(max(0.,L*L-len*len))*normalize(bow);
    if(gl_VertexID<36)b=mid;
    else{b=a+min(L,len)*axis;a=mid;}
    p=.5*(a+b);d=b-a;L*=.5;
   }
   vec3 z=length(d)>.0001?normalize(d):normalize(D-A);
   p.z=max(p.z,.5*L*abs(z.z)+.5*max(section.x,section.y)*length(z.xy));
   vec3 guide=abs(z.x)<.95?vec3(1.,0.,0.):vec3(0.,1.,0.);
   if(section.z>.5&&section.z!=4.&&length(z.xy)>.03)guide=vec3(-z.y,z.x,0.);
   vec3 y=normalize(cross(z,guide)),x=cross(y,z);
   int side=(gl_VertexID%36)/6,j=gl_VertexID%6;
   float s=(j==1||j==4||j==5)?1.:-1.,r=(j==2||j==3||j==5)?1.:-1.;
   float q=(side%2==0)?1.:-1.;
   vec3 u=x*section.x*.5,v=y*section.y*.5,w=z*(.5*L+.002);
   if(side<2){p+=q*u+s*v+r*w;normal=x*q;}
   else if(side<4){p+=q*v+s*u+r*w;normal=y*q;}
   else{p+=q*w+s*u+r*v;normal=z*q;}
   tone=section.z==1.||section.z==5.?.68:section.z==2.?.90:1.;
   if(focusHat>.5)tone=section.z==2.?-1.:.56*tone;
   gl_Position=project(B*(p-target));
  }`;
  const fragment=`#version 300 es
  precision highp float;
  in vec3 normal;
  in float tone;
  uniform mat3 B;
  uniform float inspection;
  out vec4 color;
  void main(){
   vec3 light=normalize(vec3(.55,.34,.77));
   vec3 n=normalize(normal);
   float shine=.38+.46*max(0.,dot(n,light))+.17*abs((B*n).z);
   vec3 paint=mix(vec3(.49,.52,.56),vec3(.58,.70,.79),inspection);
   if(tone<0.)paint=vec3(1.,.69,.34);
   color=vec4(paint*abs(tone)*shine,1.);
  }`;
  const shader=program(vertex,fragment),[vao,buffer]=setup([3,3,4]);
  const sections=d.sections.sections,heels=new Float32Array(20),roots=new Float32Array(20),seats=new Float32Array(5);
  const open=d.parts.assembly.panels[0].core;
  const {data,columnCount}=build(d.stock,sections,open);
  const hat=data.subarray(data.length-d.stock.hat.length*10);
  let last=-1;
  gl.bindVertexArray(vao);gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
  gl.bufferData(gl.ARRAY_BUFFER,data,gl.DYNAMIC_DRAW);
  for(let k=0;k<3;k++)gl.vertexAttribDivisor(k,1);
  gl.bindVertexArray(null);
  return (t,inspection,use,mast,front,focusHat,openBay)=>{
   if(last!==t){
    d.hat.write(t,hat);
    gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
    gl.bufferSubData(gl.ARRAY_BUFFER,hat.byteOffset,hat);
    last=t
   }
   const loc=use(shader),a=mast.axes;
   gl.uniform1f(loc.focusHat,focusHat);
   gl.uniform1f(loc.openBay,openBay?1:0);
   gl.uniform1f(loc.top,CoreLayout.z[106]);
   gl.uniformMatrix3fv(loc.tilt,false,[a[0],a[3],a[6],a[1],a[4],a[7],a[2],a[5],a[8]]);
   gl.uniform3fv(loc.roof,mast.roof);
   for(let j=0;j<sections.length;j++){
    const sec=sections[j],base=Spire.tops[sec.column]||0;
    heels.set(sec.support(t),4*j);
    const [,x,y]=CoreLayout.at(sec.column);
    const foot=base?Spire.tip(d.spire,sec.column,Math.min(t,sec.free)):[x,y,0];
    roots.set([foot[0]-x,foot[1]-y,base,(t-sec.free)/30],4*j);
    seats[j]=foot[2]-base
   }
   gl.uniform1fv(loc['seat[0]'],seats);
   gl.uniform4fv(loc['heel[0]'],heels);gl.uniform4fv(loc['root[0]'],roots);
   gl.uniform1f(loc.front,front-Math.max(0,t-420)*44/30);
   gl.uniform1f(loc.time,t);gl.uniform1f(loc.inspection,inspection?1:0);
   gl.depthFunc(gl.LEQUAL);gl.bindVertexArray(vao);
   gl.drawArraysInstanced(gl.TRIANGLES,0,36,data.length/10);
   if(focusHat!==2)gl.drawArraysInstanced(gl.TRIANGLES,36,36,columnCount);
   gl.bindVertexArray(null)
  }
 }
 // A light plan reference in the assembly study. Cut out each reserved
 // footprint so there is no second panel underneath the coloured piece.
 function reference(gl,program,setup,common,boxes){
  const lines=[];
  for(let j=0;j<4;j++){
   const [,u,n]=OriginFit.faces[j],slots=boxes.filter(q=>q.face===j);
   const emit=(x,h)=>lines.push(n[0]*31.4071+u[0]*x,n[1]*31.4071+u[1]*x,h);
   function intervals(l,r,omit,line){
    for(const [a,b] of omit.sort((p,q)=>p[0]-q[0])){
     if(a>=r)break;
     if(a>l){line(l);line(a)}
     l=Math.max(l,b)
    }
    if(l<r){line(l);line(r)}
   }
   for(let k=-29;k<=29;k++){
    const x=1.016*k;
    intervals(CoreLayout.z[52],CoreLayout.z[106],slots.filter(b=>x>b.a-.2&&x<b.b+.2)
     .map(b=>[b.lo-.07,b.hi+.07]),h=>emit(x,h))
   }
   for(let k=52;k<=106;k++){
    const h=CoreLayout.z[k];
    intervals(-29.464,29.464,slots.filter(b=>h>b.lo-.16&&h<b.hi+.16)
     .map(b=>[b.a-.07,b.b+.07]),x=>emit(x,h))
   }
  }
  const shader=program('#version 300 es\n'+common+`
   layout(location=0) in vec3 position;
   void main(){gl_Position=project(B*(position-target));}`,
   `#version 300 es
   precision highp float;
   out vec4 color;
   void main(){color=vec4(.55,.73,.8,.165);}`);
  const [vao,buffer]=setup([3]);
  gl.bindVertexArray(vao);gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
  gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(lines),gl.STATIC_DRAW);
  gl.bindVertexArray(null);
  return use=>{
   use(shader);gl.bindVertexArray(vao);
   gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);
   gl.enable(gl.BLEND);gl.depthMask(false);gl.depthFunc(gl.LEQUAL);
   gl.drawArrays(gl.LINES,0,lines.length/3);
   gl.depthMask(true);gl.disable(gl.BLEND);gl.bindVertexArray(null)
  }
 }
 return {build,mount,reference}
})();
