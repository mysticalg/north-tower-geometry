// Estimated cloud envelope, in metres. The shape is conditional on available camera angles.
// The wakes of A and C–I follow distinct fitted paths. Hidden folds are illustrative.
// Visible descending rim from seven views, every four ticks from 310 through
// 518. The final samples lie at 520 and an inferred position behind roofs.
const descendingEdge=[293.47,292.68,291.05,288.96,286.8,284.79,282.97,281.25,279.66,278.32,277.31,276.57,275.76,274.61,273.14,271.62,270.22,268.8,267.15,265.2,263.1,260.98,258.85,256.7,254.52,252.35,250.22,248.07,245.74,243.14,240.4,237.98,236.22,235.07,234.15,233.08,231.71,230.19,228.63,226.92,224.81,222.27,219.52,216.79,214.22,211.95,210.03,208.31,206.61,204.9,203.19,201.52,200.02,198.78,197.54];
function crestAt(n){
 if(n>520)return 199.4-Math.min(95,(n-520)*.31);
 const u=Math.max(0,(n-310)/4),i=Math.floor(u),f=u-i,y=descendingEdge;
 const a=y[i],b=y[i+1],v=(b-y[Math.max(0,i-1)])*.5,w=(y[i+2]-a)*.5;
 return a+(b-a)*(3-2*f)*f*f+f*(1-f)*((1-f)*v-f*w);
}
function makeField(shape, ridgeFit, refinement=1, emit=null) {
const NX=156*refinement, NZ=164*refinement, pitch=2.65/refinement, rad=Math.PI/180, mod=v=>(v+3600)%360, clamp=(v,a,b)=>Math.min(b,Math.max(a,v));
let volume,frameIndex=0,gridScale=1,emittingFall=false,fallingBy=0,expansion=1;
// Sample the spatiotemporal displacements found in the 10 image sequences.
function displ(n,s,a,ch){
 let A=mod(a)/5,S=clamp(s*10,0,9.9999)
 let j=Math.floor(A),k=Math.floor(S),a1=(j+1)%72,sc=S-k,ac=A-j
 function xy(f){
  let b=(f*11+k)*144+ch
  let left=ridgeFit[b+2*j]*(1-sc)+ridgeFit[b+144+2*j]*sc
  let right=ridgeFit[b+2*a1]*(1-sc)+ridgeFit[b+144+2*a1]*sc
  return left*(1-ac)+right*ac
 }
 return ((n%2?.5*(xy((n-1)/2)+xy((n+1)/2)):xy(n/2))-128)/9
}
const smooth01=x=>{x=clamp(x,0,1);return x*x*(3-2*x)}
// The two outer trails run close in projection but separate in depth.
// Use the actual leading-edge sample whenever it exists. Only the dust,
// never a solid fragment, is continued into the obscured intervals.
function dustEdge(k,n){
 const parts=shape.parts,[a,b]=parts.spans[k],i=clamp(n,a,b);
 const v=parts.frames[i-parts.lo][k][0];
 if(i===n)return v;
 const step=i===a?6:-6,r=parts.frames[i+step-parts.lo][k][0],dt=n-i;
 return [v[0]+(r[0]-v[0])*dt/step,v[1]+(r[1]-v[1])*dt/step,
  v[2]+(r[2]-v[2])*dt/step-.0038*dt*dt];
}
let edgeC,edgeD,edgeStrength=0;
function railTrails(n){
 if(!shape.parts||n<158||n>475)return;
 for(const k of [2,3]){
  const rails=k===2,first=rails?157:214,stop=rails?387:408;
  if(n<first)continue;
  const f=smooth01((n-first)/36)*(1.-smooth01((n-stop+10)/64));
  if(f===0)continue;
  const tail=rails?78:69,late=smooth01((n-(rails?262:275))/60);
  const tip=rails?edgeC:edgeD,end=shape.parts.spans[k][1];
  const after=smooth01((n-end)/50);
  const [begin]=shape.parts.spans[k],stripe=shape.parts.streaks[k-2][clamp(n,begin,end)-begin];
  const fit=smooth01((n-begin+14)/18)*(1.-after);
  const h0=rails?2.25:6.7+late*10.6;
  // A visible light/dark edge was fitted at seven heights above the
  // reference tip. The edge moves across the panel as it turns.
  function stripeAt(h){
   const u=clamp((h-6.)*.25,0,6),i=Math.min(5,Math.floor(u)),t=u-i;
   const val=d=>stripe[3*i+d]*(1.-t)+stripe[3*i+d+3]*t;
   return [tip[0]+val(0),tip[1]+val(1),val(2)];
  }
  if(fit>0)for(let h=h0;h<34;h+=1.52){
   const [x,y,w]=stripeAt(h),grow=smooth01((h-h0)/18.);
   const r=fit*f*(.81+w*.19)*(rails?2.85+2.15*grow:2.32+1.7*grow);
   puff(x+.44,y+.15,tip[2]+h,r);
   const angle=.37*h+.075*n;
   puff(x+1.8+.62*Math.cos(angle),y+1.25,tip[2]+h,r*.59);
   if(rails)puff(x-3.35+.83*Math.sin(angle),y-.62,tip[2]+h+1.1,r*.86)
  }
  for(let j=0;j<=tail&&n-j>=first;j+=2){
   const row=dustEdge(k,n-j),s=j/tail,d=j/30,lag=.96*d*d;
   const fold=smooth01((j-4)/30),v=smooth01((n-j-first)/22);
   const flow=1.7*d+.022*j*Math.sin(1.19*d+k);
   // Roll the surface around each trail. Position and phase follow the
   // earlier sample rather than teleporting to the current panel pose.
   const phase=(n-j)*.17+d*2.40+k*3.7;
   let width=(rails?3.0+7.3*fold+2*s:3.2+4.6*fold+1.8*s);
   width*=(1.-.25*late+.18*after)*(1.+.092*Math.cos(phase*.72));
   const r=width*f*v;
   if(r<.76)continue;
   let x=row[0]+flow+(rails?-5.45-1.95*fold:2.65-1.8*fold)+r*.115*Math.sin(phase);
   let y=row[1]+(rails?.4:-2.9)+d*.6+r*.13*Math.sin(phase*.71);
   const lift=rails?4.3:9.9+late*8.8;
   const z=row[2]-lag+lift+(rails?1.:1.9)*s;
   if(z<3.||z<tip[2]-3.)continue;
   const h=z-tip[2];
   if(fit>0.&&h<55){
    const [a,b,w]=stripeAt(h),pull=fit*(1.-smooth01((h-23.)/32.))*(.65+.23*w);
    x+=(a-(rails?2.9:.85)-.28*Math.max(0,h-30.)-x)*pull;
    y+=(b-1.25-y)*pull;
   }
   puff(x,y,z,r);
   // The white filaments lie on the outer lip and spread more slowly.
   const corner=rails?3.85:2.55;
   const dx=corner*(1.-.4*s)+.73*Math.sin(phase);
   puff(x+dx,y+r*.27,z+(rails?-1.45:1.48),r*(.53+.085*Math.cos(phase)));
   if(j%4===0){
    const a=phase*.68+1.7;
    puff(x+.73*r*Math.cos(a),y+.87*r*Math.sin(a),z+.86*s,r*(.46+.09*Math.cos(a*2.3)));
   }
   if(rails&&j>4){
    const w=r*(.54+.16*Math.sin(phase*.44));
    puff(x-6.4-.14*j,y+3.8+s*6.9,z+1.8,w);
   }
  }
 }
}
// Western lip. Six groups of projected silhouettes specify the outer edge
// and the underside independently. These constraints act on the 3D samples
// before rasterization. Nothing here depends on the viewer's camera.
let lipViews=null,lipPoint,lipWeight=0,formingLip=false;
function prepareLip(n){
 const block=shape.parts?.rim;
 lipWeight=0;
 if(!block||n<block.first||n>block.last)return;
 lipWeight=smooth01((n-block.first)/38)*(1.-smooth01((n-303)/47));
 const v=(n-block.first)*.5,j=Math.floor(v),f=v-j;
 const at=a=>f?a[j].map((x,k)=>(x+a[j+1][k])*.5):a[j];
 lipPoint=at(block.centers);
 lipViews=block.planes.map(plane=>{
  const p=plane.matrix;
  const dot=k=>p[k]*lipPoint[0]+p[k+1]*lipPoint[1]+p[k+2]*lipPoint[2]+p[k+3];
  const w=dot(8);
  return {p,u:dot(0)/w,h:dot(4)/w,b:at(plane.rows)}
 });
}
function valueAt(b,t,lo,hi){
 const k=clamp(t,lo,hi),i=Math.min(hi-1,Math.floor(k));
 return b[i]+(k-i)*(b[i+1]-b[i]);
}
function softPush(a,m){return .5*(a+Math.sqrt(a*a+m))}
function westReach(x,y){
 return Math.max(-x,-.917*x-.41*y-3.,-.774*x-.634*y-9.,-.95*x+.31*y-16.,-.32*x-.95*y-16.)
}
function billowEdge(x,y,z,r){
 const h=z-lipPoint[2],cap=lipPoint[3];
 const t=lipWeight*(1.-smooth01((h-cap-7.)/37.))*smooth01((westReach(x,y)+r-11.)/22.);
 if(t<=.0001)return [x,y,z,r];
 const oldR=r;
 // Bring the surrounding curtain back from the thin, exposed tip. Leave
 // enough clearance to preserve the notch along the inboard side.
 const space=formingLip?-.35:-.72+3.95*(1.-smooth01((h-6.)/38.));
 for(let pass=0;pass<2;pass++){
  let pull=-6.,rise=-6.,off=0.,inward=-6.;
  for(let a=0;a<lipViews.length;a++){
   const lens=lipViews[a],p=lens.p,b=lens.b;
   const D=1./(x*p[8]+y*p[9]+z*p[10]+p[11]);
   const u=(x*p[0]+y*p[1]+z*p[2]+p[3])*D-lens.u;
   const v=(x*p[4]+y*p[5]+z*p[6]+p[7])*D-lens.h;
   const size=r*D;
   const limit=valueAt(b,(v-2.-.34*size)*.25,0,41);
   const over=(u+size*.945+space-limit)/D;
   if(a>3){
    if(y<-12.)inward=Math.max(inward,(over-1.05)/(-p[1]+.08));
    continue;
   }
   if(over>pull){pull=over;off=p[1]}
   if(v<105.&&u+size>-54.){
    const gap=valueAt(b,42.+(u+40.-(formingLip?.14:.36)*size)*.25,42,52);
    const entry=smooth01((u+size+50.)/20.);
    const base=(gap+.97*size-v+(formingLip?-1.25:1.85))*entry;
    if(base>rise)rise=base;
   }
  }
  const move=softPush(pull,2.85),lift=softPush(rise,2.6);
  const factor=t*(pass?.52:.94);
  const flank=softPush(inward,1.2)*factor*smooth01((-y-12.)/26.);
  const push=Math.max(0.,move*factor+Math.min(0.,off)*flank*.88);
  x+=push*.93+flank*.13;
  y+=flank*.94-push*off*.54;
  z+=lift*factor*.88;
  if(!formingLip&&pass===0){
   const exposed=smooth01((move+lift)/27.)*t;
   r*=1.-.13*exposed;
   // Vary neighbouring folds along the changing edge instead of making
   // all the old branches coincide on a single contour.
   const turn=.116*y+.074*z+.059*frameIndex;
   x+=exposed*(.65+1.69*Math.cos(turn));
   z+=exposed*(.21*oldR+2.2*Math.sin(turn*.79))
  }
 }
 return [x,y,z,r];
}
function westernTrails(n){
 if(!lipWeight)return;
 formingLip=true;
 // The thin strip and the broad lip move independently. The latter starts
 // above the strip and passes beneath it. Carry the wake from earlier ticks.
 for(const k of [4,5]){
  const strip=k===4,first=strip?153:193,last=strip?246:308;
  if(n<first||n>last+67)continue;
  const gain=smooth01((n-first)/25.)*(1.-smooth01((n-last)/52.));
  const tail=strip?62:80,front=dustEdge(k,n);
  for(let age=0;age<=tail&&n-age>=first;age+=2){
   const j=n-age;
   const p=dustEdge(k,j),u=age/tail,fold=smooth01(age/39.);
   const w=gain*smooth01((j-first)/17.)*(1.-smooth01((u-.62)/.38));
   const phase=j*.142+age*.086+2.61*k;
   const r=w*(strip?1.56+7.35*fold:2.48+9.43*fold)*(1.+.12*Math.sin(phase));
   if(r<.72)continue;
   let x=p[0]+.018*age+r*(.095*Math.cos(phase*.82)-.58*fold);
   let y=p[1]+.047*age+r*(.36*fold+.13*Math.sin(phase));
   let z=p[2]+(strip?5.45:3.32)-1.78*u*u;
   if(z<2||z<front[2])continue;
   puff(x,y,z,r);
   puff(x-.47*r,y+.8*r,z+.12*r,r*(.48+.073*Math.cos(phase*1.37)));
   if(age>=4){
    puff(x+.57*r,y-.54*r,z+1.14,r*.66);
    if(!strip&&age>=8){
     const split=smooth01((age-8.)/29.),a=phase+1.07;
     puff(x-.38*r+1.27*Math.sin(a),y+1.35*r+split*6.,z+.33*r,r*(.53+.21*split));
    }
   }
  }
 }
 // The wider fold is displaced towards the north. It separates from the
 // narrow tip in the northeast footage but lies inboard from West Street.
 const emergence=smooth01((n-171)/37.)*(1.-smooth01((n-305)/41.));
 if(emergence>0){
  const [X,Y,Z,crest]=lipPoint;
  for(let i=0;i<42;i++){
   const s=i/41.,a=n*.093-6.4*s,b=Math.sin(s*9.1-n*.063);
   const h=7.+crest*s*.992;
   const u=valueAt(lipViews[1].b,(h-2.)*.25,0,41);
   const v=valueAt(lipViews[3].b,(h-2.)*.25,0,41);
   const depth=clamp((v-u)*1.98,13.,69.);
   const r=(5.9+7.85*smooth01((h-4.)/49.))*(1.+.107*b+.08*Math.cos(a))*emergence;
   const x=X-(u+.176*depth-r)+.95*b;
   const y=Y+depth+2.17*Math.cos(a);
   const z=Z+h+2.45*Math.cos(a*.8);
   puff(x,y,z,r);
   puff(x-.29*r,y+.83*r,z+1.5*b,r*(.61+.082*Math.sin(a*1.4)));
   if(i>2)puff(x-.33*r,y-.83*r,z+2.7,r*.57);
  }
 }
 formingLip=false;
}
// Two narrow trails across the north face. Fit the first 42 m from ten
// cross sections per sample, then carry the older falling material behind
// the head. The two streaks at the curved panel keep their separate folds.
function nearTrails(n){
 const bulk=shape.parts?.nearWakes;
 if(!bulk||n<195||n>405)return;
 for(const i of [0,1]){
  const k=6+i,[a,b]=shape.parts.spans[k],j=clamp(n,a,b);
  const time=smooth01((n-a+29)/32)*(1.-smooth01((n-b-4)/57));
  if(time<.01)continue;
  const tip=dustEdge(k,n),row=bulk[i][j-a];
  const age=smooth01((n-b)/54),step=i?3.5:1.15;
  const weight=smooth01((n-a+15)/16)*(1.-age);
  const v=shape.parts.frames[j-shape.parts.lo][k][0];
  for(let h=step;h<100;h+=1.57){
   const u=clamp((h-6.)*.25,0,9),q=Math.min(8,Math.floor(u)),s=u-q;
   const val=l=>row[4*q+l]*(1.-s)+row[4*q+l+4]*s;
   const old=Math.max(0,Math.round(h/(i?1.57:1.68)));
   const p=dustEdge(k,n-old);
   const growth=smooth01((h-30.)/51.);
   const fit=weight*(1.-smooth01((h-39.)/39.))*(.72+.28*val(3));
   const angle=.136*(n-old)+.29*old+i*2.6;
   const rim=smooth01((h-step)/11.);
   const r0=val(2)*(.69+.23*rim)*(1.+.09*Math.sin(angle));
   const r=time*(r0+(i?6.1:5.25)*growth)*(.68+.32*smooth01((h-step)/4.3))*
    (1.-smooth01((h-72.)/28.))*(1.+.45*age);
   if(r<.73)continue;
   let x=p[0]+(i?3.75:1.68)+.027*old,y=p[1]+(i?1.59:-.37)+.043*old;
   x+=(tip[0]+val(0)-x)*fit;
   y+=(tip[1]+val(1)-y)*fit;
   const z=tip[2]+h-1.48*growth;
   x+=.08*r*Math.sin(angle*1.42);y+=.094*r*Math.cos(angle);
   // Leave the bright edge exposed near the tip, where the ribs turn.
   puff(x,y,z,r);
   const f=angle+1.94,offset=.74*r;
   puff(x+offset*Math.cos(f),y+offset*Math.sin(f),z+.6*Math.sin(f),r*(.42+.069*Math.sin(f*.58)));
   if(i){
    const split=clamp((h+5.)/16.,.15,1.)*(1.-.36*growth);
    const mag=(.50+.23*rim)*split;
    const z1=z+v[8]*mag-1.1;
    puff(x+v[6]*mag+.65*Math.sin(f),y+v[7]*mag,z1,r*(.48+.23*rim));
   }else{
    puff(x+.68*r,y-.4*r,z+.44,r*(.5+.11*Math.sin(f*.69)));
   }
  }
 }
}
// The left rim of the broad grid's wake is visible from several angles.
// Fit its turn in space from 12 transverse sections. Set the coarser
// falling volumes back behind the resolved, much thinner leading edge.
let gridTip=null,gridWeight=0;
function gridWake(n,slot){
 const bulk=shape.parts?.nearWakes?.[2];
 if(!bulk||!gridWeight)return;
 const [a,b]=shape.parts.spans[8],m=clamp(n,a,b);
 const row=bulk[m-a],q=shape.parts.frames[m-shape.parts.lo][8][0];
 const [X,Y,Z]=slot;
 const late=smooth01((n-297)/58),rise=smooth01((n-215)/32);
 const shapeWeight=gridWeight*(1.-.55*late);
 for(let h=2;h<109;h+=1.53){
  const v=clamp((h-9.)*.25,0,11),i=Math.min(10,Math.floor(v)),f=v-i;
  const section=k=>row[4*i+k]*(1-f)+row[4*i+k+4]*f;
  const crest=smooth01((h-35.)/57.),release=smooth01((h-49.)/38.);
  const blend=smooth01((h-3)/12.),toe=smooth01((h-4.)/8.);
  const wave=.111*n+.104*h;
  const live=shapeWeight*(1-smooth01((h-78.)/31.));
  // The glint curves into the torn end. Keep the long lower slot open.
  const x0=X+section(0)-2.5*(1.-blend)+release*(1.73*Math.sin(wave)-7.);
  const y0=Y+section(1)-2.65*(1.-blend)-release*(h-49.)*.32;
  const r0=section(2)*(.69+.35*toe)*(.82+.18*section(3))+.3;
  const z=Z+h-.82*crest;
  if(h>5.){
   const radius=(r0+6.5*crest)*live*(.96+.11*Math.cos(1.7*wave));
   puff(x0,y0,z,radius);
   puff(x0+.6*radius,y0+.17*radius,z+.87*Math.sin(wave),.57*radius)
  }
  // Behind the bright boundary, the shaded sheet divides into streaks.
  // Their lower ends follow the rotating edge and rise into a common fold.
  for(let k=0;k<4;k++){
   const phi=wave+2.32*k,bend=.76*Math.sin(phi+.53*wave);
   const fraction=[.21,.47,.73,.93][k];
   const u=[-10.7,-4.71,1.65,6.31][k],w=[-4.28,-6.86,-10.25,-12.1][k];
   const x1=X+(q[3]*u/32+q[6]*w/18),y1=Y+(q[4]*u/32+q[7]*w/18);
   const start=[3.87,1.85,-.16,-.45][k]+.81*Math.sin(.085*n+k)+late*2.3;
   const step=smooth01((h-start+1.4)/5.6);
   if(step<.055)continue;
   const reach=(30.5+4.1*blend+7.7*crest)*fraction;
   const weight=smooth01((h-start)/28.);
   let x=x1+weight*(x0-reach-x1)+bend;
   let y=y1+weight*(y0-5.21-.39*reach-y1)-.64+1.3*Math.cos(phi*.73);
   let r=(3.7+1.37*blend+6.83*crest)*step*live*(1.+.117*bend);
   if(k===3)r*=.78+.17*rise;
   puff(x,y,z,r);
   puff(x+.52*r*Math.cos(phi),y+.71*r,z+1.28*Math.sin(phi),r*(.54+.093*Math.cos(1.75*phi)))
  }
 }
}
function knot(row,t){
 let i=0;while(i+2<row.length&&row[i+1][0]<t)i++
 let a=row[i],b=row[i+1],l=row[Math.max(0,i-1)],r=row[Math.min(row.length-1,i+2)]
 let dt=b[0]-a[0],f=clamp((t-a[0])/dt,0,1),f2=f*f,f3=f2*f,ret=[]
 for(let k=1;k<a.length;k++)ret.push(a[k]*(2*f3-3*f2+1)+b[k]*(3*f2-2*f3)+(b[k]-l[k])*dt/(b[0]-l[0])*(f3-2*f2+f)+(r[k]-a[k])*dt/(r[0]-a[0])*(f3-f2))
 return ret
}
// The north façade remains visible between the faster falling curtains.
// Use its stationary ribs as an occlusion bound, in world space. Apply
// this to the broad shoulders before adding the measured narrow wakes.
let clearance=null;
function prepareOpening(n){
 const a=shape.parts?.opening;
 clearance=null;
 if(!a||n<a.first-24||n>a.last+38)return;
 const row=a.rows[clamp(n,a.first,a.last)-a.first];
 clearance={row,p:a.P,z:shape.bands[n][1],
  fade:smooth01((n-a.first+24)/29)*(1.-smooth01((n-a.last+5)/43))};
}
// Rejoin the lifted, much coarser shoulder volumes along the irregular
// lip. The unseen depth between the façade and the two trails is estimated.
function lowerRim(n){
 const fit=clearance;
 clearance=null;
 if(!fit)return;
 const {row,p,z,fade}=fit;
 for(let m=0;m<row.length;m++){
  const u=2*m-32,phase=.32*u+.092*n;
  const gain=fade*smooth01((u+32)/9)*(1.-smooth01((u-43)/14));
  if(gain<.065)continue;
  const lng=Math.sin(phase*.37);
  const low=z+row[m]-.9+1.56*Math.sin(phase)+1.2*Math.cos(.671*phase);
  const away=clamp((u-25)/22,0,1);
  for(let j=0;j<3;j++){
   const age=j*.56;
   const depth=11.5+6.*lng-17.*away+j*(5.+4.*Math.sin(.43*phase));
   const D=1.+p[9]*depth;
   const x=p[1]*depth-u*D+age*1.45*Math.sin(phase+age);
   const y=31.75+depth;
   const r=(5.28+2.82*j+.87*lng+.61*Math.cos(phase*1.14))*gain;
   const h=(low+r+6.4*j)*D-p[5]*depth;
   puff(x,y,h,r);
   if(!j){
    const spin=.61*phase;
    puff(x+r*.5*Math.cos(spin),y+.53*r,h+r*.63*Math.sin(spin),r*.66)
   }
  }
 }
}
function puff(x,y,z,r){
 if(frontPhase&&!edgeSample&&z-r<360.){
  const edge=Math.max(y+r-14.,Math.abs(x)+r-21.);
  const w=frontPhase*smooth01(edge/18.);
  if(w>0.001){
   const room=floorAt(x,y)-z+1.1*r;
   const relief=2.09*Math.sin(x*.15+z*.062+frameIndex*.058)+1.47*Math.cos(y*.21-x*.091);
   const diff=room+relief+2.7;
   const press=.5*(diff+Math.sqrt(diff*diff+54.))*w;
   z+=press;
   y-=.20*press*smooth01(y/37.);
   x-=Math.sign(x)*.12*press*smooth01((Math.abs(x)-19.)/33.);
   r*=1.-.19*smooth01((diff+4.)/18.)*w
  }
 }
 if(lipWeight>0&&westReach(x,y)+r>11.&&z<lipPoint[2]+lipPoint[3]+44.&&emittingFall){
  [x,y,z,r]=billowEdge(x,y,z,r)
 }
 if(edgeStrength>0&&x+r>40&&z<edgeD[2]+73){
  // Move the broad curtain inboard of the two resolved edges. Limit the
  // reach smoothly in both projections, preserving valleys on the underside.
  const [cx,cy,cz]=edgeC,h=z-cz;
  const lift=smooth01((h+13.)/43.);
  const fade=edgeStrength*(1.-smooth01((z-edgeD[2]-9.)/64.));
  const edge=cx-(34.-lift*14.)+.070*Math.max(h,0.);
  const away=Math.max(.214*(y-cy),-.429*(y-cy));
  const lateral=.34*Math.min(47.,away);
  const chisel=1.7*Math.sin(z*.087+frameIndex*.059)+2.34*Math.cos(y*.145+z*.054);
  const press=x+1.04*r-edge+lateral+chisel;
  if(press>-7.){
   const blend=smooth01((press+7.)/28.)*fade;
   const take=.5*(press+Math.sqrt(press*press+27.));
   x-=.79*take*fade;
   r*=1.-.22*blend;
   z+=blend*(6.4+2.4*Math.cos(.19*y));
  }
 }
 if(emittingFall&&frameIndex>420){
  const t=(frameIndex-420)/30;
  // Only the falling front descends. The upper lobes keep their own poses.
  z-=fallingBy;
  x*=expansion;y*=expansion;
  r*=1.-smooth01((t-2.96)/3.05);
 }
 if(emittingFall&&frameIndex>266&&y>32&&z>79&&frameIndex<610){
  // Bring the underlying northern skirt back behind the measured fork.
  // All changes are applied to the 3D kernels before rasterization.
  const u=smooth01((frameIndex-266)/62)*(1.-smooth01((frameIndex-527)/83));
  const slope=1.-smooth01((Math.abs(x+9.)-23.)/35.);
  const a=u*slope*smooth01((y-32.)/47.)*smooth01((z-79.)/66.);
  const p=shape.fork.samples[clamp(frameIndex-312,0,112)];
  const cutoff=p[1]-25.-.69*clamp(z-p[2],-19.,51.)+.18*Math.max(0,frameIndex-424);
  const press=Math.max(0,y+r-cutoff);
  y-=a*press;
  z-=a*(5.+.21*press);
  r*=1.-.22*a;
 }
 if(clearance&&z-r<clearance.z+40&&(y+r>20||x-r< -21&&y+r> -36)){
  const {row,p,z:h,fade}=clearance;
  const D=p[9]*y+p[11],u=(p[0]*x+p[1]*y+p[3])/D;
  if(u+r>-55&&u-r<78){
   const q=clamp((u+32)*.5,0,46),k=Math.min(45,Math.floor(q));
   const boundary=h+row[k]+(row[k+1]-row[k])*(q-k);
   const cover=Math.max(smooth01((y+r-20)/16),smooth01((-x+r-21)/15)*smooth01((y+r+36)/31));
   const strength=fade*cover*smooth01((u+55)/29)*(1.-smooth01((u-49)/29));
   const phase=.131*x+.093*y+.118*frameIndex+.078*z;
   const level=boundary*D-p[5]*y-p[7]+r*1.08+2.7*Math.cos(phase)+1.6*Math.sin(.213*x+.14*z);
   const diff=level-z;
   const press=.5*(diff+Math.sqrt(diff*diff+78.))*strength;
   const near=smooth01((diff+6.)/30)*strength;
   z+=press;
   r*=1.-.26*near;
   // Fold the displaced material back into the descending curtain.
   y-=.13*press+.13*r*near*Math.sin(phase);
   x+=.09*press*Math.sin(.67*phase)
  }
 }
 if(gridTip&&gridWeight>0&&y+r>19&&z-r<gridTip[2]+61){
  const dx=x-gridTip[0],dy=y-gridTip[1];
  const side=-.913*dx-.408*dy,depth=.913*dy-.408*dx;
  const left=smooth01((side+39.+.41*r)/21.),right=1.-smooth01((side-13.)/17.);
  const width=smooth01((y+r-20.)/32.)*left*right*(.11+.89*smooth01((x+r+2.)/22.));
  if(width>.005){
   const bias=.11*depth+3.8*Math.sin(.082*frameIndex+.11*side+.084*depth);
   const level=gridTip[2]+19.+.29*Math.abs(side)+bias+1.13*r;
   const force=width*gridWeight,delta=level-z;
   const lift=.5*(delta+Math.sqrt(delta*delta+78.))*force;
   z+=lift;
   y-=.31*lift;
   r*=1.-.31*smooth01((delta+7.)/26.)*force
  }
 }
 if(frameWeight>0&&x+r>8.&&z-r<frameEnd[2]+63.){
  // Pull the far-side folds into the measured silhouette. Check the
  // underside in three projection directions with a common 3D displacement.
  const dx=x-frameEnd[0],dy=y-frameEnd[1],dz=z-frameEnd[2];
  let maxPress=0;
  for(const {p,row} of framePlanes){
   const inv=1./(1.+p[6]*dx+p[7]*dy+p[8]*dz);
   const u=(p[0]*dx+p[1]*dy+p[2]*dz-.47*r)*inv;
   if(u>=11.)continue;
   const k=clamp(33.+u,0.,43.999),i=Math.floor(k);
   const bottom=row[i]+(row[i+1]-row[i])*(k-i);
   const height=(p[3]*dx+p[4]*dy+p[5]*dz-r)*inv;
   const w=1.-smooth01((u-1.)/10.);
   maxPress=Math.max(maxPress,w*(bottom-height))
  }
  const a=smooth01((x+r-8.)/19.)*smooth01((dy+94.)/38.);
  const flow=frameWeight*a*smooth01((maxPress+.8)/8.);
  if(flow>0.){
   const twist=.087*x-.17*dy+frameIndex*.064;
   const shift=maxPress*flow;
   const fall=smooth01((maxPress-4.)/25.);
   x-=shift*(.13+.2*fall);
   z+=shift*(.98-.24*fall)+flow*1.65*Math.sin(twist);
   y-=shift*.153;
   r*=1.-flow*(.14+.23*fall)
  }
 }
 if(frameWeight>0&&x+r>5.&&y+r>frameEnd[1]-6.&&z-r<frameEnd[2]+53.){
  // The first exposed portion is the dark lower corner. The dense
  // curtain draws back unevenly above the edge as the grid turns.
  const dx=x-frameEnd[0],dy=y-frameEnd[1];
  const side=dx+.375*dy;
  const a=smooth01((side+21.+.33*r)/17.);
  const b=1.-smooth01((side-25.)/23.);
  const w=frameWeight*a*b*smooth01((dy+r+6.)/10.);
  if(w>.002){
   const twist=.133*frameIndex+.24*side+.074*y;
   const rim=frameEnd[2]+frameGap+1.04*clamp(side,-12.,12.)-.10*dy;
   const h=rim+1.13*r+1.45*Math.sin(twist)+1.12*Math.cos(twist*1.41);
   const delta=h-z;
   const lift=.5*(delta+Math.sqrt(delta*delta+43.))*w;
   z+=lift;
   y-=.32*lift;
   x-=.12*lift;
   r*=1.-.24*w*smooth01((delta+4.)/20.)
  }
 }
 if(!placingJet&&liftHook>0&&y+r>16.&&x-r< -26.&&x+r> -63.&&z-r<338.){
  // Keep the short, turning projection distinct from the longer streak
  // behind it. The hollow above the west wall closes as the edge drops.
  const a=clamp((-x-31.)/Math.max(6.,-31.-hook[0]),0.,1.);
  const w=liftHook*smooth01((y+r-16.)/14.)*smooth01((-x+.44*r-25.)/12.)*
     smooth01((x-hook[0]+12.+.31*r)/11.);
  const d=329.2+a*(hook[2]-325.)+r-z;
  if(d>-8.&&w>.005){
   const lift=.5*w*(d+Math.sqrt(d*d+28.));
   y-=.55*lift;
   z+=.93*lift;
   r*=1.-.17*w*smooth01((d+2.)/12.)
  }
 }
 if(!placingJet&&liftTwin>0&&y+r>31.&&x-r<4.&&x+r>-24.&&z-r<336.){
  // Between the converging front rolls the two bright lobes remain
  // visible in the shadow. Tuck the edge above and behind their path.
  const lateral=1.-smooth01((Math.abs(x+10.7)-3.-.38*r)/8.7);
  const front=smooth01((y+r-29.)/11.);
  const w=liftTwin*lateral*front;
  const level=.5*(nearLeft[2]+nearRight[2])+3.5+clamp((x+10.)*.37,-1.7,2.4);
  const d=level+r-z;
  if(d>-8.&&w>.005){
   const push=.5*(d+Math.sqrt(d*d+37.))*w;
   const upper=smooth01((z-level+8.)/14.);
   y-=push*(.97-.74*upper);
   z+=push*(.18+.85*upper);
   x+=.27*push*clamp((x+10.)/5.,-1.,1.);
   r*=1.-.22*w*smooth01((d+3.)/13.);
  }
 }
 // A dark turning silhouette is in front of the near shoulder in the
 // close views. Recess the whole fold there. Use the same world-space
 // limit for every viewing direction and for both branches of the wake.
 if(turnGain>0.&&x+r>turn[0]-23.&&y+r>turn[1]-6.){
  const dx=x-turn[0],dy=y-turn[1],dz=z-turn[2];
  const side=dx+.32*dy,high=dz+.29*dy;
  const offset=Math.hypot(.92*side,1.06*high);
  const blend=turnGain*(1.-smooth01((offset-.61*r-3.2)/10.7));
  if(blend>.001){
   const d=dy+1.07*r+.81-.049*offset*offset;
   const push=.5*(d+Math.sqrt(d*d+15.))*blend;
   y-=push*.89;
   x-=push*.08;
   z+=push*(.061+.11*clamp(high*.18,-1.,1.));
   r*=1.-.105*blend*smooth01((d+3.)/9.)
  }
 }
 // The north tip is still lit through the gap off the edge of the G
 // wake. Turn the wider foreground fold aside until the gap closes.
 if(northGap>0&&y>56&&x<1.&&z<249.&&z>147.){
  const dy=y-northRef[1],side=x-northRef[0]+.435*dy;
  const h=z-northRef[2]+.164*dy;
  const reach=smooth01((y-56.)/27.)*(1.-smooth01((Math.abs(side)-.59*r-7.)/14.));
  const bend=reach*northGap*smooth01((h+24.)/22.)*(1.-smooth01((h-12.-r)/19.))*
   (.61+.39*smooth01((r-2.)/4.));
  if(bend>.001){
   const push=.5*(r+6.-h+Math.hypot(r+6.-h,3.7))*bend;
   z+=.79*push;
   x+=.35*push*clamp(.18*side,-1.,1.);
   r*=1.-.12*bend
  }
 }
 if(r<.72||z+r<3||z-r>422)return
 x/=gridScale;y/=gridScale;
 if(emit){emit(x,y,z,r);return}
 x=x/pitch+NX*.5-.5;y=y/pitch+NX*.5-.5;z=z/pitch+3*refinement-.5
 const R=r/pitch,D=R+3.65*refinement,Q=D*D
 const zl=Math.max(0,Math.ceil(z-D)),zh=Math.min(NZ-1,Math.floor(z+D))
 const yl=Math.max(0,Math.ceil(y-D)),yh=Math.min(NX-1,Math.floor(y+D))
 for(let h=zl;h<=zh;h++)for(let j=yl;j<=yh;j++){
  let b=(h-z)*(h-z)+(j-y)*(j-y);if(b>Q)continue
  const dx=Math.sqrt(Q-b),st=Math.max(0,Math.ceil(x-dx)),en=Math.min(NX-1,Math.floor(x+dx)),idx=(h*NX+j)*NX
  for(let i=st;i<=en;i++){
   let v=128+(Math.sqrt(b+(i-x)*(i-x))-R)*34/refinement
   if(v<volume[idx+i])volume[idx+i]=Math.max(0,v)
  }
 }
}
// Distinct crest visible above the lower curtain, a hanging NE tuft, other east and west lobes.
// Sparse control points interpolate visual landmarks. Their depth, growth and wake are estimates.
const wisps=[
 [[4.1,-29,26,336,2],[5.6,-51,31,336,8],[7.9,-73,28,311,12],[10.5,-95,25,282,13],[13,-109,22,250,21]],
 [[4.8,-12,33,333,2],[6,-23,56,331,7],[8.7,-30,74,309,9],[11,-31,88,276,11],[14,-36,104,224,19]],
 shape.wake
]
// Lower envelope of the early curtain. The grid encodes the clear space
// under the dust in the registered wall and skyline views. It steers the
// centres and widths of the moving lobes before they enter the volume.
const front=shape.parts?.early,flow=shape.parts?.jets,wakeA=shape.parts?.frameWake;
let frameEnd,frameGap=0,frameWeight=0,framePlanes=[];
let turn,turnGain=0;
function placeFrame(n){
 const m=shape.turning;
 turnGain=m?smooth01((n-m.start+9)/13)*(1.-smooth01((n-m.end+4)/14)):0;
 turnGain*=.76+.24*smooth01((n-124)/11);
 if(turnGain>0)turn=m.poses[clamp(n,m.start,m.end)-m.start];
 frameWeight=wakeA?smooth01((n-104)/21)*(1.-smooth01((n-198)/41)):0;
 if(!wakeA||n<104||n>262)return;
 const lo=shape.parts.lo,idx=clamp(n,lo,270)-lo;
 frameEnd=shape.parts.frames[idx][0][0];
 frameGap=6.9+14.6*smooth01((n-133)/68);
 const {first,last,planes}=wakeA.limits;
 const i=clamp(n,first,last)-first;
 framePlanes=planes.map(({basis,rows})=>({p:basis[i],row:rows[i]}))
}
// Two narrow bright edges can be followed beside the open frame.
// Interpolate the moving horizontal sections at 3 m height intervals.
function frameTrails(n,sections){
 if(!wakeA||n<=112||n>=262)return;
 const {first,last,paths}=wakeA;
 const idx=clamp(n,first,last)-first;
 const gain=smooth01((n-112)/12)*(1.-smooth01((n-232)/30));
 for(let j=0;j<2;j++){
  const row=paths[j][idx];
  const stop=j?7.+7.*smooth01((n-131)/23)+2.7*smooth01((n-168)/28):
    4.7+9.1*smooth01((n-144)/42)+6.7*smooth01((n-180)/37);
  for(let i=0;i<=56;i++){
   const k=Math.min(13,i>>2),a=i*.25-k;
   const at=d=>row[k*4+d]+(row[k*4+4+d]-row[k*4+d])*a;
   const h=7.+i*.75,phase=n*.082-.177*h+3.21*j;
   const grow=smooth01((h-17.)/30.);
   const exposure=smooth01((h-stop+4.)/5.);
   const weight=at(3);
   const x=frameEnd[0]+at(0)+.42*Math.sin(phase*1.67);
   const y=frameEnd[1]+at(1)+.6*Math.cos(phase*1.3);
   const z=frameEnd[2]+h;
   const r=at(2)*gain*(1.4+.32*grow)*(.57+.43*weight)*exposure*(1.+.081*Math.sin(phase*3.5));
   if(sections&&(i&3)===0){
    const m=60*j+i;
    sections[m]=x;sections[m+1]=y;sections[m+2]=z;sections[m+3]=r
   }
   puff(x,y,z,r);
   if(i%2===0){
    const b=phase*3.14;
    puff(x+.79*r*Math.sin(b),y+.84*r*Math.cos(b),z+.48*r*Math.sin(b+.82),r*.61)
   }
   // A broader roll feeds each thin crest from behind.
   const reach=smooth01((h-stop+4.)/16.);
   if(reach>.03){
    const back=r*(1.14+reach*.82);
    puff(x+(.34+.18*j)*back,y-.81*back,z+.67*back,back*reach);
    if(!j){
     const wrap=1.-smooth01((n-155)/51.);
     const foot=smooth01((h-stop+5.)/10.);
     puff(x+back*.5,y-.29*back,z-1.1,back*foot*(.47+.59*wrap))
    }
   }
  }
 }
 // The dark edge is resolved earlier than the openings. Estimate how far
 // the bright roll reaches across each of the five ends. The reverse face
 // is not constrained. Lay the dust in the moving frame and let its far
 // edge feed the two slower, separately measured trails above.
 const edge=wakeA.roll[clamp(n-121,0,wakeA.roll.length-1)];
 const fade=smooth01((n-113)/9)*(1.-smooth01((n-216)/39));
 const length=Math.hypot(frameEnd[6],frameEnd[7],frameEnd[8]);
 if(fade>0.)for(let i=0;i<=21;i++){
  const u=i*.05,k=clamp(Math.floor(u*4.),0,3),f=clamp(u*4.-k,0.,1.);
  const a=u*11.84+n*.095;
  const first=edge[k]+(edge[k+1]-edge[k])*f;
  const wave=Math.sin(a+.78*Math.cos(u*6.-n*.127));
  const t=smooth01((n-177)/53.);
  const open=smooth01((n-163)/29.);
  const reach=first*(.74+.26*open)+.026+.071*open+.16*t+.051*wave;
  const width=(2.11+.48*wave+.3*Math.cos(a*2.3)+1.17*u)*fade;
  for(let h=0;h<=7;h++){
   const s=h/7,phi=a-s*4.15;
   const v=reach+width/length+s*(1.04-reach);
   const c=l=>frameEnd[l]+u*frameEnd[l+3]+v*frameEnd[l+6];
   const r=width*(.93+.36*s+.11*Math.sin(phi*2.1));
   const x=c(0)+s*.91*Math.cos(phi);
   const y=c(1)+1.21+1.42*s+.54*Math.cos(phi);
   const z=c(2)+s*s*6.65-1.13*s*wave+.23*Math.sin(phi);
   puff(x,y,z,r);
   if(i%2===0&&h%2===1)puff(x+.17*r*Math.sin(phi),y+.88*r,z+.53*r*Math.cos(phi),.55*r)
  }
 }
}
let frontPhase=0,frontPrev,frontNext,frontMix,edgeSample=false;
let nearLeft,nearRight,hook,liftTwin=0,liftHook=0,placingJet=false;
let northGap=0,northRef;
function setFront(n){
 placeFrame(n);
 frontPhase=front?smooth01((n-76)/20)*(1.-smooth01((n-173)/43)):0;
 liftTwin=flow?smooth01((n-106)/15)*(1.-smooth01((n-141)/27)):0;
 liftHook=flow?smooth01((n-101)/16)*(1.-smooth01((n-130)/24)):0;
 if(liftHook>0)hook=flow.short.points[clamp(n-flow.short.first,0,flow.short.last-flow.short.first)];
 if(liftTwin>0){
  const at=track=>track.points[clamp(n-track.first,0,track.last-track.first)];
  nearLeft=at(flow.eastLobe);
  nearRight=at(flow.westLobe);
 }
 if(!frontPhase)return;
 const t=clamp((n-front.first)/front.every,0,front.floor.length-1);
 const i=Math.floor(t);
 frontMix=t-i;
 frontPrev=front.floor[i];frontNext=front.floor[Math.min(i+1,front.floor.length-1)]
}
function floorAt(x,y){
 const u=clamp((-x-front.left)/front.step,0,front.nu-1.00001);
 const v=clamp((y-front.back)/front.step,0,front.ny-1.00001);
 const i=Math.floor(u),j=Math.floor(v),f=u-i,g=v-j;
 const k=front.nu*j+i,l=k+front.nu;
 function height(a){
  return (a[k]+(a[k+1]-a[k])*f)*(1.-g)+(a[l]+(a[l+1]-a[l])*f)*g
 }
 const a=height(frontPrev);
 return 240.+.5*(a+(height(frontNext)-a)*frontMix)-.81*Math.max(0,frameIndex-193)
}
// Close the narrow space above the exposed façade with a ridge whose
// position follows the moving measured edge. Its folds advect outwards.
function drape(n){
 if(!frontPhase)return;
 const t=(n-127)/30;
 const y0=37.4+.241*(n-96)+2.*Math.sin(t*.82);
 const reach=37.5+.307*(n-91);
 for(let j=0;j<=54;j++){
  const s=j/54,x=33.-s*(31.+reach);
  const x0=x+1.31*Math.sin(s*25.+t*1.26);
  const west=smooth01((-x-23.)/24.),angle=s*43.+.8*t;
  const r0=(6.6+.05*(n-112))*(1.+.175*Math.sin(angle)+.078*Math.sin(2.7*angle));
  const k=(1.-.83*smooth01((s-.87)/.15))*(.64+.36*smooth01(s/.14));
  const radius=r0*frontPhase*k,depth=y0+3.17*Math.cos(s*27.+t)-west*(14.+.16*(n-96));
  const h=floorAt(x0,depth);
  const rise=1.8*Math.cos(angle+.25)+.9*Math.sin(angle*1.83+t);
  for(let i=0;i<=6;i++){
   const v=i/6,knee=Math.sin(v*Math.PI),convect=angle+v*4.37-1.6*t;
   const x1=x0+2.2*Math.cos(convect)*knee;
   const y=depth-5.8*v+4.3*knee+1.7*Math.sin(angle*2.-t+v*4.);
   const r=radius*(.68+.35*knee+.105*Math.sin(convect*1.8));
   const z=h+.67*radius+rise+v*(21.+3.6*knee)-2.4*Math.sin(angle+v*1.8)*knee;
   puff(x1,y,z,r);
   if(i%2===0)puff(x1+.22*r*Math.cos(angle+.8*t),y+.69*r,z+.22*r*Math.sin(convect),r*(.54+.099*Math.sin(convect*.68)))
  }
 }
}
// Some tracks describe the centre of a lobe, others its outermost tip.
// For each, advect the earlier sections into a thinner, curling wake.
// The three-dimensional trail behind an opaque tip is inferred.
function jets(n){
 if(!flow||n<88||n>212)return;
 placingJet=true;
 function track(key,wall,outer,base,seed,linger){
  const {points,first,last,rays,half}=flow[key],dt=n-last;
  if(n<=first-5||dt>=linger)return;
  const at=clamp(n,first,last),end=points[at-first],prev=points[Math.max(0,at-first-7)];
  const onset=smooth01((n-first+5)/7),decay=1.-smooth01(dt/linger);
  const past=Math.max(0,dt),fade=onset*decay;
  const dir=wall?0:1,perp=wall?1:0,sign=wall?-1.:1.;
  // Follow the measured end into the obscured interval, then merge it
  // smoothly into the curtain. Stop displaying markers at the last fit.
  const center=end.slice(0,3);
  for(let i=0;i<3;i++)center[i]+=past*(end[i]-prev[i])/7;
  center[2]-=.0062*past*past;
  const rad=end[3]*(1.+.016*past);
  if(n<first)for(let i=0;i<3;i++)center[i]=base[i]+onset*(center[i]-base[i]);
  if(outer)center[dir]-=sign*rad*.78;
  const gap=Math.abs(base[dir]-center[dir]);
  const travel=Math.min(38.,Math.max(1,n-first+3));
  const age=(n-first)/30.;
  const bend=half?smooth01((n-116)/24):0.;
  const reach=key==='short'?1.-smooth01((n-123)/27):1.;
  if(rays){
   const row=rays[at-first],sz=rad*fade;
   // Directions cover the whole moving tip. The sequence of lengths
   // comes from the registered outlines, with weaker support in depth.
   puff(...center,.48*sz);
   for(let a=0;a<row.length;a++){
    const z=1.-(a+.5)*2./row.length,phi=2.39996323*a;
    const rho=Math.sqrt(1.-z*z),r=sz*row[a]*.01;
    const width=Math.min(.67*r,.45*sz+.16*r);
    const d=r-width;
    puff(center[0]+rho*Math.cos(phi)*d,center[1]+rho*Math.sin(phi)*d,center[2]+z*d,width);
   }
  }
  if(half){
   // The orientation of the bright patch changes through the turn.
   // Fit a tapered end along its estimated moving major axis.
   const axis=half[at-first];
   for(let i=-5;i<=5;i++){
    const a=i*.2;
    const q=center.map((v,k)=>v+.87*a*axis[k]);
    q[2]+=.43*rad*a*a*Math.cos(seed+age*2.4);
    puff(...q,rad*fade*(.94-.39*a*a+.09*Math.cos(a*8.-age*3.1)))
   }
  }
  const count=Math.min(35,Math.max(12,Math.ceil(1.06*gap+7)));
  for(let i=0;i<=count;i++){
   const s=i/count,k=Math.sin(s*Math.PI),tip=1.-smooth01(s/.38);
   const h=clamp(at-first-s*travel,0,points.length-1),index=Math.floor(h);
   const history=points[index],next=points[Math.min(index+1,points.length-1)];
   const here=k=>history[k]+(next[k]-history[k])*(h-index);
   const wave=seed+age*2.4+s*7.7;
   const q=center.map((p,h)=>p+(base[h]-p)*s);
   q[2]+=.26*k*(here(2)-q[2])+k*.35*rad*Math.sin(wave*.66);
   q[perp]+=.64*k*(here(perp)-q[perp])+k*.28*rad*Math.cos(wave-.8);
   if(bend){
    q[2]+=bend*3.1*Math.sin(2.63*Math.min(s/.39,1.19));
    q[dir]+=sign*bend*gap*(s-Math.pow(s,1.86))
   }
   const roll=1.+.084*Math.sin(wave*1.89)+.067*Math.cos(wave*3.2);
   const interrupted=1.-(1.-reach)*smooth01((s-.22)/.25);
   const width=rad*fade*roll*(.32+.28*(1.-s)+.41*tip)*interrupted;
   const taper=rays?(key==='north'?.91:1.-.24*smooth01((n-121)/25))*(1.-.6*tip):1.;
   const r=width*taper+.12*fade;
   puff(...q,r);
   if(!rays&&!half&&i===0&&r>.85){
    // The tips tear into a small fan at the leading edge.
    for(let h=0;h<7;h++){
     const phi=2.4*h+.83*age+seed,turn=Math.sin(phi);
     const offset=.63+.18*Math.cos(h*5.+seed);
     const lobe=q.slice();
     lobe[perp]+=r*offset*Math.cos(phi);
     lobe[2]+=r*turn*(.39+.18*Math.cos(phi));
     lobe[dir]+=sign*r*(.27+.12*Math.sin(phi*2.+age));
     puff(...lobe,r*(.48+.155*Math.sin(phi*2.7+h)));
    }
   }
   if(i%2===0){
    const b=wave*2.37+.76*Math.sin(wave);
    q[perp]+=Math.cos(b)*r*.84;
    q[2]+=Math.sin(b)*r*.68;
    puff(...q,r*(.56+.08*Math.sin(b*1.13)))
   }
  }
 }
 track('eastLobe',false,false,[-9.3,31.35,319.2],1.73,25);
 track('westLobe',false,false,[-11.9,31.35,319.1],4.51,24);
 track('short',true,false,[-31.35,27.8,325.2],3.4,22);
 track('high',true,true,[-31.35,9.8,324.6],1.17,27);
 track('low',true,true,[-31.35,-4.1,285.2],4.09,22);
 track('north',false,false,[-.6,31.35,280.3],2.14,25);
 placingJet=false
}
function updateCloud(frame,mode=0,sections=null){
 const n=Math.min(frame,420);
 frameIndex=frame;
 northGap=flow?.northJet ? .86*smooth01((frame-274)/16)*(1.-smooth01((frame-288)/16)) : 0;
 if(northGap)northRef=flow.northJet.points[clamp(frame,252,299)-252];
 setFront(frame);
 prepareLip(frame);
 prepareOpening(frame);
 gridWeight=shape.parts?.nearWakes?.[2]?smooth01((frame-207)/34)*(1.-smooth01((frame-316)/57)):0;
 gridTip=gridWeight?dustEdge(8,frame):null;
 edgeStrength=shape.parts?smooth01((frame-139)/58)*(1.-smooth01((frame-321)/62)):0;
 if(shape.parts&&frame>=140&&frame<=475){
  edgeC=dustEdge(2,frame);edgeD=dustEdge(3,frame)
 }
 fallingBy=crestAt(420)-crestAt(frame);
 const ageAfter=Math.max(0,(frame-420)/30);
 expansion=1+ageAfter*.031+.043*(1-Math.exp(-ageAfter*.72));
 gridScale=1+.30*smooth01((frame-431)/469);
 emittingFall=true;
 if(!emit)volume=new Uint8Array(NX*NX*NZ)

 const t=n/30
 if(!emit)volume.fill(255)
 if(mode===2){
  emittingFall=false;edgeSample=true;edgeStrength=0;frameWeight=turnGain=0;
  jets(frame);
  edgeSample=false;return volume
 }
 if(t>=1.22&&frame<=604){
  let rnd=i=>{let r=Math.sin(i*716.3+43.1)*11152.451;return r-Math.floor(r)}
  // A lofted cluster leaves a progressively wider, slowly settling trail.
  function stream(keys,ind,jet){
   let start=keys[0][0],end=keys[keys.length-1][0],age=t-start
   if(age<0||t>end+.48)return
   let fade=1-smooth01((t-end)/.48)
   if(ind===5&&wakeA)fade*=smooth01((frame-213)/41.);
   if(!jet&&(ind===3||ind===4))fade*=1-.75*smooth01((t-8.8)/3.85)
   let dur=jet?1.1:ind===5?2.65:3.3
   for(let k=0;k<=24;k++){
    let u=Math.min(age,dur)*k/24, [x,y,z,r]=knot(keys,t-u)
    let frac=u/dur
    if(!jet&&(ind===3||ind===4))z-=(1-fade)*53
    r*=fade*(1-.62*frac)*(1+.11*Math.sin(k*.82+ind))
    z-=u*u*(jet?1.5:ind===5?2:1.2)
    x+=Math.sin(u*5+ind)*r*.22;y+=Math.cos(3*u+ind)*r*.19
    puff(x,y,z,r)
    if(k%5===0&&!jet)for(let w=0;w<4;w++){
     let a=w*1.57+ind*3+.6*Math.sin(u*3+ind)
     puff(x+r*.84*Math.cos(a),y+r*.84*Math.sin(a),z+r*.58*Math.sin(w+k),r*(.38+.15*Math.cos(k*3+w)))
    }
   }
   if(!jet&&ind<5&&age>1.1){
    // The upper caps spread more slowly than their downward-extending stems.
    let [x,y,h,r]=knot(keys,t),bot=shape.bands[n][0]-11
    r*=fade
    if(ind===3||ind===4)h-=(1-fade)*53
    for(let k=0;k<=24;k++){
     let s=k/24,v=1-s*.31+.045*Math.sin(6*s+ind)
     let w=r*(.53+.12*Math.cos(7*s+ind)) +s*4.9
     let spreading=smooth01((t-7.6)/5.1)
     w+=spreading*(ind<3?18:5)*Math.sin(s*2.51)
     puff(x*v+Math.sin(s*7+ind)*4,y*v+Math.cos(s*5+ind)*3,h+(bot-h)*s,w)
     if(ind<3&&k%3===0)puff(x*v+w*.66*Math.sin(5*s+ind),y*v+w*.82*Math.cos(11*s+ind),h+(bot-h)*s,w*.62)
    }
   }
  }
  // A separate, solved bright feature. Taper a wake behind it on the visible interval.
  if(n>=41&&n<220)for(let k=0;k<23&&n-k>=41;k++){
    const q=shape.jet[Math.min(n,174)-k-41];if(!q)continue;
    const dt=Math.max(0,n-174)/30;
    const x=q[0]+dt*6.1,y=q[1]-dt*3.4,z=q[2]-dt*1.55,r=q[3]*(1-k/28)*(1-smooth01(dt/1.43));
    puff(x,y,z,r)
    if(k===0){
     // The tracked highlight is part of a rising fold. Follow the crest into
     // the nearest shoulder until its base becomes indistinct.
     for(let l=1;l<=15;l++){
      const w=l/15;
      const tilt=smooth01((n-110)/64);
      puff(x+w*(6.8+tilt*18)+Math.sin(w*6)*1.9,y+(5.-tilt*11)*w,z-w*clamp(z-shape.bands[n][0]+11,7,34),r*(.86+1.11*w+.18*Math.cos(w*9)))
     }
    }
  }
  wisps.forEach((v,j)=>{
   if(j!==2||!wakeA||frame>=213)stream(v,j+3,false)
  })
  const age=t-1.25, band=shape.bands[n],mid=band[1],bottom=band[2],top=band[0]
  const main=knot([[1.25,30],[2,37],[3,47],[4.8,63],[6.5,81],[8.5,101],[10,115],[12,128],[14,145]],t)[0]
  const fac=smooth01(age/2.4)
  // Directions and lengths follow the separable ribs in the northern and oblique records.
  // The occluded arc interpolates the silhouette, not an identification of individual pieces.
  const branches=[[-10,1.01,.82],[4,1.01,.49],[18,1.08,.86],[29,.94,.68],[42,.98,.45],[57,1.04,.57],[73,1.07,.31],[86,1.10,.24],[103,.95,.38],[119,.88,.52],[138,.92,.43],[155,.99,.83],[172,1.01,.58],[190,.95,.7],[209,1.0,.44],[226,.96,.63],[241,.95,.95],[260,1.03,.50],[275,1.05,.38],[292,1.02,.74],[302,1.05,.91],[318,.97,.56],[333,1.02,.8]]
  for(let j=0;j<branches.length;j++){
   let [theta,size,fall]=branches[j],a=theta*rad,l=age-.06-.94*rnd(j+20)
   if(l<=0)continue
   let start=smooth01(l/1.6)
   let width=(main*.132+3.25)*(.76+.52*rnd(j*2))*start
   let reach=main*size-width*.65+fac*(5+5*Math.sin(a+1.3))
   // Rising rim above the falling front. From tick 310 the visible rim
   // follows the multi-view height curve, independently of the lower tips.
   const rim0=knot([[0,0],[4.5,0],[6.3,4],[8.4,6],[10.33,4],[11.53,13.2]],t)[0]
   const rim=rim0+(crestAt(n)-top-rim0)*smooth01((n-310)/28)
   const arch=.25+.75*smooth01((t-5.75)/3.1)
   let z0=top+rim-(.11+.13*rnd(j+9))*(top-mid)*(1-.84*arch)-width*.79+fac*(rnd(j+83)-.5)*18
   let drop=fall+(1-fall)*.51*smooth01((t-8.65)/4.55)
   let dz=Math.max(6,z0-mid+(mid-bottom)*drop-width*.64)
   let u0=31.8/Math.max(Math.abs(Math.cos(a)),Math.abs(Math.sin(a)))
   let f0=Math.min(reach*.82,u0+fac*6)
   // Trail age is encoded by s. Tops lag, leading ends descend and spread.
   let count=38
   for(let k=0;k<=count;k++){
    let s=k/count
    let wave=1.36*(l+1.65*(1-Math.exp(-ageAfter/1.65)))-5.1*s+j*3.11
    let r=width*(.92+.18*Math.sin(4.4*s+.31*j)+.084*Math.cos(wave))*(1-.69*s*s*s*s)
    let rho=f0+(reach-f0)*Math.sin((.01+s*.94)*1.54)+r*.17*Math.sin(9*s+j)
    let psi=a+(.076*Math.sin(j*5.65+s*2.92)+.022*Math.sin(s*9+j))*fac
    let shift=displ(n,s,theta,0)
    rho+=shift*fac+r*.11*Math.sin(wave)+(.58+rnd(j*2+8))*s*s*fac*(main-54)*.086
    let side=displ(n,s,theta,1);
    if(frame>420){
     const carry=1.4*(1.-Math.exp(-ageAfter*2.2));
     rho+=carry*clamp(shift-displ(410,s,theta,0),-1.8,1.8);
     side+=carry*clamp(side-displ(410,s,theta,1),-1.8,1.8);
    }
    psi+=side*fac/Math.max(24,rho)
    let h=z0-dz*s*s+r*.14*Math.sin(s*8+2*j)
    let x=rho*Math.sin(psi),y=rho*Math.cos(psi)
    puff(x,y,h,r)
    if(k%3===0&&s<.79){
     const b=psi+1.24*Math.sin(s*19+j*1.7)
     puff(x+r*.79*Math.sin(b),y+r*.79*Math.cos(b),h+.33*r*Math.sin(b*6.7),r*(.48+.17*Math.sin(k+j)))
    }
    if(s>.37&&j%3!==1){
     let q=(s-.37)*1.59,ang=psi+(j%2?1:-1)*q*.12
     let dist=rho+(.49+1.0*q)*r+q*q*5.3*fac
     let rad0=r*(.355+.09*q)*(1+.16*Math.sin(q*14+j+t*.7))
     let X=dist*Math.sin(ang),Y=dist*Math.cos(ang),H=h+q*9
     puff(X,Y,H,rad0)
     if(k>15&&dz>72){
      let heightDiff=dz*(2*s/count-1/count/count)
      let gap=Math.max(1,Math.ceil(heightDiff/Math.max(2.1,rad0*.82)))
      for(let p=1;p<gap;p++){
       let a=p/gap
       puff(X-.65*a*Math.sin(ang),Y-.65*a*Math.cos(ang),H+heightDiff*a,rad0*(1+.09*a))
      }
     }
    }
   }
  }
 }
 westernTrails(frame);
 emittingFall=false;
 // At the lip, the darkest lower edge stays just ahead of the dust.
 // Keep this thin ribbon attached to the rotating chord as it steepens.
 if(lipWeight&&frame>=214&&frame<=308){
  const i=clamp(frame,224,294),v=dustEdge(5,frame),r=shape.parts.frames[i-shape.parts.lo][5][0];
  const w=smooth01((frame-214)/14.)*(1.-smooth01((frame-294)/14.));
  for(let j=0;j<10;j++){
   const h=2.24+1.27*j,theta=.119*frame-.38*j;
   const x=v[0]+.137*h+.48*Math.sin(theta),y=v[1]-.86+.78*Math.cos(theta);
   const radius=(1.6+.15*j)*w;
   for(const u of [-.21,.15]){
    puff(x+r[3]*u,y+r[4]*u,v[2]+h+r[5]*u,radius*(1.+.093*Math.sin(theta+j*.73)))
   }
  }
 }
 lowShoulders(frame);
 const slot=gridTip;
 gridTip=null;
 lowerRim(frame);
 if(frame>=60)upperLobes(frame)
 edgeStrength=0;
 railTrails(frame);
 nearTrails(frame);
 if(slot)gridWake(frame,slot);
 edgeSample=true;
 drape(frame);
 frameWeight=0;
 frameTrails(frame,sections);
 if(mode!==1)jets(frame);
 edgeSample=false;
 return volume
}
// Interpolate the fitted motion of the small upper features. Never bind
// these to the height field of the faster, descending lower curtain.
function upperLobes(frame){
 const data=shape.crown;
 const n=(frame-60)*.5,i=Math.floor(n),frac=n-i,count=55;
 const a=i*count*4,b=Math.min(i+1,491)*count*4;
 const read=k=>(data[a+k]+(data[b+k]-data[a+k])*frac)*.01;
 const row=[];
 for(let j=0;j<count;j++){
  const k=j*4,x=read(k)-250,y=read(k+1)-250,z=read(k+2);
  const r=read(k+3)*(j<20?.81:j<28?.81:j<29?.85:j<39?.88:1);
  row.push([x,y,z,r]);
  puff(x,y,z,r);
  if(r<2.3)continue;
  // Sub-lobes are display detail, registered to the moving supports.
  const age=(frame-252)/30;
  for(let h=0;h<8;h++){
   const spin=j*2.563+h*2.40+age*(j%2?.11:-.075);
   const v=.92-.26*h;
   const rxy=r*.91*Math.sqrt(1-v*v);
   puff(x+rxy*Math.cos(spin),y+rxy*Math.sin(spin),z+.9*r*v,r*(.32+.116*Math.sin(j*2.3+h*1.975)));
  }
 }
 function bridge(pts,pressure){
  for(let i=1;i<pts.length;i++){
   const p=row[pts[i-1]],q=row[pts[i]];
   if(Math.min(p[3],q[3])<1.)continue;
   const count=Math.min(23,Math.ceil(Math.hypot(p[0]-q[0],p[1]-q[1],p[2]-q[2])/Math.max(2.,Math.min(p[3],q[3])*.57)));
   for(let j=1;j<count;j++){
    const f=j/count,lerp=k=>p[k]+(q[k]-p[k])*f;
    puff(lerp(0),lerp(1),lerp(2),lerp(3)*(1.-pressure*Math.sin(Math.PI*f)))
   }
  }
 }
 bridge([0,3,17,15,20,22,23,25,27,28],.14);
 bridge([8,10,11,14,21,23],.18);bridge([5,4,9,16,20,24,25],.18);
 bridge([29,30,31,32,45,46,53],.14);bridge([34,35,36,37,39,43,48,50,52],.13);
 bridge([38,40,41,42,49,50,51],.15);bridge([29,33,35,44,43,45],.17);
 // The hanging strands stretch down and fold inwards as the front recedes.
 // Upper ends ride the fitted lobes. The hidden lower ends are inferred.
 const age=(frame-252)/30;
 // Lower folds run from the shoulders into the V under the two bright tufts.
 // Let these grow as the two lobes overlap, leaving the cleft at the top.
 const fill=smooth01((frame-212)/118)*(1.-.76*smooth01((frame-605)/290));
 function fold(a,b,thick,drop,pull){
  const A=row[a],B=row[b],len=Math.hypot(...[0,1,2].map(k=>B[k]-A[k]));
  const count=clamp(Math.ceil(len/1.85),6,36);
  for(let k=0;k<=count;k++){
   const f=k/count,y=Math.sin(f*Math.PI),m=i=>A[i]+(B[i]-A[i])*f;
   const r=thick*m(3)*(1.+.14*Math.cos(12*f+age*.54+b));
   puff(m(0)+y*Math.sin(7*f+age*.38)*2.4,m(1)+y*pull,m(2)-drop*y,r)
  }
 }
 if(fill>.015){
  fold(32,22,.64*fill,8,7);
  fold(45,23,.98*fill,13,12);
  fold(53,25,.95*fill,9,11);
  fold(52,28,.94*fill,5,10);
  fold(15,23,.79*fill,1,7);
 }
 if(frame>93&&frame<253){
  const early=smooth01((frame-93)/43)*(1.-smooth01((frame-182)/71));
  fold(4,31,.88*early,9,0);
  fold(16,32,1.24*early,3,1);
  fold(22,45,1.21*early,5,2);
 }
 const foot=knot([[5,330],[7,293],[9,270],[10.33,245],[11.53,221],[14,183],[17.33,144],[22,124],[34.74,110]],frame/30)[0];
 for(const [root,X,Y,F,curve] of [[28,9,27,.89,-1],[26,2,42,.61,1],[52,59,11,.88,-1],[51,91,12,.55,1],[53,38,25,.73,1],[46,35,5,.65,-1]]){
  const [x,y,z,r]=row[root],amount=smooth01((frame-161)/69)*(1.-.52*smooth01((frame-610)/402));
  if(amount*r<.8)continue;
  for(let k=0;k<=33;k++){
   const s=k/33,lag=.45*s+.55*s*s,fold=Math.sin(s*Math.PI);
   const targetX=X+Math.max(age-4,0)*3.1,targetY=Y-Math.max(age-4,0)*2.8;
   const rad=r*F*amount*(.97+.45*s+.13*Math.sin(11*s+age*.6+root));
   const a=x+lag*(targetX-x)+curve*fold*(5+2.65*Math.cos(s*8+age*.46+root));
   const b=y+lag*(targetY-y)+fold*(7+2.4*Math.sin(s*10+age*.33+root));
   const h=z+s*(Math.min(foot,z-12)-z);
   puff(a,b,h,rad);
   if(k%2===1)puff(a+rad*.72*Math.cos(s*13+root),b+rad*.76,h,rad*(.41+.125*Math.cos(k*.45+age*.58)));
  }
 }
 const [dx,dy,dz,dr]=row[54];
 if(dr>1.){
  const length=clamp(dz-foot,19,145);
  for(let k=1;k<26;k++){
   const f=k/25;
   const r=dr*(.82+.87*f+.14*Math.cos(10*f));
   const x=dx+dr*(1.7*f+Math.sin(f*5.14)*.29),y=dy+dr*1.98*f;
   puff(x,y,dz-length*f,r);
   // The narrow dark lobe rolls back into shadow as the notch closes.
   const l=smooth01((frame-231)/138);
   if(f>.08)puff(x+r*(.53+.92*f),y-r*.24,dz-length*f,r*(.36+.55*f+l*.54));
  }
  fold(54,26,(.41+.45*fill)*smooth01((frame-195)/63)*(1.-smooth01((frame-434)/167)),16,-6);
 }
}
// Reconstruct the projecting bright strip and the two distinct shoulders
// around it. The short trailing arc uses measured ridge sections behind
// the tip. Later folds continue the observed descent into the lower rolls.
function lowShoulders(frame){
 if(frame<272||frame>709)return;
 const fall=n=>knot([[272,312],[310,292],[352,272],[380,260],[420,247],[465,225],[498,212],[540,191],[570,168],[604,153],[675,122],[709,115]],n)[0];
 const age=(frame-352)/30,entrance=smooth01((frame-272)/56);
 function chain(knots,phase,strength,ruffle,edge){
  let last=knots[0];
  for(let k=1;k<knots.length;k++){
   const next=knots[k];
   const count=Math.max(2,Math.ceil(Math.hypot(...[0,1,2].map(i=>next[i]-last[i]))/1.6));
   for(let j=0;j<=count;j++){
    const f=j/count,s=(k-1+f)/(knots.length-1),blend=i=>last[i]+(next[i]-last[i])*f;
    const h=blend(2),q=h*.145+age*.91+phase;
    const r=blend(3)*strength*(1+ruffle*.055*Math.sin(q*1.44));
    const x=blend(0)+.088*r*ruffle*Math.sin(q),y=blend(1)+.046*r*ruffle*Math.cos(q*.75);
    puff(x,y,h,r);
    if(j%2===0&&r>2.7){
     const spin=phase+h*.26+age*.59;
     const side=.72+.11*Math.sin(q);
     puff(x+r*side*Math.sin(spin),y+r*side*Math.cos(spin),h+.13*r*Math.sin(q),r*(.31+.055*ruffle));
     if(edge)puff(x+.76*r,y+.5*r*Math.cos(q*.51),h,r*(.46+.091*Math.sin(q*1.75)));
    }
   }
   last=next;
  }
 }
 const top=fall(frame),outside=entrance*(1-smooth01((frame-516)/157));
 if(outside>.005){
  // Near shoulder rolls over at roof height. A narrow lit edge separates
  // it from the previously continuous curtain in the northern footage.
  const X=knot([[272,12],[335,9],[385,12],[432,14],[512,18],[567,21],[687,29]],frame)[0];
  const Y=knot([[272,75],[330,97],[360,109],[405,117],[465,127],[533,136],[680,150]],frame)[0];
  const size=1+.41*smooth01((frame-392)/148);
  chain([[X+6,Y-35,top-12,13],[X+1,Y-13,top-8,9],[X,Y,top-9,10.5],[X+3,Y+6,top-14,11.5],[X+8,Y+11,top-27,14],[X+13,Y+18,top-54,15],[X+16,Y+24,top-89,13],[X+21,Y+32,top-129,7]],1,outside*size,1.1,true);
  // Second shoulder sits farther back, with its own later, brighter
  // descending tuft tracked between the two tall foreground buildings.
  const x=knot([[273,-33],[352,-41],[380,-44],[425,-47],[500,-46],[557,-35],[616,-36],[678,-37]],frame)[0];
  const y=knot([[273,62],[352,78],[380,82],[430,86],[510,94],[577,100],[680,109]],frame)[0];
  const z=top+knot([[273,1],[352,2],[382,11],[436,14],[498,17],[556,22],[617,12],[680,3]],frame)[0];
  chain([[x+20,y-28,z-27,13],[x+7,y-10,z-14,13],[x,y,z-13,14.6],[x-6,y+9,z-23,17.3],[x-10,y+11,z-39,16],[x-19,y+21,z-66,17],[x-17,y+23,z-90,12],[x-24,y+36,z-129,6.8]],3.7,outside,1.23,true);
  const rim=outside*smooth01((frame-361)/64);
  chain([[x-1,y+3,z-14,7.8],[x-4,y+5,z-9,7.9],[x-7,y+7,z-3,5.7],[x-11,y+5,z+.7,3.4]],6,rim,1.54,true);
  const bridging=outside*smooth01((frame-366)/66);
  chain([[X-1,Y-11,top-13,10],[0,Y-15,top-16,14],[-21,y+11,top-20,12],[x,y,top-20,14]],4,bridging,.82,false);
 }
 if(frame>=312&&frame<=478){
  const line=shape.fork.samples[Math.min(424,frame)-312],dt=Math.max(0,frame-424);
  const weight=smooth01((frame-312)/12)*(1-smooth01((frame-411)/67));
  const [x,y,z]=line,points=[[x,y,z+1.55,1.85]];
  const ceiling=top-1.7;
  for(let i=4;i<line.length;i+=4){
   const h=line[i+2];if(h>ceiling||line[i+3]<.24)break;
   const r=line[i+3]*(1.+.20*smooth01((frame-377)/47));
   points.push([line[i],line[i+1],h,Math.min(r,Math.max(1.,h-z+.5))]);
  }
  if(points.length>1){
   const end=points.at(-1);
   if(ceiling-end[2]>5)points.push([end[0]-2.7,end[1]-14,ceiling-5,8.5]);
   const ex=points.at(-1);
   points.push([ex[0]+1,ex[1]-5,ex[2]-3,Math.max(ex[3],6.8)]);
   points.push([-13,ex[1]-15,ex[2]-6,11.5]);
   const ext=points.map(([a,b,c,r])=>[a+dt*.035,b+dt*.13,c-dt*.64,r]);
   chain(ext,4.1,weight,.34,false);
   // The far oblique recordings show a continuous, darker skirt beneath
   // the bright arc. Keep its upper edge recessed behind the fitted lip.
   const toe=ext[0],f=smooth01((frame-316)/31)*(1.-smooth01((frame-435)/61));
   for(let h=0;h<=6;h++){
    const step=h/6,shift=17.*(step-.5);
    const x=toe[0]+shift,y=toe[1]-10.-6.5*step;
    chain([[x-4,y-35,toe[2]+15,9],[x-5,y-19,toe[2]+3.,11],[x-6,y-6,toe[2]-11.,11.8],[x-5,y-2,toe[2]-29.,10],[x-9,y-6,toe[2]-51.,9]],3.1+step,f,.49,false);
   }
  }
 }
 if(frame>443){
  // Two smaller, independently descending tips are visible at the
  // handoff between the falling front and the rising western roll.
  const f=smooth01((frame-443)/87)*(1-smooth01((frame-612)/97));
  const [x,y,h]=knot([[443,-17,84,220],[493,-22,95,209],[558,-25,104,198],[610,-18,113,161],[674,-7,120,134],[709,-5,119,125]],frame);
  chain([[x-9,y-6,h-68,19],[x-9,y-5,h-41,22],[x,y,h-21,14],[x+1,y-2,h-11,8],[x-4,y-4,h+1,3]],1.3,f,1.53,true);
  const u=x-23,v=y+10,z=h-(20-14*smooth01((frame-550)/71));
  chain([[u+6,v,z-54,16],[u-4,v+6,z-26,18],[u,v+10,z-14,11],[u-6,v+13,z-3,6]],4.5,f,1.55,true);
 }
}


return updateCloud;
}
