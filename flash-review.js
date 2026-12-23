'use strict';
const $=id=>document.getElementById(id);
async function loadReview(){
const response=await fetch('data/review/index.json?v=arc111');
if(!response.ok)throw Error('Could not load frame index');
const {rows,names,group,tiles}=await response.json();
rows.forEach((r,i)=>{r.tile=tiles[Math.floor(i/group)];r.offset=i%group});
const keys=['cam','era','kind','g'];
for(const [k,v] of Object.entries(names).sort((a,b)=>a[1].localeCompare(b[1])))$('cam').add(new Option(v,k));
const params=new URLSearchParams(location.hash.slice(1));
for(const k of keys)if(params.has(k))$(k).value=params.get(k);
let page=Number(params.get('p'))||0;
function render(){
 const c=$('cam').value,t=$('era').value,m=$('kind').value,g=$('g').value;
 const a=rows.filter(r=>(!c||+c===r.id)&&(g===''||r.g===+g)&&(m?m===r.kind:r.kind!=='Source only')&&(!t||(r.at!=null&&(t==='pre'?r.at<0:t==='start'?r.at>=0&&r.at<=300:r.at>300))));
 const q=new URLSearchParams();
 for(const k of keys)if($(k).value)q.set(k,$(k).value);
 const last=Math.max(0,Math.ceil(a.length/30)-1);
 page=Math.max(0,Math.min(last,Math.floor(page)));
 if(page)q.set('p',page);
 history.replaceState(null,'',location.pathname+location.search+(q.size?'#'+q:''));
 $('count').textContent=a.length.toLocaleString()+(a.length===1?' observation':' observations');
 $('prev').disabled=!page;$('next').disabled=page===last;$('pg').textContent=a.length?'Page '+(page+1)+' of '+(last+1):'No matching frames';
 $('notice').hidden=!!a.length;
 $('notice').textContent=a.length?'':'No frames match these filters. Try a different time or choose Reset.';
 $('cards').replaceChildren();
 for(const v of a.slice(page*30,page*30+30)){
  const card=document.createElement('article');
  const at=v.at==null?'Unplaced':(v.at<0?'−':'+')+(Math.abs(v.at)/30).toFixed(2)+' s';
  card.innerHTML='<div class="row"><strong>'+at+'</strong><span class="tag'+(v.row==null?' extra':'')+'">'+v.kind+'</span></div><h2></h2><figure><div class="frames"><img alt="Five aligned frame details"></div><figcaption><span>−3</span><span>−1</span><b>'+v.g+'</b><span>+1</span><span>+3</span></figcaption></figure><small></small><div class="links"></div>';
  card.querySelector('h2').textContent=names[v.id];
  const img=card.querySelector('img');
  img.style.top=(-v.offset*100)+'%';
  img.alt=names[v.id]+' · frames '+[v.g-3,v.g-1,v.g,v.g+1,v.g+3].join(', ');
  img.onerror=()=>img.parentElement.classList.add('error');
  img.src='data/review/'+v.tile+'?v=arc111';
  card.querySelector('small').textContent=v.xyz?'Estimated position · '+v.xyz.map(x=>x.toFixed(1)).join(', ')+' m · '+v.ref:v.ref;
  const link=(url,label)=>{const node=document.createElement('a');node.href=url;node.target='_blank';node.rel='noopener';node.textContent=label;card.querySelector('.links').append(node)};
  if(v.compare)link('./?v=arc111#view=0&shot=2&t='+v.at+'&speed=0.25&source='+v.id+'&layout=side&features=0&footage=1&allAngles=0','Compare ↗');
  if(v.row!=null){
   link('plots.html?v=arc111#flashes?group='+v.id+'&id=f'+v.row+'&axis=time','Locate in plot ↗');
   link('./?v=arc111#view=0&shot=2&t='+v.at+'&az='+v.az+'&el='+v.el+'&speed=0.25&roofs=0&orbit=1&focus='+[...v.xyz,104,0,0,0].join(',')+'&footage=0','View in 3D ↗');
  }else if(!v.compare)card.querySelector('.links').textContent=v.at==null?'No matched time':'Frame '+v.g+' · Source only';
  $('cards').appendChild(card);
 }
}
for(const k of keys)$(k).oninput=()=>{page=0;render()};
$('reset').onclick=()=>{for(const k of keys)$(k).value='';page=0;render()};
for(const k of ['prev','next'])$(k).onclick=()=>{page+=k==='prev'?-1:1;render();document.querySelector('nav').scrollIntoView()};
render();
}
loadReview().catch(()=>{
 $('notice').hidden=false;
 $('notice').textContent='Could not load the review. Reload this page to try again.';
});
