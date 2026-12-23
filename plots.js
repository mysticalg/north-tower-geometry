// Standalone analysis view. Only the plots load these source tables.
(async function(){
 'use strict';
 const $=id=>document.getElementById(id);
 const home=$('home').getAttribute('href');
 const half=31.75;
 const titles={eastLobe:'Front 1',westLobe:'Front 2',short:'Short hook',high:'Upper west',
  low:'Lower west',north:'Lower front',northJet:'North puff',westJet:'West puff'};
 const colors=['#8ee3d4','#c4b4fb','#f5f7ec'],shapes=['dot','square','diamond'];
 const fixed=(x,n=2)=>Number(x).toFixed(n),sec=r=>fixed(r.tick/30);
 const label=(r)=>r.name+' · '+sec(r)+' s · Z '+fixed(r.z,1)+' m';
 const opts=(el,items,val)=>{
  el.replaceChildren(...items.map(([key,text])=>new Option(text,key)));
  if(items.some(([k])=>k===val))el.value=val;
 };
 async function read(file){
  const response=await fetch('data/'+file+'?v=arc109');
  if(!response.ok)throw Error('Could not load '+file);
  return file.endsWith('csv')?response.text():response.json();
 }
 // Both project CSVs contain only unquoted numbers, short labels and space-separated IDs.
 function parse(text){
  const [head,...lines]=text.trim().split(/\r?\n/),fields=head.split(',');
  return lines.map(line=>{
   const cells=line.split(',');
   if(cells.length!==fields.length)throw Error('Invalid source table');
   return Object.fromEntries(fields.map((key,i)=>[key,cells[i]]));
  });
 }
 function dataset([glints,tracks,windows,parts,cameras]){
  const survey=parts.glintSurvey||{};
  const faint=new Set(survey.faint);
  cameras={...survey.sources,...cameras};
  const name=id=>cameras[id]?.name||'Recording '+id;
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
  const sort=(a,b)=>a.tick-b.tick;
  return {flashes,roots:roots.sort(sort),tips:tips.sort(sort),paths,name};
 }

 let data;
 try{
  data=dataset(await Promise.all(['glints.csv','jets.csv','windows.json','debris.json','cameras.json'].map(read)));
 }catch(err){
  $('loading').textContent=err.message+'. Reload to retry or use the source tables below.';
  return;
 }
 const {flashes,roots,tips,paths}=data;
 const cameraGroups=[...new Set(flashes.map(r=>r.group))].map(id=>[id,data.name(id)]).sort((a,b)=>a[1].localeCompare(b[1]));
 const jetGroups=[['all','All outlets'],['W','West face'],['N','North face'],['main','Eight principal outlets'],
  ['west','Southwest wave'],['band','Stronger west band'],['shortFeed','Short west feeds'],['north','North window groups'],
  ['tips','All fitted tips'],...Object.keys(paths).map(key=>['tip-'+key,'Tip · '+titles[key]])];
 let jets,tracking,records=[],shown=[],choice=null;
 const charts=[$('mainPlot'),$('plan')],positions=new Map();
 const mode=()=>jets?'jets':'flashes';
 const currentGroup=()=>$('group').value;
 function source(){
  const group=currentGroup();
  if(!jets)return group==='all'?flashes:flashes.filter(r=>r.group===group);
  if(tracking)return group==='tips'?tips:paths[group.slice(4)];
  if(group==='all')return roots;
  if(group==='W'||group==='N')return roots.filter(r=>r.west===(group==='W'));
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
  $('filterTitle').textContent=jets?'Positions':'Recording';
  opts($('group'),jets?jetGroups:[['all','All recordings'],...cameraGroups],q.get('group'));
  for(const key of ['from','to'])$(key).value=q.get(key)||'';
  $('record').textContent=jets?'Feature':'Recording';
  $('method').textContent=jets?
   'Outlet positions are projected onto the 63.5 m wide faces. Principal outlets use the first fitted tip time. Window groups and west rows use model onset times. Stronger bands and short feeds reuse west outlets. Select those groups for their own timing. The 3D link advances estimates slightly so the emerging puff is visible. Some outlets may be hidden by dust.':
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
  if(walls)axes.unshift(['faces','Both façades']);
  if(walls&&records.every(r=>r.west===records[0].west))axes.unshift(['face',records[0].west?'West face':'North face']);
  opts($('axis'),axes,axis);
  $('caveat').textContent=jets?
   (tracking?'Fitted tip positions along eight visible paths. Adjacent samples describe the same moving feature.':
    'Estimated outlets for eight fitted paths and two groups of façade puffs. The footage cannot establish individual openings or gas composition.'):
   flashes.length+' brightness peaks across '+cameraGroups.length+' recordings. The images show changes in light. Their 3D positions are estimates and their cause is unknown.';
  const low=$('from').value||-50.27,high=$('to').value||120;
  shown=records.filter(r=>+sec(r)>=+low&&+sec(r)<=+high);
  const unit=jets?(tracking?'tip samples':'outlets'):'peaks';
  $('summary').textContent=shown.length+' of '+records.length+' '+unit;
  $('save').disabled=!shown.length;
  choice=shown.find(r=>r.id===id)||shown.find(r=>jets?r.track==='westJet':r.tick===219&&r.group==='35')||shown[0];
  const keys=jets?['North face','West face',...(tracking?[]:['Principal outlet'])]:['Dust or plume','Wall','Other depth'];
  $('key').innerHTML=keys.map((k,i)=>'<span><i class="'+shapes[i]+'" style="background:'+colors[i]+'"></i>'+k+'</span>').join('')+
   '<span><i class="dot" style="outline:2px solid #ffc37a"></i>Selected</span>';
  const body=$('rows');
  const rows=shown.map((r,i)=>{
   const tr=document.createElement('tr'),button=document.createElement('button');
   tr.dataset.i=i;
   button.textContent=sec(r);
   button.setAttribute('aria-label','Select '+label(r));
   tr.insertCell().append(button);
   for(const value of [r.name,fixed(r.x),fixed(r.y),fixed(r.z),r.frame?'Frame '+r.frame+' · '+r.reference:r.reference])tr.insertCell().textContent=value;
   return tr;
  });
  body.replaceChildren(...rows);
  draw();select(choice);
 }
 function viewLink(r){
  const center=r.focus||[r.x,r.y,r.z];
  const az=jets?(r.west?-127:-34):Math.atan2(r.ray[0],r.ray[1])*180/Math.PI;
  const el=jets?-7:Math.asin(r.ray[2])*180/Math.PI;
  const tick=Math.round(r.tick+(jets&&!tracking?4:0));
  return home+'#view=0&shot=2&t='+tick+'&az='+fixed(az)+'&el='+fixed(el)+
   '&speed=0.25&quality=native&roofs=0&orbit=1&focus='+[...center,jets?75:104,0,0,0].join(',')+'&footage=0';
 }
 function select(r,scroll=true){
  choice=r;
  const index=shown.indexOf(r);
  $('prev').disabled=index<=0;$('next').disabled=index<0||index===shown.length-1;
  $('open').hidden=!r;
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
   const notes=[r.reference,r.note];
   if(jets){
    if(tracking)notes[0]='Fit — '+r.reference+' · '+(r.cameras?r.cameras.split(' ').map(data.name).join(', '):'interpolated');
    else notes.push(r.west?fixed(r.y+half,1)+' m north of SW corner':fixed(r.x+half,1)+' m east of NW corner');
    if(r.short!=null)notes.push('Short feed '+fixed(r.short/30)+' s');
    if(r.band!=null)notes.push('Band midpoint '+fixed(r.band/30)+' s');
   }else notes[0]='Depth reference — '+r.reference;
   panel.replaceChildren();
   const time=document.createElement('strong'),info=document.createElement('div'),note=document.createElement('p'),coords=document.createElement('div');
   time.textContent=sec(r)+' s';info.textContent=r.info;
   note.textContent=notes.filter(Boolean).join(' · ');
   coords.className='coords';
   coords.innerHTML=['x','y','z'].map(k=>'<span><b>'+k.toUpperCase()+'</b> '+fixed(r[k],1)+' m</span>').join('');
   panel.append(time,info,note,coords);
   $('open').href=viewLink(r);
  }
  highlight();remember();
 }

 // Elevation and plan use actual model metres. The unfolded axis runs
 // along the west face from SW to NW and then east along the north face.
 function plot(svg,plan){
  const width=svg.clientWidth,height=svg.clientHeight;
  const axis=plan?'plan':$('axis').value,faces=axis==='faces',time=axis==='time';
  const single=axis==='face',west=single&&records[0].west;
  const compact=width<510;
  let x0=40,x1=width-16,y0=26,y1=height-39;
  if(plan){
   const span=Math.min(x1-x0,y1-y0);
   x0+=(x1-x0-span)/2;x1=x0+span;y1=y0+span;
  }
  const extent=jets?[-70,70]:[-170,220];
  // Fix the domain to the full track when the time range is narrowed.
  const detail=!plan&&tracking&&currentGroup()!=='tips';
  function bounds(get,pad){
   const vals=records.map(get);
   return [Math.min(...vals)-pad,Math.max(...vals)+pad];
  }
  // Expand a short interval so exposures a frame apart can be inspected.
  const moments=!jets&&time&&shown.length?shown.map(r=>r.tick/30):null;
  const span=moments?Math.max(...moments)-Math.min(...moments):0;
  const pad=Math.max(.15,span*.055);
  const domain=moments?[Math.min(...moments)-pad,Math.max(...moments)+pad]:[-4,42];
  const dx=plan?extent:detail?bounds(r=>time?r.tick/30:r[axis],time?.12:1):faces?[-63.5,63.5]:single?[0,63.5]:time?(jets?[0,11]:domain):axis==='y'?(jets?[-40,72]:[-120,210]):(jets?[-70,40]:extent);
  const dy=plan?extent:detail?bounds(r=>r.z,1):jets?[170,340]:[0,410];
  const x=v=>x0+(v-dx[0])/(dx[1]-dx[0])*(x1-x0);
  const y=v=>y1-(v-dy[0])/(dy[1]-dy[0])*(y1-y0);
  const X=r=>x(plan?r.x:faces?(r.west?r.y-half:r.x+half):single?(west?r.y:r.x)+half:time?r.tick/30:r[axis]);
  const Y=r=>y(plan?r.y:r.z);
  const out=[];
  const line=(a,b,c,d,attr='')=>'<line x1="'+a+'" y1="'+b+'" x2="'+c+'" y2="'+d+'" '+attr+'/>';
  function text(a,b,t,anchor='middle',cls=''){
   out.push('<text x="'+a+'" y="'+b+'" text-anchor="'+anchor+'" class="'+cls+'">'+t+'</text>');
  }
  if(!time){
   const l=faces||single?x0:x(-half),u=faces||single?x1:x(half),top=plan?y(half):y0,btm=plan?y(-half):y1;
   out.push('<rect class="building" x="'+l+'" y="'+top+'" width="'+(u-l)+'" height="'+(btm-top)+'"/>');
   if(faces)out.push(line(x(0),y0,x(0),y1,'stroke="#87a7b5" stroke-width="2"'));
   if(plan)text(x(0),y(0)+4,'WTC 1','middle','caption');
  }
  function interval(range){
   const target=(range[1]-range[0])/(compact?5:9);
   return [.05,.1,.2,.25,.5,1,2,2.5,5,10,20,25,50,100].find(v=>v>=target);
  }
  const step=plan?(jets?30:50):interval(dx);
  const rise=plan?step:interval(dy);
  const grid=[];
  if(faces){
   text(x(-half),16,'West face','middle','caption');text(x(half),16,'North face','middle','caption');
   for(const [v,name] of [[-63.5,'SW'],[0,'NW'],[63.5,'NE']])text(x(v),y1+18,name);
   if(!compact)for(const v of [-half,half]){
    grid.push(line(x(v),y0,x(v),y1));text(x(v),y1+18,'31.75 m');
   }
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
  const distance=west?'North of SW corner (m)':'East of NW corner (m)';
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
  const marks=shown.map((r,i)=>({r,i,cx:X(r),cy:Y(r)}));
  positions.set(svg,{marks,x0,x1,y0,y1});
  const size=jets?(tracking?(detail?3.1:1.95):plan?2.4:Math.max(1.15,Math.min(3.25,(x1-x0)/(single?180:340)))):shown.length>400?(plan?1.65:2.35):plan?2.7:compact?3.2:4.3;
  for(const {r,cx,cy} of marks.slice().sort((a,b)=>a.r.category-b.r.category)){
   const s=(r.category===2?size+(jets?1.55:.7):size)*(r.faint?.76:1);
   const attrs='fill="'+colors[r.category]+'" fill-opacity=".88" stroke="#15212b" stroke-width="'+(s<2.6?.45:.8)+'"';
   out.push(r.category===0?'<circle cx="'+cx+'" cy="'+cy+'" r="'+s+'" '+attrs+'/>':
    '<rect x="'+(cx-s)+'" y="'+(cy-s)+'" width="'+2*s+'" height="'+2*s+'" '+attrs+
    (r.category===2?' transform="rotate(45 '+cx+' '+cy+')"':'')+'/>');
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
   overlay.innerHTML='<path class="cross" d="M'+x0+' '+cy+'H'+x1+'M'+cx+' '+y0+'V'+y1+'"/>'+
    '<circle class="picked" cx="'+cx+'" cy="'+cy+'" r="9"/>';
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
 $('follow').onclick=()=>{location.hash='jets?group=tip-'+choice.track+'&axis=time'};
 $('axis').onchange=()=>{draw();remember()};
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
  const data=[cols,...shown.map(r=>[jets?(tracking?'tip':'outlet'):'peak',r.name,fixed(r.tick/30,5),
   fixed(r.x,4),fixed(r.y,4),fixed(r.z,4),r.reference,r.cameras,r.frame,
   r.short==null?'':fixed(r.short/30,5),r.band==null?'':fixed(r.band/30,5)])];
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
