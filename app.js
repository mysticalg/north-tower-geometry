'use strict';
const $=id=>document.getElementById(id), all=q=>Array.from(document.querySelectorAll(q));
const {plus,diff:sub,blend,scale:mul,dot,unit,cross,read,center}=FieldParts;
const clamp=(v,a,b)=>Math.min(b,Math.max(a,v)),smooth=t=>{let a=clamp(t,0,1);return a*a*(3-2*a)},deg=Math.PI/180;
const colors=['#88e8d7','#d3afff','#ffbb76','#6ad9ee','#b4e7a7','#d7baff','#fbe39c','#efb7df'],label=['A','B','Tall upright','Short upright','Frame edge','Outward arm','Inner upright','Side prong'];
const fragments=[
 ['frame','Open frame',colors[0]],['small','Turning piece',colors[1]],
 ['rails','Low rails','#ff9b7d'],['panelD','Split panel','#81caff'],
 ['stripE','Thin strip','#f9d76b'],['edgeF','Turning edge','#ffa6d5'],
 ['frameG','Crossbars','#adf382'],['curveH','Curved panel','#ffc090'],
 ['gridI','Broad grid','#94d9ff'],['edgeJ','Wide dark edge','#ffbf7f'],
 ['tipK','Diagonal tip','#bbe9ff'],['tipL','Lower tip','#fff1bb'],
 ['tipM','Second edge','#cfea9f'],['lipN','Turning rim','#fcb05a']
];
const partID=i=>String.fromCharCode(65+i);
// Keep the angle and scale identical when stepping between the three north views.
const northShot=(name,n)=>[name,n,-16.65,-5.61,226,0,236,'north'];
const leadStart=-1508;
const pages=[
 {title:'Study moments',interval:[leadStart,3600],home:2,
  shots:[['Upper puff',93,4,-4,116,-12,375],['Façade puffs',154,-12,-6,122,0,294],['Falling trails',240,-20,-5,373,0,274],['Lower cloud',344,-43,8,437,0,175],['Exposed sections',785,-7.6,-14,198,0,222],['Final descent',950,14,-4,165,0,244],['Antenna tilt',82,32,-5,209,0,450],
   ['Hanging puffs',252,23.4,-7.2,153,0,353],['Chimney',448,23.4,-7.2,526,0,322],['Downwind plume',900,30,2,1320,0,486],['Ground front',856,-12.09,-.13,405,0,145],['Descending fork',374,-12.09,-.13,154,0,244],['River skyline',803,-120.7,-6.06,438,38,175],['Street sightline',785,-7.6,-13.65,228,-3,199],
   ['Early jets',128,-27.55,-24.3,98,0,320],['North face puff',268,-23.48,-9.68,42,-5,0],
   ['Wall glow',99,-3.91,-13.36,75,0,342],['West face puff',272,-23.48,-9.68,55,0,204],
   ['Jets in profile',122,60,-14,70,0,316],['Outer tip',409,-46.88,-7,125,0,231],
   ['East arc',380,54.31,-4.37,145,0,239],['Plume folds',535,23.44,-7.15,223,0,249],
   ['Corner wave',257,-23.48,-9.68,88,0,222],
   ['Corner descent',330,-44.54,-13.6,185,0,136],
   ['White trails',270,-23.48,-9.68,68,0,229],['Wide dark edge',257,-23.48,-9.68,72,0,197],
   ['Plume glints',628,23.44,-7.15,88,0,213],['Corner glint',261,-23.48,-9.68,74,0,193],
   ['East fan',440,23.44,-7.15,172,0,222],northShot('North crests',390),
   ['Curled tip',465,23.44,-7.15,106,0,226],['Outer rim',157,23.44,-7.15,193,0,329],
   ['Falling sections',664,23.44,-7.15,152,0,222],
   ['Spreading crown',564,3.462,17.626,235,0,115.6],
   northShot('Left trails',231),northShot('Split crest',294),
   ['Wide front',1350,-12,-.13,1030,0,371],['Chimney drift',2250,-12,-.13,1230,0,423],
   ['Late skyline',3600,-12,-.13,1460,0,485],
   ['Lead-in',leadStart,-46.882635,-6.97641,487,0,388],
   ['Last 10 seconds',-300,-46.882635,-6.97641,487,0,388],['Onset',0,-46.882635,-6.97641,487,0,388],
   ['North · floor 92',-85,-7,-7,51,0,351],['West · floor 104',-528,-77,-8,59,0,381],
   ['South · fires',-270,172,-7,81,0,365],['East · floor 98',-71,103,-5,76,0,372],
   ['North · brief flare',-1253,14,-6,28,0,344],['North · rising puffs',105,-3.905456,-13.355653,84,0,353],
   ['Leaning edge',174,-3.905456,-13.355653,78,0,348],['Early split',210,-12.087709,-.127287,172,0,315],
   ['Paired crests',378,-158.800657,1.196796,111,0,275]],
  layers:[['dust','Dust','#e8b680'],['jets','Façade jets','#d8dcad'],['interior','Interior flow · est.','#dcd0bd'],['candidates','Additional estimates','#e6c284'],['southTest','South test · tentative','#c6adc9'],['windows','Window puffs','#dcbf9d'],['fires','Fires & vents','#ff965b'],['blur','Jet motion blur','#c1d6d0'],['flashes','Wall glow','#ffa372'],['glints','White flashes','#fff5cc'],['faint','Fainter glints','#cadce8'],['allAngles','Flashes · all angles','#fce9b0'],['plume','Suspended plume','#7698bc'],['debris','Debris','#8de4d9'],['trails','Fine trails','#e8ece3'],['inferred','Inferred depth','#e0bd85'],['remains','Remnants',colors[2]],['features','Tracked features','#d7e9f6'],['tower','Tower','#9baebb'],['roofs','Nearby roofs','#92a9be']]},
 {title:'Debris study',interval:[121,342],home:1,
  shots:[['Open frame',208,-16,-2,36,0,0,0],['A and B',240,-43,-8,60,0,0,-1],['Smaller piece',258,-47,-7,16,0,0,1],
   ['Low rails',222,4,-29,25,0,0,2],['Split panel',325,18,-7,43,0,0,3],
   ['C and D',288,-12,-4,127,0,0,-2],['A through D',263,-9,-3,221,0,0,-3],
   ['Thin strip',212,-19,-8,17,0,0,4],['Turning edge',260,-30,-11,16,0,0,5],
   ['E and F',232,-24,-11,34,0,0,-4],['Both sides',233,-17,-4,273,0,0,-5],
   ['West fragments',252,-23.5,-10,133,0,0,-6],['East fragments',227,-23.5,-10,156,0,0,-7],
   ['Crossbars',265,-23.5,-10,23,0,0,6],['Curved panel',280,-23.5,-10,39,0,0,7],
   ['G and H',269,-23.5,-10,104,0,0,-8],
   ['Broad grid',286,-23.5,-10,51,0,0,8],['North face',269,-23.5,-10,122,0,0,-9],
   ['Early fragments',143,-23.5,-15.9,56,0,0,-10],
   ['North crossings',276,-23.48,-9.68,27,0,0,-11],
   ['Wide dark edge',257,-23.48,-9.68,44,0,0,9],['White trails',270,-23.48,-9.68,54,0,0,-12],
   ['Two lower edges',257,-23.48,-9.68,53,0,0,-13],
   ['Turning rim',332,-12.09,-.13,72,0,0,13],
   ['WPIX descent',191,-10.41,-3.74,54,0,0,-14]],
  layers:[['chips','Multiview fragments','#9cf0f2'],['inferred','Inferred depth','#e0bd85'],...fragments.map(([key,name,c],i)=>[key,partID(i)+' · '+name,c]),['paths','Motion paths','#c1d0d5'],['context','Cloud and tower','#e8b680'],['trails','Fine trails','#e8ece3'],['glints','White flashes','#fff5cc'],['faint','Fainter glints','#cadce8'],['allAngles','Flashes · all angles','#fce9b0'],['features','Tracked features','#d1e0e9']]},
 {title:'Exposed remnants',interval:[0,1200],home:1,
  shots:[['Outward arm',421,23,-6,125,0,251],['Above the dust',785,-7.6,-12,172,-3,228],['Lateral motion',906,105,7,119,0,251],['Descent',950,14,1,125,0,244],['Lower edge',1007,23,-6,106,0,239],['Inner branches',734,32,-4,61,1,229],['West profile',803,-120.7,-6.06,178,1,225],
   ['Falling sections',664,23.44,-7.15,101,0,222],['Earlier pieces',602,23.44,-7.15,96,0,204],
   ['Plume glints',628,23.44,-7.15,95,0,213],
   ['Outer rails',690,-42.86,-16.96,94,0,204],
   ['Upright grid',691,-42.86,-16.96,62,0,199],['Turning bays',783,-13.73,-7.79,99,-13,190],
   ['Last descent',978,-13.73,-7.79,145,0,212],['Settled members',1190,27,42,126,0,14],
   ['Intact core',0,27,8,557,0,216],['Section origins',0,49,13,115,0,259],
   ['Wall panels',0,17,9,154,0,318],['Hat truss',147,99,19,141,0,407],
   ['Frame A origins',0,-18,16,72,0,357]],
  layers:[['structure','Reconstructed frame','#f2cfa7'],['wallParts','Wall panels','#a7e4ed'],['falling','Falling sections','#79ddfd'],['guides','Tower outline','#9eb5c0'],['veil','Lower silhouettes','#85bacc'],['labels','Labels','#d0e4ec'],['traces','Tip paths','#efb471'],['glints','White flashes','#fff5cc'],['faint','Fainter glints','#cadce8'],['allAngles','Flashes · all angles','#fce9b0']]}
];
const prefs={coreA:false,floorA:false,hatContext:false,wallParts:true,fires:true,faint:true,allAngles:true,through:true,dust:true,jets:true,interior:true,candidates:true,southTest:false,windows:true,plume:true,debris:true,remains:true,tower:true,chips:true,inferred:true,features:false,roofs:false,frame:true,small:true,rails:true,panelD:true,stripE:true,edgeF:true,frameG:true,curveH:true,gridI:true,edgeJ:true,tipK:true,tipL:true,tipM:true,lipN:true,trails:true,paths:true,context:false,structure:true,falling:true,guides:true,veil:true,labels:true,traces:true};
const reducedMotion=matchMedia('(prefers-reduced-motion: reduce)').matches;
prefs.glints=prefs.flashes=prefs.blur=!reducedMotion;
let d,graphics,view=0,chapter=2,t=240,rate=1,running=false,loop=false,az=-20,elev=-5,span=373,pan=0,z=274;
let quality='native',maxCanvas=8192;
let tick0=0,epoch=0,last=0,next=-1,tStart=0,paintCount=0,hz=0,frames=0,resolution=1,stableWindows=0,needs=true,toastTimer,motion,loaded=false;
let W,H,dpr,px,py,scalePx,project,rows=[],remnants=[],falling=[],featureCount=0,reticle=null;
let picked=null,smallRows=[],priorFrame=null;
let freeOrbit=false,fixedCamera=null,displayedCamera=null;
const world=$('world'),canvas=$('marks'),ctx=canvas.getContext('2d'),slider=$('scrub');
const smallScreen=()=>matchMedia('(max-width:800px),(max-height:645px)').matches;
const head=()=>pages[view],shot=()=>head().shots[chapter];
const fallStudy=()=>view===2&&chapter>=7&&chapter<=9;
const northCrests=()=>view===0&&shot()[7]==='north';
const cloudProfile=()=>northCrests()||[28,30,31].includes(chapter);
const earlyPieces=()=>view===1&&shot()[7]===-10;
const northPieces=()=>view===1&&shot()[7]===-11;
const wpixStrip=()=>view===1&&shot()[7]===-14;
const fragmentGroup=()=>view===1&&(wpixStrip()||shot()[7]===-6||shot()[7]===-7||earlyPieces()||northPieces());
const sideFilter=()=>chapter===11?1:chapter===12||earlyPieces()?-1:0;
const pieceList=()=>wpixStrip()?d.strip:northPieces()?d.north:earlyPieces()?d.earlyPieces:chapter===12||chapter===11?d.latePieces:d.smallParts;
const limits=()=>view===0&&originalCloud?[0,1042]:picked?[picked.start,picked.end]:wpixStrip()?[d.strip[0].start,d.strip[0].end]:northPieces()?d.northSpan:earlyPieces()?d.earlySpan:fragmentGroup()?(chapter===11?[195,339]:[206,333]):view!==1?head().interval:shot()[7]===-5?[d.earlySpan[0],head().interval[1]]:shot()[7]>=0?d.parts.spans[shot()[7]]:
 shot()[7]===-1?[d.parts.spans[0][0],d.parts.spans[1][1]]:shot()[7]===-2?[195,342]:shot()[7]===-4?[184,294]:shot()[7]===-8?[225,321]:shot()[7]===-9?[225,337]:shot()[7]===-12?[219,308]:shot()[7]===-13?[211,294]:head().interval;
const seconds=n=>(n<=-.15?'−':'')+(Math.abs(n)/30).toFixed(2).padStart(5,'0');
const press=(el,yes)=>el.setAttribute('aria-pressed',String(!!yes));
const invalidate=()=>{needs=true};
function toast(s){clearTimeout(toastTimer);$('toast').textContent=s;$('toast').hidden=false;toastTimer=setTimeout(()=>$('toast').hidden=true,2450)}
async function asset(path,json=false){
 const version=path==='core-stock.json'||path==='hat-motion.deflate'?'frame155':path==='jet-observations.json'?'south166':path==='edge-wake.json'?'arc146':path==='fires.json'?'arc119':path==='cameras.json'?'reel17':path==='debris.json'?'arc109':path==='windows.json'?'arc23':path==='light.deflate'?'arc22':'arc18';
 const r=await fetch('data/'+path+'?v='+version);
 if(!r.ok)throw Error('Could not load '+path+'. Reload the study and try again.');
 if(json)return r.json();
 if(path.endsWith('.deflate')){
  const stream=r.body.pipeThrough(new DecompressionStream('deflate'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
 }
 return new Uint8Array(await r.arrayBuffer());
}
function parseMotion(bytes){
 const a=new Uint16Array(bytes.buffer,bytes.byteOffset,bytes.byteLength/2);
 const byTime=Array.from({length:751},()=>[]);
 for(let i=0;i<a.length;i+=8){
  const row=[(a[i+2]-28500)/60,(a[i+3]-28500)/60,(a[i+4]-28500)/60,a[i+5],a[i+6]*.01,a[i+7]*.1];
  const last=byTime[a[i+1]-1]?.at(-1);
  if(last&&last.id===a[i]){last.next=row;row.prev=last}
  row.id=a[i];byTime[a[i+1]].push(row);
 }
 // The array is ordered by track. Adjacent appearances may be separated by an occlusion.
 return byTime;
}
async function boot(){
 try{
  const prepared=Graphics.prepare(world);
  const [scene,parts,steel,profiles,ridges,hanging,cameras,crown,outflow,ground,spire,smallParts,light,windows,fires,edgeWake,jetObservations,stock,hatMotion]=await Promise.all([asset('scene.json',true),asset('debris.json',true),asset('remnants.json',true),asset('profiles.bin'),asset('ridges.bin'),asset('hanging.bin'),asset('cameras.json',true).catch(()=>null),asset('crown.bin'),asset('outflow.bin'),asset('fronts.json',true),asset('spire.json',true),asset('fragments.json',true),asset('light.deflate'),asset('windows.json',true),asset('fires.json',true),asset('edge-wake.json',true),asset('jet-observations.json',true),asset('core-stock.json',true),asset('hat-motion.deflate')]);
  FieldParts.addLip(parts);
  const sections=FallingSections.prepare(steel,stock);
  scene.fork=ground.fork;scene.counterArc=ground.counterArc;
  OriginFit.assemble(parts,smallParts,scene,Graphics.leadingPieces(scene),stock);
  scene.crown=new Uint16Array(crown.buffer,crown.byteOffset,crown.byteLength/2);
  const strip=smallParts.filter(p=>p.id==='M116');
  const earlyPieces=smallParts.filter(p=>p.start<195&&p.id!=='M116'),latePieces=smallParts.filter(p=>p.start>=195&&!p.north);
  const north=smallParts.filter(p=>p.north);
  const northSpan=[Math.min(...north.map(p=>p.start)),Math.max(...north.map(p=>p.end))];
  const earlySpan=[Math.min(...earlyPieces.map(p=>p.start)),Math.max(...earlyPieces.map(p=>p.end))];
  d={scene,parts,stock,sections,smallParts,strip,north,northSpan,earlyPieces,latePieces,earlySpan,steel,profiles,ridges,hanging,outflow,ground,light,windows,fires,edgeWake,jetObservations,spire:Spire.decode(spire)};
  d.hat=HatTruss.prepare(stock,scene,Graphics.mastPose,hatMotion);
  d.posts=Spire.study(d.spire,steel);credits();
  // Fetch optional layers while the GPU works. A missing layer must
  // neither block the first frame nor switch off a preference too early.
  const tracks=asset('motion.deflate').then(parseMotion).catch(()=>null);
  const shell=asset('profiles.deflate').catch(()=>null);
  $('loadText').textContent='Preparing cloud lighting… This may take a moment on the first visit.';
  await prepared.wait();
  graphics=Graphics.setup(world,d,invalidate,prepared);
  const g=graphics.gl;maxCanvas=Math.min(g.getParameter(g.MAX_RENDERBUFFER_SIZE),...g.getParameter(g.MAX_VIEWPORT_DIMS));
  try{let q=localStorage.getItem('wtc.geometry.quality');if(['native','fine','auto'].includes(q))quality=q}catch(e){}
  $('quality').value=quality;
  Comparison.bind(cameras);choose(0);restore();bind();
  loaded=true;render();$('loader').hidden=true;
  window.study={get time(){return t},get mode(){return view},get ready(){return loaded&&!!motion&&!!d.shell},get fps(){return hz},get count(){return frames},get camera(){return [az,elev,span,pan,z]},get scale(){return resolution},get error(){return graphics.gl.getError()}};
  requestAnimationFrame(animate);
  tracks.then(rows=>{if(!rows)return disable('features');motion=rows;if(prefs.features&&view!==2)invalidate()});
  shell.then(b=>{if(!b)return disable('veil');d.shell=b;if((view===2&&prefs.veil)||(view===0&&prefs.remains&&t>=493))invalidate()});
 }catch(e){console.error(e);$('loadText').textContent='Unable to start the viewer. '+String(e.message).slice(0,192);document.querySelector('.loaderMark').hidden=true}
}
function disable(key){prefs[key]=false;document.querySelector('[data-key="'+key+'"]')?.setAttribute('disabled','');toast('One optional geometry layer could not load.');invalidate()}
function credits(){
 const f=d.scene.features;
 $('coverage').textContent='This edition contains '+f.count.toLocaleString('en-US')+' positions in '+f.segments.toLocaleString('en-US')+' short track segments. '+f.ids.length+' recordings contributed to those estimates. The support varies with time and viewpoint. A small image-plane residual does not guarantee accurate depth.';
 const fill=()=>{
  const fragment=document.createDocumentFragment(),query=$('search').value.toLowerCase();
  for(const [j,s] of d.scene.credits){
   if(!(j+' '+s).toLowerCase().includes(query))continue;
   const li=document.createElement('li'),id=document.createElement('span');
   id.textContent=String(j).padStart(3,'0');li.append(id,s);fragment.append(li);
  }
  $('credits').replaceChildren(fragment);
 };
 $('search').oninput=fill;fill();
}
function fragmentPanel(){
 const shown=view===1&&(fragmentGroup()||chapter===10);
 $('partBox').hidden=!shown;
 $('begin').hidden=!!picked;$('lead').hidden=!!picked||view!==0;$('groupBack').hidden=!picked;
 if(!shown)return;
 const menu=$('piece');
 menu.hidden=wpixStrip();
 const list=pieceList().filter(x=>(!sideFilter()||x.side===sideFilter())&&
  (x.ids.length>1?prefs.chips:prefs.inferred));
 menu.replaceChildren(new Option('All pieces',''));
 for(const piece of list)menu.add(new Option(piece.id+'  ·  '+(piece.start/30).toFixed(2)+' – '+(piece.end/30).toFixed(2)+' s',piece.id));
 menu.value=picked?.id||'';
 const message=picked?(picked.ids.length===1?'CBS silhouette with estimated depth.':'Matched across '+picked.ids.length+' recordings.')+
  ' Approx. '+picked.length.toFixed(1)+' m long.':'Tap a fragment to follow it. M uses multiple views. S uses one view with inferred depth.';
 $('partNote').textContent=wpixStrip()?'M116  ·  5.00 – 8.20 s. The strip turns from level to nearly vertical. Its 9.5 m length, cross section and depth are estimates.':picked?.north?message+' The views are close in angle. Depth is uncertain.':
  northPieces()&&!picked?'Select a piece to follow it. These three paths use two nearby views. Depth and rotation are approximate.':message;
}
function inspectFragment(track){
 if(track===picked)return;
 pause();
 if(track){
  if(!picked)priorFrame={span,pan,z,fixedCamera,freeOrbit,context:prefs.context};
  picked=track;
  if(t<track.start||t>track.end)t=Math.floor((track.start+track.end)*.5);
  span=clamp(track.length*3.35,10,21);pan=z=0;fixedCamera=null;
  prefs.context=false
 }else{
  picked=null;fixedCamera=null;
  if(priorFrame){
   ({span,pan,z}=priorFrame);prefs.context=priorFrame.context;
   if(freeOrbit&&priorFrame.freeOrbit)fixedCamera=priorFrame.fixedCamera;
  }else{
   [,,,,span,pan,z]=shot();prefs.context=true
  }
  priorFrame=null;
 }
 panel();ticks();cameraUI();hidePanel();invalidate()
}
let originalCloud=false;
const interiorVisible=()=>view===0&&!originalCloud&&prefs.interior&&prefs.jets&&!prefs.tower;
function updateInterior(){
 const b=document.querySelector('#layers [data-key="interior"]');
 if(!b)return;
 b.disabled=originalCloud||!prefs.jets;
 b.title=originalCloud?'Select Detailed to inspect the estimated paths.':!prefs.jets?'Enable Façade jets first.':
  prefs.tower?'Hide the tower exterior and show estimated paths across the outlet floors.':
  'Animate estimated flow across the floor. The source and travel time inside are unknown.';
 press(b,interiorVisible());
 const south=document.querySelector('#layers [data-key="southTest"]');
 south.disabled=b.disabled;
 south.title=b.disabled?b.title:'Test two faint WCBS patches at 0–5 s. Their depth, wall openings and interior routes are unknown.';
}
function cloudButtons(){
 updateInterior();
 $('cloudBox').hidden=view!==0;
 press($('original'),originalCloud);press($('detailed'),!originalCloud);
 const button=$('through'),active=!originalCloud&&prefs.debris&&prefs.dust;
 button.disabled=!active;press(button,active&&prefs.through);
 button.querySelector('span').textContent=active&&prefs.through?'On':'Off';
}
function selectCloud(original){
 if(original===originalCloud)return;
 originalCloud=original;
 if(view===0){t=clamp(t,...limits());ticks();if(running)start()}
 cloudButtons();invalidate();
 if(smallScreen())toast(original?'13:52 cloud model':'Detailed cloud model')
}
function panel(){
 cloudButtons();
 fragmentPanel();OriginStudy.setup();
 $('chapter').textContent=head().title;
 $('moments').replaceChildren();$('layers').replaceChildren();
 $('details').hidden=OriginStudy.active()||view===0&&!prefs.features;
 $('detailTitle').textContent=view===1?'Estimated height':fallStudy()?'Estimated height':view===2?'Visible tips':'Current sample';
 // Keep existing share-link numbers stable while listing moments in time order.
 head().shots.map(([name,n],i)=>({name,n,i})).sort((a,b)=>a.n-b.n).forEach(({name,n,i})=>{
  const b=document.createElement('button'),at=document.createElement('span');at.className='at';at.textContent=(n<0?'−':'')+(Math.abs(n)/30).toFixed(2)+' s';
  b.append(name,at);b.classList.toggle('active',i===chapter);
  b.onclick=()=>{preset(i);hidePanel()};$('moments').append(b);
 });
 for(const [key,name,ink] of head().layers){
  if(key==='wallParts'&&!OriginStudy.wall())continue;
  if(OriginStudy.current()?.hat&&key==='falling'&&!prefs.hatContext)continue;
  if(OriginStudy.active()&&['glints','faint','allAngles','veil'].includes(key))continue;
  const b=document.createElement('button'),c=document.createElement('span');
  if(key==='faint'){
   b.disabled=!prefs.glints;
   b.title='Include lower-contrast and less isolated brightness peaks.';
  }
  if(key==='allAngles'){
   b.disabled=!prefs.glints;
   b.title='Show estimated positions through dust at every zoom. Turn off for the recorded sight lines and natural occlusion.';
  }
  const truss=OriginStudy.current()?.hat;
  const title=truss&&key==='structure'?'Hat truss':truss&&key==='traces'?'Estimated path':name;
  b.dataset.key=key;c.className='check';b.append(title,c);b.style.setProperty('--swatch',ink);press(b,prefs[key]);
  b.onclick=()=>{
   if(picked&&key===(picked.ids.length>1?'chips':'inferred')){inspectFragment(null);prefs[key]=false;panel();return}
   if(key==='interior'&&prefs.tower){
    prefs.tower=false;prefs.interior=true;
    press(document.querySelector('#layers [data-key="tower"]'),false);
    toast('Tower exterior hidden · Interior paths are estimates');
   }else prefs[key]=!prefs[key];
   if(key==='southTest'&&prefs.southTest)toast('South test · 0–5 s · One camera, assumed depth');
   press(b,prefs[key]);$('details').hidden=OriginStudy.active()||view===0&&!prefs.features;
   if(key==='glints')for(const el of all('#layers [data-key="allAngles"],#layers [data-key="faint"]'))el.disabled=!prefs.glints;
   if(view===0)cloudButtons();
   if(view===1&&(key==='chips'||key==='inferred'))fragmentPanel();
   if(view===1&&fragmentGroup()&&!prefs.chips&&!prefs.inferred&&!prefs.context&&!fragments.some(([k])=>prefs[k])){
    prefs.context=true;press(document.querySelector('[data-key="context"]'),true)
   }
   if(view===1&&fragments.some(([k])=>k===key)&&!fragments.some(([k])=>prefs[k])&&!prefs.context){
    prefs.context=true;press(document.querySelector('[data-key="context"]'),true);
   }
   invalidate()
  };
  $('layers').append(b);
 }
 updateInterior();
 $('nextView').textContent=['Inspect debris','Examine remnants','Back to overview'][view];
}
function choose(i,k=pages[i].home){
 view=i;all('#views button').forEach((b,n)=>press(b,n===i));preset(k);$('panel').scrollTop=0;
}
function resetCamera(){
 fixedCamera=displayedCamera=null;
 [,,az,elev,span,pan,z]=shot();
 if(view===1){
  const group=shot()[7];
  fragments.forEach(([key],k)=>{
   prefs[key]=group===k||group===-5||group===-10&&k===0||group===-3&&k<4||group===-1&&k<2||
    group===-2&&k>=2&&k<4||group===-4&&(k===4||k===5)||group===-8&&(k===6||k===7)||group===-9&&k>=6&&k<=8||
    group===-12&&k>=10&&k<=12||group===-13&&(k===9||k===5)
  });
 }
 invalidate();
}
function preset(i){
 const prior=chapter;
 picked=priorFrame=null;
 pause();chapter=i;resetCamera();t=shot()[1];reticle=null;
 if(view===0&&(t>1042||t<0)){
  originalCloud=false;
  if(Comparison.enabled&&!Comparison.continuous())Comparison.close();
 }
 if(Comparison.enabled)changeCameraMode(false);
 Comparison.followMoment(i,prior);
 if(view===0&&i===0)prefs.dust=true;
 if(view===0&&(i===4||i===5||i===12||i===13))prefs.remains=true;
 if(view===0&&i===6)prefs.tower=true;
 if(view===0&&i>=42&&i<=47)prefs.fires=prefs.tower=true;
 if(view===0&&(i===1||i===14||i===15||i===18))prefs.jets=true;
 if(view===0&&[16,17,18,22].includes(i))prefs.tower=true;
 if(view===0&&(i===17||i===22))prefs.jets=prefs.windows=true;
 if(view===0&&(i===23||i===27))prefs.tower=true;
 if(view===0&&(i===24||i===25))prefs.debris=prefs.trails=true;
 if(view===0&&(i===48||i===49))prefs.inferred=prefs.debris=prefs.trails=true;
 if(view===0&&i>=7){prefs.dust=true;prefs.plume=true}
 if(view===0&&[10,11,12,13].includes(i))prefs.roofs=true;
 else if(view===0&&[10,11,12,13].includes(prior))prefs.roofs=false;
 if(view===1){
  if(i>=20)prefs.trails=true;
  prefs.context=!wpixStrip()&&(i>=20||i===9||i===10||i===15||i===17||fragmentGroup());
  prefs.chips=i===10||fragmentGroup();
  if(fragmentGroup()||i===10)prefs.inferred=true;
 }
 if(view===0&&i===32)prefs.remains=true;
 if(fallStudy()||OriginStudy.active())prefs.falling=true;
 if(OriginStudy.wall())prefs.wallParts=true;
 if(view===2&&i===4)prefs.veil=true;
 if(view===2&&(i===5||i===6||i>=10))prefs.structure=true;
 panel();ticks();invalidate();
 if(picked||northPieces()||OriginStudy.active())$('panel').scrollTop=0;
}
function ticks(){
 const [a,b]=limits();slider.min=a;slider.max=b;
 const delta=b-a,steps=delta<=120?4:delta<=400?7:10;
 $('endtime').textContent=seconds(b);$('ticks').replaceChildren();
 const list=view===0&&b>1042?(W<660?[a,0,900,1800,2700,b]:
  W<1180?[a,-900,0,600,1200,1800,2400,3000,b]:[a,-1200,-900,-600,-300,...Array.from({length:13},(_,i)=>i*300)]):
  view===0?(W<660?[0,180,360,540,720,900,b]:[0,90,180,270,360,450,540,630,720,810,900,b]):
  Array.from({length:steps+1},(_,i)=>a+delta*i/steps).filter((_,i)=>!(W<660&&steps>7&&i%2));
 for(const v of list){
  const x=document.createElement('span');x.style.left=100*(v-a)/delta+'%';
  if(a<0&&v===0)x.className='origin';
  x.textContent=(view===0&&v!==b?(v<0?'−':'')+Math.round(Math.abs(v)/30):(v/30).toFixed(2))+'s';
  $('ticks').append(x)
 }
}
function fullSequence(lead=false){
 if(OriginStudy.active()&&!lead){hidePanel();seek(0);start();return}
 const keep=freeOrbit&&view===0;
 if(lead)originalCloud=false;
 if(!keep){
  Object.assign(prefs,{dust:true,plume:true,debris:true,remains:true,tower:true});
  choose(0,lead?39:2);
  if(!lead){az=23.4;elev=-6.5}
 }
 hidePanel();t=lead?leadStart:0;
 if(Comparison.enabled){
  if(lead)Comparison.continuous();
  Comparison.resetTime();
 }
 ticks();cloudButtons();start()
}
function transport(){
 $('play').setAttribute('aria-label',running?'Pause':'Play');
 $('play').querySelector('use').setAttribute('href',running?'#i-pause':'#i-play');
 all('#speeds button').forEach(el=>press(el,+el.dataset.rate===rate));
 $('speedMenu').value=String(rate);press($('repeat'),loop);
 invalidate();
}
function pause(){
 ArchiveSound.hold();running=false;t=Math.round(t);resolution=1;hz=0;next=-1;transport();
}
function start(){
 const [a,b]=limits();
 ArchiveSound.activate();
 if(t<a||t>=b){t=a;Comparison.resetTime()}
 running=true;epoch=performance.now();tick0=t;next=-1;paintCount=0;tStart=0;stableWindows=0;transport()
}
function seek(s){
 pause();const [a,b]=limits();t=clamp(Math.round(s),a,b);invalidate()
}
function animate(now){
 requestAnimationFrame(animate);
 if(!loaded||document.hidden)return;
 if(running){
  const [a,b]=limits();
  if(!needs&&next>=0&&now<next-.88)return;
  if(next<0||now-next>20)next=now;
  next+=1000/60;
  const mediaTime=Comparison.advance();
  // Rebase even on repeated video frames. The instant a clip ends, the
  // model can continue at the chosen rate without replaying buffer time.
  if(mediaTime!==null){tick0=mediaTime;epoch=now}
  if(!needs&&mediaTime===t){ArchiveSound.sync(t,rate,true);return}
  t=mediaTime??tick0+Math.max(0,now-epoch)*.03*rate;
  if(t>=b){
   if(loop){t=a+(t-a)%(b-a);epoch=now;tick0=t;Comparison.resetTime()}
   else{t=b;pause()}
  }
  ArchiveSound.sync(t,rate,running);
  if(!tStart)tStart=now;
  paintCount++;
  if(now-tStart>=(quality==='auto'&&!hz?400:850)){
   hz=Math.round(1000*(paintCount-(hz?0:1))/(now-tStart));
   // Step down promptly. Require several stable intervals before growing
   // the drawing buffers again, particularly across the dense lower cloud.
   if(quality==='auto'&&view!==2){
    stableWindows=hz>=60?stableWindows+1:0;
    // A percentage alone still leaves millions of pixels on a 4K display.
    // Only Auto during playback may trade those pixels for frame time.
    const floor=Math.min(.55,Math.sqrt(1048576/(W*H))/dpr);
    if(hz<56)resolution=Math.max(floor,resolution*Math.max(.68,Math.sqrt(Math.max(10,hz)/65)));
    else if(stableWindows>=4&&resolution<1){
     resolution=Math.min(1,resolution+.04);stableWindows=0;
    }
   }
   paintCount=0;tStart=now;
  }
  invalidate();
 }
 if(needs)render();
}
// Smooth framing follows the main fall and then comes in on the exposed
// ridges. The user retains control of the azimuth, pan and zoom multiplier.
const framing=[[0,388,487,0,0],[88,365,420,0,0],[154,326,363,0,0],[240,274,373,0,0],
 [344,174,493,0,0],[420,176,483,0,0],[528,211,385,-8,4],[675,235,252,-13,8],
 [765,248,200,-13,8],[895,248,179,-13,6],[955,239,179,-17,0],[1042,212,273,-18,-6],
 [1150,275,528,-8,-6],[1350,371,1030,5,-8],[1800,398,1120,20,-11],
 [2250,423,1230,30,-15],[3000,461,1370,41,-27],[3600,485,1460,48,-34]];
function framingAt(n){
 let i=0;while(i<framing.length-2&&framing[i+1][0]<n)i++;
 const a=framing[i],b=framing[i+1],f=clamp((n-a[0])/(b[0]-a[0]),0,1);
 const prev=framing[Math.max(i-1,0)],after=framing[Math.min(i+2,framing.length-1)];
 return a.slice(1).map((x,k)=>{
  const j=k+1,df=b[0]-a[0],v=(b[j]-prev[j])*df/(b[0]-prev[0]),w=(after[j]-a[j])*df/(after[0]-a[0]);
  return x+(b[j]-x)*smooth(f)+f*(1-f)*((1-f)*v-f*w);
 });
}
// Follow a moving lobe in world space. The time series is sampled every
// two ticks and remains independent of the late structural close-up.
function crownPoint(t,k=0){
 const u=clamp((t-60)*.5,0,491),a=Math.min(490,Math.floor(u)),f=u-a;
 const ptr=(a*55+k)*4,row=d.scene.crown;
 return [0,1,2].map(j=>(row[ptr+j]+(row[ptr+j+220]-row[ptr+j])*f)*.01-(j<2?250:0))
}
// Keep the leading tips framed during the handover from the small
// pieces to the two long sections. Ease back to the uprights beyond it.
const fallFocus=[
 [535,-13,9,228,174],[567,91,10,227,131],[581,94,8,216,104],
 [602,103,9,204,96],[618,111,6,203,108],[628,113,1,213,118],
 [639,98,-1,224,128],[651,78,0,231,116],[664,75,0,222,101],
 [684,82,0,203,100],[703,89,3,179,110],[723,94,5,159,113],
 [735,90,5,157,130],[780,-13,9,224,179]
];
function cameraUI(){
 const locked=Comparison.enabled&&!freeOrbit;
 press($('freeOrbit'),freeOrbit);press($('follow'),!freeOrbit);
 $('north').disabled=locked;$('north').title=locked?'Select Free orbit to turn north':'Tower north';
 $('begin').title=freeOrbit&&view===0?'Play from the beginning with this camera':'Follow the complete sequence from the beginning';
 document.querySelector('.help').textContent=locked?'Drag to pan  ·  O for free orbit  ·  C to close Compare':
  freeOrbit&&Comparison.enabled?'Drag to rotate model  ·  Follow to realign':'Drag to orbit  ·  Scroll to zoom  ·  Shift + drag to pan';
}
function fixCamera(p){
 az=p.a;elev=p.e;
 fixedCamera={target:p.target.slice(),size:p.size,lens:p.lens.slice()};
}
function changeCameraMode(free){
 if(freeOrbit===free)return;
 freeOrbit=free;
 if(free&&displayedCamera)fixCamera(displayedCamera);
 else fixedCamera=null;
 cameraUI();invalidate();
}
function cameraAxes(yaw,pitch,roll=0){
 const a=yaw*deg,e=pitch*deg;
 const R=[-Math.cos(a),Math.sin(a),0],D=[Math.sin(a)*Math.cos(e),Math.cos(a)*Math.cos(e),Math.sin(e)];
 const U=cross(D,R);
 if(!roll)return [R,U,D];
 const x=Math.cos(roll*deg),y=Math.sin(roll*deg);
 return [plus(mul(R,x),U,y),plus(mul(U,x),R,-y),D];
}
function fitCamera(){
 const w=innerWidth,heightCSS=innerHeight;
 if(W!==w||H!==heightCSS||dpr!==devicePixelRatio){
  W=w;H=heightCSS;dpr=devicePixelRatio||1;const r=Math.min(2,dpr);
  canvas.width=Math.round(W*r);canvas.height=Math.round(H*r);ctx.setTransform(r,0,0,r,0,0);ticks()
 }
 const cap=quality==='fine'?16777216:quality==='native'?33554432:running?8820000:9437184;
 const wanted=quality==='native'?dpr:quality==='fine'?2*dpr:running?resolution*dpr:Math.max(dpr,2);
 const size=Math.min(wanted,maxCanvas/W,maxCanvas/H,Math.sqrt(cap/(W*H)));
 const width=Math.max(1,Math.round(W*size)),height=Math.max(1,Math.round(H*size));
 if(world.width!==width||world.height!==height){world.width=width;world.height=height}
 const pxText=world.width+' × '+world.height;
 if($('pixels').textContent!==pxText){$('pixels').textContent=pxText;$('quality').title='3D render at '+pxText+' pixels'}
 const mobile=smallScreen(),tall=W<675&&H>530;
 const pose=Comparison.ensure();
 const aligned=pose&&!fixedCamera;
 const a=aligned?pose.rig.axis[0]:az,e=aligned?pose.rig.axis[1]:elev;
 const roll=!aligned&&view===0&&chapter===13?-4.72:0;
 const [R,V,D]=cameraAxes(a,e,roll);
 px=W*.5+(mobile?0:64);py=H*.5+(tall?3:H<530?-12:-21);
 const layout=pose?Comparison.align(W,H,px,py):null;
 if(layout)px=layout.model;
 const limit=Math.min(H,(layout?.half||W-(mobile?16:335))*(view===2?1.51:view===1?1.07:1.10));
 const anchor=view===1?follow(t):view===2?[-13,9,0]:[0,0,0];
 if(view===2&&chapter>=10){anchor[0]=4;anchor[1]=3}
 const mast=Graphics.mastPose(d.scene,Math.max(0,t));
 let h=z,visibleSpan=span,shift=pan;
 if(!picked&&northPieces()&&(mobile||layout?.half))visibleSpan*=mobile?1.14:1.04;
 if(!picked&&view===1&&chapter===17&&(mobile||layout?.half))visibleSpan*=mobile?1.15:1.04;
 if(!picked&&view===1&&chapter===10&&(mobile||layout?.half))visibleSpan*=mobile?1.39:1.17;
 if(view===0){
  const [alt,size,cx,cy]=framingAt(t),[base,homeSize]=framingAt(shot()[1]);
  const weight=1-smooth((Math.abs(t-shot()[1])-16)/80);
  h=alt+(shot()[6]-base)*weight+z-shot()[6];
  visibleSpan=size*(1+weight*(shot()[4]/homeSize-1))*span/shot()[4];
  shift=pan-shot()[5]*(1-weight);anchor[0]=cx;anchor[1]=cy;
  if(chapter===50){
   // Share one moving focus across the east, south and northeast views.
   const hold=smooth((t-231)/62)*(1-smooth((t-452)/85));
   const high=knot(shadowRidge,t),low=knot(innerRidge,t);
   for(let i=0;i<2;i++)anchor[i]+=hold*((high[i]+low[i])*.5-anchor[i]);
   h=alt+hold*(high[2]-22-alt)+z-shot()[6];
   visibleSpan=(size+(shot()[4]-size)*hold)*span/shot()[4];
  }else if(chapter===48||chapter===49){
   // Keep the surrounding ridge in frame while the pieces separate.
   // Return to the overview outside the supported part of the shot.
   const edge=chapter===48,offset=t-shot()[1];
   const hold=smooth((offset+81)/64)*(1-smooth((offset-80)/85));
   anchor[0]+=hold*((edge?-42:48)-cx);
   anchor[1]+=hold*((edge?34:69)-cy);
   const drop=clamp(offset,0,95)*(edge?.14:.55);
   h=alt+hold*(shot()[6]-drop-alt)+z-shot()[6];
   visibleSpan=(size+(shot()[4]-size)*hold)*span/shot()[4];
  }else if(chapter>=42&&chapter<=47){
   const hold=1-smooth((t-(chapter===47?124:45))/(chapter===47?94:145));
   const focus=[[-5,31],[-31,-13],[0,-31],[31,-6],[23,34],[0,38]][chapter-42];
   anchor[0]+=hold*(focus[0]-cx);anchor[1]+=hold*(focus[1]-cy);
   h=alt+(shot()[6]-alt)*hold+z-shot()[6];
   visibleSpan=(hold*shot()[4]+(1-hold)*size)*span/shot()[4];
  }else if(chapter===6){
   const hold=1-smooth((t-118)/99),c=plus(mast.pin,mast.up,-39);
   h=alt+(c[2]-alt)*hold+z-shot()[6];
   visibleSpan=(size+(shot()[4]-size)*hold)*span/shot()[4];
   anchor[0]+=(c[0]-cx)*hold;anchor[1]+=(c[1]-cy)*hold;
  }else if(chapter>=7&&chapter<36){
   const c=crownPoint(t),age=smooth((t-300)/614);
   shift=pan;visibleSpan=span;h=z;
   if(chapter===7){
    // Widen gently as the tuft disperses. Follow the shoulder when
    // the late smoke obscures the individual puff.
    const p=crownPoint(t,20),hold=1-smooth((t-494)/376);
    anchor[0]=hold*(.54*c[0]+.46*p[0])+(1-hold)*(60+(t-600)*.075);
    anchor[1]=hold*(.54*c[1]+.46*p[1])+(1-hold)*(-46.);
    h+=c[2]-379.-23.*age;
    visibleSpan*=1.+.79*age;
   }else if(chapter===8){
    anchor[0]=35.+57.*age;anchor[1]=-24.-27.*age;
   }else if(chapter===11){
    const u=clamp(t-312,0,112),k=Math.floor(u),pts=d.ground.fork.samples;
    const point=blend(pts[k],pts[Math.min(k+1,112)],u-k),age=smooth((t-413)/231);
    anchor[0]=point[0];anchor[1]=point[1]-14;
    h+=point[2]-222.+age*7;
    visibleSpan*=1+1.4*age;
   }else if(chapter===19||chapter===20){
    const counter=chapter===19;
    const {samples}=counter?d.ground.counterArc:d.ground.fork;
    const u=clamp(t-(counter?d.ground.counterArc.first:312),0,samples.length-1),k=Math.floor(u);
    const point=blend(samples[k],samples[Math.min(k+1,samples.length-1)],u-k);
    anchor[0]=point[0]-(counter?6:4);anchor[1]=point[1]-(counter?21:31);
    h+=point[2]-(counter?217.85:215.85);
    visibleSpan*=Math.max(1.,1.04*limit/(layout?.half||Math.max(W-(mobile?14:313),200)));
   }else if(chapter===33){
    // Hold a fixed point while the crown spreads so camera motion cannot
    // change the apparent size of the curls. Ease back to the overview.
    const hold=smooth((t-336)/112)*(1-smooth((t-645)/106));
    anchor[0]=cx+(-41.94-cx)*hold;anchor[1]=cy+(2.54-cy)*hold;
    h=alt+(shot()[6]-alt)*hold+z-shot()[6];
    const width=layout?.half||Math.max(W-(mobile?16:313),200);
    const crownSize=shot()[4]*Math.max(1.,1.60*limit/width);
    visibleSpan=(size+(crownSize-size)*hold)*span/shot()[4];
   }else if(cloudProfile()){
    // The north clip is a fixed view. Finish approaching before the
    // falling edges separate and hold the same scale through both crests.
    const settled=shot()[6],followCrest=smooth((t-390)/60);
    const [x,y,height]=chapter===28?[118,27,knot(eastRoll,t)[0]-10]:
     northCrests()?[32,72,settled+(knot(rightRoll,t)[2]-31-settled)*followCrest]:
     chapter===30?hookAt(Math.min(587,t)):[-15,9,shot()[6]];
    const hold=chapter===31?smooth((t-32)/66)*(1-smooth((t-206)/77)):
     (northCrests()?smooth((t-78)/124):smooth((t-232)/82))*(1-smooth((t-534)/84));
    anchor[0]=cx+(x-cx)*hold;anchor[1]=cy+(y-cy)*hold;
    h=alt+(height-(chapter===30?7:0)-alt)*hold+z-shot()[6];
    visibleSpan=(size+(shot()[4]-size)*hold)*span/shot()[4];
    visibleSpan*=Math.max(1.,1.07*limit/(layout?.half||Math.max(W-(mobile?14:313),200)));
   }else if(chapter===26||chapter===27){
    const p=chapter===26?[124.,-8.]:[-27.,29.];
    anchor[0]=p[0];anchor[1]=p[1];
    visibleSpan*=Math.max(1.,1.12*limit/(layout?.half||Math.max(W-(mobile?14:313),200)));
   }else if(chapter===24||chapter===25){
    const at=k=>center(read(d.parts,clamp(t,...d.parts.spans[k]),k),k);
    const p=chapter===24?blend(at(10),at(11),.45):at(9);
    anchor[0]=p[0];anchor[1]=p[1];h+=p[2]-shot()[6]+(chapter===24?6:3);
    visibleSpan*=Math.max(1.,1.1*limit/(layout?.half||Math.max(W-(mobile?14:313),200)));
   }else if([16,17,18,21,22,23].includes(chapter)){
    const focus=chapter===16?[-15,35]:chapter===17?[-39,13]:chapter===18?[-7,41]:chapter===21?[81,1]:chapter===23?[-30.7,30.7]:[-29,24];
    anchor[0]=focus[0];anchor[1]=focus[1];
    visibleSpan*=Math.max(1.,1.14*limit/(layout?.half||Math.max(W-(mobile?14:313),200)));
   }else if(chapter===15){
    const q=northPosition(t);
    anchor[0]=q[0];anchor[1]=q[1];h+=q[2];
    visibleSpan*=Math.max(1.,1.12*limit/(layout?.half||Math.max(W-(mobile?14:313),200)));
   }else if(chapter===14){
    anchor[0]=-7;anchor[1]=23;
    const dip=clamp(t-128,-27,55);
    h+=-.55*dip;
    visibleSpan*=Math.max(1.,1.22*limit/(layout?.half||Math.max(W-(mobile?14:313),200)));
   }else if(chapter===12||chapter===13){
    anchor[0]=anchor[1]=0;
    if(chapter===12)visibleSpan*=Math.max(1.,1.28*limit/(layout?.half||Math.max(W-(mobile?14:313),200)));
   }else if(chapter===10){
    anchor[0]=2.;anchor[1]=78.;
    visibleSpan*=Math.max(1.,1.44*limit/(layout?.half||Math.max(W-(mobile?14:313),200)));
   }else{
    anchor[0]=433.;anchor[1]=-358.;
    visibleSpan*=Math.max(1.,1.57*limit/(layout?.half||Math.max(W-(mobile?14:278),200)));
   }
  }
 }
 if(fallStudy()||view===0&&chapter===32){
  const [x,y,height,size]=knot(fallFocus,t);
  anchor[0]=x;anchor[1]=y;
  h=height+z-shot()[6];shift=pan;
  visibleSpan=size*span/knot(fallFocus,shot()[1])[3];
  if(view===0){
   const hold=smooth((t-504)/70)*(1-smooth((t-713)/72));
   const [base,far,cx,cy]=framingAt(t);
   anchor[0]=cx+(x-cx)*hold;anchor[1]=cy+(y-cy)*hold;
   h+=(base-height)*(1-hold);
   visibleSpan=visibleSpan*hold+far*span/shot()[4]*(1-hold)
  }
  visibleSpan*=Math.max(1,1.03*limit/(layout?.half||Math.max(W-(mobile?14:313),200)));
 }
 // Freeze the resolved scene point, scale and lens. The recording keeps
 // its own orientation while the 3D camera orbits that point.
 if(view===0&&chapter>=7&&chapter<36&&t>1014){
  const f=smooth((t-1014)/272),[alt,size,cx,cy]=framingAt(t);
  anchor[0]+=(cx-anchor[0])*f;anchor[1]+=(cy-anchor[1])*f;
  h+=(alt+z-shot()[6]-h)*f;visibleSpan+=(size*span/shot()[4]-visibleSpan)*f;
 }
 if(OriginStudy.active()){
  h=OriginStudy.camera(anchor,h,mobile);
  if(chapter===15)visibleSpan*=Math.min(1.7,H/Math.max(limit,1));
  else if(mobile)visibleSpan*=1.12;
 }
 if(view===2&&!OriginStudy.active()&&t>=978&&prefs.structure){
  // Follow the last resolved edge and continue down to the estimated resting height.
  const dt=(t-978)/30,u=smooth(dt/5.18);
  const targetH=Math.max(14,212-24.25*dt-4.905*dt*dt);
  h=targetH+(1-u)*(h-212)+(z-shot()[6])*u;
  const open=span/shot()[4];visibleSpan+=(126*open-visibleSpan)*u;
  shift*=1-u;shift+=(pan-shot()[5])*u;
  anchor[0]+=(4-anchor[0])*u;anchor[1]+=(3-anchor[1])*u;
 }
 if(fixedCamera)visibleSpan=fixedCamera.size;
 scalePx=Math.max(120,limit)/visibleSpan;
 const target=fixedCamera?.target||plus(plus(anchor,R,shift),[0,0,h]);
 const axes=pose&&(fixedCamera||pose.rig.axis!==pose.axis)?cameraAxes(pose.axis[0],pose.axis[1]):[R,V,D];
 const reference=view===0?(chapter===12?2044:chapter===13?918:chapter===14?732:chapter===15?1291:(chapter===16||chapter===47||chapter===48)?1630:chapter===17||chapter===22?1291:0):0;
 const localLens=reference?[0,0,1/reference]:[0,0,0];
 const matchedLens=pose?Comparison.transform(pose,axes,target,layout.media,py,scalePx):localLens;
 const lens=fixedCamera?.lens||matchedLens;
 displayedCamera={target,size:visibleSpan,lens,a,e};
 if(freeOrbit&&!fixedCamera)fixCamera(displayedCamera);
 project=p=>{
  const v=sub(p,target),depth=dot(v,D),s=scalePx/(1-depth*lens[2]);
  return [px+(dot(R,v)+depth*lens[0])*s,py-(dot(V,v)+depth*lens[1])*s]
 };
 return {axes:[R[0],V[0],D[0],R[1],V[1],D[1],R[2],V[2],D[2]],lens,target,mast,scale:[scalePx*2/W,scalePx*2/H],offset:[2*px/W-1,1-2*py/H],span:H/scalePx,
  visible:running?layout?.visible:null};
}
function northPosition(n){
 const tr=d.parts.jets.northJet,u=clamp(n-tr.first,0,tr.last-tr.first),i=Math.floor(u);
 return blend(tr.points[i],tr.points[Math.min(i+1,tr.points.length-1)],u-i).slice(0,3)
}
function follow(n){
 if(picked||wpixStrip()){
  const track=picked||d.strip[0];
  return SmallParts.pose(track,clamp(n,track.start,track.end)).p
 }
 if(northPieces()){
  const c=northPosition(n);
  return plus(c,[-7.8,16.,-2.4])
 }
 if(earlyPieces()){
  const lead=d.scene.turning,frame=read(d.parts,clamp(n,...d.parts.spans[0]),0);
  const p=SmallParts.pose(lead,clamp(n,lead.start,lead.end)).p;
  const a=frame[0],near=[a[0]+4,a[1]+2,a[2]+10];
  return blend(p,near,.61*smooth((n-117)/19)+.39*smooth((n-158)/26))
 }
 if(fragmentGroup()){
  const age=n-248;
  return sideFilter()===1?[-94-.285*age,-27-.21*age,251-.562*age]:[89+.16*age,15+.08*age,258-.58*age]
 }
 const group=shot()[7],get=i=>center(read(d.parts,clamp(n,...d.parts.spans[i]),i),i);
 if(group>=0)return get(group);
 const ab=()=>blend(get(0),get(1),.46*smooth((n-216)/13)+.54*smooth((n-265)/12));
 const cd=()=>blend(get(2),get(3),.48*smooth((n-242)/18)+.52*smooth((n-304)/18));
 if(group===-1)return ab();
 if(group===-2)return cd();
 const ef=()=>blend(get(4),get(5),smooth((n-222)/22));
 if(group===-4)return ef();
 if(group===-8)return blend(get(6),get(7),.5*smooth((n-236)/18)+.5*smooth((n-280)/21));
 if(group===-12)return plus(blend(get(10),get(11),.46),[0,0,3.2]);
 if(group===-13)return blend(get(9),get(5),.43);
 if(group===-9){
  const left=blend(get(6),get(8),smooth((n-226)/19));
  const right=blend(get(6),get(7),smooth((n-237)/17));
  return blend(left,right,.47*(1-smooth((n-307)/29)))
 }
 if(group===-5){
  const mix=blend(ef(),cd(),.5);
  const mid=blend(ab(),mix,.49);
  mid[2]+=.12*(get(2)[2]-mid[2]);
  return blend(mid,cd(),smooth((n-279)/46))
 }
 const focus=blend(ab(),cd(),.5*smooth((n-179)/20)+.5*smooth((n-273)/24));
 // Keep the tall end of D clear of the header during the overlap.
 focus[2]+=13.*smooth((n-237)/22)*(1.-smooth((n-271)/18));
 return focus
}
// Parameterize the measured centerline by arc length before interpolating. Adjacent
// detections may end at different heights because of a passing foreground edge.
const param=new WeakMap();
function arc(line){
 let p=param.get(line);if(p)return p;
 p=new Float64Array(line.length/3);
 for(let k=1;k<p.length;k++){
  let i=3*k;p[k]=p[k-1]+Math.hypot(line[i]-line[i-3],line[i+1]-line[i-2],line[i+2]-line[i-1]);
 }
 for(let i=1;i<p.length;i++)p[i]/=p[p.length-1]||1;
 param.set(line,p);return p
}
function interpolateLine(a,b,t){
 if(!b||!t||a.length===3||b.length===3)return a;
 const A=arc(a),B=arc(b),p=Array.from(new Set([...A,...B])).sort((u,v)=>u-v),line=[];
 let i=1,j=1;
 for(let x of p){
  while(i<A.length-1&&A[i]<x)i++;
  while(j<B.length-1&&B[j]<x)j++;
  let f=(x-A[i-1])/Math.max(1e-7,A[i]-A[i-1]),g=(x-B[j-1])/Math.max(1e-7,B[j]-B[j-1]);
  for(let k=0;k<3;k++){
   const u=a[3*i-3+k]*(1-f)+a[3*i+k]*f,v=b[3*j-3+k]*(1-g)+b[3*j+k]*g;
   line.push(u+(v-u)*t)
  }
 }
 return line
}


function line(a,b,col,width=1){
 ctx.strokeStyle=col;ctx.lineWidth=width;ctx.beginPath();ctx.moveTo(...a);ctx.lineTo(...b);ctx.stroke();
}
function dot2(x,y,r,color){
 ctx.beginPath();ctx.arc(x,y,r,0,2*Math.PI);ctx.fillStyle=color;ctx.fill()
}
function path(points,col,width=1.5){
 if(points.length<2)return;
 ctx.beginPath();let begun=false;
 for(let p of points){
  if(!p){begun=false;continue}
  const q=project(p);
  if(!begun){ctx.moveTo(...q);begun=true}else ctx.lineTo(...q)
 }
 ctx.lineJoin='round';ctx.lineCap='round';
 if(width>1){ctx.strokeStyle='#0b141fc0';ctx.lineWidth=width+1.8;ctx.stroke()}
 ctx.strokeStyle=col;ctx.lineWidth=width;ctx.stroke()
}
function labelAt(pos,col,s,dx,dy,marker=true){
 const [x,y]=project(pos),v=y+dy;
 if(x<0||x>W||y<0||y>H)return;
 ctx.font='600 12px Segoe UI, system-ui';ctx.textAlign='center';ctx.textBaseline='middle';
 const w=ctx.measureText(s).width+16;
 const u=clamp(x+dx,w*.5+6,W-w*.5-6);
 line([x,y],[u,v],col,1);
 if(marker)dot2(x,y,2.4,col);
 ctx.beginPath();ctx.roundRect(u-w/2,v-11,w,22,5);ctx.fillStyle='#0b171ff0';ctx.fill();ctx.strokeStyle=col;ctx.lineWidth=1;ctx.stroke();
 ctx.fillStyle=col;ctx.fillText(s,u,v+.6)
}
const jetTime=()=>originalCloud?t>=134&&t<213:JetInterior.inRange(t,interiorVisible(),prefs.southTest);
const studyingJets=()=>!originalCloud&&view===0&&prefs.jets&&((chapter===1||chapter===14||chapter===18)&&t>=88&&t<212||chapter===15&&t>250&&t<315);
const jetLabels=[
 ['eastLobe','Front 1',-83,-30],['westLobe','Front 2',-71,33],
 ['short','Hook',63,-45],['high','West',65,23],
 ['low','Lower west',61,41],['north','Lower front',-73,32],['northJet','North puff',87,-41]
];
function observedJets(){
 const n=Math.floor(t),tracks=d.parts.jets,visible=[];
 jetLabels.forEach(([key,name,dx,dy],i)=>{
  const tr=tracks[key];
  if(t<tr.first||t>tr.last)return;
  const a=tr.points[n-tr.first],b=tr.points[n-tr.first+1];
  const point=b?blend(a,b,t-n):a;
  const limited=(tr.groups?.[n-tr.first]??a[4])<3||a[5]<19||a[6]>=3.5;
  visible.push({name,dx,dy,point,limited,ink:colors[i],count:a[4],path:tr.points.slice(Math.max(0,n-tr.first-28),n-tr.first+1)})
 });
 return visible
}
function jetPaths(){
 const slots=[],mobile=smallScreen();
 for(const v of observedJets()){
  const {point,dx,dy,name,ink,path:history}=v;
  const [x,y]=project(point);
  path([...history,point],ink,1.65);
  if(x<5||x>W-5||y<59||y>H-95)continue;
  let off=clamp(dx,-W*.12,W*.12);
  if(x+off>W-45||x+off<45)off*=-1;
  const top=mobile?140:65,bottom=H-(mobile?200:153);
  let rise=y+dy>bottom||y+dy<top?-dy:dy;
  const direction=Math.sign(rise);
  for(let k=0;k<5&&slots.some(([u,b])=>Math.abs(y+rise-b)<27&&Math.abs(x+off-u)<91);k++)rise+=direction*27;
  if(y+rise<top||y+rise>bottom||W<565&&Comparison.side)dot2(x,y,2.7,ink);
  else{slots.push([x+off,y+rise]);labelAt(point,ink,name,off,rise)}
 }
}
function drawFeatures(){
 featureCount=0;
 if(prefs.features&&studyingJets()){jetPaths();return}
 if(!prefs.features||!motion||view===2)return;
 const n=Math.floor(t),samples=motion[n]||[];
 for(const r of samples){
  const p=r.next?blend(r,r.next,t-n):r,[x,y]=project(p);
  if(x<-8||y<-8||x>W+8||y>H+8)continue;
  const col=r[3]>=5?'#9cffff':'#c4dffd';
  ctx.globalAlpha=.79;
  let v=r,pts=[p];for(let k=0;k<11&&v.prev;k++)pts.push((v=v.prev));
  path(pts,col+'be',.9);dot2(x,y,2.35,'#0c2233');dot2(x,y,1.45,col);featureCount++;
 }
 ctx.globalAlpha=1;
}
function remnantRows(){
 if(view!==2||!prefs.structure)return remnants;
 const n=Math.floor(t),f=t-n;
 return remnants.concat(d.spire.hits.map(tr=>{
  const a=tr[n],b=tr[n+1];return a&&b&&f?[blend(a[0],b[0],f)]:a;
 }));
}
function fallingLabels(){
 const labels=view===2?prefs.labels:prefs.features,traces=view===2?prefs.traces:prefs.features;
 if(!labels&&!traces)return;
 const slots=[];
 for(const r of falling){
  if(r.alpha<.07)continue;
  const {p,ink,i,tr}=r;
  const [x,y]=project(p),gap=Comparison.side?Math.abs(px-W*.5):W*.4;
  if(traces&&r.views){
   const pts=tr.poses.slice(Math.max(0,i-42),i+1).map(q=>q[6]?q.slice(0,3):null);
   pts.push(p);
   path(pts,ink+'ce',1.35)
  }
  if(!labels||!r.views||y<55||y>H-93||x<1||x>W-1)continue;
  const top=r.id==='upper'||r.id==='bright';
  const narrow=Comparison.side&&W<945;
  const room=Comparison.side?Math.min(W*.25-86,px-W*.5-44):W*.38;
  let dx=narrow?px-x:Math.max(-96,px-room-x);
  let dy=top?-42:47;
  if(y+dy>H-112||y+dy<64)dy=-dy;
  if(Comparison.side&&Math.abs(px-x)>gap+90)continue;
  while(slots.some(([a,b])=>Math.abs(y+dy-b)<27&&Math.abs(x+dx-a)<119))dy+=top?-27:27;
  slots.push([x+dx,y+dy]);
  labelAt(p,ink,r.name,dx,dy)
 }
}
// Mark the exposed cap during its clearest interval. Once it meets
// the later highlight, continuity of the same solid is uncertain.
function exposedEdge(){
 return !originalCloud&&prefs.debris&&prefs.inferred&&t>=166&&t<=197?shoulderEnd(t):null;
}
function turningChip(){
 return !originalCloud&&prefs.debris&&prefs.inferred&&t>=186&&t<=244?tumblingCenter(t):null;
}
function earlyMarkers(){
 if(originalCloud||!prefs.inferred||!prefs.debris||t<210||t>270)return [];
 if(chapter!==49&&(!Comparison.enabled||![2,146,129].includes(Comparison.current)))return [];
 const at=fingerCurve.at;
 const markers=[{name:'Early finger',i:0,at,point:at(t),first:210}];
 if(Comparison.current===2&&t<=258){
  const edge=n=>dustAt(d.parts,2,n);
  markers.push({name:'Panel C',i:2,at:edge,point:edge(t),first:210});
 }
 return markers;
}
// The ends picked in WCBS are distinct from the later bright fork tip.
// Show only the fitted intervals. Hidden continuations are estimates.
function southMarkers(){
 if(chapter!==11||originalCloud||!prefs.inferred||!prefs.debris||!Comparison.enabled||
    ![36,151].includes(Comparison.current))return [];
 const markers=[];
 for(const [i,name] of ['Upper','Middle','Lower'].entries()){
  const q=southTips[i];
  if(t<q.first||t>q.last)continue;
  const at=n=>{
   const {p,x}=southFace(i,n);
   return plus(p,x,q.width*[-.44,-.30,0][i]);
  };
  markers.push({name,i,at,point:at(t),first:q.first});
 }
 return markers;
}
// The fitted curves interpolate between the supported tips. The lower
// return has a single-view depth prior, including two gaps in WCBS.
function crestMarkers(){
 if(originalCloud||!prefs.dust||t<285||t>465)return [];
 const points=[['High crest',knot(shadowRidge,t),colors[0]]];
 if(t<=405)points.push(['Lower · est.',knot(innerRidge,t),colors[1]]);
 return points;
}
function annotations(mast){
 ctx.clearRect(0,0,W,H);if(t<0){featureCount=0;return}
 if(OriginStudy.active()){featureCount=0;OriginStudy.guides();return}
 if(view===0&&chapter===50&&prefs.features){
  const points=crestMarkers(),x=points.map(q=>project(q[1])[0]);
  featureCount=points.length;
  points.forEach(([label,point,col],i)=>{
   const [u,v]=project(point);
   const side=points.length===2?(x[i]<x[1-i]?-1:1):(u>px?-1:1);
   const history=[];
   for(let n=Math.max(285,t-18);n<t;n+=1)history.push(knot(i?innerRidge:shadowRidge,n));
   path([...history,point],col,1.35);
   if(W<675||v<87||Comparison.side&&W<860)dot2(u,v,3,col);
   else labelAt(point,col,label,side*74,i?-22:-40);
  });
  return;
 }
 drawFeatures();
 if(view===0&&(chapter===11||chapter===49)&&prefs.features){
  for(const {name,i,at,point,first} of [...earlyMarkers(),...southMarkers()]){
   const line=[];
   for(let n=Math.max(first,Math.floor(t)-24);n<t;n++)line.push(at(n));
   const [x,y]=project(point),col=colors[i];
   path([...line,point],col,1.6);
   if(x<0||x>W||y<0||y>H)continue;
   if(W<675||scalePx<1.25)dot2(x,y,3,col);
   else labelAt(point,col,name,x<96?74:-74,(i-1)*25);
  }
  const rec=d.ground.fork,at=n=>rec.samples[n-rec.first]?.[3]?rec.samples[n-rec.first]:null;
  const n=Math.round(t),v=at(n);
  if(v){
   const pts=[];
   for(let i=n-36;i<=n;i++)pts.push(at(i));
   path(pts,colors[0],1.65);labelAt(v,colors[0],'Bright tip',-79,28);
  }
  const arc=d.ground.counterArc;
  if(!originalCloud&&n>=arc.start&&n<=arc.end&&arc.counts[n-arc.start]){
   const pts=[];
   for(let i=Math.max(arc.start,n-36);i<=n;i++)
    pts.push(arc.counts[i-arc.start]?arc.samples[i-arc.first]:null);
   path(pts,colors[1],1.65);
   labelAt(pts.at(-1),colors[1],'Outer tip',-74,-32);
  }
 }
 if(view===0&&chapter===10&&prefs.features){
  const records=d.ground.fronts;
  for(const [k,name,col,dx]of [[0,'East',colors[0],-48],[2,'West',colors[1],48],[5,'Near',colors[2],-37]]){
   const rec=records[k],v=GroundFront.mark(rec,t);
   if(!v)continue;
   const pts=[];
   for(let n=t-84;n<=t;n+=3)pts.push(GroundFront.mark(rec,n));
   path(pts,col,1.55);labelAt(v,col,name,dx,-36);
  }
 }
 if(view===0&&(chapter===7||chapter===48)&&prefs.features){
  const tip=exposedEdge();
  if(tip)labelAt(tip,colors[2],'Leaning edge',69,-31);
  const chip=turningChip();
  if(chip)labelAt(chip,colors[3],'Tumbling piece',67,32);
  // Connect only adjacent sampled positions. No labels are extrapolated.
  for(const [key,name,step,col] of [['cap','Bright rim',6,colors[0]],['finger','Dark finger',1,colors[1]]]){
   const n=Math.round(t/step)*step,v=d.scene.cloudMarks[n]?.[key];
   if(!v)continue;
   const pts=[];
   for(let i=n-60;i<=n;i+=step)pts.push(d.scene.cloudMarks[i]?.[key]);
   path(pts,col,1.65);
   labelAt(v,col,name,key==='cap'?-75:71,-27);
  }
 }
 if(view===0&&chapter===6&&t<=147&&prefs.tower){
  const tilt=Math.acos(clamp(mast.up[2],0,1))/deg;
  const k=Math.min(95,W*.17);
  if(!Comparison.enabled||W>750)labelAt(mast.pin,colors[0],tilt.toFixed(1)+'° tilt',k,-21);
  if(prefs.features){
   const pts=d.scene.mast.slice(0,Math.ceil(t)).map(row=>row.slice(0,3));
   pts.push(mast.pin);path(pts,colors[0],1.5);
   if(mast.record[7]>=3)labelAt(plus(mast.pin,mast.up,-45.5),'#eec29c','Lower band',-k,30);
  }
 }
 if(view===0&&chapter===0&&t>=41&&t<=174&&prefs.dust){
  const i=Math.floor(t)-41,q=d.scene.jet[i];
  if(q)labelAt(q,'#a6f0e4','Upper puff',W<650?-60:-95,-35)
 }
 for(let i=0;i<rows.length;i++){
  let row=rows[i];if(!row)continue;
  const p=center(row,i);
  if(view===1&&prefs.paths){
   const pts=[];
   for(let j=Math.floor(t)-50;j<=t;j++){const q=read(d.parts,j,i);if(q)pts.push(center(q,i))}
   pts.push(p);path(pts,fragments[i][2])
  }
  if(view===0?prefs.features&&!studyingJets():prefs.paths){
   const r=(i===0||i===2||i===6||i===8||i===11||i===4&&view===1&&chapter!==10?-1:1)*clamp(scalePx*[13,5,10,12,5.8,6.6,8.8,13,20,10,4,4,4][i],27,Math.min(W,H)*.235);
   labelAt(p,fragments[i][2],partID(i),r,(i===2||i===4||i===6?.65:-.64)*Math.abs(r),false)
  }
 }
 if(picked&&smallRows.length&&prefs.paths){
  const r=smallRows[0];
  const pts=picked.poses.slice(Math.max(0,Math.floor(t)-picked.start-22),Math.floor(t)-picked.start+1).map(q=>q.slice(0,3));
  pts.push(r.p);const col=picked.ids.length>1?'#9cf0f2':'#e0bd85';
  path(pts,col,1.5);labelAt(plus(r.p,r.x,picked.length*.5),col,picked.id,clamp(scalePx*.88,38,76),-47,false)
 }
 if(falling.length)fallingLabels();
 if(view===0&&remnants[0]&&chapter!==9&&(chapter<12||prefs.features)){
  labelAt(remnants[0][0],colors[2],'Tall upright',Math.min(102,W*.19),-33);
 }
 if(view===2){
  if(prefs.guides){
   for(let x of [-31.75,31.75])for(let y of [-31.75,31.75]){
    path([[x,y,292],[x,y,142],[-x,y,142]],'#b1d2dd4d',.8);
    if(y<0)path([[x,y,142],[x,-y,142]],'#b1d2dd4d',.8);
   }
   for(let x=-30;x<=30;x+=10){path([[x,-31.75,142],[x,31.75,142]],'#b1d2dd21',.8);path([[-31.75,x,142],[31.75,x,142]],'#b1d2dd21',.8)}
  }
  if(fallStudy()&&t>=565&&t<=736&&prefs.falling)return;
  const slots=[],visible=remnantRows();
  const profile=visible.flatMap(r=>r?[project(r[0])[0]]:[]);
  visible.forEach((row,i)=>{
   if(!row)return;
   if(prefs.traces){
    const pts=[];for(let n=Math.floor(t)-100;n<=t;n++)pts.push((i<4?d.steel.frames[i]:d.spire.hits[i-4])[n]?.[0]);pts.push(row[0]);
    path(pts,colors[i+2],1.5)
   }
   if(prefs.labels){
    const [mx,my]=project(row[0]);
    const side=mx<project([-15,3,233])[0]?-1:1;
    const space=Math.min(W*.225,109);
    const left=Math.min(mx-space,...profile.map(x=>x-73));
    const right=Math.max(mx+space,...profile.map(x=>x+73));
    let dx=(side<0?left:right)-mx,dy=i===2?22:-19;
    if(mx+dx<57||mx+dx>W-65)dx=clamp(side<0?mx+space:mx-space,58,W-66)-mx;
    if(mx<1||mx>W-1||my<54||my>H-82)return;
    if(my+dy<70)dy=23;
    while(slots.some(([x,y])=>Math.abs(my+dy-y)<28&&Math.abs(mx+dx-x)<110))dy+=31;
    slots.push([mx+dx,my+dy]);labelAt(row[0],colors[i+2],label[i+2],dx,dy)
   }
  })
 }
}
function dial(){
 const [direction,tilt]=freeOrbit?[az,elev]:(Comparison.ensure()?.axis||[az,elev]);
 const c=$('dial').getContext('2d'),x=((direction+29)%360+360)%360;
 c.clearRect(0,0,188,188);c.save();c.translate(94,94);
 c.strokeStyle='#8facbf85';c.lineWidth=1.55;c.beginPath();c.arc(0,0,59,0,Math.PI*2);c.stroke();
 c.font='bold 20px Segoe UI';c.textAlign='center';c.textBaseline='middle';
 for(let k=0;k<32;k++){
  const a=(k*11.25-x)*deg,dx=Math.sin(a),dy=-Math.cos(a);
  if(k%8===0){c.fillStyle=k?'#bdced8':'#98e5d9';c.fillText('NESW'[k/8],dx*79,dy*79)}
  c.strokeStyle='#94aeba94';c.beginPath();c.moveTo(dx*53,dy*53);c.lineTo(dx*59,dy*59);c.stroke()
 }
 c.rotate(-direction*deg);
 c.fillStyle='#1b303b';c.fillRect(-24,-24,48,48);c.strokeStyle='#bcd0d9';c.lineWidth=2;c.strokeRect(-24,-24,48,48);
 c.fillStyle='#8adccb';c.fillRect(-24,-25,48,7);c.restore();
 $('bearing').textContent=Math.round(x)%360+'°  '+(tilt>0?'+':'')+Math.round(tilt)+'°';
}
// NIST NCSTAR 1, table 6-1. Fixed EDT on this date regardless of
// the viewer's local time zone. Round only for the clock readout.
function nyTime(n){
 const sec=10*3600+28*60+22+Math.round(n/30);
 return [Math.floor(sec/3600),Math.floor(sec/60)%60,sec%60].map(q=>String(q).padStart(2,'0')).join(':');
}
function updateUI(mast){
 const [a,b]=limits();
 slider.value=t;slider.style.setProperty('--progress',(t-a)/(b-a)*100+'%');
 $('seconds').textContent=seconds(t);
 const ny=nyTime(t);
 if($('nyHms').textContent!==ny){
  $('nyHms').textContent=ny;$('nyClock').dateTime='2001-09-11T'+ny+'-04:00';
 }
 if(!running)slider.setAttribute('aria-valuetext',seconds(t)+' seconds, approximately '+ny+' New York time');
 else if(slider.hasAttribute('aria-valuetext'))slider.removeAttribute('aria-valuetext');
 $('fps').textContent=running?(hz?hz+' fps':'60 fps target'):(rate===.25?'60 fps target':'');
 const mobile=W<675;
 let s='';
 const height=(id,p)=>'<div><strong>'+id+'</strong><span>'+(p?'~'+Math.round(p[2])+' m':'—')+'</span></div>';
 const describeFall=()=>{
  const active=falling.filter(r=>r.id!=='arm'&&!r.estimated&&r.alpha>.08);
  const names=active.map(r=>{
   const angle=r.long&&r.views?' · '+Math.round(Math.asin(Math.abs(r.x[2]))/deg)+'°':'';
   return height(r.name+angle,r.views?r.p:null)
  }).join('');
  const extra=active.some(r=>r.long)?'Angles are relative to horizontal. Heights follow the outer tips. Hidden ends and bracing are estimated.':'The two small shapes and their depths are approximate.';
  return names+'<p>'+extra+' A dash marks a gap in the track.</p>';
 };
 if(view===0){
  const phase=t<0?'Lead-in':t<41?'Onset':t<175?'Upper collapse':t<310?'Falling trails':t<382?'Lower cloud':t<560?'Emerging remnants':t<905?'Above the dust':t<=1017?'Remnant descent':'Dust and falling steel';
  const visible=rows.map((r,k)=>r?partID(k):'').filter(Boolean).join(' / ');
  s=(mobile?'':'Estimated geometry  /  ')+phase+(visible?'  ·  '+(visible.length>24?rows.filter(Boolean).length+' pieces':visible+' debris'):'');
  $('readings').innerHTML='<div><strong>Visible points</strong><span>'+featureCount+'</span></div><p>A trace follows contrast in the footage. Several can mark one object. <span style="color:#9cffff">Turquoise</span> marks 5 or more recordings and <span style="color:#c4dffd">pale blue</span> marks 3 or 4.</p>';
  if(studyingJets()){
   const active=observedJets(),weak=active.filter(v=>v.limited).map(v=>v.name);
   if(active.length){
    s=active.length===1?'Façade jets  /  '+active[0].name:
     mobile?active.length+' jet tracks':'Façade jets  /  '+active.length+' fitted positions';
    if(!prefs.dust)s+='  ·  Isolated';
    const note=weak.length?'Limited angles for '+weak.join(', ')+'.':'Each marker has at least three camera groups.';
    $('readings').innerHTML=active.map(v=>height(v.name+' · '+v.count+' clips',v.point)).join('')+'<p>'+note+' Hidden shapes and the ends of trails are estimates.</p>';
   }
  }
  if(chapter===12||chapter===13)s=mobile?'Estimated sightline':'Estimated sightline  /  Roofs for scale, obscured sections inferred';
  if(chapter>=42&&chapter<=47&&t<146)s=!prefs.fires?'Fires & vents off':shot()[0]+(mobile?'':'  /  Estimated fire and smoke');
  if(chapter===47&&t<190)s=prefs.dust?'North face  /  Estimated cloud shape':'Dust off';
  if(chapter===23)s='Corner descent  /  Estimated cloud edge';
  if(chapter===24||chapter===25){
   const name=chapter===24?'White trails':'Wide dark edge';
   s=!prefs.debris?'Debris off':name+(mobile?'':'  /  Estimated shape and depth');
   if(prefs.features)$('readings').innerHTML=(chapter===24?[10,11,12]:[9]).map(k=>height(fragments[k][1],rows[k]?.[0])).join('')+
    '<p>Approximate heights of the visible ends. The attachments behind the dust are uncertain.</p>';
  }
  if(chapter===32&&t>=570&&t<=735){
   s=prefs.remains?'Falling sections  /  Estimated motion':'Remnants off';
   if(prefs.features&&prefs.remains)$('readings').innerHTML=describeFall();
  }
  if(chapter===26||chapter===27)s=prefs.glints?'White flashes  /  Estimated depth':'White flashes off';
  if(cloudProfile())s=shot()[0]+'  /  '+(originalCloud?'13:52 build':'Estimated cloud shape');
  if(chapter===33){
   s=!prefs.dust?'Dust off':'Spreading crown  /  '+(originalCloud?'13:52 build':'Estimated opacity');
   if(prefs.features&&prefs.dust&&!originalCloud)$('readings').innerHTML=
    '<p>The outer rolls spread and let more light through. Their density and the shapes behind them are estimates.</p>';
  }
  if([17,22].includes(chapter)&&t>=187&&t<=310){
   s=originalCloud?'13:52 build · Select Detailed for window puffs':!prefs.jets?'Façade jets off':!prefs.windows?'Window puffs off':'West face  /  Estimated outlets and motion';
  }
  if(chapter===16){
   if(originalCloud||!prefs.flashes||!prefs.dust)s=originalCloud?'13:52 build · Select Detailed to show light estimates':!prefs.dust?'Enable Dust to see the light estimates':'Wall glow off';
   else if(chapter===16&&t<114)s='Wall glow  /  Estimated from recorded colour';
  }
  if(chapter===7)s=mobile?'Upper puffs':t>581?'Upper cloud  /  Individual lobes increasingly uncertain':'Hanging puffs  /  Estimated shape and motion';
  if(chapter===48)s=originalCloud?'Leaning edge  /  Select Detailed':!prefs.debris?'Debris off':
   !prefs.inferred?'Inferred depth off':t<166||t>269?'Leaning edge  /  Outside tracking interval':
   t>244?'Tumbling piece  /  Sauret only  ·  Estimated depth':
   t>197?'Tumbling piece  /  Sauret and Onno':'Leaning edge  /  Estimated depth';
  if((chapter===7||chapter===48)&&prefs.features){
   const cap=d.scene.cloudMarks[Math.round(t/6)*6]?.cap,dark=d.scene.cloudMarks[Math.round(t)]?.finger;
   const tip=exposedEdge(),chip=turningChip();
   if(chapter===7&&tip&&!mobile)s='Hanging puffs  /  Leaning edge  ·  Estimated depth';
   $('readings').innerHTML=height('Bright rim',cap)+height('Dark finger',dark)+
    (chip?height('Tumbling piece',chip):'')+
    (tip?height('Leaning edge',tip)+'<p>Exposed end in Sauret. The lower section and its depth are estimates.</p>':
     chip?'<p>Sauret and Onno show the same turn. The model estimates the length and orientation.</p>':
     chapter===48&&t>244&&t<=269&&!originalCloud&&prefs.debris&&prefs.inferred?
      '<p>Only Sauret guides the final turn. Depth is estimated.</p>':
      '<p>Nearest matched height. A dash means the landmark could no longer be resolved at this sample.</p>');
  }
  if(chapter===8)s=mobile?'Chimney':'Chimney  /  Estimated cross-sections from recorded outlines';
  if(chapter===50){
   const points=crestMarkers();
   s=originalCloud?'Paired crests  /  Select Detailed':!prefs.dust?'Dust off':
    !points.length?'Paired crests  /  Outside tracking interval':mobile?'Crests · est.':
    points.length===2?'Paired crests  /  Lower depth estimated':'High crest  /  Estimated depth';
   const east=t>=339&&t<=438;
   const high=east?'WCBS and Main &amp; Ballou guide the high crest.':'WCBS guides the high crest here. Its depth is estimated.';
   const gap=Math.abs(t-306)<1.5||Math.abs(t-375)<1.5;
   const lower=points.length<2?'':gap?' The lower outline is interpolated across a gap in WCBS.':
    Comparison.enabled&&Comparison.current===129?' Dust hides much of the lower crest here. Its estimated position comes from WCBS.':
    ' WCBS guides the lower crest. Its depth is estimated.';
   if(prefs.features)$('readings').innerHTML=points.map(([id,p])=>height(id,p)).join('')+
    '<p>'+(points.length?high+lower+' Lines show the past 0.6 s of each changing outline.':
     'Select Detailed and enable Dust to see the estimated outlines between +9.50 and +15.50 s.')+'</p>';
  }
  if(chapter===11||chapter===49){
   if(chapter===11){
    const rec=d.ground.fork,v=rec.samples[Math.round(t)-rec.first];
    s=mobile?'Descending fork':v?.[3]?'Descending fork  /  Bright tip  ·  '+v[3]+' recordings':'Descending fork  /  Tip obscured or unresolved';
    if(prefs.features)$('readings').innerHTML=height('Bright tip',v?.[3]?v:null)+'<p>Height of the visible edge. The upper attachment is inferred.</p>';
   }else{
    s=originalCloud?'Early split  /  Select Detailed':!prefs.debris?'Debris off':
     !prefs.inferred?'Inferred depth off':'Early split  /  Outside tracking interval';
    if(prefs.features)$('readings').innerHTML='<p>The early finger is tracked from +7 to +9 seconds.</p>';
   }
   const early=earlyMarkers();
   if(early.length){
    s=mobile?'Early split':'Early split  /  ABC, Onno and Main–Ballou  ·  Estimated depth';
    if(prefs.features)$('readings').innerHTML=early.map(q=>height(q.name,q.point)).join('')+
     '<p>Early finger fitted to three views. The shape of the emitting piece is inferred.</p>';
   }
   const ends=southMarkers();
   if(ends.length){
    s='Southern edge  /  WCBS tip tracks  ·  Depth estimated';
    if(prefs.features)$('readings').innerHTML=ends.map(q=>height(q.name,q.point)).join('')+
     '<p>Positions fitted to WCBS. Depth, shapes and the match to the Damas view are estimates.</p>';
   }
  }
  if(chapter===10){
   s=mobile?'Ground front':t<547?'Ground front  /  Estimated spread below roofs':'Ground front  /  Visible edges fitted, hidden spread estimated';
   if(prefs.features){
    const row=k=>GroundFront.mark(d.ground.fronts[k],t);
    $('readings').innerHTML=height('East',row(0))+height('West',row(2))+height('Near',row(5))+'<p>Estimated edge height, sampled every 0.1 s. Gaps have too little visible support.</p>';
   }
  }
  if(chapter===9)s=mobile?'Downwind plume':'Downwind plume  /  Fading edge indicates limited coverage';
  if(chapter===6&&t<=147&&prefs.tower){
   const r=mast.record;
   s=mobile?'Antenna  /  '+r[6]+' sources':'Antenna tilt  /  '+r[6]+' recordings  ·  Roof angle estimated';
   $('readings').innerHTML=height('Upper band',mast.pin)+'<div><strong>Upper band</strong><span>'+r[6]+' files</span></div><div><strong>Lower band</strong><span>'+r[7]+' files</span></div><p>The line follows the fitted upper band. The roof angle is inferred.</p>';
  }
 }else if(view===1){
  s=mobile?'Debris · Estimated shapes':(prefs.context?'Hatching shows occluded debris':'Isolated debris')+'  /  Fitted motion, approximate shape';
  const seen=rows.filter(Boolean),pose=seen.length===1?seen[0]:null;
  let desc=pose?.[1].length?pose[1].length+(pose[1].length===1?' recording · ':' recordings · ')+Math.round(pose[2][0])+'° span. ':'';
  const carried=rows.flatMap((r,i)=>r&&t>d.parts.depthUntil[i]?[partID(i)]:[]);
  const limited=rows.flatMap((r,i)=>r?.[3]==='limited'?[partID(i)]:[]);
  if(carried.length){
   const why=carried.join(' and ')+' · Estimated continuation';
   desc+=why+'. The visible edge guides the fall. Depth is less certain.';
   s=mobile?why:s.split('  /  ')[0]+'  /  '+why
  }else if(limited.length){
   const why=limited.join(' and ')+' · Limited viewpoints';
   desc+=why+'. Nearby frames help estimate the depth.';
   s=mobile?why:s.split('  /  ')[0]+'  /  '+why
  }else desc+=pose&&pose[1].length<=3?'Depth is less certain with few viewpoints.':'Thickness and hidden surfaces are inferred.';
  if(rows[9])desc+=' The dark lower lip guides J. Its back and upper edge are estimates.';
  if(rows[13])desc+=' N follows the long edge in ABC Dub 2 and 5 Penn Plaza. The BBC and northwest views constrain its turn. The width behind the dust is estimated.';
  if(rows[10]||rows[11]||rows[12])desc+=' The tips follow bright streaks in CBS. The separate shapes and their depth are estimates.';
  if(pose===rows[8]&&pose)desc+=' The opening and corner positions guide the bend. Individual ribs are estimates.';
  $('readings').innerHTML=rows.map((r,k)=>prefs[fragments[k][0]]?height(fragments[k][1],r&&center(r,k)):'').join('')+'<p>'+desc+'</p>';
  if((picked||wpixStrip())&&smallRows.length){
   const r=smallRows[0],track=r.track,src=track.ids.filter((j,i)=>r.mask&(1<<i));
   const type=track.north?'Two nearby views':track.ids.length===1?'Inferred depth':'Multiview fit';
   const sample=src.length===0?'Interpolated position':src.length===1?'One view at this sample':src.length+' views at this sample';
   const detail=src.length?(src.length>1?'Sources ':'Source ')+src.join(' · '):sample;
   s=track.id+'  ·  '+(mobile?sample:type+'  /  '+detail);
   const note=wpixStrip()?'Watch the turn beside the right edge in 5 Penn Plaza Wide. The projected drop is better constrained than motion toward the camera.':track.north?'The two camera angles are close. Depth, thickness and rotation are uncertain.':type+' over the path. Cross section and hidden faces are estimated.';
   $('readings').innerHTML=height(track.id,r.p)+'<p>'+sample+'. '+note+'</p>'
  }else if(fragmentGroup()){
   const multi=smallRows.filter(r=>r.track.ids.length>1).length,one=smallRows.length-multi;
   s=smallRows.length+' active tracks  ·  '+(mobile?'Tap to inspect':'Select a fragment to examine its motion');
   $('readings').innerHTML='<div><strong>Multiview</strong><span>'+multi+'</span></div><div><strong>Inferred depth</strong><span>'+one+'</span></div><p>Counts include hidden pieces. A track can end as a piece passes behind dust.</p>'
  }
 }else if(OriginStudy.active()){
  s=OriginStudy.status(mobile);
 }else if(fallStudy()&&t>=570&&t<=735){
  s=!prefs.falling?'Falling sections off':t<626?'Earlier pieces  /  Estimated depth':'Falling sections  /  Estimated ends';
  if(t>=626&&t<=642&&chapter===9)s=prefs.glints?'White flashes  /  Estimated depth':'White flashes off';
  $('readings').innerHTML=prefs.falling?describeFall():'<p>Enable Falling sections to follow the moving tips.</p>';
 }else{
  s=t>1017?(prefs.structure?'Estimated descent and settling':'Beyond measured interval'):t>978?'North view · Descending edge':mobile?'Remnants · Estimated sections':prefs.structure?chapter===10?'Outer rails  /  Estimated hinge and lower frame':'Reconstructed frame  /  Hidden sections inferred':'Visible ridges  /  Fitted sections only';
  $('readings').innerHTML=t>978?'<p>A lower edge descends in the north view until 33.90 s. The soft outline higher up can include dust. The subsequent path and final positions are estimates.</p>':remnantRows().map((r,k)=>height(label[k+2],r?.[0])).join('')+'<p>Dashes mark gaps in the observations. Bracing and hidden shapes are inferred.</p>';
 }
 if(view===0&&t<0)$('readings').innerHTML='<p>Smoke motion is estimated from the long recording. Negative time counts down to the common origin.</p>';
 if(view===0&&t>1042){
  s=mobile?'Estimated spread':'Estimated spread  /  Lower front and chimney';
  $('readings').innerHTML='<p>After 34.73 s the spread follows the broad skyline views. Depth and local motion are estimated.</p>';
 }
 const camName=$('camera').title.split(' · ')[0];
 $('display').textContent=Comparison.enabled?(freeOrbit?(mobile?'Free orbit · independent angle':camName+'  /  Free orbit · Follow to realign'):(mobile?camName:camName+'  /  '+s)):s;
 if(view===0&&prefs.jets&&!originalCloud&&prefs.southTest&&t>=0&&t<148)$('display').textContent=mobile?'South test · assumed depth':'South test  /  Two possible patches · depth and openings assumed';
 else if(interiorVisible()&&jetTime())$('display').textContent=mobile?'Estimated interior flow':'Jet cutaway  /  Interior paths and timing are estimates';
 $('back').disabled=t<=a&&!running;$('forward').disabled=t>=b&&!running;
 dial()
}
function render(){
 if(!Comparison.prepare())return;
 const opts=fitCamera();let flags=0;
 if(view===0)flags=(prefs.tower?1:0)|(prefs.dust?2:0)|(prefs.plume?4:0);
 if(view===0&&prefs.jets&&!prefs.dust&&jetTime())flags|=10;
 if(view===1&&prefs.context)flags=7;
 const showParts=view===1&&(fragmentGroup()||chapter===10),main=view===0&&prefs.debris;
 const inspectWall=OriginStudy.wall()&&prefs.wallParts;
 smallRows=inspectWall?SmallParts.sample(d.smallParts,t,true,true,true,true,null,true):SmallParts.sample(view===1?pieceList():d.smallParts,t,main||sideFilter()!==-1,main||sideFilter()!==1,
  main||view===1&&prefs.chips,(main||showParts||view===1&&prefs.chips)&&prefs.inferred,picked,main&&prefs.inferred&&!originalCloud);
 rows=inspectWall?fragments.map((_,i)=>read(d.parts,t,i)):view===2?[null]:picked?[]:fragments.map(([key],i)=>(view===0?prefs.debris&&(!originalCloud||i<13):prefs[key])?read(d.parts,t,i):null);
 remnants=view===2||(view===0&&prefs.remains&&t>=382)?d.steel.frames.map(tr=>{
  const n=Math.floor(t),a=tr[n],b=tr[n+1],f=t-n;
  if(!a||!b||!f)return a;
  const v=a.slice();v[0]=a[0].length===3||b[0].length===3?blend(a[0],b[0],f):interpolateLine(a[0],b[0],f);v[5]=a[5]+(b[5]-a[5])*f;return v
 }):[];
 const carrySections=view===2?prefs.structure:view===0&&!originalCloud&&prefs.inferred;
 const showSections=view===2?prefs.falling:prefs.remains;
 const carryFrame=carrySections&&showSections;
 falling=(view===2||view===0)&&showSections&&(carrySections||t>=570&&t<=735)?
  FallingSections.sample(carrySections?d.sections.tracks:d.steel.falling,t,carrySections):[];
 graphics.draw({...opts,t:Math.max(0,t),leadTime:Math.min(0,t)/30,flags,rows,falling,original:view===0&&originalCloud,
  flashes:view===0&&!originalCloud&&prefs.flashes&&prefs.dust,
  persistent:inspectWall||main&&prefs.inferred&&!originalCloud,carryFrame,
  guides:prefs.guides,inspectWall,originPiece:OriginStudy.current()?.id,inspectHat:OriginStudy.current()?.hat?(prefs.hatContext?1:2):0,
  openFrame:!OriginStudy.wall()&&OriginStudy.current()?.open?OriginStudy.current():null,
  through:main&&prefs.through&&!originalCloud,
  carryMast:view===0&&prefs.tower&&prefs.inferred&&!originalCloud&&t>d.scene.mast.length-1,
  trails:prefs.trails,showHeads:main&&prefs.inferred,glints:prefs.glints&&!OriginStudy.active(),faint:prefs.faint,allAngles:prefs.allAngles,pixelRatio:world.height/Math.max(1,H),
  recording:Comparison.enabled&&!freeOrbit?Comparison.current:0,
  windows:view===0&&prefs.windows,candidates:view===0&&prefs.candidates,southTest:view===0&&prefs.southTest,interiorJets:interiorVisible(),
  fires:view===0&&!originalCloud&&prefs.fires&&prefs.tower,
  jetExposure:running&&prefs.blur&&view===0?.25+.26*Math.min(1,rate):0,
  marked:view===0&&prefs.features&&!studyingJets(),hideJets:view===0&&!prefs.jets,fragments:smallRows,selected:!!picked,remnants,isolated:view===1,structure:view===2?prefs.structure:view===0&&prefs.remains,inspection:view===2,roofs:view===0&&prefs.roofs,veil:view===2?prefs.veil&&!OriginStudy.active():view===0&&prefs.remains,precise:!running});
 annotations(opts.mast);updateUI(opts.mast);frames++;needs=false;
}
function hidePanel(){
 $('panel').classList.remove('show');$('menu').setAttribute('aria-expanded','false')
}
function zoom(k){
 if(fixedCamera)fixedCamera.size=clamp(fixedCamera.size*k,4,3400);
 else span=clamp(span*k,view===0?13:5,view===0?2350:470);
 invalidate()
}
function controls(){
 const points=new Map();let lastSpan=0,gesture;
 const coords=()=>Array.from(points.values()),dist=()=>Math.hypot(coords()[0].x-coords()[1].x,coords()[0].y-coords()[1].y);
 world.onpointerdown=e=>{
  hidePanel();world.focus({preventScroll:true});world.setPointerCapture(e.pointerId);points.set(e.pointerId,{x:e.clientX,y:e.clientY});
  if(points.size===2)lastSpan=dist();
  gesture={x:e.clientX,y:e.clientY,tap:points.size===1&&e.button===0&&!e.shiftKey,pan:(Comparison.enabled&&!freeOrbit)||e.shiftKey||e.button===1||e.button===2};
 };
 world.onpointermove=e=>{
  const a=points.get(e.pointerId);if(!a)return;
  const dx=e.clientX-a.x,dy=e.clientY-a.y;
  if(Math.hypot(e.clientX-gesture.x,e.clientY-gesture.y)>4)gesture.tap=false;
  points.set(e.pointerId,{x:e.clientX,y:e.clientY});
  if(points.size===2){const n=dist();if(n>2&&lastSpan>2)zoom(lastSpan/n);lastSpan=n}
  if(points.size>1||gesture.pan||e.shiftKey){
   if(fixedCamera){
    const [R,V]=cameraAxes(az,elev,view===0&&chapter===13?-4.72:0),k=1/(scalePx*points.size);
    const q=plus(plus(fixedCamera.target,R,-dx*k),V,dy*k);
    fixedCamera.target=q.map((x,i)=>clamp(x,i===2?-580:-2050,i===2?1550:2050));
   }else{
    pan=clamp(pan-dx/(scalePx*points.size),-1720,1720);
    z=clamp(z+dy/(scalePx*points.size),-580,1390)
   }
  }else{az=(az-dx*.27)%360;elev=clamp(elev+dy*.22,-87,87)}
  invalidate();
 };
 world.onpointerup=e=>{
  const tap=points.has(e.pointerId)&&gesture.tap;
  points.delete(e.pointerId);
  if(tap&&!picked&&view===1&&(fragmentGroup()||chapter===10)){
   const part=SmallParts.pick(smallRows,project,e.clientX,e.clientY,e.pointerType==='touch');
   if(part)inspectFragment(part);
  }
 };
 world.onpointercancel=world.onlostpointercapture=e=>points.delete(e.pointerId);
 $('groupBack').onclick=()=>inspectFragment(null);
 $('piece').onchange=e=>inspectFragment(d.smallParts.find(r=>r.id===e.target.value)||null);
 world.oncontextmenu=e=>e.preventDefault();
 world.addEventListener('wheel',e=>{e.preventDefault();zoom(Math.exp(clamp(e.deltaY*(e.deltaMode===1?16:1)*.00125,-.54,.54)))},{passive:false});
 $('plus').onclick=()=>zoom(.78);$('minus').onclick=()=>zoom(1/.78);
 $('north').onclick=()=>{az=0;elev=0;invalidate()};
 $('freeOrbit').onclick=()=>{changeCameraMode(true);hidePanel()};
 $('follow').onclick=()=>{changeCameraMode(false);hidePanel()};
 $('reset').onclick=()=>{const [,,a,e,r,p,h]=shot();az=a;elev=e;span=picked?clamp(picked.length*3.35,10,21):r;pan=p;z=h;fixedCamera=null;invalidate()};
}

// A plot link names a point in world space. Intersect the corresponding
// camera ray with the pan plane of the current shot, then let Follow,
// zoom and the existing share controls work normally.
function aimComparison(q){
 if(view!==0||chapter!==2||!Comparison.enabled||freeOrbit||!q.has('aim'))return;
 const v=q.get('aim').split(',').map(Number);
 if(v.length!==4||!v.every(Number.isFinite))return;
 const {target}=fitCamera(),axis=Comparison.ensure()?.axis;
 if(!axis)return;
 const [right,,front]=cameraAxes(axis[0],axis[1]);
 const eye=plus(axis.slice(3),front,axis[2]);
 const ray=sub(v.slice(0,3),eye),normal=[front[0],front[1],0];
 const distance=dot(ray,normal);
 if(Math.abs(distance)<1)return;
 const point=plus(eye,ray,dot(sub(target,eye),normal)/distance);
 pan=clamp(pan+dot(sub(point,target),right),-1720,1720);
 z=clamp(z+point[2]-target[2],-580,1390);
 span=clamp(span*v[3]/displayedCamera.size,5,2350);
}

function restore(){
 const q=new URLSearchParams(location.hash.slice(1));
 const renderMode=q.get('quality');
 if(['native','fine','auto'].includes(renderMode)){
  quality=renderMode;$('quality').value=quality;
 }
 originalCloud=q.get('cloud')==='1352';
 const num=(key,lo,hi,def)=>q.has(key)&&Number.isFinite(+q.get(key))?clamp(+q.get(key),lo,hi):def;
 const i=Math.round(num('view',0,2,0));
 choose(i,Math.round(num('shot',0,pages[i].shots.length-1,pages[i].home)));
 for(const k in prefs)if(q.has(k))prefs[k]=q.get(k)==='1';
 if(q.has('origin')){
  prefs.floorA=q.get('origin')==='floor';
  prefs.coreA=q.get('origin')==='core'
 }
 if(view===0&&(chapter===14||chapter===15)&&!prefs.dust&&!prefs.plume&&!prefs.tower&&!q.has('debris'))prefs.debris=false;
 if(OriginStudy.active()&&q.has('member'))OriginStudy.select(q.get('member'),false);
 if(view===1&&(fragmentGroup()||chapter===10)&&q.has('piece')){
  picked=pieceList().find(r=>r.id===q.get('piece')&&(!sideFilter()||r.side===sideFilter()))||null;
  if(picked){
   prefs[picked.ids.length>1?'chips':'inferred']=true;
   if(!q.has('context'))prefs.context=false;
   span=clamp(picked.length*3.35,10,21);t=Math.round((picked.start+picked.end)*.5);ticks();
  }
 }
 const [a,b]=limits();
 t=Math.round(num('t',a,b,t));az=num('az',-360,360,az);elev=num('el',-87,87,elev);span=num('s',5,2350,span);pan=num('p',-1720,1720,pan);z=num('z',-580,1390,z);
 const r=Number(q.get('speed'));rate=all('#speeds button').some(b=>+b.dataset.rate===r)?r:1;
 loop=num('loop',0,1,0)>0;
 freeOrbit=q.get('orbit')==='1';
 if(freeOrbit&&q.has('focus')){
  const f=q.get('focus').split(',').map(Number);
  if(f.length===7&&f.every(Number.isFinite)){
   fixedCamera={target:[clamp(f[0],-2050,2050),clamp(f[1],-2050,2050),clamp(f[2],-580,1550)],
    size:clamp(f[3],4,3400),lens:[clamp(f[4],-2,2),clamp(f[5],-2,2),clamp(f[6],0,.004)]};
  }
 }
 Comparison.restore(q);aimComparison(q);cameraUI();panel();transport();
}
async function share(){
 const q=new URLSearchParams({view,shot:chapter,t:Math.round(t),az:az.toFixed(1),el:elev.toFixed(1),s:span.toFixed(1),p:pan.toFixed(1),z:z.toFixed(1),speed:rate,loop:+loop});
 for(const [k] of head().layers)q.set(k,+prefs[k]);
 q.set('quality',quality);
 if(view===0)q.set('through',+prefs.through);
 if(view===0&&originalCloud)q.set('cloud','1352');
 if(picked)q.set('piece',picked.id);
 if(OriginStudy.current())q.set('member',OriginStudy.current().id);
 if(OriginStudy.current()?.hat)q.set('hatContext',+prefs.hatContext);
 if(OriginStudy.current()?.open)q.set('origin',OriginStudy.current().kind);
 if(freeOrbit){
  q.set('orbit','1');
  if(fixedCamera)q.set('focus',[...fixedCamera.target.map(x=>x.toFixed(3)),fixedCamera.size.toFixed(3),...fixedCamera.lens.map(x=>x.toFixed(9))].join(','));
 }
 Comparison.share(q);
 const s=location.href.split('#')[0]+'#'+q.toString();
 history.replaceState(null,'',s);
 try{await navigator.clipboard.writeText(s);toast('Link copied with time and camera position.')}catch(e){toast('View saved to the address bar. Copy the URL to share it.')}
}
function bind(){
 $('original').onclick=()=>selectCloud(true);
 $('detailed').onclick=()=>selectCloud(false);
 $('through').onclick=()=>{prefs.through=!prefs.through;cloudButtons();invalidate()};
 $('quality').onchange=()=>{quality=$('quality').value;resolution=1;try{localStorage.setItem('wtc.geometry.quality',quality)}catch(e){}invalidate()};
 all('#views button').forEach((b,i)=>b.onclick=()=>{choose(i);hidePanel()});
 function setRate(value){
  if(rate===value)return;
  rate=value;
  if(running)start();else transport()
 }
 const menu=$('speedMenu');
 all('#speeds button').forEach(b=>{
  const value=+b.dataset.rate;
  menu.add(new Option(b.textContent,value));
  b.onclick=()=>setRate(value);
 });
 menu.value=String(rate);
 menu.onchange=()=>setRate(+menu.value);
 $('menu').onclick=()=>{$('menu').setAttribute('aria-expanded',String($('panel').classList.toggle('show')))};
 $('back').onclick=()=>seek(Math.round(t)-1);$('forward').onclick=()=>seek(Math.round(t)+1);
 $('play').onclick=()=>running?pause():start();
 ArchiveSound.bind(leadStart);
 $('begin').onclick=()=>fullSequence();
 $('lead').onclick=()=>fullSequence(true);
 $('repeat').onclick=()=>{loop=!loop;transport()};
 $('nextView').onclick=()=>choose((view+1)%pages.length);
 $('method').onclick=()=>{pause();hidePanel();$('about').showModal()};$('close').onclick=()=>$('about').close();
 $('about').onclick=e=>{if(e.target===$('about'))$('about').close()};
 $('share').onclick=share;
 if(!document.fullscreenEnabled)$('screen').hidden=true;
 $('screen').onclick=async()=>{try{if(!document.fullscreenElement)await document.documentElement.requestFullscreen();else await document.exitFullscreen()}catch(e){toast('Full screen is unavailable in this window.')}};
 slider.oninput=()=>seek(+slider.value);
 controls();
 window.addEventListener('hashchange',restore);
 window.addEventListener('resize',invalidate);
 window.addEventListener('keydown',e=>{
  if($('about').open){if(e.key==='Escape'){e.preventDefault();$('about').close()}return}
  if(e.target.closest('#audioMenu')&&(!$('soundPanel').hidden||e.key===' ')||e.target.matches('input[type=search]')||e.metaKey||e.ctrlKey||e.altKey)return;
  if(e.target.matches('select')&&[' ','ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;
  if(e.key==='Escape'){if(picked)inspectFragment(null);hidePanel();return}
  if(e.key===' '){e.preventDefault();if(!e.repeat)$('play').click()}
  if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();seek(Math.round(t)+(e.key==='ArrowLeft'?-1:1)*(e.shiftKey?30:1))}
  if(e.key==='Home'){e.preventDefault();seek(limits()[0])}
  if(e.key==='End'){e.preventDefault();seek(limits()[1])}
  if(e.key.toLowerCase()==='d')choose(view===1?0:1);
  if(e.key.toLowerCase()==='c')$('compare').click();
  if(e.key.toLowerCase()==='b'&&view===0&&!e.repeat)selectCloud(!originalCloud);
  if(e.key.toLowerCase()==='o'&&!e.repeat)changeCameraMode(!freeOrbit);
  if(e.key.toLowerCase()==='r')$('reset').click();
  if(e.key.toLowerCase()==='f')$('screen').click();
  if(e.key==='+'||e.key==='=')zoom(.85);
  if(e.key==='-')zoom(1/.85);
 });
 document.addEventListener('visibilitychange',()=>{if(document.hidden&&running)pause()});
 world.addEventListener('webglcontextlost',e=>{e.preventDefault();pause();loaded=false;$('loader').hidden=false;$('loadText').textContent='The graphics context was suspended. Restoring the scene…'});
 world.addEventListener('webglcontextrestored',()=>{graphics=Graphics.setup(world,d,invalidate);loaded=true;invalidate();$('loader').hidden=true});
}
boot();
