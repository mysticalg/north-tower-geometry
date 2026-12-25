'use strict';
FlightData.ready.then(()=>{
 const $=id=>document.getElementById(id);
 const {tracks}=FlightData,seek=$('seek'),half=31.75;
 const seconds=t=>t.toFixed(2)+' s';
 const coords=p=>['X','Y','Z'].map((k,i)=>k+' '+Math.round(p[i+1])).join(' · ')+' m';
 const stamp=p=>p?seconds(p[0])+' · '+coords(p):'Unresolved at the tower footprint';
 const fit=t=>track.first!=null&&track.last!=null&&t>=track.first&&t<=track.last;
 const options=(element,items)=>element.replaceChildren(...items.map((item,i)=>new Option(item.name,i)));
 let track,scenario,points,time,animation,plots=[];
 function at(t){
  let i=points.findIndex(p=>p[0]>=t);
  if(i<0)return points.at(-1);
  if(!i)return points[0];
  const a=points[i-1],b=points[i],f=(t-a[0])/(b[0]-a[0]);
  return b.map((v,j)=>a[j]+(v-a[j])*f);
 }
 function move(t){
  time=Math.min(+seek.max,Math.max(+seek.min,t));
  const p=at(time);
  seek.value=time;
  seek.setAttribute('aria-valuetext',seconds(time));
  $('clock').textContent=seconds(time);
  $('position').textContent=coords(p);
  for(const plot of plots)plot.cursor(p);
 }
 function pause(){
  cancelAnimationFrame(animation);
  animation=null;
  $('play').textContent='Play';
 }
 $('play').onclick=()=>{
  if(animation)return pause();
  if(time>=+seek.max)move(+seek.min);
  const start=performance.now(),from=time;
  function step(now){
   move(from+(now-start)/1000);
   if(time>=+seek.max)pause();
   else animation=requestAnimationFrame(step);
  }
  $('play').textContent='Pause';
  animation=requestAnimationFrame(step);
 };
 seek.oninput=()=>{pause();move(+seek.value)};
 // Keep both axes in plan at the same scale, and compare scenarios on fixed bounds.
 function draw(id,plan){
  const svg=$(id),W=svg.clientWidth,H=svg.clientHeight;
  const left=43,right=W-16,top=18,bottom=H-31,w=right-left,h=bottom-top;
  const all=track.scenarios.flatMap(s=>s.points);
  // Fit the same map bounds to all three cases. Show only the first
  // obstacle along the selected path, using the same mesh as the fit.
  if(plan)for(const {obstacle} of track.scenarios){
   if(!obstacle)continue;
   const xyz=obstacle[1];
   for(let i=0;i<xyz.length;i+=3)all.push([0,xyz[i]/10,xyz[i+1]/10]);
  }
  const limits=(column,lo,hi)=>{
   for(const p of all){lo=Math.min(lo,p[column]);hi=Math.max(hi,p[column])}
   return [lo,hi];
  };
  let [xmin,xmax]=plan?limits(1,-half,half):limits(0,Infinity,-Infinity);
  let [ymin,ymax]=plan?limits(2,-half,half):limits(3,0,1);
  if(plan){
   const scale=Math.max((xmax-xmin)/w,(ymax-ymin)/h)*1.18;
   xmin=(xmin+xmax-scale*w)/2;xmax=xmin+scale*w;
   ymin=(ymin+ymax-scale*h)/2;ymax=ymin+scale*h;
  }else{
   const pad=(xmax-xmin)*.04;
   xmin-=pad;xmax+=pad;
   ymax*=1.08;
  }
  const x=v=>left+w*(v-xmin)/(xmax-xmin),y=v=>bottom-h*(v-ymin)/(ymax-ymin);
  const project=p=>plan?[x(p[1]),y(p[2])]:[x(p[0]),y(p[3])];
  const ticks=(lo,hi,n,render)=>{
   const ideal=(hi-lo)/n,base=10**Math.floor(Math.log10(ideal));
   const step=[1,2,2.5,5,10].find(k=>k*base>=ideal)*base;
   for(let i=Math.ceil(lo/step);i<=Math.floor(hi/step);i++)render(+(i*step).toFixed(3));
  };
  let html='';
  const label=(x,y,s,a='middle')=>html+='<text x="'+x+'" y="'+y+'" text-anchor="'+a+'">'+s+'</text>';
  const grid=d=>html+='<path class="gridlines" d="'+d+'"/>';
  ticks(xmin,xmax,w/61,v=>{
   grid('M'+x(v)+' '+top+'V'+bottom);
   label(x(v),bottom+21,v+(plan?' m':' s'));
  });
  ticks(ymin,ymax,h/43,v=>{
   grid('M'+left+' '+y(v)+'H'+right);
   label(left-8,y(v)+4,v,'end');
  });
  if(plan){
   if(scenario.obstacle){
    const [,xyz,faces]=scenario.obstacle;
    const pt=i=>[x(xyz[3*i]/10),y(xyz[3*i+1]/10)];
    let footprint='';
    for(let i=0;i<faces.length;i+=3){
     const [a,b,c]=faces.slice(i,i+3).map(pt);
     // Keep the winding consistent even where roof levels overlap.
     const area=(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
     if(Math.abs(area)>.001)footprint+='M'+a+'L'+(area>0?[b,c]:[c,b]).join('L')+'Z';
    }
    html+='<path class="obstacle" d="'+footprint+'"><title>'+scenario.structure+'</title></path>';
   }
   const edge=61.4-half;
   const tower=[[-half,-edge],[-edge,-half],[edge,-half],[half,-edge],[half,edge],[edge,half],[-edge,half],[-half,edge]];
   html+='<polygon class="building" points="'+tower.map(([u,v])=>[x(u),y(v)]).join(' ')+'"/>';
   if(x(half)-x(-half)>43)label(x(0),y(0)+4,'WTC 1');
  }else{
   grid('M'+left+' '+y(0)+'H'+right);
   if(track.first!=null)html+='<rect fill="#8ee3d4" opacity=".065" x="'+x(track.first)+'" y="'+top+'" width="'+(x(track.last)-x(track.first))+'" height="'+h+'"/>';
  }
  const path=(ps,cls)=>{
   if(ps.length>1)html+='<path class="'+cls+'" d="M'+ps.map(project).join('L')+'"/>';
  };
  for(const s of track.scenarios)if(s!==scenario)path(s.points,'alternatives');
  path(points,'inferred');
  if(track.first!=null)path([at(track.first),...points.filter(p=>fit(p[0])),at(track.last)],'fitted');
  if(scenario.origin){
   const [a,b]=project(scenario.origin);
   html+='<circle cx="'+a+'" cy="'+b+'" r="5" stroke="#e7f2f9" stroke-width="2" fill="#1e2a33"/>';
  }
  if(scenario.contact){
   const [a,b]=project(scenario.contact);
   html+='<rect x="'+(a-5)+'" y="'+(b-5)+'" width="10" height="10" stroke="#c4b4fb" stroke-width="2" fill="#1e2a33"/>';
  }
  const [a,b]=project(scenario.land);
  html+='<path d="M'+a+' '+b+'m0 -6l6 6 -6 6 -6 -6Z" fill="#e7f2f9"/>';
  svg.innerHTML=html+'<g><path class="cross"/><circle r="5.5" fill="#ffc37a" stroke="#151e25" stroke-width="2"/></g>';
  const marker=svg.lastElementChild;
  function cursor(p){
   const [u,v]=project(p);
   marker.firstChild.setAttribute('d','M'+u+' '+top+'V'+bottom+'M'+left+' '+v+'H'+right);
   marker.lastChild.setAttribute('cx',u);
   marker.lastChild.setAttribute('cy',v);
  }
  function pick(e){
   const bounds=svg.getBoundingClientRect(),u=e.clientX-bounds.left,v=e.clientY-bounds.top;
   pause();
   if(!plan)return move(xmin+(u-left)*(xmax-xmin)/w);
   let distance=Infinity,nearest=time;
   for(const p of points){
    const [a,b]=project(p),d=(a-u)**2+(b-v)**2;
    if(d<distance){distance=d;nearest=p[0]}
   }
   move(nearest);
  }
  svg.onpointerdown=e=>{svg.setPointerCapture(e.pointerId);pick(e)};
  svg.onpointermove=e=>{if(svg.hasPointerCapture(e.pointerId))pick(e)};
  return {cursor};
 }
 function redraw(){
  if(!$('overhead').clientWidth)return;
  plots=[draw('overhead',true),draw('profile',false)];
  move(time);
 }
 function chooseModel(resetTime=false){
  pause();
  scenario=track.scenarios[$('model').selectedIndex];
  points=scenario.points;
  seek.min=points[0][0];seek.max=points.at(-1)[0];
  if(resetTime)time=track.first==null?(+seek.min + +seek.max)/2:(track.first+track.last)/2;
  $('start').textContent=stamp(scenario.origin);
  $('obstacle').textContent=scenario.structure?'First overlap · '+scenario.structure:'First overlap';
  $('contact').textContent=scenario.contact?stamp(scenario.contact):'No modelled overlap';
  $('end').textContent=stamp(scenario.land);
  $('interval').classList.toggle('unfitted',track.first==null);
  $('interval').textContent=track.first==null?'Illustrative path only':'Fitted · '+seconds(track.first)+' – '+seconds(track.last);
  $('interpretation').textContent=track.first==null?
   'The entire dashed path illustrates the selected model. No portion is independently tracked.':
   'The solid line follows the fitted feature. Dashed sections extend beyond the tracked interval.';
  $('evidence').textContent=track.note;
  $('assumptions').textContent=scenario.note;
  $('open').href=track.viewer;
  redraw();
 }
 function chooseTrack(){
  const index=tracks.findIndex(t=>t.id===location.hash.slice(1));
  $('track').selectedIndex=Math.max(0,index);
  track=tracks[$('track').selectedIndex];
  const previous=$('model').selectedIndex;
  options($('model'),track.scenarios);
  $('model').selectedIndex=track.scenarios[previous]?previous:0;
  chooseModel(true);
 }
 $('track').onchange=()=>{location.hash=tracks[$('track').selectedIndex].id};
 $('model').onchange=()=>chooseModel();
 $('save').onclick=()=>{
  const rows=[['track','model','seconds_from_onset','east_m','north_m','height_m','segment','estimated_event']];
  const events=new Map([[scenario.origin?.[0],'possible_origin'],[scenario.contact?.[0],'first_overlap'],[scenario.land[0],'unobstructed_ground']]);
  const samples=new Map(points.map(p=>[p[0],p]));
  if(scenario.contact)samples.set(scenario.contact[0],scenario.contact);
  for(const [t,p] of [...samples].sort(([a],[b])=>a-b)){
   const segment=track.first==null?'illustrative':fit(t)?'fit':'inferred';
   rows.push([track.id,scenario.name,...p,segment,events.get(t)||'']);
  }
  const csv=rows.map(row=>row.map(v=>'"'+String(v).replaceAll('"','""')+'"').join(',')).join('\r\n');
  const a=document.createElement('a');
  a.href=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));
  a.download=track.id+'-flight-'+($('model').selectedIndex+1)+'.csv';
  a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href),1000);
 };
 options($('track'),tracks);
 $('study').hidden=false;
 chooseTrack();
 $('status').hidden=true;
 $('save').hidden=false;
 window.addEventListener('hashchange',chooseTrack);
 new ResizeObserver(redraw).observe($('overhead'));
}).catch(err=>{
 document.getElementById('status').textContent='Could not load the flight paths. Please reload the page.';
 document.getElementById('study').hidden=true;
 console.error(err);
});
