'use strict';
// Only opt-in creates a video request. The page never copies pixels from
// the cross-origin media. A CSS transform registers the native video plane.
const Comparison=(()=>{
 let library,enabled=false,sbs=false,swapped=false,split=null,chosen=0,key=0,mode=-1;
 let video,stage,divider,state,picker,failed=false,awaiting=false,ready=false;
 let wanted=-1,requestTime=0,serial=0,attempt=0,delayMessage=0,clock=null,server=0,presented=-1,callback=0;
 let preroll=-1,footage=true,selected=0,unmatched=false,endedAt=Infinity;
 // Mirrors listed by Internet Archive for this item, followed by the
 // canonical resolver in case the item moves to a different server.
 const hosts=['https://dn600302.us.archive.org/0/items/','https://dn710706.ca.archive.org/0/items/','https://archive.org/download/'];
 const orders=[[146,51,151,129,156,179,36,56,27,41,123,2,45,44,30,157,35,105,16,109,18,55,178],[156,18,179,2,45,44,30,157,35,105,16,109,146,151,51,129,36],[146,129,55,151,51,36,2,156]];
 const range=id=>{
  const v=library[id].views,a=v.early||v.late,b=v.late||v.early;
  return [a.start,b.start+b.samples.length-1];
 };
 const valid=(id,n)=>library?.[id]&&range(id)[0]<=n&&range(id)[1]>=n;
 const flankSource=n=>valid(35,n)?35:valid(109,n)?109:valid(16,n)?16:146;
 const fallback=()=>view===0&&(chapter===42||chapter===47||chapter===48)&&valid(56,Math.round(t))?56:
  view===0&&chapter===49&&valid(2,Math.round(t))?2:
  view===0&&chapter===50&&valid(36,Math.round(t))?36:
  view===0&&(t<0||t>1042||chapter>=39)&&valid(208,Math.round(t))?208:
  view===0&&t<0&&valid(56,Math.round(t))?56:
  view===0&&t<0&&valid(123,Math.round(t))?123:
  view===2&&chapter>=12&&valid(207,Math.round(t))?207:
  view===2&&chapter>=10&&valid(205,Math.round(t))?205:
  fallStudy()&&valid(146,Math.round(t))?146:
  view===2&&valid(129,Math.round(t))?129:
  wpixStrip()?45:
  view===1&&shot()[7]===13?(valid(206,Math.round(t))?206:2):
  view===1&&chapter>=7?flankSource(Math.round(t)):
  view===1&&[0,1,6].includes(chapter)&&Math.round(t)<176&&valid(35,Math.round(t))?35:
  view===1?(chapter<3?156:chapter===4?146:2):
  view===0&&chapter===23&&valid(178,Math.round(t))?178:
  view===0&&chapter===16&&valid(56,Math.round(t))?56:
  view===0&&[17,22,24,25,27].includes(chapter)&&valid(35,Math.round(t))?35:
  view===0&&chapter===19&&valid(156,Math.round(t))?156:
  view===0&&chapter===20&&valid(129,Math.round(t))?129:
  northCrests()&&valid(51,Math.round(t))?51:
  view===0&&[21,28,30,31,32,33].includes(chapter)&&valid(146,Math.round(t))?146:
  view===0&&chapter===14&&valid(105,Math.round(t))?105:
  view===0&&(chapter===14||chapter===1||chapter===15)&&valid(35,Math.round(t))?35:
  view===0&&[10,11].includes(chapter)&&valid(2,Math.round(t))?2:
  view===0&&chapter===9?(valid(27,Math.round(t))?27:123):146;
 const exposureTime=frame=>library[key].origin+(frame+.075)/library[key].rate;
 const exposureIndex=sec=>(sec-library[key].origin)*library[key].rate;
 function frameAt(id,n){
  const v=library[id].views;
  function pose(group){
   if(!group)return null;
   const q=group.samples[n-group.start];
   if(!q)return null;
   return {frame:q[0],mat:q.slice(1,7),axis:q.length===13?q.slice(7):group.axis};
  }
  const a=pose(v.early),b=pose(v.late);
  if(!a||!b)return a||b;
  const length=v.early.start+v.early.samples.length-1-v.late.start;
  const u=smooth((n-v.late.start)/Math.max(1,length));
  return {frame:u<.5?a.frame:b.frame,mat:a.mat.map((x,i)=>x+(b.mat[i]-x)*u),axis:a.axis};
 }
 function available(id){
  if(!library[id]||!orders[view].includes(id))return false;
  const [lo,hi]=range(id),[a,b]=head().interval;
  return hi>=a&&lo<=b;
 }
 function populate(){
  mode=view;picker.replaceChildren();
  for(const id of orders[view]){
   if(!available(id))continue;
   const [lo,hi]=range(id),[a,b]=head().interval;
   const item=library[id],partial=lo>a||hi<b;
   const name=item.name+' · '+item.angle+(partial?'  ('+seconds(Math.max(lo,a))+'–'+seconds(Math.min(hi,b))+' s)':'');
   picker.add(new Option(name,id));
  }
  // Keeping the same recording across a change of study does not fire
  // load(). Restore its selection after rebuilding the menu as well.
  if(key&&orders[mode].includes(key))picker.value=String(key)
 }
 function message(s){
  if(state.textContent!==s)state.textContent=s;
  state.hidden=!s;
 }
 // The clip and the longer reel are transfers of the same view.
 // Only the streamed clip drives playback. The longer time is a locator.
 function sourceReadout(frame){
  $('sourceFrame').textContent=(ready?'Frame ':'Cue ')+frame;
  const reel=library[key].reel;
  if(!reel||!ready||frame+reel.offset<0){$('reelInfo').hidden=true;return}
  const seconds=Math.round(10*(frame+reel.offset)/reel.rate)/10;
  const clock=String(Math.floor(seconds/60)).padStart(2,'0')+':'+(seconds%60).toFixed(1).padStart(4,'0');
  const note=reel.notices.find(([start,end])=>frame>=start&&frame<=end);
  $('reelTime').textContent=reel.label+'  ≈ '+clock;
  $('reelInfo').title='Approximate time in '+reel.file+' · same camera';
  $('reelNotice').hidden=!note;
  $('reelNotice').textContent=note?.[2]||'';
  $('reelInfo').hidden=false;
 }
 function release(){
  $('reelInfo').hidden=true;
  if(callback)video.cancelVideoFrameCallback(callback);
  presented=-1;callback=0;preroll=-1;unmatched=false;endedAt=Infinity;
  serial++;clearTimeout(attempt);clearTimeout(delayMessage);
  key=0;ready=failed=awaiting=false;clock=null;wanted=-1;
  if(video.hasAttribute('src')){video.pause();video.removeAttribute('src');video.load()}
  video.style.visibility='hidden';message('');
  $('retry').hidden=true;
 }
 function problem(msg){
  if(!enabled||!footage||!key||failed)return;
  if(server+1<hosts.length){load(key,server+1);invalidate();return}
  failed=true;ready=awaiting=false;clearTimeout(attempt);clearTimeout(delayMessage);clock=null;
  video.pause();video.style.visibility='hidden';$('retry').hidden=false;
  message(msg);$('sourceFrame').textContent='Unavailable';
  showFootage();invalidate()
 }
 function load(id,via=0){
  release();
  key=id;server=via;showFootage();const item=library[id],run=serial;
  const url=hosts[via]+'WTC_1_200_Collapse/'+encodeURIComponent(item.file);
  picker.value=String(id);picker.title=picker.selectedOptions[0]?.textContent||item.name;
  $('origin').href='https://archive.org/details/WTC_1_200_Collapse/'+encodeURIComponent(item.file);
  if(!footage){$('sourceFrame').textContent='Model only';return}
  $('sourceFrame').textContent='Connecting…';
  message(via?'Trying another Archive server…':'Loading '+item.name+'…');
  const [w,h]=item.wh,[x,y,r,b]=item.crop;
  video.style.width=w+'px';video.style.height=h+'px';
  video.style.clipPath='inset('+[y,w-r,h-b,x].map(s=>s+'px').join(' ')+')';
  video.muted=true;video.preload='auto';video.src=url;
  if(video.requestVideoFrameCallback){
   const record=(_,meta)=>{
    if(run!==serial)return;
    presented=Math.round(exposureIndex(meta.mediaTime));
    if(preroll>=0&&presented===preroll&&!video.seeking){
     preroll=-1;video.pause();reveal();
    }
    callback=video.requestVideoFrameCallback(record);
   };
   callback=video.requestVideoFrameCallback(record);
  }
  attempt=setTimeout(()=>{if(run===serial&&!ready)problem('Recording timed out. Try another view.')},via===2?23000:10500);
 }
 const showing=()=>enabled&&footage&&!unmatched&&!failed;
 function showFootage(){
  stage.hidden=divider.hidden=!showing();
  if(stage.hidden)$('reelInfo').hidden=true;
  $('filmLayout').hidden=!footage;
  press($('footage'),footage);
  $('footage').querySelector('span').textContent=footage?'On':'Off';
 }
 function set(id,layout=sbs){
  if(!library)return;
  enabled=!!id;sbs=layout;chosen=+id||0;mode=-1;
  press($('compare'),enabled);press($('side'),sbs);press($('swap'),swapped);
  $('sourceBox').hidden=!enabled;showFootage();
  cameraUI();
  if(!enabled){release();if(running)start()}
  else{populate();$('panel').scrollTop=0}
  invalidate()
 }
 // A moment can suggest a recording until the viewer picks one. The
 // selected file stays fixed, even when scrubbing outside its coverage.
 function continuous(){
  if(available(chosen)&&valid(chosen,Math.round(t)))return true;
  if(!available(208))return false;
  if(chosen!==208){chosen=selected=208;resetTime()}
  return true;
 }
 function preferred(){
  if(view===0&&(t<0||t>1042)&&!valid(selected,Math.round(t))&&available(208))return 208;
  return available(selected)?selected:fallback();
 }
 function syncChoice(){
  if(mode!==view){populate();chosen=preferred()}
 }
 function ensure(){
  if(!enabled)return;
  const n=Math.round(t);
  syncChoice();
  const active=chosen;
  if(key!==active)load(active);
  const [lo,hi]=range(active),at=clamp(n,lo,hi);
  let pose=frameAt(active,at);
  // Retain the nearest measured angle, never display a still as footage
  // from a different instant. The full study timeline remains seekable.
  const beyond=footage&&(at!==n||t>=endedAt||
   (!running||!ready)&&video.readyState>=1&&exposureTime(pose.frame)>=video.duration);
  if(beyond){
   if(!unmatched){
    unmatched=true;video.pause();video.style.visibility='hidden';
    clock=null;wanted=preroll=-1;ready=false;
    clearTimeout(attempt);clearTimeout(delayMessage);message('');
    showFootage();
   }
   $('sourceFrame').textContent=n<lo?'Before clip':'Clip ended';
   return {...pose,id:active,n,rig:pose};
  }
  if(unmatched){
   unmatched=false;showFootage();
   if(!failed)message('Finding frame…')
  }
  // Handheld registration follows the decoded image, even if the browser
  // repeats it while the model is interpolating between exposure times.
  if(running&&ready&&presented>=0&&Math.abs(pose.frame-presented)<=4&&pose.frame!==presented){
   const dir=presented<pose.frame?-1:1;
   for(let j=1;j<=6;j++){
    const q=frameAt(active,n+j*dir);
    if(q?.frame===presented){pose=q;break}
   }
  }
  // The recording must be placed using the frame the decoder presents.
  // The 3D camera can still move between measured exposures on a pan.
  let rig=pose;
  if(running){
   const l=Math.floor(t),u=t-l,p=frameAt(active,l),q=frameAt(active,l+1);
   if(p&&q&&q.frame>=p.frame&&q.frame-p.frame<=2&&
      Math.abs(q.axis[0]-p.axis[0])<2&&Math.abs(q.axis[1]-p.axis[1])<2){
    const lerp=(a,b)=>a.map((v,i)=>v+(b[i]-v)*u);
    rig={axis:lerp(p.axis,q.axis),mat:lerp(p.mat,q.mat)}
   }
  }
  return {...pose,id:active,n,rig}
 }
 function select(id){
  changeCameraMode(false);
  if(view===0&&id===178&&chapter!==23){
   const at=Math.round(t);preset(23);
   if(valid(id,at))seek(at);
  }
  // Two close-ups cover only a small part of the frame. Open at the
  // corresponding inspection scale when coming from the wider view.
  if(view===0&&id===18&&chapter!==15){choose(1,1);populate()}
  else if(view===1&&id===105&&!earlyPieces()&&!(picked&&picked.start<=163&&picked.end>=128)){
   const at=Math.round(t);preset(18);
   if(valid(id,at))seek(at);
  }
  else if(view===0&&id===105&&chapter!==14){
   const at=Math.round(t);preset(14);
   if(valid(id,at))seek(at);
  }
  else if(view===0&&(id===27||id===123)&&chapter!==9&&chapter!==10){
   const at=Math.round(t);preset(9);
   if(valid(id,at))seek(at);
  }else if(view===0&&id===56&&chapter!==7&&chapter!==0&&chapter!==16){
   const at=Math.round(t);preset(at<133?0:7);
   if(valid(id,at))seek(at);
  }
  selected=chosen=id;
  const [a,b]=limits(),[lo,hi]=range(id);
  if(hi<a||lo>b){
   if(view===1){preset(9);chosen=id}
   clock=null;invalidate();return
  }
  if(!valid(id,Math.round(t))){
   seek(clamp(Math.round(t),Math.max(lo,a),Math.min(hi,b)));
  }
  clock=null;invalidate();
 }
 function reveal(){
  if(failed||!enabled||!footage||video.seeking||video.readyState<2||wanted<0)return;
  if(preroll>=0){
   if(video.paused){
    const run=serial;video.playbackRate=.25;
    video.play().catch(e=>{if(run===serial&&preroll>=0&&e.name!=='AbortError')problem('Unable to cue this frame.')});
   }
   return;
  }
  if(!running&&Math.abs(video.currentTime-wanted)>.47/library[key].rate&&presented!==Math.round(exposureIndex(wanted)))return;
  clearTimeout(attempt);clearTimeout(delayMessage);
  ready=true;video.style.visibility='visible';message('');
  sourceReadout(Math.round(exposureIndex(wanted)));
  if(running)playMovie();
 }
 function playMovie(){
  if(!showing()||!ready||!running||awaiting||video.seeking||video.ended)return;
  if(video.playbackRate!==rate)video.playbackRate=rate;
  if(video.paused){
   const run=serial;
   // A full-resolution first draw can take longer than a video frame.
   // Anchor the model before playback starts so that interval is counted.
   clock={origin:t,start:video.currentTime};
   awaiting=true;
   video.play().catch(err=>{
    if(run===serial&&running&&err.name!=='AbortError')problem('Playback unavailable. Retry or choose another view.')
   }).finally(()=>{if(run===serial)awaiting=false});
  }
 }
 function position(raw,force=false){
  const fps=library[key].rate,goal=exposureTime(raw);
  if(!force&&Math.abs(wanted-goal)<.001)return;
  wanted=goal;preroll=-1;
  if(video.readyState<1||failed)return;
  const jump=Math.abs(video.currentTime-goal);
  if(jump<.0025){reveal();return}
  presented=-1;ready=false;clock=null;requestTime=performance.now();clearTimeout(delayMessage);clearTimeout(attempt);
  if(jump>2.5/fps){video.style.visibility='hidden';message('Finding frame…')}
  else delayMessage=setTimeout(()=>{if(!ready)message('Finding frame…')},275);
  attempt=setTimeout(()=>problem('Recording stalled. Retry or choose another view.'),server===2?23000:12000);
  // Some media decoders seek straight to the next keyframe when asked
  // for the exposure immediately preceding it. Decode across that one
  // boundary, then hold the requested frame when it is actually presented.
  if(!running&&video.requestVideoFrameCallback&&library[key].keys.includes(raw+1)){
   preroll=raw;
   if(video.currentTime>goal)video.style.visibility='hidden';
   video.currentTime=goal-.48/fps;
  }else video.currentTime=goal;
 }
 // A paused single-step is presented once. Brief adjacent seeks can complete
 // before the WebGL draw, so the source and geometry change together.
 function prepare(){
  if(!enabled||!footage)return true;
  const p=ensure();if(failed||unmatched)return true;
  const f=library[key].rate,goal=exposureTime(p.frame);
  if(!running){
   clock=null;if(!video.paused&&preroll<0)video.pause();
   const same=Math.abs(wanted-goal)<.001;
   if(!same||(!video.seeking&&ready&&Math.abs(video.currentTime-goal)>.4/f))position(p.frame,true);
   if(!ready&&(video.seeking||preroll>=0)&&video.style.visibility==='visible'){
    if(performance.now()-requestTime<220)return false;
    video.style.visibility='hidden';message('Finding frame…')
   }
  }else if(wanted<0||!clock&&Math.abs(video.currentTime-goal)>.067)position(p.frame);
  if(running&&ready)playMovie();
  return true
 }
 // The recording drives the model only during its matched interval.
 // A physical file can also finish before the last calibrated sample.
 function finish(){
  if(!showing()||!key||!video.ended||video.seeking||!running||!ready)return;
  endedAt=Math.min(endedAt,t);invalidate();
 }
 function advance(){
  if(!showing())return null;
  if(ready&&video.ended){finish();return null}
  if(mode!==view||!key||!ready||video.paused||video.seeking||video.readyState<2){
   if(ready&&video.paused)playMovie();
   return t;
  }
  const seconds=video.currentTime;
  // Keep the same anchor as speed changes. Media seconds already
  // advance at the selected rate, including between display frames.
  if(!clock){
   clock={origin:t,start:seconds};
  }
  const next=clock.origin+(seconds-clock.start)*30;
  return Math.max(t,next)
 }
 function align(w,h,center,cy){
  if(!showing())return {model:center,media:center,half:0,visible:null};
  const mobile=smallScreen();
  const a=mobile?0:Math.min(272,w*.236),b=mobile?0:Math.min(106,w*.095);
  const mid=(w+a-b)*.5,half=(w-a-b)*.5;
  const x=sbs?mid:(split===null?center:split*w);
  const sign=swapped?-1:1;
  const model=sbs?mid+sign*half*.5:center;
  const media=sbs?mid-sign*half*.5:center;
  divider.style.left=x+'px';divider.classList.toggle('fixed',sbs);
  $('handle').setAttribute('aria-valuenow',String(Math.round(x/w*100)));
  stage.style.clipPath=swapped?'inset(0 0 0 '+x+'px)':'inset(0 '+(w-x)+'px 0 0)';
  state.style.left=(sbs?media:swapped?(x+w-b)/2:(x+Math.min(x*.4,a))/2)+'px';
  state.style.top=cy+'px';
  return {model,media,half:sbs?half:0,visible:swapped?[0,x/w]:[x/w,1]}
 }
 function transform(pose,axes,target,cx,cy,magnify){
  const {axis,mat,frame}=pose;
  const [R,V,D]=axes,L0=axis[2],delta=sub(target,axis.slice(3));
  const L=L0-dot(delta,D),kx=dot(delta,R)/L,ky=dot(delta,V)/L;
  const [a,b,dx,c,sy,dy]=mat,scale=magnify*(L/L0)/(a*sy-b*c);
  // Apply the camera registration used during the small-fragment fit.
  // This offset is common to every tracked piece in a recording.
  const early=earlyPieces()||wpixStrip()||picked?.start<195;
  const north=view===0&&chapter===15||northPieces()||picked?.north;
  const correction=north?d.parts.jets.northJet.offsets?.[key]:null;
  const ray=north?(correction?plus(delta,correction):delta):
   picked||fragmentGroup()?plus(delta,SmallParts.registration(key,t,target,early)):delta;
  const distance=L0-dot(ray,D),rx=dot(ray,R)/distance,ry=dot(ray,V)/distance;
  const u=L0*(a*rx+b*ry)+dx,v=L0*(c*rx+sy*ry)+dy;
  const A=sy*scale,B=c*scale,C=-b*scale,E=-a*scale;
  const tx=cx-A*u-C*v,ty=cy-B*u-E*v;
  if(footage){
   video.style.transform='matrix('+[A,B,C,E,tx,ty].join(',')+')';
   if(!failed&&!unmatched)sourceReadout(frame);
  }
  if(pose.rig&&pose.rig.axis!==axis){
   const next=pose.rig.axis,dir=cameraAxes(next[0],next[1]);
   const v=sub(target,next.slice(3)),distance=next[2]-dot(v,dir[2]);
   return [dot(v,dir[0])/distance,dot(v,dir[1])/distance,1/distance]
  }
  return [kx,ky,1/L]
 }
 function restore(q){
  if(!library)return;
  const id=+q.get('source');
  const visible=q.get('footage')!=='0';
  if(visible!==footage){release();footage=visible}
  swapped=q.get('swap')==='1';
  split=q.has('split')&&Number.isFinite(+q.get('split'))?clamp(+q.get('split'),.01,.99):null;
  selected=orders[view].includes(id)&&library[id]?id:0;
  set(selected,q.get('layout')==='side');
 }
 function share(q){
  if(!enabled)return;
  q.set('source',String(chosen));
  q.set('footage',footage?'1':'0');
  if(sbs)q.set('layout','side');if(swapped)q.set('swap','1');
  if(split!==null)q.set('split',split.toFixed(4));
 }
 function bind(data){
  library=data;
  if(!library){$('compare').disabled=true;$('compare').title='Camera data unavailable';return}
  video=$('film');stage=$('clipStage');divider=$('wipe');state=$('streamState');picker=$('camera');
  video.onloadedmetadata=()=>{if(enabled&&key&&wanted>=0)position(Math.round(exposureIndex(wanted)),true)};
  video.onseeked=video.oncanplay=video.onloadeddata=()=>{if(enabled&&key&&wanted>=0&&!video.seeking)reveal()};
  video.onwaiting=()=>{if(enabled&&footage&&running&&!failed&&!unmatched&&!video.seeking)message('Buffering…')};
  video.onplaying=()=>{if(enabled&&!failed&&!unmatched)message('')};
  video.onerror=()=>{if(enabled&&video.error&&key)problem('Archive video unavailable. Choose another view or retry.')};
  video.onended=finish;
  $('compare').onclick=()=>{
   if(enabled){set(0);return}
   changeCameraMode(false);set(preferred());hidePanel()
  };
  $('retry').onclick=()=>{if(enabled&&footage){load(key||chosen);invalidate()}};
  $('footage').onkeydown=e=>{if(e.key===' ')e.stopPropagation()};
  $('footage').onclick=()=>{
   footage=!footage;
   // Cancel pending seeks and mirror retries. Keep the camera, cut,
   // divider and magnification. Rebase the clock at the displayed tick
   // so time spent buffering cannot become a jump down the façade.
   release();showFootage();
   if(running)start();else invalidate();
  };
  picker.onchange=()=>{select(+picker.value);picker.blur();hidePanel()};
  $('side').onclick=()=>{sbs=!sbs;press($('side'),sbs);invalidate()};
  $('swap').onclick=()=>{swapped=!swapped;press($('swap'),swapped);invalidate()};
  const handle=$('handle');
  const place=x=>{split=clamp(x/innerWidth,.01,.99);align(W,H,px,py);invalidate()};
  handle.onpointerdown=e=>{e.preventDefault();handle.setPointerCapture(e.pointerId);place(e.clientX)};
  handle.onpointermove=e=>{if(handle.hasPointerCapture(e.pointerId))place(e.clientX)};
  handle.ondblclick=()=>{split=null;align(W,H,px,py)};
  handle.onkeydown=e=>{
   if(e.key==='ArrowLeft'||e.key==='ArrowRight'){
    e.preventDefault();e.stopPropagation();place(divider.offsetLeft+(e.key==='ArrowLeft'?-1:1)*(e.shiftKey?40:8))
   }
  };
 }
 function resetTime(){clock=null;wanted=-1;ready=false;preroll=-1}
 return {close:()=>set(0),continuous,bind,restore,share,ensure,prepare,align,transform,advance,resetTime,
  followMoment(i,prior){
   if(!enabled)return;
   // A time-only preset preserves the active camera. The close-ups on
   // these specific rails use the clip in which they are resolved.
   if(view===2&&i>=10&&i<=13&&available(i<12?205:207)){
    chosen=selected=i<12?205:207;resetTime();return
   }
   if(view===2&&i===14){set(0);return}
   if(view===0&&[42,47,48,49,50].includes(i)&&!selected){
    const id=i===50?36:i===49?2:56;
    if(available(id)&&valid(id,Math.round(t))){chosen=id;resetTime();return}
   }
   if(view===0&&(i>=39||t>1042)&&continuous())return;
   if(selected&&chosen===selected)return;
   if(enabled&&view===2&&mode===2&&(i>=7||prior>=7)){chosen=fallback();return}
   if(enabled&&view===1&&mode===1&&(i>=3||prior>=3)){chosen=fallback();return}
   if(!enabled||view!==0||mode!==0)return;
   if(northCrests()||[1,14,15,16,17,19,20,21,22,23,24,25,26,27,28,30,31,32,33].includes(i)||chosen===105){chosen=fallback();return}
   if(i===10||i===11){chosen=2;return}
   if((prior===10||prior===11)&&chosen===2)chosen=fallback();
   if(i===9&&![27,41,123].includes(chosen))chosen=fallback();
   if(i!==9&&prior===9&&[27,123].includes(chosen))chosen=146;
  },
  get enabled(){return enabled},get ready(){return ready},get current(){return key},get side(){return showing()&&sbs}};
})();
