'use strict';
// One continuous recording follows the study clock in all three views.
// A camera can change, buffer or repeat a sample without restarting the mix.
const ArchiveSound=(()=>{
 let audio,context,raw,low,master,mode='off',local='',pending=false,zero=0;
 let flat=0,last=NaN;
 function show(open){
  $('soundPanel').hidden=!open;
  $('sound').setAttribute('aria-expanded',String(open));
 }
 function update(){
  const on=mode!=='off',txt=mode==='low'?'Low frequencies':on?'Recording':'Sound off';
  $('sound').title=txt+' · Sound settings';
  $('soundName').textContent=txt;
  $('sound').classList.toggle('active',on);
  $('soundIcon').setAttribute('href',on?'#i-audio':'#i-mute');
  for(const b of all('[data-audio]'))press(b,b.dataset.audio===mode);
  $('soundInfo').textContent=mode==='low'?'A low-pass filter reduces voices. Other sounds can still overlap.':'The original mix includes speech and ambient sound.';
 }
 function gain(){
  if(!master)return;
  const set=(node,v)=>node.gain.setTargetAtTime(v,context.currentTime,.013);
  set(raw,mode==='mix'?1:0);
  set(low,mode==='low'?1:0);
  set(master,Math.pow(Number($('volume').value)/100,1.5));
 }
 function hold(){
  if(audio&&!audio.paused)audio.pause();
  last=NaN;flat=0;
 }
 function fail(){
  hold();mode='off';update();gain();
  toast('Audio could not play. Open Sound to retry.');
 }
 function setup(){
  if(context)return;
  context=new AudioContext();
  audio=new Audio();audio.preload='auto';audio.preservesPitch=true;
  const src=context.createMediaElementSource(audio);
  raw=context.createGain();low=context.createGain();master=context.createGain();
  raw.gain.value=low.gain.value=master.gain.value=0;
  src.connect(raw).connect(master);
  const filter=q=>{
   const f=context.createBiquadFilter();
   f.type='lowpass';f.frequency.value=150;f.Q.value=20*Math.log10(q);
   return f;
  };
  src.connect(filter(.5412)).connect(filter(1.3066)).connect(low).connect(master);
  master.connect(context.destination);
  audio.addEventListener('error',fail);
  audio.addEventListener('loadedmetadata',()=>sync(t,rate,running));
 }
 function select(next){
  if(next!=='off'&&!local&&!window.studyMix){$('audioFile').click();return}
  try{
   if(next!=='off'){
    setup();
    if(context.state!=='running')context.resume().catch(fail);
    if(!audio.hasAttribute('src'))audio.src=local||window.studyMix;
   }
   mode=next;gain();update();sync(t,rate,running);
  }catch{fail()}
 }
 function sync(n,speed,playing){
  if(!audio)return;
  if(!playing||mode==='off'||document.hidden){hold();return}
  if(audio.readyState<1)return;
  const now=performance.now(),pos=(n-zero)/30;
  if(pos<0||pos>=audio.duration){hold();return}
  // Wait through a stalled video clock, including when a camera is re-cued.
  if(n===last){
   if(now-flat>100&&!audio.paused)audio.pause();
   return;
  }
  last=n;flat=now;
  if(audio.playbackRate!==speed)audio.playbackRate=speed;
  if(!audio.seeking&&(Math.abs(audio.currentTime-pos)>(audio.paused?.014:.085*Math.max(1,speed))))audio.currentTime=pos;
  if(audio.paused&&!pending){
   pending=true;
   audio.play().catch(e=>{if(e.name!=='AbortError'&&mode!=='off')fail()}).finally(()=>{pending=false});
  }
 }
 function bind(start){
  zero=start;
  $('sound').onclick=()=>show($('soundPanel').hidden);
  $('soundClose').onclick=()=>{show(false);$('sound').focus()};
  $('soundFileLabel').hidden=!!window.studyMix;
  for(const b of all('[data-audio]'))b.onclick=()=>select(b.dataset.audio);
  $('volume').oninput=gain;
  $('audioFile').onchange=e=>{
   const f=e.target.files[0];if(!f)return;
   if(f.name.toLowerCase()!=='spectro.mp4'){toast('Choose spectro.mp4 to match this timeline.');return}
   hold();if(local)URL.revokeObjectURL(local);
   local=URL.createObjectURL(f);
   if(audio)audio.removeAttribute('src');
   $('soundFileLabel').hidden=true;
   select('mix');
  };
  document.addEventListener('pointerdown',e=>{if(!e.target.closest('#audioMenu'))show(false)});
  document.addEventListener('keydown',e=>{
   if(e.key==='Escape'&&!$('soundPanel').hidden){show(false);$('sound').focus();e.stopPropagation()}
  });
  window.addEventListener('pagehide',hold);
  update();
 }
 return {bind,sync,hold};
})();
