// Estimated cloud envelope, in metres. The shape is conditional on available camera angles.
// The wake of fragment A is attached to its estimated path. Unobserved folds are illustrative.
function makeField(shape, ridgeFit, refinement=1, emit=null) {
const NX=156*refinement, NZ=164*refinement, pitch=2.65/refinement, rad=Math.PI/180, mod=v=>(v+3600)%360, clamp=(v,a,b)=>Math.min(b,Math.max(a,v));
let volume;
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
function knot(row,t){
 let i=0;while(i+2<row.length&&row[i+1][0]<t)i++
 let a=row[i],b=row[i+1],l=row[Math.max(0,i-1)],r=row[Math.min(row.length-1,i+2)]
 let dt=b[0]-a[0],f=clamp((t-a[0])/dt,0,1),f2=f*f,f3=f2*f,ret=[]
 for(let k=1;k<a.length;k++)ret.push(a[k]*(2*f3-3*f2+1)+b[k]*(3*f2-2*f3)+(b[k]-l[k])*dt/(b[0]-l[0])*(f3-2*f2+f)+(r[k]-a[k])*dt/(r[0]-a[0])*(f3-f2))
 return ret
}
function puff(x,y,z,r){
 if(r<.72||z+r<3||z-r>422)return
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
 [[2.2,6,31,359,1],[3.3,9,43,361,9],[4.8,13,51,358,14],[6.4,16,58,355,16],[8.5,17,64,351,15],[10.8,20,69,346,14],[14,26,69,330,13]],
 [[3.1,30,14,354,2],[4.7,47,18,345,10],[6.8,69,20,346,15],[8.5,89,18,339,19],[11,101,17,330,25],[14,114,12,318,30]],
 [[3.7,31,26,335,2],[5,53,29,333,8],[6.7,75,29,332,12],[8.4,94,30,319,13],[10.6,107,35,306,15],[14,122,39,289,14]],
 [[4.1,-29,26,336,2],[5.6,-51,31,336,8],[7.9,-73,28,311,12],[10.5,-95,25,282,13],[13,-109,22,250,21]],
 [[4.8,-12,33,333,2],[6,-23,56,331,7],[8.7,-30,74,309,9],[11,-31,88,276,11],[14,-36,104,224,19]],
 shape.wake
]
const isolated=[
 [[4.47,-7,31,269,.45],[4.77,-7,35,268,2.55],[5.16,-7,39,266.5,3.8],[5.57,-7,43,264,5.3],[6.08,-6,46,259,6.4],[6.6,-5,49,250,6]],
 [[4.48,-31,27,269,.4],[4.77,-36,27,268,2.3],[5.16,-40,27,267,3.7],[5.62,-44,28,264,4.8],[6.1,-47,28,258,5.3],[6.56,-49,29,249,6]]
]
function updateCloud(n){
 if(!emit)volume=new Uint8Array(NX*NX*NZ)

 const t=n/30
 if(!emit)volume.fill(255)
 if(t>=1.22){
  let rnd=i=>{let r=Math.sin(i*716.3+43.1)*11152.451;return r-Math.floor(r)}
  // A lofted cluster leaves a progressively wider, slowly settling trail.
  function stream(keys,ind,jet){
   let start=keys[0][0],end=keys[keys.length-1][0],age=t-start
   if(age<0||t>end+.48)return
   let fade=1-smooth01((t-end)/.48)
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
  if(n>=41&&n<=174)for(let k=0;k<23&&n-k>=41;k++){
    const q=shape.jet[n-k-41];if(q)puff(q[0],q[1],q[2],q[3]*(1-k/28))
  }
  wisps.forEach((v,j)=>stream(v,j,false));isolated.forEach((v,j)=>stream(v,j,true))
  // The suspended folds coalesce in the two northern records as the lower dust drops.
  let late=smooth01((t-7.5)/4.2)
  if(late>.008){
   for(let k=0;k<=14;k++){
    let s=k/14,top=340+13*Math.sin(2.8*s)-12*Math.sin(s*7.1)
    for(let j=0;j<=11;j++){
     let a=j/11,r=(10+10*Math.sin(s*3.14)+5*a)*late
     puff((17+79*s)*(1-a*.21)+5*Math.sin(a*5+s*3.1),55-41*s+8*Math.sin(s*7+a*2),top-(top-shape.bands[n][0]+2)*a,r)
    }
   }
  }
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
   let z0=top-(.11+.13*rnd(j+9))*(top-mid)-width*.72+fac*(rnd(j+83)-.5)*19+26*smooth01((t-9.4)/4.3)
   let drop=fall+(1-fall)*.51*smooth01((t-8.65)/4.55)
   let dz=Math.max(6,z0-mid+(mid-bottom)*drop-width*.64)
   let u0=31.8/Math.max(Math.abs(Math.cos(a)),Math.abs(Math.sin(a)))
   let f0=Math.min(reach*.82,u0+fac*6)
   // Trail age is encoded by s. Tops lag, leading ends descend and spread.
   let count=38
   for(let k=0;k<=count;k++){
    let s=k/count
    let wave=1.36*l-5.1*s+j*3.11
    let r=width*(.92+.18*Math.sin(4.4*s+.31*j)+.084*Math.cos(wave))*(1-.69*s*s*s*s)
    let rho=f0+(reach-f0)*Math.sin((.01+s*.94)*1.54)+r*.17*Math.sin(9*s+j)
    let psi=a+(.076*Math.sin(j*5.65+s*2.92)+.022*Math.sin(s*9+j))*fac
    let shift=displ(n,s,theta,0)
    rho+=shift*fac+r*.11*Math.sin(wave)+(.58+rnd(j*2+8))*s*s*fac*(main-54)*.086
    psi+=displ(n,s,theta,1)*fac/Math.max(24,rho)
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
 return volume
}
return updateCloud;
}
