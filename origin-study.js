// Assembly views share the viewer's projection and clock. A dashed segment
// is an estimate. Only solid segments have image support at both ends.
const OriginStudy=(()=>{
 const active=()=>view===2&&chapter>=15;
 const wall=()=>view===2&&chapter===17;
 const ids={16:'upper',17:'I',18:'hat',19:'A'};
 const names={arm:'Outward arm',bright:'Bright piece',dark:'Dark piece',upper:'Upper section',lower:'Lower section'};
 const colors={arm:'#d7baff',bright:'#f6ecba',dark:'#c7b2fa',upper:'#ffc184',lower:'#79ddfd'};
 const open=()=>{const a=d.parts.assembly.panels[0];return prefs.floorA?a.alternative:prefs.coreA?a.core:a};
 const list=()=>chapter===19?[open()]:chapter===18?d.hat.tracks:chapter===16?[open(),...d.sections.sections,...d.posts]:
  chapter===17?[...d.parts.assembly.panels,...d.parts.assembly.edges,...d.parts.assembly.chips]:[];
 const current=()=>active()?list().find(a=>a.id===ids[chapter]):null;
 const label=a=>a.hat||a.edge||a.post?a.title:a.tr?names[a.id]:a.track?a.id:a.id+' · '+fragments[a.k][1];
 const ink=a=>a.tr?colors[a.id]:'#ffc07a';
 const seconds=n=>(n/30).toFixed(2)+' s';
 const interval=([a,b])=>a===b?a:a+'–'+b;
 function locationOf(a){
  if(a.hat)return 'Hat truss';
  if(a.open&&!a.box)return a.slab?'North floor strip':'Core · '+a.columns.slice().sort().join(' / ');
  if(a.box)return a.box.name+' · '+(a.box.cols[0]===a.box.cols[1]?'Line ':'Lines ')+interval(a.box.cols);
  return 'Core · Column '+a.column
 }
 const floors=a=>a.open?a.floors:a.hat?[106,'roof']:a.box?a.box.floors:[OriginFit.floor(a.lo),a.floor];
 const visible=a=>a.open&&!wall()||a.post||a.hat?prefs.structure:a.tr?prefs.falling&&prefs.structure:prefs.wallParts;
 const marker=(a,n)=>OriginFit.marker(d,a,n);
 const seen=(a,n)=>OriginFit.seen(d,a,n);
 function select(id,reset=true){
  const a=list().find(row=>row.id===id);
  if(!a)return;
  ids[chapter]=id;
  if(reset){
   pause();freeOrbit=false;resetCamera();cameraUI();
   if(a.open||a.tr||a.post||a.hat)prefs.structure=true;
   if(a.tr)prefs.falling=true;else if(a.box)prefs.wallParts=true;
   if(!Comparison.enabled&&!a.hat)az=a.open?-18:a.post?-17:a.tr?(id==='arm'?-28:id==='bright'?117:49):a.box.face*90+17;
   panel();invalidate()
  }
 }
 // North-up plan at a fixed scale for the entire selection. Cache the
 // projected path rather than re-running the pose solvers during playback.
 const plans=new WeakMap();
 function planFor(a){
  if(plans.has(a))return plans.get(a);
  const last=Math.ceil(a.landing().stop),points=[];
  let l=-31.41,r=31.41,b=-31.41,h=31.41;
  for(let n=0;n<=last;n++){
   const [x,y]=marker(a,n);
   l=Math.min(l,x);r=Math.max(r,x);b=Math.min(b,y);h=Math.max(h,y);
   points.push([x,y,seen(a,n)])
  }
  const size=Math.min(83/(r-l),78/(h-b));
  const xy=([x,y])=>[45+size*(x-.5*(l+r)),49-size*(y-.5*(b+h))];
  const layer=document.createElement('canvas');
  layer.width=layer.height=300;
  const g=layer.getContext('2d');g.scale(3,3);
  const [x,y]=xy([-31.41,31.41]),width=62.82*size;
  g.lineWidth=.75;g.strokeStyle='#83a5b9bb';g.fillStyle='#537f8b30';
  g.fillRect(x,y,width,width);g.strokeRect(x,y,width,width);
  g.strokeStyle='#a1dfd5';g.lineWidth=1.25;
  g.beginPath();g.moveTo(x,y);g.lineTo(x+width,y);g.stroke();
  g.font='600 8px system-ui';g.fillStyle='#a1dfd5';g.textAlign='center';
  g.fillText('N',93,10);
  g.fillStyle='#93abba';g.fillText('S',93,95);
  let detail=false;
  const stroke=()=>{
   g.strokeStyle=detail?'#a1eadc':'#ffbf79';
   g.setLineDash(detail?[]:[2.2,2]);g.lineWidth=1.3;g.stroke()
  };
  g.beginPath();g.moveTo(...xy(points[0]));
  for(let n=1;n<points.length;n++){
   const next=points[n][2]&&points[n-1][2];
   if(detail!==next){
    stroke();g.beginPath();g.moveTo(...xy(points[n-1]));detail=next
   }
   g.lineTo(...xy(points[n]))
  }
  stroke();g.setLineDash([]);
  const [a0,a1]=xy(points[0]),[b0,b1]=xy(points.at(-1));
  g.fillStyle='#cef1ee';g.fillRect(a0-1.9,a1-1.9,3.8,3.8);
  g.lineWidth=1.2;g.strokeStyle='#ffbf79';g.beginPath();
  g.moveTo(b0-2,b1-2);g.lineTo(b0+2,b1+2);g.moveTo(b0+2,b1-2);g.lineTo(b0-2,b1+2);g.stroke();
  const plan={layer,xy};plans.set(a,plan);return plan
 }
 function plot(a){
  const {layer,xy}=planFor(a),p=marker(a,t);
  const c=$('fitMap').getContext('2d');
  c.clearRect(0,0,300,300);c.drawImage(layer,0,0);
  const [x,y]=xy(p);
  c.beginPath();c.arc(3*x,3*y,10,0,2*Math.PI);
  c.fillStyle=ink(a);c.fill();c.strokeStyle='#101c23';c.lineWidth=4;c.stroke();
  const lo=Math.max(0,t-.5),hi=t+.5;
  const speed=Math.hypot(...FieldParts.diff(marker(a,hi),marker(a,lo)))*30/(hi-lo);
  const m=(v,a,b)=>Math.abs(v).toFixed(1)+' m '+(v>=0?a:b);
  const stats=$('fitStats').children;
  const rows=[p[2].toFixed(1)+' m high',speed.toFixed(1)+' m/s',m(p[0],'E','W'),m(p[1],'N','S')];
  rows.forEach((s,j)=>{if(stats[j].textContent!==s)stats[j].textContent=s})
 }
 function setup(){
  const a=current();
  $('fitBox').hidden=!a;
  if(!a)return;
  $('fitScores').hidden=!a.open;
  $('fitTitle').textContent=a.open?'Frame A · Origin':a.hat?'Estimated truss motion':'Estimated origin';
  $('frameOptions').hidden=!a.open||wall();
  if(a.open&&!wall()){
   for(const [kind,id] of [['wall','wallA'],['core','uprightA'],['floor','floorA']]){
    press($(id),a.kind===kind);
    $(id).onclick=()=>{
     prefs.floorA=kind==='floor';prefs.coreA=kind==='core';
     panel();invalidate()
    }
   }
  }
  const button=$('hatContext');
  button.hidden=!a.hat;press(button,prefs.hatContext);
  button.onclick=()=>{prefs.hatContext=!prefs.hatContext;panel();invalidate()};
  const menu=$('fitPiece');
  $('fitStats').replaceChildren(...Array.from({length:4},()=>document.createElement('b')));
  menu.hidden=chapter===19;menu.replaceChildren();
  const groups=new Map();
  for(const entry of list()){
   const key=entry.open?'Open frame':entry.hat?'Roof structure':entry.post?'Standing frame':entry.edge?'Trail edges':entry.tr?'Core':entry.track?(entry.track.ids.length>1?'Multiple views':'One view'):'Wall panels';
   if(!groups.has(key)){
    const group=document.createElement('optgroup');group.label=key;
    groups.set(key,group);menu.append(group)
   }
   groups.get(key).append(new Option(label(entry),entry.id));
  }
  menu.value=a.id;menu.onchange=()=>select(menu.value);
  const fs=floors(a);
  $('fitLocation').textContent=a.hat?'Floor 106 to the roof':locationOf(a)+' · '+(fs[0]===fs[1]?'F':'Floors ')+interval(fs);
  const landing=a.landing();
  const events=a.hat?[
   ['In place',0],['Last lower band',a.dual],['Last upper band',a.end],
   ['Estimated flex',a.fold],['Southward drift',300]
  ]:[['In place',0],['First motion',a.start]];
  if(a.open)events.push(['Turning',Math.round((a.start+a.join)/2)]);
  if(a.flat||a.post&&a.feature||a.long)events.push([a.long?'Turning at seat':'Bending',Math.round((a.bendAt+a.formed)*.5)]);
  if(a.tr&&a.free!==a.start)events.push(['Joint releases',a.free]);
  if(a.firstSeen!=null)events.push([a.edge?'Visible edge':'First track',a.firstSeen]);
  else if(a.edge)events.push(['Modelled edge',a.join]);
  else if(a.post)events.push(['Exposed frame',a.join]);
  events.push([a.hat?'First ground contact':a.post?'Tip settles':'Ground estimate',Math.ceil(landing.hit)]);
  const group=$('fitPoints');group.replaceChildren();
  for(const [name,tick] of events.sort((a,b)=>a[1]-b[1])){
   const button=document.createElement('button'),at=document.createElement('span');
   at.textContent=seconds(tick);button.dataset.n=tick;button.append(name,at);
   button.onclick=()=>{seek(tick);hidePanel()};
   group.append(button);
  }
  let note=a.post?(a.feature?a.feature+'. ':a.firstSeen==null?'Connected support with no separate tip track. ':'The solid path follows the tip while it is visible. '):a.flat?a.feature+(a.hinge?' near '+a.hinge[2].toFixed(1)+' m':'')+'. Estimated bend from '+seconds(a.bendAt)+' to '+seconds(a.formed)+'. ':
   a.long?'The pivot is near '+a.lo.toFixed(1)+' m on column '+a.column+'. The hidden end and release time are estimated. ':
   a.edge?a.firstSeen==null?'This edge is inferred from the cloud outline. ':'The visible edge guides the fit. Its backing piece is estimated. ':
   a.track&&a.track.ids.length===1?'Depth comes from a single view. ':a.tr&&!a.long?'The original bay is especially uncertain. ':'';
  $('fitNote').textContent=note+'Dashed paths show estimates.'+(a.post?'':' The ground projection assumes a clear fall.');
  if(a.open){
   const shape=a.box?'Five spandrels on the north face':a.slab?'A horizontal floor strip':'Two upright core bays';
   $('fitNote').textContent=shape+'. Estimated turn of '+Math.round(a.turn*180/Math.PI)+'° before the first track at '+seconds(a.join)+'. Member sizes stay fixed. The wall best fits 11 of 13 broad outlines. The origin is uncertain.'
  }
  if(a.hat)$('fitNote').textContent='The antenna gives an estimated tilt through 4.90 s. The dashed path continues the motion south at about 3 m/s initially. Contact and folding are estimates.';
  const file=a.hat?'estimated-hat.csv':'estimated-origins.csv';
  $('fitData').href='data/'+file;$('fitData').download=file
 }
 function camera(anchor,h,mobile){
  if(!active())return h;
  anchor[0]=anchor[1]=0;
  const a=current();
  if(a&&visible(a)){
   const q=marker(a,t);
   if(a.hat){
    const p=d.hat.tracks[0].marker(t);
    anchor[0]=p[0];anchor[1]=.65*p[1];
    return h+p[2]-shot()[6]
   }
   const home=marker(a,0),s=mobile||a.open?1:smooth((t-a.start)/54);
   anchor[0]=q[0]-home[0]*(1-s);
   anchor[1]=q[1]-home[1]*(1-s);
   h+=q[2]-shot()[6];
   if(a.post)h-=Math.min(22,.25*q[2]);
   if(a.tr&&a.long){
    const x=FallingSections.sample([a.tr],t,true)[0].x;
    for(let i=0;i<2;i++)anchor[i]+=s*a.length*.32*x[i];
    h+=a.length*.32*x[2]
   }
  }
  return h
 }
 function guides(){
  const a=current();
  if(prefs.guides){
   const lo=chapter===15||a?.hat?0:wall()?CoreLayout.z[68]:CoreLayout.z[56];
   const hi=chapter===15||a?.hat?417:wall()?CoreLayout.z[101]:CoreLayout.z[81];
   for(const z of [lo,hi]){
    const h=31.407;
    path([[-h,-h,z],[h,-h,z],[h,h,z],[-h,h,z],[-h,-h,z]],'#bddefa52',.85);
    for(const x of [-h,h])for(const y of [-h,h])if(z===lo)path([[x,y,z],[x,y,hi]],'#bddefa45',.8)
   }
   if(a?.hat&&visible(a)){
    const p=marker(a,t),z=p[2];
    const home=marker(a,0),ref=[home[0],home[1],z];
    ctx.setLineDash([3,5]);
    path([[home[0],home[1],0],home],'#bcdce797',1.25);
    ctx.setLineDash([]);
    if(Math.abs(p[1]-ref[1])>3){
     path([ref,p],'#b2f5eced',1.8);
     if(prefs.labels)labelAt(ref,'#a5e4df','Vertical',0,41)
    }
   }
   if(a?.open&&visible(a)&&t>a.start+7&&t<a.join+120){
    ctx.setLineDash([4,4]);
    for(const [p,q] of a.stockRails)path([OriginFit.point(a.home,p),OriginFit.point(a.home,q)],ink(a)+'ac',1.35);
    ctx.setLineDash([])
   }
   if(a?.box&&!a.open&&visible(a)){
    if(a.zone&&t<=a.formed+8){
     const m=FieldParts.basis(d.parts,t,a.k,a);
     const p=OriginFit.point(m,[...a.zone,0]),[x,y]=project(p);
     dot2(x,y,5.3,'#102427');
     dot2(x,y,3.6,'#8eeedc');
     if(prefs.labels&&t>=a.bendAt&&t<=a.formed)labelAt(p,'#8eeedc','Bend zone',x<px?65:-65,y>140?46:30)
    }
    const b=a.box,side=OriginFit.faces[b.face][1];
    const corner=(u,h)=>plus([b.p[0],b.p[1],h],side,u-b.u);
    ctx.setLineDash([4,4]);
    path([corner(b.a,b.lo),corner(b.a,b.hi),corner(b.b,b.hi),corner(b.b,b.lo),corner(b.a,b.lo)],ink(a)+'df',1.25);
    ctx.setLineDash([])
   }
  }
  if(!a||!visible(a))return;
  const pos=marker(a,t),col=ink(a);
  if(a.post){
   path(Spire.stations(d.spire,a.column,t),col+'d2',2.1)
  }else if(a.tr&&prefs.guides){
   const [,x,y]=CoreLayout.at(a.column);
   ctx.setLineDash([4,4]);
   path([[x,y,a.lo],[x,y,a.hi]],col+'97',1.4);
   ctx.setLineDash([]);
   if(a.long&&t<a.free+42){
    const row=FallingSections.sample([a.tr],t,true)[0];
    const heel=plus(row.p,row.x,a.length);
    const [sx,sy]=project(heel);
    dot2(sx,sy,4.4,'#162328');
    dot2(sx,sy,2.8,t<a.free?'#a2f2df':'#ffd474');
    if(prefs.labels&&t>=a.start&&t<a.free+12)labelAt(heel,'#a2f2df',t<a.free?'Pivot':'Released',sx<px?62:-62,35)
   }
  }
  if(prefs.traces){
   const last=Math.min(Math.floor(Math.max(t,a.start)+95),Math.ceil(a.landing().stop));
   let points=[],solid=false;
   const stroke=()=>{
    ctx.setLineDash(solid?[]:[5,5]);path(points,col+(solid?'ed':'bd'),1.55)
   };
   for(let n=Math.max(a.start,Math.floor(t-108));n<=last;n++){
    const next=seen(a,n-1)&&seen(a,n);
    if(next!==solid&&points.length){stroke();points=points.slice(-1)}
    solid=next;points.push(marker(a,n));
   }
   stroke();ctx.setLineDash([])
  }
  if(prefs.labels){
   const [x,y]=project(pos);
   const text=a.open?'Frame A':a.hat||a.tr||a.edge||a.post?label(a):a.track?a.id:'Panel '+a.id;
   labelAt(pos,col,text,(x<px?-1:1)*Math.min(100,W*.21),y>140?-38:45)
  }
 }
 function status(mobile){
  const a=current();
  if(!a)return prefs.structure?'47 core columns  /  Estimated motion':'Reconstructed frame off';
  plot(a);
  if(!visible(a))return a.open||a.hat||a.post||a.tr&&!prefs.structure?'Reconstructed frame off':a.tr?'Falling sections off':'Wall panels off';
  let state=t<a.start?'In place':a.hat?t<=a.end?'From antenna tilt':t<a.fold?'Estimated descent':t<a.landing().hit?'Estimated flex':t<a.landing().stop?'Ground contact estimate':'Estimated rest':a.post?t>=a.landing().hit?'Estimated rest':a.seen(Math.round(t))?'Tip track':'Estimated motion':
   t<a.join?a.open?'Turning':a.flat&&t>=a.bendAt&&t<a.formed?'Bending':a.tr&&a.long&&t<a.free?'Turning at joint':'Estimated release':
   t>a.end?t>=a.landing().stop?'Estimated rest':t>=a.landing().hit?'Ground contact estimate':'Estimated descent':
   seen(a,Math.round(t))?a.edge?'Visible edge':'Image track':'Inferred motion';
  const buttons=Array.from($('fitPoints').children);
  const i=buttons.findLastIndex(b=>t>=Number(b.dataset.n));
  for(const [j,b] of buttons.entries())if(b.ariaCurrent!==String(i===j))b.ariaCurrent=String(i===j);
  if(a.hat){
   const shift=marker(a,0)[1]-marker(a,t)[1];
   return (mobile?'':label(a)+'  /  ')+state+(Math.abs(shift)<.05?'':'  /  '+Math.abs(shift).toFixed(1)+' m '+(shift>0?'south':'north'))
  }
  return mobile?a.id+' · '+state:label(a)+'  /  '+state+'  /  Estimated '+locationOf(a).toLowerCase()
 }
 return {active,wall,current,select,setup,camera,guides,status,marker,seen}
})();
