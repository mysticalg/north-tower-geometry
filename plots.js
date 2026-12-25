// Standalone analysis view. Only the plots load these source tables.
(async function(){
 'use strict';
 const $=id=>document.getElementById(id);
 const home=$('home').getAttribute('href');
 const half=31.75,jetLimit=82;
 const titles={eastLobe:'Front 1',westLobe:'Front 2',short:'Short hook',high:'Upper west',
  low:'Lower west',north:'Lower front',northJet:'North puff',westJet:'West puff'};
 const colors=['#8ee3d4','#c4b4fb','#f5f7ec','#ffb863','#75c5ff','#ff94ac','#c1d19a'],shapes=['dot','square','diamond','dot','square','diamond','diamond'];
 const faceName={W:'West',N:'North',E:'East',S:'South'};
 const directions={W:'North of SW',N:'East of NW',E:'South of NE',S:'West of SE'};
 const walls=Object.keys(faceName);
 const wall=r=>r.face||(r.west?'W':'N');
 const onWall=(f,u)=>f==='W'?{x:-half,y:u}:f==='N'?{x:u,y:half}:f==='E'?{x:half,y:u}:{x:u,y:-half};
 const distanceAlong=r=>({W:r.y,N:r.x,E:-r.y,S:-r.x})[wall(r)]+half;
 const onWallAxis=r=>walls.indexOf(wall(r))*2*half+distanceAlong(r);
 function compareLink(source,tick,point,size,clear=false){
  return home+'#view=0&shot=2&t='+tick+'&source='+source+'&footage=1&layout=side&quality=native&roofs=0&aim='+
   [...point,size].join(',')+(clear?'&dust=0&plume=0&debris=0&glints=0&windows=0':'');
 }
 function surveyLink(r,clear=false){
  const center=r.tip||[r.x,r.y,r.z];
  if(r.camera)return compareLink(r.camera,r.tick,center,r.kind==='context'?93:r.camera===178?63:64,clear)+(r.tentative?'&southTest=1':'');
  const at=r.seek??Math.round(r.tick);
  const az={W:-95,N:-13,E:97,S:168}[r.face];
  return home+'#view=0&shot=2&t='+at+'&az='+az+'&el=-6&quality=native&roofs=0&orbit=1&focus='+[...center,78,0,0,0].join(',');
 }
 function surveyNotes(r){
  const notes=[];
  if(r.camera)notes.push(data.name(r.camera)+' · frame '+r.frame);
  if(r.kind==='frame'&&tracking){
   notes.push(r.reference==='inferred'?'Model interpolation':r.reference==='one angle'?'Contrast in one recording':'Contrast in multiple recordings');
   if(r.cameras)notes.push(r.cameras.split(' ').map(data.name).join(', '));
  }else notes.push(r.reference);
  if(r.timing&&r.tick!=null)notes.push(r.timing);
  if(r.note)notes.push(r.note);
  if(!tracking&&r.tip)notes.push('Estimated tip at '+r.tip.map(u=>fixed(u,1)).join(', ')+' m');
  if(r.span)notes.push('Coordinates mark the centre of the search area.');
  if(r.anchor)notes.push('Height inferred.');
  return notes;
 }
 function extraLinks(r){
  const source=$('citation'),isolate=$('clear');
  const ref=jets&&r?.kind;
  const cited=ref&&(r.kind==='nist'||r.kind==='survey');
  $('open').textContent=cited?'View area ↗':ref?'Compare frame ↗':'View in 3D ↗';
  source.hidden=!cited;
  if(cited){
   source.href=r.source;
   source.textContent=r.kind==='nist'?'NIST report ↗':'Survey ↗';
  }
  isolate.hidden=!ref||r.kind!=='frame';
  if(!isolate.hidden)isolate.href=surveyLink(r,true);
 }

 const fixed=(x,n=2)=>Number(x).toFixed(n),sec=r=>r.tick==null?'—':fixed(r.tick/30);
 const when=r=>r.tick==null?r.timing:sec(r)+' s';
 const label=r=>r.name+' · '+when(r)+' · Z '+fixed(r.z,1)+' m';
 const opts=(el,items,val)=>{
  el.replaceChildren(...items.map(([key,text])=>new Option(text,key)));
  if(items.some(([k])=>k===val))el.value=val;
 };
 async function read(file){
  const response=await fetch('data/'+file+'?v='+(file.startsWith('jet-')?'south166':'arc146'));
  if(!response.ok)throw Error('Could not load '+file);
  return file.endsWith('csv')?response.text():response.json();
 }
 // The project CSVs contain only unquoted numbers, short labels and space-separated IDs.
 function parse(text){
  const [head,...lines]=text.trim().split(/\r?\n/),fields=head.split(',');
  return lines.map(line=>{
   const cells=line.split(',');
   if(cells.length!==fields.length)throw Error('Invalid source table');
   return Object.fromEntries(fields.map((key,i)=>[key,cells[i]]));
  });
 }
 function dataset([glints,tracks,windows,parts,cameras,surveyMap,samples]){
  const survey=parts.glintSurvey||{};
  const faint=new Set(survey.faint);
  cameras={...survey.sources,...cameras};
  // Source labels for supporting angles outside the interactive camera list.
  const localTitles={106:'NBC with Woolworth Building',115:'NIST 10 East Partial',
   122:'NIST 14 FDNY Tape1 54',153:'Richard Lee Brennan'};
  const name=id=>cameras[id]?.name||localTitles[id]||'Recording '+id;
  const viewName=id=>[name(id),cameras[id]?.angle].filter(Boolean).join(' · ');
  const flashes=parse(glints).map((r,i)=>{
   const g=parts.glints[i],id=r.recording,tick=+r.tick;
   if(!g||g[0]!==tick||g[1]!==+id||g[2]!==+r.estimate_x)throw Error('Flash table and 3D model versions differ');
   const turn=parts.turningGlint;
   const turning=survey.turn?survey.turn.includes(i):turn.peaks[turn.views.indexOf(+id)]===tick;
   const ref=r.reference;
   const category=ref==='dust'||ref==='plume'?0:ref==='wall'?1:2;
   return {id:'f'+i,group:id,name:name(id),tick,x:g[2],y:g[3],z:g[4],category,
    info:viewName(id)+' · frame '+r.source_frame,reference:ref,frame:r.source_frame,cameras:id,
    faint:faint.has(i),
    note:turning?'Two views share one moving highlight.':tick<0?'Lit north window.':ref==='paired views'?'Fitted across three camera angles.':g[13]?'Warm highlight.':faint.has(i)?'Fainter or less isolated peak.':'',
    focus:turning?turn.rows[tick-turn.first].slice(0,3):g.slice(2,5),ray:g.slice(5,8)};
  });
  if(parts.glints.length!==flashes.length)throw Error('Incomplete flash table');
  const paths={},tips=[],roots=[];
  for(const r of parse(tracks)){
   const key=r.feature,west=jetOrigins[key][0]<-31;
   const tip={id:'t'+tips.length,group:key,name:titles[key],west,tick:+r.tick,
    x:+r.x_m,y:+r.y_m,z:+r.z_m,category:west?1:0,info:(west?'West':'North')+' face · '+titles[key],
    reference:r.support,cameras:r.source_ids};
   tips.push(tip);
   (paths[key]??=[]).push(tip);
  }
  function outlet(west,u,z,tick,group,title,reference,cameras,extra={}){
   const x=west?-half:u,y=west?u:half;
   roots.push({id:'j'+roots.length,group,name:title,west,tick,x,y,z,category:group==='main'?2:west?1:0,
    info:(west?'West':'North')+' face · '+title,reference,cameras,...extra});
  }
  for(const [key,path] of Object.entries(paths)){
   const [x,y,z]=jetOrigins[key],west=x< -31;
   const cameras=[...new Set(path.flatMap(p=>p.cameras.split(' ')).filter(Boolean))].join(' ');
   outlet(west,west?y:x,z,path[0].tick,'main',titles[key],'First fitted tip',cameras,
    {track:key,note:'Path fitted through '+sec(path.at(-1))+' s.'});
  }
  windows.groups.forEach(({t,z,bays,cameras},index)=>bays.forEach((slot,j)=>{
   const feed=northFeed(t,z,slot,j);
   outlet(false,feed.x,z,Math.max(t,feed.onset),'north','Window group '+(index+1),'Model onset',cameras.join(' '));
  }));
  windows.wave.forEach(([onset,z,count,,,cameras,mid],index)=>{
   for(let i=0;i<count;i++){
    const feed=westFeed(onset,z,i);
    // Short feeds and the stronger three-bay band revisit existing outlets.
    const short=i<3?westFeed(onset,z,-i-1).start:undefined;
    const band=Math.abs(cornerRoot(index)-feed.root)<1.035?mid:undefined;
    outlet(true,feed.root,z,feed.start,'west','West row '+(index+1),'Model onset',cameras.join(' '),{short,band});
   }
  });
  // Preserve j0…j573 and the original tip IDs in old shared links.
  // Area references have a display centre but no inferred point source.
  const byKey=new Map();
  for(const item of surveyMap.records){
   const {id,name,kind,face,u,z,path,cameras}=item;
   const r={...item,...onWall(face,u),group:kind,cameras:(cameras||[]).join(' '),
    info:faceName[face]+' · '+name+' · '+item.media,category:kind==='frame'?3:kind==='nist'?4:kind==='survey'?5:6};
   if(path){
    r.track=id;titles[id]=name;byKey.set(id,r);
   }
   roots.push(r);
  }
  for(const row of parse(samples)){
   const base=byKey.get(row.feature);
   if(!base)throw Error('Unknown path in jet table');
   const tick=+row.tick,key=base.id;
   const tip={id:key+'-'+tick,group:key,name:base.name,tick,face:base.face,category:3,
    kind:'frame',tentative:base.tentative,camera:base.camera,frame:+row.reference_frame,
    x:+row.x_m,y:+row.y_m,z:+row.z_m,cameras:row.source_ids,reference:row.image_support,
    info:faceName[base.face]+' · '+base.name,note:base.tentative?'WCBS contrast only. Depth assumes travel perpendicular to the wall. A change in the surrounding cloud could look similar.':'Estimated centre. Local contrast can also come from surrounding dust.'};
   tips.push(tip);
   (paths[key]??=[]).push(tip);
  }
  const routes=JetInterior.build(parts.jets,windows,surveyMap.records);
  for(const r of roots){
   if(r.track)r.route=routes[r.track];
   else if(!r.kind)r.route=routes[JetInterior.rowKey(wall(r),r.west?r.y:r.x,r.z)];
  }
  for(const r of tips)r.route=routes[r.group];
  const sort=(a,b)=>(a.tick??Infinity)-(b.tick??Infinity);
  return {flashes,roots:roots.sort(sort),tips:tips.sort(sort),paths,name,unplaced:surveyMap.unplaced};
 }

 let data;
 try{
  data=dataset(await Promise.all(['glints.csv','jets.csv','windows.json','debris.json','cameras.json','jet-observations.json','jet-candidates.csv'].map(read)));
 }catch(err){
  $('loading').textContent=err.message+'. Reload to retry or use the source tables below.';
  return;
 }
 const {flashes,roots,tips,paths}=data;
 const cameraGroups=[...new Set(flashes.map(r=>r.group))].map(id=>[id,data.name(id)]).sort((a,b)=>a[1].localeCompare(b[1]));
 const jetGroups=[['all','All positions'],['frame','New image estimates'],['southTest','South test · tentative'],['nist','NIST observations'],['survey','Other survey areas'],['context','Upper plume'],
  ...walls.map(f=>[f,faceName[f]+' face']),['original','Original outlets'],['main','Eight principal outlets'],
  ['west','Southwest wave'],['band','Stronger west band'],['shortFeed','Short west feeds'],['north','North window groups'],
  ['tips','Eight fitted tip paths'],['tip-estimates','All estimated paths'],...Object.keys(paths).map(key=>['tip-'+key,'Tip · '+titles[key]])];
 let jets,tracking,records=[],shown=[],choice=null;
 const charts=[$('mainPlot'),$('plan')],positions=new Map();
 const mode=()=>jets?'jets':'flashes';
 const currentGroup=()=>$('group').value;
 function source(){
  const group=currentGroup();
  if(!jets)return group==='all'?flashes:flashes.filter(r=>r.group===group);
  if(tracking){
   if(group==='tips')return tips.filter(r=>!r.kind);
   if(group==='tip-estimates')return tips.filter(r=>r.kind==='frame');
   return paths[group.slice(4)];
  }
  if(group==='all')return roots;
  if(group==='southTest')return roots.filter(r=>r.tentative);
  if(walls.includes(group))return roots.filter(r=>wall(r)===group);
  if(group==='original')return roots.filter(r=>!r.kind);
  if(group==='band'||group==='shortFeed'){
   const band=group==='band',key=band?'band':'short';
   return roots.filter(r=>r[key]!=null).map(r=>({...r,tick:r[key],reference:band?'Band midpoint':'Short feed start'})).sort((a,b)=>a.tick-b.tick);
  }
  return roots.filter(r=>r.group===group);
 }
 function restore(){
  const [section,query]=location.hash.slice(1).split('?'),q=new URLSearchParams(query);
  jets=section==='jets';
  $('title').textContent=jets?'Gas jet positions':'White flash positions';
  document.title=$('title').textContent+' · North Tower';
  document.querySelectorAll('nav a').forEach(a=>{
   if(a.hash==='#'+mode())a.setAttribute('aria-current','page');else a.removeAttribute('aria-current');
  });
  $('peakRanges').hidden=jets;
  $('jetRanges').hidden=$('unsited').hidden=!jets;
  if(jets){
   $('wake').href=compareLink(146,246,[57,46,243],162);
   $('unplaced').replaceChildren(...data.unplaced.map(r=>{
    const p=document.createElement('p'),a=document.createElement('a');
    a.textContent=r.name+' ↗';a.href=r.source;a.target='_blank';a.rel='noopener';
    p.append(a,' · '+r.note);return p;
   }));
  }
  $('filterTitle').textContent=jets?'Positions':'Recording';
  opts($('group'),jets?jetGroups:[['all','All recordings'],...cameraGroups],q.get('group'));
  for(const key of ['from','to'])$(key).value=q.get(key)||'';
  $('record').textContent=jets?'Feature':'Recording';
  $('method').textContent=jets?
   'The original outlets use the first fitted tip or model onset. The new patches use a reference frame. Select a patch to compare that frame or isolate the jets. Bands mark approximate search areas. Sources may describe the same feature. A blank time means the source gives no reliable timestamp. Time filters and time plots omit those entries.':
   'Each row identifies a bright exposure. Timings before zero mark changes in already lit windows. The survey includes glints from moving objects. Some recordings are available only in the local study. Depth is estimated from the model surface or a reference position. Two views can show the same highlight, including the linked peaks at 8.70 and 8.80 s. The 3D view follows the estimated sight line. The White flashes layer defaults to off with reduced motion.';
  update(q.get('id'),q.get('axis'));
 }
 function remember(){
  const q=new URLSearchParams();
  if(currentGroup()!=='all')q.set('group',currentGroup());
  for(const key of ['from','to'])if($(key).value)q.set(key,$(key).value);
  if($('axis').selectedIndex)q.set('axis',$('axis').value);
  if(choice)q.set('id',choice.id);
  history.replaceState(null,'','#'+mode()+(q.size?'?'+q:''));
 }
 function update(id,axis){
  tracking=jets&&currentGroup().startsWith('tip');
  records=source();
  const walls=jets&&!tracking;
  const axes=[['x','East–west (X)'],['y','North–south (Y)'],['time','Time (s)']];
  if(walls)axes.unshift(['faces','Four façades']);
  if(walls&&records.length&&records.every(r=>wall(r)===wall(records[0])))axes.unshift(['face',faceName[wall(records[0])]+' face']);
  opts($('axis'),axes,axis);
  $('caveat').textContent=jets?
   (tracking?'Samples trace the estimated centre of a moving feature. Nearby cameras can share a sightline.':
    'Points show model positions. Bars mark reported areas. Several entries may describe one release. The footage leaves individual openings, composition and cause uncertain.'):
   flashes.length+' brightness peaks across '+cameraGroups.length+' recordings. The images show changes in light. Their 3D positions are estimates and their cause is unknown.';
  const low=$('from').value||-50.27,high=$('to').value||120;
  const timed=$('axis').value==='time'||$('from').value!==''||$('to').value!=='';
  shown=records.filter(r=>r.tick==null?!timed:+sec(r)>=+low&&+sec(r)<=+high);
  for(const b of $('jetRanges').querySelectorAll('button'))b.setAttribute('aria-pressed',String(currentGroup()===b.dataset.group));
  const unit=jets?(tracking?'tip samples':'positions'):'peaks';
  $('summary').textContent=shown.length+' of '+records.length+' '+unit;
  $('save').disabled=!shown.length;
  choice=shown.find(r=>r.id===id)||shown.find(r=>jets?r.id==='eastUpper':r.tick===219&&r.group==='35')||shown[0];
  const keys=jets?['North outlet','West outlet','Principal outlet','Image estimate','NIST','Other survey','Upper plume']:['Dust or plume','Wall','Other depth'];
  const categories=new Set(records.map(r=>r.category));
  $('key').innerHTML=keys.map((k,i)=>categories.has(i)?'<span><i class="'+shapes[i]+'" style="background:'+colors[i]+'"></i>'+k+'</span>':'').join('')+
   '<span><i class="dot" style="outline:2px solid #ffc37a"></i>Selected</span>';
  const body=$('rows');
  const rows=shown.map((r,i)=>{
   const tr=document.createElement('tr'),button=document.createElement('button');
   tr.dataset.i=i;
   button.textContent=sec(r);
   button.setAttribute('aria-label','Select '+label(r));
   tr.insertCell().append(button);
   const numeric=v=>fixed(v,r.kind&&!tracking?1:2);
   for(const value of [r.kind?wall(r)+' · '+r.name:r.name,numeric(r.x),numeric(r.y),numeric(r.z),r.frame!=null?'Frame '+r.frame+' · '+r.reference:r.reference])tr.insertCell().textContent=value;
   return tr;
  });
  body.replaceChildren(...rows);
  draw();select(choice);
 }
 function viewLink(r){
  if(jets&&r.kind)return surveyLink(r);
  const center=r.focus||[r.x,r.y,r.z];
  const az=jets?(r.west?-127:-34):Math.atan2(r.ray[0],r.ray[1])*180/Math.PI;
  const el=jets?-7:Math.asin(r.ray[2])*180/Math.PI;
  const tick=Math.round(r.tick+(jets&&!tracking?4:0));
  return home+'#view=0&shot=2&t='+tick+'&az='+fixed(az)+'&el='+fixed(el)+
   '&quality=native&roofs=0&orbit=1&focus='+[...center,jets?75:104,0,0,0].join(',')+'';
 }
 function projection(r){
  const panel=$('projection'),button=$('cutaway'),route=jets&&r?.route;
  panel.hidden=button.hidden=!route;
  if(!route)return;
  const {face,end,mouth,start,hit,floor,offset,ticks,row,tests}=route;
  const marginal=tests?.some(q=>q.hit!==hit);
  const crossing=hit?'Meets the core outline':'Passes the core by '+fixed(offset,1)+' m at the near edge';
  const heading=document.createElement('b');
  heading.textContent='Floor '+floor+(route.tentative?' · South test · assumed depth':' · Estimated inside path');
  panel.replaceChildren(heading,document.createElement('br'),
   crossing+' at X '+fixed(end[0],1)+' m, Y '+fixed(end[1],1)+' m. '+
   (marginal?'Small changes to the fit can put this path on either side of the corner. ':'')+
   'The dashed line '+(row||route.tentative?'uses the wall normal':'extends the early direction')+'. '+
   'The source is unknown. The animation allows '+fixed(ticks/30)+' s to reach the wall.');
  // Frame the mouth and its interior in profile, before detachment.
  const az={N:62,W:mouth[1]<0?-165:-22,E:151,S:115}[face],at=row?Math.ceil(start)+3:
   r.kind?Math.round(start+(route.last-start)*.46):start+6;
  button.href=home+'#view=0&shot=1&t='+at+'&az='+az+'&el='+(row?5:21)+'&orbit=1&speed=0.25'+
   '&dust=0&plume=0&debris=0&glints=0&tower=0&interior=1'+
   (row?'':'&windows=0')+(route.tentative?'&southTest=1&candidates=0':r.kind?'':'&candidates=0')+'&focus='+[...mouth,row?61:53,0,0,0].join(',');
 }
 function select(r,scroll=true){
  choice=r;
  const index=shown.indexOf(r);
  $('coordinates').textContent=jets&&r?.tip?'Nominal wall position':jets&&r?.span?'Area centre':tracking?'Tip position':'Selected position';
  $('prev').disabled=index<=0;$('next').disabled=index<0||index===shown.length-1;
  $('open').hidden=!r;extraLinks(r);projection(r);
  $('review').hidden=!r||jets;
  if(r&&!jets)$('review').hash='cam='+r.group+'&g='+r.frame;
  $('follow').hidden=!r?.track;
  $('rows').querySelector('[aria-current]')?.removeAttribute('aria-current');
  const panel=$('selected');
  if(!r)panel.textContent='No positions in this range. Reset the filters to see all positions.';
  else{
   const row=$('rows').rows[index];
   row.setAttribute('aria-current','true');
   if(scroll){
    const viewport=row.closest('.scroll'),top=row.getBoundingClientRect().top-viewport.getBoundingClientRect().top;
    if(top<42||top+row.offsetHeight>viewport.clientHeight)viewport.scrollTop+=top-viewport.clientHeight*.45;
   }
   const notes=jets&&r.kind?surveyNotes(r):[r.reference,r.note];
   if(jets&&!r.kind){
    if(tracking)notes[0]='Fit — '+r.reference+' · '+(r.cameras?r.cameras.split(' ').map(data.name).join(', '):'interpolated');
    else notes.push(r.west?fixed(r.y+half,1)+' m north of SW corner':fixed(r.x+half,1)+' m east of NW corner');
    if(r.short!=null)notes.push('Short feed '+fixed(r.short/30)+' s');
    if(r.band!=null)notes.push('Band midpoint '+fixed(r.band/30)+' s');
   }else if(!jets)notes[0]='Depth reference — '+r.reference;
   panel.replaceChildren();
   const time=document.createElement('strong'),info=document.createElement('div'),note=document.createElement('p'),coords=document.createElement('div');
   time.textContent=when(r);info.textContent=r.info;
   note.textContent=notes.filter(Boolean).join(' · ');
   coords.className='coords';
   coords.innerHTML=['x','y','z'].map(k=>'<span><b>'+k.toUpperCase()+'</b> '+fixed(r[k],1)+' m</span>').join('');
   panel.append(time,info,note,coords);
   $('open').href=viewLink(r);
  }
  highlight();remember();
 }

 // Elevation and plan use actual model metres. The unfolded axis runs
 // clockwise from the SW corner, with north, east and south unfolded.
 function plot(svg,plan){
  // A resize callback can arrive while a tab or its parent is hidden.
  // Keep a valid viewBox until the next measured layout.
  const width=Math.max(250,svg.clientWidth),height=Math.max(200,svg.clientHeight);
  const axis=plan?'plan':$('axis').value,faces=axis==='faces',time=axis==='time';
  const single=axis==='face';
  const compact=width<510;
  let x0=40,x1=width-16,y0=26,y1=height-39;
  if(plan){
   const span=Math.min(x1-x0,y1-y0);
   x0+=(x1-x0-span)/2;x1=x0+span;y1=y0+span;
  }
  const extent=jets?[-jetLimit,jetLimit]:[-170,220];
  // Fix the domain to the full track when the time range is narrowed.
  const detail=!plan&&tracking&&!['tips','tip-estimates'].includes(currentGroup());
  function bounds(get,pad){
   const vals=records.map(get);
   return [Math.min(...vals)-pad,Math.max(...vals)+pad];
  }
  // Expand a short interval so exposures a frame apart can be inspected.
  const moments=time&&shown.length?shown.map(r=>r.tick/30):null;
  const span=moments?Math.max(...moments)-Math.min(...moments):0;
  const pad=Math.max(.15,span*.055);
  const domain=moments?[Math.min(...moments)-pad,Math.max(...moments)+pad]:[-4,42];
  const dx=plan?extent:detail?bounds(r=>time?r.tick/30:r[axis],time?.12:1):faces?[0,254]:single?[0,63.5]:time?domain:jets?extent:axis==='y'?[-120,210]:extent;
  const dy=plan?extent:detail?bounds(r=>r.z,1):jets?[128,402]:[0,410];
  const x=v=>x0+(v-dx[0])/(dx[1]-dx[0])*(x1-x0);
  const y=v=>y1-(v-dy[0])/(dy[1]-dy[0])*(y1-y0);
  const X=r=>x(plan?r.x:faces?onWallAxis(r):single?distanceAlong(r):time?r.tick/30:r[axis]);
  const Y=r=>y(plan?r.y:r.z);
  const out=[];
  const line=(a,b,c,d,attr='')=>'<line x1="'+a+'" y1="'+b+'" x2="'+c+'" y2="'+d+'" '+attr+'/>';
  function text(a,b,t,anchor='middle',cls=''){
   out.push('<text x="'+a+'" y="'+b+'" text-anchor="'+anchor+'" class="'+cls+'">'+t+'</text>');
  }
  if(!time){
   const l=faces||single?x0:x(-half),u=faces||single?x1:x(half),top=plan?y(half):y0,btm=plan?y(-half):y1;
   out.push('<rect class="building" x="'+l+'" y="'+top+'" width="'+(u-l)+'" height="'+(btm-top)+'"/>');
   if(faces)for(const k of [63.5,127,190.5])out.push(line(x(k),y0,x(k),y1,'stroke="#87a7b5" stroke-width="2"'));
   if(plan&&jets){
    const [a,b]=JetInterior.extent;
    out.push('<rect x="'+x(-a)+'" y="'+y(b)+'" width="'+(x(a)-x(-a))+'" height="'+(y(-b)-y(b))+'" fill="#233a48" stroke="#87a7b5"/>');
    for(const [,u,v] of CoreLayout.plan)out.push('<circle cx="'+x(u)+'" cy="'+y(v)+'" r=".93" fill="#94b1bf"/>');
   }else if(plan)text(x(0),y(0)+4,'WTC 1','middle','caption');
  }
  function interval(range){
   const target=(range[1]-range[0])/(compact?5:9);
   return [.05,.1,.2,.25,.5,1,2,2.5,5,10,20,25,50,100].find(v=>v>=target);
  }
  const step=plan?(jets?30:50):interval(dx);
  const rise=plan?step:interval(dy);
  const grid=[];
  if(faces){
   for(let k=0;k<4;k++){
    const u=half+63.5*k;
    text(x(u),16,faceName[walls[k]],'middle','caption');
    if(!compact&&width>700)grid.push(line(x(u),y0,x(u),y1));
   }
   ['SW','NW','NE','SE','SW'].forEach((c,i)=>text(x(i*63.5),y1+18,c));
  }else{
   for(let v=Math.ceil(dx[0]/step)*step;v<=dx[1];v+=step){
    grid.push(line(x(v),y0,x(v),y1));text(x(v),y1+17,+fixed(v));
   }
  }
  for(let v=Math.ceil(dy[0]/rise)*rise;v<=dy[1];v+=rise){
   grid.push(line(x0,y(v),x1,y(v)));text(x0-8,y(v)+4,+fixed(v),'end');
  }
  const unit=plan?'Y (m)':'Z (m)';
  text(1,14,unit,'start','caption');
  const distance=single?directions[wall(records[0])]+' corner (m)':'';
  text((x0+x1)/2,height-3,faces?'Each face spans 63.5 m':single?distance:time?'Sequence time (s)':axis==='y'?'Y · north (m)':'X · east (m)','middle','caption');
  out.splice(time?0:1,0,'<g class="gridlines">'+grid.join('')+'</g>');
  if(tracking){
   const lines=new Map();
   for(const r of shown){
    if(!lines.has(r.group))lines.set(r.group,[]);
    lines.get(r.group).push(X(r)+','+Y(r));
   }
   for(const points of lines.values())out.push('<polyline points="'+points.join(' ')+'" fill="none" stroke="#e1f3ef" stroke-width="1.2"/>');
  }
  if(jets&&!tracking&&!time)for(const r of shown){
   if(!r.span)continue;
   const [p,q]=r.span.map(u=>({...r,...onWall(wall(r),u)}));
   out.push(line(X(p),Y(p),X(q),Y(q),'stroke="'+colors[r.category]+'" stroke-width="3" opacity=".62" stroke-linecap="round"'));
  }
  const marks=shown.map((r,i)=>({r,i,cx:X(r),cy:Y(r)}));
  positions.set(svg,{marks,x0,x1,y0,y1});
  const size=jets?(tracking?(detail?3.1:1.95):plan?2.4:Math.max(1.15,Math.min(3.25,(x1-x0)/(single?180:340)))):shown.length>400?(plan?1.65:2.35):plan?2.7:compact?3.2:4.3;
  for(const {r,cx,cy} of marks.slice().sort((a,b)=>a.r.category-b.r.category)){
   const s=(r.category>=2?size+(jets?(r.category===3?2.1:1.55):.7):size)*(r.faint?.76:1);
   const attrs='fill="'+colors[r.category]+'" fill-opacity=".88" stroke="#15212b" stroke-width="'+(s<2.6?.45:.8)+'"';
   out.push(shapes[r.category]==='dot'?'<circle cx="'+cx+'" cy="'+cy+'" r="'+s+'" '+attrs+'/>':
    '<rect x="'+(cx-s)+'" y="'+(cy-s)+'" width="'+2*s+'" height="'+2*s+'" '+attrs+
    (shapes[r.category]==='diamond'?' transform="rotate(45 '+cx+' '+cy+')"':'')+'/>');
  }
  if(!shown.length)text((x0+x1)/2,(y0+y1)/2,'No matching positions','middle','caption');
  out.push('<g class="selection"></g><circle class="candidate" r="8" visibility="hidden"/>');
  svg.setAttribute('viewBox','0 0 '+width+' '+height);
  svg.innerHTML=out.join('');
 }
 function highlight(){
  for(const svg of charts){
   const {marks,x0,x1,y0,y1}=positions.get(svg);
   const hit=marks.find(p=>p.r===choice),overlay=svg.querySelector('.selection');
   if(!hit){overlay.replaceChildren();continue}
   const {cx,cy}=hit;
   const tip=svg===charts[1]&&choice.tip&&!tracking?choice.tip:null;
   overlay.innerHTML='<path class="cross" d="M'+x0+' '+cy+'H'+x1+'M'+cx+' '+y0+'V'+y1+'"/>'+
    '<circle class="picked" cx="'+cx+'" cy="'+cy+'" r="9"/>';
   if(svg===charts[1]&&jets&&choice.route){
    const {end,mouth,hit}=choice.route,color=hit?'#89efdd':'#ffc37a';
    const x=v=>(x0+x1)/2+v*(x1-x0)/(2*jetLimit),y=v=>(y0+y1)/2-v*(y1-y0)/(2*jetLimit);
    const a=x(end[0]),b=y(end[1]),u=x(mouth[0]),v=y(mouth[1]);
    overlay.innerHTML+='<line class="projection" x1="'+a+'" y1="'+b+'" x2="'+u+'" y2="'+v+'" stroke="'+color+'" stroke-width="2.4" stroke-dasharray="4 2.5"/>'+
     '<circle cx="'+a+'" cy="'+b+'" r="3.3" fill="'+color+'" stroke="#11252f"/>';
    if(tracking)overlay.innerHTML+='<line x1="'+u+'" y1="'+v+'" x2="'+cx+'" y2="'+cy+'" stroke="#ffc37a" stroke-width="1.7"/>'+
     '<circle cx="'+u+'" cy="'+v+'" r="2.8" fill="#e3ecec"/>';
   }
   if(tip){
    // A leader shows the separation of a nominal wall position and
    // the estimated centre in the air, to scale in the plan.
    const tx=cx+(tip[0]-choice.x)*(x1-x0)/(2*jetLimit),ty=cy-(tip[1]-choice.y)*(y1-y0)/(2*jetLimit);
    overlay.innerHTML+='<path d="M'+cx+' '+cy+'L'+tx+' '+ty+'" stroke="#ffc37a" stroke-width="1.7"/>'+
     '<circle cx="'+tx+'" cy="'+ty+'" r="3.5" fill="#ffc37a" stroke="#11252f"/>';
   }
  }
 }
 function draw(){
  const axis=$('axis').value;
  $('mainLabel').textContent=axis==='time'?'Height by time':axis==='faces'?'Façades':'Elevation';
  $('help').textContent=(tracking?'Lines join successive tip samples. ':'')+
   'Select a point in either plot or choose a time in the list. Select again to cycle through nearby points.';
  plot(charts[0],false);plot(charts[1],true);highlight();
 }
 function nearest(svg,e){
  const bounds=svg.getBoundingClientRect(),u=e.clientX-bounds.left,v=e.clientY-bounds.top;
  const d=p=>Math.hypot(p.cx-u,p.cy-v);
  return positions.get(svg).marks.filter(p=>d(p)<(e.pointerType==='touch'?21:12)).sort((a,b)=>d(a)-d(b));
 }
 for(const svg of charts){
  svg.addEventListener('pointermove',e=>{
   const mark=svg.querySelector('.candidate'),hit=nearest(svg,e)[0];
   mark.setAttribute('visibility',hit?'visible':'hidden');
   if(hit){
    mark.setAttribute('cx',hit.cx);mark.setAttribute('cy',hit.cy);
   }
  });
  svg.addEventListener('pointerleave',()=>svg.querySelector('.candidate').setAttribute('visibility','hidden'));
  let last=null;
  svg.addEventListener('click',e=>{
   const hits=nearest(svg,e);
   if(!hits.length)return;
   const same=last===hits[0].r,index=same?hits.findIndex(p=>p.r===choice):-1;
   last=hits[0].r;
   select(hits[(index+1)%hits.length].r);
  });
 }
 $('rows').onclick=e=>{
  const row=e.target.closest('tr');
  if(row)select(shown[+row.dataset.i],false);
 };
 $('prev').onclick=()=>select(shown[shown.indexOf(choice)-1]);
 $('next').onclick=()=>select(shown[shown.indexOf(choice)+1]);
 $('follow').onclick=()=>{
  const id=choice.kind==='frame'?'&id='+choice.track+'-'+choice.tick:'';
  location.hash='jets?group=tip-'+choice.track+'&axis=time'+id;
 };
 $('axis').onchange=()=>update(choice?.id,$('axis').value);
 $('jetRanges').onclick=e=>{
  const b=e.target.closest('button[data-group]');if(!b)return;
  $('group').value=b.dataset.group;$('from').value=$('to').value='';
  update();
 };
 $('group').onchange=()=>update(null,jets&&$('axis').value!=='time'?null:$('axis').value);
 $('peakRanges').onclick=e=>{
  const b=e.target.closest('[data-range]');if(!b)return;
  const [lo,hi]=b.dataset.range.split(',');
  $('from').value=lo;$('to').value=hi;
  update(null,'time');
 };
 $('filters').onsubmit=e=>e.preventDefault();
 for(const key of ['from','to'])$(key).oninput=()=>update(choice?.id,$('axis').value);
 $('filters').onreset=e=>{
  e.preventDefault();$('group').value='all';$('from').value=$('to').value='';update();
 };
 $('save').onclick=()=>{
  const cols=['type','label','seconds','estimated_x_m','estimated_y_m','estimated_z_m','reference','recording_ids','source_frame','short_feed_s','band_midpoint_s'];
  if(jets)cols.push('id','face','observation','timing','span_from_m','span_to_m','reference_recording','tip_x_m','tip_y_m','tip_z_m','source','notes');
  const data=[cols,...shown.map(r=>[jets?(tracking?'tip':r.kind||'outlet'):'peak',r.name,r.tick==null?'':fixed(r.tick/30,5),
   fixed(r.x,4),fixed(r.y,4),fixed(r.z,4),r.reference,r.cameras,r.frame,
   r.short==null?'':fixed(r.short/30,5),r.band==null?'':fixed(r.band/30,5),
   ...(jets?[r.id,wall(r),r.media,r.timing||(tracking?'Path sample':r.kind?'Reference frame':r.reference),r.span?.[0],r.span?.[1],r.camera,...(r.tip||['','','']),r.source,r.note]:[])])];
  const csv=data.map(row=>row.map(v=>'"'+String(v??'').replaceAll('"','""')+'"').join(',')).join('\r\n');
  const a=document.createElement('a');
  a.href=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));
  a.download='north-tower-'+mode()+'-'+currentGroup()+'.csv';a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href),15000);
 };
 $('loading').hidden=true;$('study').hidden=false;
 restore();
 window.addEventListener('hashchange',restore);
 const resize=new ResizeObserver(draw);
 charts.forEach(svg=>resize.observe(svg));
})();
