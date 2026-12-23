'use strict';
// One continuous recording follows the study clock in all three views.
// A camera can change, buffer or repeat a sample without restarting the mix.
const ArchiveSound=(()=>{
 let audio,context,raw,low,master,mode='mix',pending=false,zero=0;
 // The first source packet begins 3043 samples after picture start.
 // The excerpt already contains 270 samples of leading silence.
 const sourceDelay=(3043-270)/44100;
 let flat=0,last=NaN,loading=false,track='',advance=0;
 function show(open){
  $('soundPanel').hidden=!open;
  $('sound').setAttribute('aria-expanded',String(open));
 }
 function update(){
  const on=mode!=='off',txt=mode==='low'?'Low frequencies':on?'Recording':'Sound off';
  const timing=advance?' · '+advance+' s earlier':'';
  $('sound').title=txt+timing+' · Sound settings';
  $('sound').setAttribute('aria-label','Sound settings · '+txt+timing);
  for(const b of all('[data-advance]'))press(b,+b.dataset.advance===advance);
  $('soundName').textContent=on&&loading?'Loading…':txt;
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
 // Some static hosts ignore range requests and seek a media element back
 // to zero. A local object URL makes the full, small track seekable.
 async function loadTrack(){
  if(loading||audio.hasAttribute('src')&&!audio.error)return;
  if(window.studyMix){audio.src=window.studyMix;return}
  loading=true;update();
  try{
   const response=await fetch('audio/sequence.mp3');
   if(!response.ok)throw Error('Recording unavailable');
   const bytes=await response.blob();
   if(track)URL.revokeObjectURL(track);
   track=URL.createObjectURL(bytes);
   audio.src=track;
  }catch{fail()}
  finally{loading=false;update()}
 }
 function select(next){
  try{
   if(next!=='off'){
    setup();
    if(context.state!=='running')context.resume().catch(fail);
    loadTrack();
   }
   mode=next;gain();update();sync(t,rate,running);
  }catch{fail()}
 }
 function sync(n,speed,playing){
  if(!audio)return;
  if(!playing||mode==='off'||document.hidden){hold();return}
  if(audio.readyState<1)return;
  const now=performance.now(),pos=(n-zero)/30-sourceDelay+advance;
  if(pos<0||pos>=audio.duration){hold();return}
  // Wait through a stalled video clock, including when a camera is re-cued.
  if(n===last){
   if(now-flat>100&&!audio.paused)audio.pause();
   return;
  }
  last=n;flat=now;
  // Stretching speech to quarter speed can mute the track in browsers.
  if(audio.playbackRate!==speed){
   audio.preservesPitch=speed>=.5;
   audio.playbackRate=speed;
  }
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
  for(const b of all('[data-audio]'))b.onclick=()=>select(b.dataset.audio);
  for(const b of all('[data-advance]'))b.onclick=()=>{
   if(advance===+b.dataset.advance)return;
   advance=+b.dataset.advance;
   hold();update();sync(t,rate,running);
  };
  $('volume').oninput=gain;
  document.addEventListener('pointerdown',e=>{if(!e.target.closest('#audioMenu'))show(false)});
  document.addEventListener('keydown',e=>{
   if(e.key==='Escape'&&!$('soundPanel').hidden){show(false);$('sound').focus();e.stopPropagation()}
  });
  window.addEventListener('pagehide',hold);
  update();
 }
 // Unlock Web Audio from the Play gesture. A silent page load never
 // fetches the recording, and choosing Off persists for this session.
 function activate(){
  if(mode!=='off'&&(!audio||context.state!=='running'))select(mode);
 }
 return {bind,sync,hold,activate};
})();
