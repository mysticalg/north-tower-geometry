// Estimated cloud envelope, in metres. The shape is conditional on available camera angles.
// Fitted paths constrain the panel wakes and short bright trails. Hidden folds are illustrative.
// Visible descending rim from seven views, every four ticks from 310 through
// 518. The final samples lie at 520 and an inferred position behind roofs.
const descendingEdge=[293.47,292.68,291.05,288.96,286.8,284.79,282.97,281.25,279.66,278.32,277.31,276.57,275.76,274.61,273.14,271.62,270.22,268.8,267.15,265.2,263.1,260.98,258.85,256.7,254.52,252.35,250.22,248.07,245.74,243.14,240.4,237.98,236.22,235.07,234.15,233.08,231.71,230.19,228.63,226.92,224.81,222.27,219.52,216.79,214.22,211.95,210.03,208.31,206.61,204.9,203.19,201.52,200.02,198.78,197.54];
function crestAt(n){
 if(n>520)return 199.4-Math.min(95,(n-520)*.31);
 const u=Math.max(0,(n-310)/4),i=Math.floor(u),f=u-i,y=descendingEdge;
 const a=y[i],b=y[i+1],v=(b-y[Math.max(0,i-1)])*.5,w=(y[i+2]-a)*.5;
 return a+(b-a)*(3-2*f)*f*f+f*(1-f)*((1-f)*v-f*w);
}
// The plots and the Detailed model use the same nominal roots and timing.
// The mesh starts just inside the façade to avoid gaps at a window.
const jetOrigins={
 eastLobe:[-8.789,31.57,319.2],westLobe:[-11.891,31.57,319.1],
 short:[-31.57,27.401,325.2],high:[-31.57,9.823,324.6],
 low:[-31.57,-4.653,285.2],north:[-.517,31.57,280.3],
 northJet:[-17.061,31.57,211.72],westJet:[-31.6,12.925,203.37]
};
function northFeed(t,z,slot,j){
 const phase=slot*1.73+z*.57+t*.497;
 return {x:(slot+.5)*1.034,phase,onset:t+j*1.35+.92*Math.sin(phase*.67)};
}
function westFeed(onset,z,i){
 const primary=i>=0,slot=primary?i:-i-1;
 const root=-1.034*(28.5-slot);
 const phase=(z-211.94)*.248+.46*slot+(primary?0.:.48);
 const fan=.55*Math.cos(.51*slot-.913*z)+.45*Math.sin(.751*slot+1.205*z);
 // The far outlets start first and the release sweeps back to the rib.
 const start=onset-(primary?.694*slot:-.38*slot)+.42*(1.-Math.cos(phase))+(primary?0.:1.38)+.38*fan;
 return {primary,slot,root,phase,fan,start};
}
function cornerRoot(i){
 return -1.034*(24.5+Math.round(1.34*Math.sin(.67*i)));
}
// Use one trajectory for the surface, the velocity blur and local scattering.
function westRelease(t,track){
 if(!track||t<=track.first||t>=track.last+18)return [0,0,0,0,1];
 const {first,last,points}=track;
 const fade=x=>x<=0?0:x>=1?1:x*x*(3.-2.*x);
 const age=t-first,tail=Math.max(0,t-last);
 // The radii and leading point were tracked separately. The centre of
 // the expanding cap falls behind that point in the West Side Hwy view.
 const run=Math.max(0,age-13);
 const k=Math.min(age-run-11.5*Math.expm1(-run/11.5),last-first);
 const i=Math.floor(k),p=points[i],b=points[Math.min(i+1,last-first)];
 const end=p.slice(0,3).map((v,j)=>v+(k-i)*(b[j]-v));
 end[2]+=.54*fade(age/10)-.009*tail*tail;
 const j=Math.min(Math.floor(age),last-first),r=points[j][3];
 end[3]=(r+(Math.min(age,last-first)-j)*(points[Math.min(j+1,last-first)][3]-r))*(1.+.18*fade(age/17)+.015*tail);
 end[4]=fade((age-17)/22);
 return end;
}
// Join the swept sections just outside the west face. The radius at
// this plane spans the wall even at the coarser jet atlas resolution.
const westMouth=-31.75-.22;
// Arrival of the stronger lobes within the faint west-facing wave.
// V08571-32 shows the earlier return beside the southwest corner.
// Only projected spacing is observed. Depth and speed are inferred.
function cornerProfiles(t,rows,visit){
 if(!rows||t<144||t>306)return;
 const ease=u=>u<=0?0:u>=1?1:u*u*(3.-2.*u);
 const weight=ease((t-144)/17)*(1.-ease((t-279)/27));
 let k=0;
 while(k+2<rows.length&&t>rows[k+1][6])k++;
 const a0=rows[k],a1=rows[k+1],dt=a1[6]-a0[6],f=(t-a0[6])/dt;
 const crest=f<0.?a0[1]-a0[7]*(t-a0[6]):f>1.?a1[1]-a1[7]*(t-a1[6]):
  a0[1]+(a1[1]-a0[1])*ease(f)-dt*f*(1.-f)*(a0[7]*(1.-f)-a1[7]*f);
 for(let i=0;i<rows.length;i++){
  const z=rows[i][1],h=z-crest;
  if(h< -19||h>23.15)continue;
  const phase=i*.843+Math.sin(i*1.31);
  const gain=weight*ease((h+18.6)/5.8)*(1.-ease((h-10.1)/13.05));
  const pulse=ease((h+12.2)/3.64)*(1.-ease((h-10.3)/10.5));
  const a=Math.max(0.,h+18.6);
  // Fast outward leading edge, then a slowly extending, continuously
  // replenished front. Older material mixes into the lower curtain.
  const speed=3.79+.25*Math.sin(phase);
  // An aging head slows in the surrounding dust. A moving upper bound
  // used to pull each head back towards its outlet by several metres.
  // Vary the throw by outlet, keeping travel monotonic through the turn.
  const limit=16.7+1.35*Math.sin(phase*1.82);
  const run=limit*(1.-Math.exp(-speed*a/limit));
  const root=cornerRoot(i);
  const lean=.79*Math.sin(phase+.085*h)+.058*h;
  const x=-31.65-run,y=root-lean*ease(run/16.);
  const depth=(.56*Math.sin(phase*2.02)-.32)*ease(run/16.)-.0051*a*a;
  const width=(.74+1.08*ease(run/14.4))*(1.+.095*Math.cos(phase+h*.34));
  const mouth=width*weight*ease((h+18.6)/5.8)*(1.-ease((h-8.7)/3.45));
  visit(i,x,y,z+depth,width*gain,pulse*weight,root,z,h,phase,mouth);
 }
}

const folds={"inner":{"base":209,"step":12,"last":253,"samples":[[340,15.94,113.34,21.44,115.51,19.14,112.64,12.54,105.7,14.39,100.7],[350,18.95,114.51,23.18,116.26,20.39,112.88,15.62,105.81,16.5,101.38],[360,25.76,118.46,25.39,117.95,22.48,113.5,19.46,105.92,19.0,101.7],[370,29.53,119.97,27.12,118.52,23.99,114.06,21.54,106.09,21.04,102.08],[380,32.14,120.14,28.8,118.09,25.17,113.93,23.33,106.29,23.53,103.28],[390,33.94,118.99,30.16,116.94,25.98,111.89,24.38,104.01,24.81,101.52],[400,34.58,118.25,31.32,115.55,26.28,108.04,24.73,100.31,25.12,98.22],[410,34.27,117.58,33.84,114.52,28.53,106.04,25.43,97.31,25.38,95.15],[420,34.47,116.61,35.82,114.14,29.7,105.3,26.39,95.88,26.12,93.28],[424,34.58,116.42,36.13,114.07,29.8,105.16,26.6,95.73,26.3,93.04]]},"rising":{"base":213,"step":18,"last":297,"samples":[[415,50.78,12.52,49.12,15.01,45.38,15.56,43.79,18.73,43.45,20.91,43.45,23.35],[439,52.25,10.58,50.17,13.06,47.49,14.56,45.94,17.44,44.83,19.88,43.66,22.07],[463,55.9,7.6,53.86,10.42,52.08,13.13,50.76,15.06,48.03,18.39,45.98,21.06],[487,60.92,4.64,59.41,6.86,58.21,10.26,56.66,13.03,52.52,17.26,50.42,19.63],[511,66.57,0.54,65.09,2.61,64.3,6.92,62.1,10.82,57.35,15.85,55.77,17.8],[535,71.48,-4.04,70.23,-1.14,69.84,3.15,67.46,7.53,62.95,12.91,61.56,14.71],[559,78.96,-3.92,75.96,-2.55,75.86,-0.29,73.92,3.93,70.2,8.64,69.32,11.26],[583,89.23,-3.13,83.92,-1.4,81.65,-3.29,79.82,0.12,75.89,5.7,76.54,9.71],[607,94.33,-5.04,89.72,-1.74,86.8,-6.25,83.93,-3.18,79.49,3.98,83.35,8.06],[631,98.87,-7.31,94.8,-5.52,90.9,-8.9,87.08,-3.85,84.05,3.5,88.23,6.32],[655,100.53,-9.73,98.82,-7.41,95.85,-6.97,92.75,-2.23,91.04,2.56,92.52,4.39],[679,102.21,-12.18,101.4,-9.37,100.46,-6.39,99.49,-3.26,98.6,-0.12,98.19,1.68],[703,104.49,-14.47,103.99,-11.64,103.45,-8.58,102.92,-5.52,102.38,-2.46,102.06,-0.65],[727,106.85,-16.56,106.53,-13.73,106.18,-10.67,105.83,-7.61,105.48,-4.55,105.28,-2.74],[731,107.02,-16.71,106.71,-13.88,106.37,-10.82,106.03,-7.76,105.7,-4.7,105.5,-2.88]]},"return":{"base":207,"step":18,"last":279,"samples":[[459,33.62,12.52,33.79,14.22,32.29,16.43,32.26,17.46,32.21,18.71],[483,37.03,11.51,36.76,13.68,37.23,15.69,37.35,16.62,37.36,18.02],[507,44.79,10.48,45.66,13.27,46.49,14.67,45.61,15.77,50.27,18.74],[531,54.27,12.65,53.92,13.42,52.57,14.37,51.71,15.5,58.92,18.72],[555,58.6,13.69,57.93,13.35,57.06,13.9,56.53,14.0,62.81,16.7],[579,62.18,11.42,62.44,11.77,62.57,12.37,62.84,12.6,65.68,14.52],[603,69.14,2.11,68.3,6.53,68.93,9.65,69.95,11.5,71.91,12.49],[627,74.75,-3.79,74.54,0.65,74.99,7.31,76.88,11.05,78.5,11.3],[651,78.03,-1.42,79.51,0.4,81.18,6.32,83.48,10.2,84.91,10.17],[675,84.15,2.84,86.62,3.04,87.8,5.67,89.78,8.22,90.87,8.92],[699,93.9,5.88,93.25,4.33,93.61,4.33,95.89,6.13,97.27,7.04],[723,99.13,4.76,97.45,2.74,98.54,2.68,101.87,4.22,103.61,4.69],[747,102.47,0.97,101.46,0.28,102.75,1.04,106.72,3.68,108.41,3.78],[771,103.74,-3.71,104.27,-2.22,106.59,-0.33,110.16,2.51,111.33,4.75],[787,104.22,-5.13,105.28,-3.26,108.02,-0.93,111.29,1.93,112.22,5.03]]}};

// Three moving folds inferred from local contrast in registered views.
// Positions are sampled across height, then interpolated in time. The
// centroid of illumination is a constraint on the surface, not a particle.
function movingFolds(t){
 const ease=x=>x<=0?0:x>=1?1:x*x*(3.-2.*x);
 function at(path,u){
  const rows=path.samples;
  let i=0;
  while(i+2<rows.length&&rows[i+1][0]<u)i++;
  const a=rows[i],b=rows[i+1],before=rows[Math.max(0,i-1)],after=rows[Math.min(rows.length-1,i+2)];
  const dt=b[0]-a[0],f=Math.max(0,Math.min(1,(u-a[0])/dt)),w=f*f*(3-2*f);
  const points=[];
  function point(k){
   const l=(b[k]-before[k])/(b[0]-before[0]),r=(after[k]-a[k])/(after[0]-a[0]);
   return a[k]+w*(b[k]-a[k])+f*(1-f)*dt*((1.-f)*l-f*r);
  }
  for(let k=1;k<a.length;k+=2){
   points.push([point(k),point(k+1),Math.min(path.base+(k-1)*.5*path.step,path.last)]);
  }
  return points;
 }
 const inside=ease((t-324)/36)*(1.-ease((t-390)/54));
 const high=ease((t-391)/82)*(1.-ease((t-583)/107));
 const low=ease((t-472)/64)*(1.-ease((t-708)/103));
 return {
  inside,high,low,
  inner:inside?at(folds.inner,t):[],
  rising:high?at(folds.rising,t):[],
  other:low?at(folds.return,t):[]
 };
}

// Rolling lip above the roofs and the two east-facing curtains.
// Successive rows contain time in 30 Hz ticks, crest height and the
// horizontal positions of sections at increasing distance below it.
// The shorter hook is sampled at its crest in site coordinates.
const hookTrack=[
 [353,35.4,38.1,280.4],
 [363,36.9,38.4,280.1],
 [373,38.3,38.9,278.5],
 [383,39.8,39.9,273.4],
 [393,41.5,40.8,267.2],
 [403,43.9,41.5,261.3],
 [413,46.7,42.5,257.2],
 [423,49.1,44.4,253.8],
 [433,51.7,47,249.5],
 [443,54.2,49.9,244.5],
 [453,56.1,53.5,239.2],
 [463,57.7,56.5,233.3],
 [473,59.4,57.3,226.5],
 [483,61.5,57.9,219.1],
 [493,64.2,58.3,211.4],
 [503,67,57.5,203.1],
 [513,69.5,57,195],
 [522,71.2,56.7,188.7]
];
const eastRoll=[
 [311,282.6,87.5,19.7,91.3,20.3,99,18.4,104.4,19.8,108.6,21.4,111.6,22,113.7,22.8,115.7,22.6,118,22.9,117.9,25.2],
 [324,279.6,90.4,21.8,94,22.2,101.2,20.8,107,22.2,111,23.3,113.8,23.8,115.8,24.4,118,24.3,120.1,24.3,120.3,26.5],
 [337,276.1,93.9,24.6,97.7,24.8,103.9,24.1,109.8,25.2,113.8,25.7,116.3,26,118.3,26.3,120.8,26.4,123,26.3,123.1,28.4],
 [350,271.9,97.6,27.7,102.1,27.9,107.6,27.6,112.9,28.2,116.7,28.6,119.2,28.8,121.4,28.6,123.9,28.7,126.5,29,126.4,30.7],
 [363,264.1,100.8,31.2,106.3,31.1,111.3,30.8,116.3,31.2,119.9,31.7,122.5,31.9,124.7,31.6,126.9,31.7,129.4,32.1,129.9,33.1],
 [376,259.3,102.9,32.8,108.9,32.6,113.8,32.2,118.4,32.6,122.1,33.3,125.1,33.6,127.5,33.6,129.1,33.8,130.9,34.2,132,34.8],
 [389,252.6,105.6,33.8,111.9,33.4,116.9,33.1,121,33.6,124.8,34.4,128.1,34.8,130.8,35.1,132.5,35.9,133.5,36.5,135.1,36.7],
 [402,247.7,107.6,34.4,114,33.8,119.1,33.5,123,34.3,127,35,130,35.5,132.9,36.1,135.1,37.1,136.2,38.3,138.1,38.6],
 [415,242.9,108.7,35,115,34.2,120.1,34.1,124.2,35,128,35.5,130.7,36.1,133.6,36.8,136.3,37.8,138.2,39.4,140.2,40.1],
 [428,237.2,109.9,35.6,116.1,34.9,121.2,35.3,125.3,36.1,128.6,36.5,131.1,36.9,134.3,37.5,137.6,38.3,140,40.2,141.8,41.1],
 [441,231.8,111.8,35.5,117.6,35.1,122.6,36,126.6,36.8,129.1,37,131.8,37.2,135.4,37.2,139.1,37.6,141.7,39.8,143.9,40.5],
 [454,225.9,113.9,34.6,119,35.1,123.7,36,127.2,36.6,129.8,36.8,133,36.6,136.8,36.1,140.3,36.4,143.6,38.5,146.6,39.5],
 [467,219.2,115.5,33.3,120.2,34.7,124.6,35.1,128,35.1,131.4,35.5,135,34.7,138.6,34.2,141.4,35,145.5,36.9,148.5,38],
 [480,214,116.3,31.5,121.2,33.2,125.9,33.2,130.1,32.7,133.9,32.9,137.1,31.9,140.3,31.8,142.4,33.1,146.8,35,150,36.2],
 [493,207.2,116.7,28.9,121.9,30.4,128.3,30.5,133,29.6,136.3,29.5,139.1,28.9,141.5,28.9,144.1,30.3,148.5,32.7,151.3,33.8],
 [506,196.3,116.2,28.1,121,28.9,130,29.8,134.8,28.9,137.6,28.5,139.7,28.3,141.6,28.3,144.8,29.2,149.3,32.5,150.7,33.3],
 [519,185,115.7,27.5,119.8,27.2,131,29.2,135.7,28.5,138.1,27.7,139.6,28,141.3,27.7,144.6,28,148.2,32.2,149.1,32.5],
 [527,180.4,116,27.3,119.7,26.5,131.5,28.9,136.2,28.4,138.5,27.4,139.7,27.9,141.3,27.6,144.6,27.6,147.8,32,148.8,32.1]
];
const eastSpray=[
 [311,282.6,112.1,5.5,116.3,5,122.7,6.9,126.7,7.2,129.2,6.8,130.7,5.6,131.6,5.5,134.3,5.1,136.4,5.4],
 [324,279.6,117.1,6.3,120.7,6.2,126,7.4,130,7.7,133.2,7.3,135.6,6.2,137.4,5.7,139.6,5.2,141,5],
 [337,276.1,123.5,7.3,126.4,7.6,130.5,7.9,134.5,8.3,138.4,7.7,141.9,6.7,144.4,5.9,146.1,5.4,147,4.6],
 [350,271.9,128,8.1,130.6,8.4,134.2,8.1,138.4,8.6,143,7.7,146.9,6.8,149.4,6,151,5.5,152,4.7],
 [363,264.1,130,8.5,132.7,8.7,136.9,8.2,141.7,8.5,146.6,7.3,150,6.6,152.2,5.9,154.1,5.7,155.7,5],
 [376,259.3,130.9,8.4,134,8.4,139.7,8.1,145.2,8,149.6,6.8,152.4,6.3,154.7,5.9,157.1,5.9,159.2,5.4],
 [389,252.6,131.8,8.1,135.2,7.9,142.8,8,148.6,7.5,152.2,6.7,154.6,6.3,157.1,6,159.7,6,162.2,5.7],
 [402,247.7,133.4,7.9,137.2,7.8,146.1,7.9,151.4,7.2,154.1,6.6,156.5,6.4,159.5,6,161.9,6,164.7,5.7],
 [415,242.9,136.3,8.1,140.3,8,149.1,7.7,153.3,7,155.5,6.6,158.7,6.5,162,6,163.9,5.8,166.7,5.7],
 [428,237.2,139.7,8.4,144.1,8.3,151.3,7.5,154.6,6.9,157,6.6,161,6.8,164.2,6,165.5,5.6,168.2,5.5],
 [441,231.8,142.6,8.6,147.2,8.3,152.7,7.3,155.6,6.8,158.2,6.5,162.8,7,165.6,6.1,166.4,5.5,169,5.2],
 [454,225.9,145,8.8,149.2,8.1,153.7,7.1,156.4,6.5,159.1,6.4,163.9,7,166.4,6.1,167.2,5.2,170,5],
 [467,219.2,146.7,8.9,150.2,8.1,154,6.8,156.9,6,160.1,6.2,164.6,6.7,166.5,5.8,167.9,5,171.6,5.3],
 [480,214,147.2,8.8,150.1,8.1,153.6,6.2,157,5.5,160.9,6.1,164.5,6.3,165.7,5.2,168.1,5,172.7,5.6],
 [493,207.2,147,8.4,149.4,8,153.6,5.5,157.5,5,161.6,5.8,164.1,5.6,165,4.5,168.3,5,172.9,5.5],
 [506,196.3,147.5,7.8,149.9,7.8,155,4.7,158.7,4.4,162.6,5.4,164.3,4.7,165.6,3.8,170,5.1,173.7,5.2],
 [519,185,148.8,7.3,151,7.6,156.9,3.7,160.1,3.8,163.8,4.9,165.4,3.9,167.2,3.5,172.7,5.3,174.8,4.9],
 [527,180.4,149,7.1,151.1,7.5,157.4,3.3,160.3,3.6,164,4.7,165.6,3.6,167.7,3.4,173.6,5.5,174.9,4.7]
];
const rightRoll=[
 [317,-31,56.4,286.8],
 [329,-31.5,57.2,284],
 [341,-31.9,58.2,280.6],
 [353,-32.3,59.5,276.9],
 [365,-32.7,60.1,273.3],
 [377,-33.1,60.1,270.1],
 [389,-32.9,60.5,266.9],
 [401,-31.8,61.1,263.4],
 [413,-30.3,60.6,259.7],
 [425,-28.3,59.2,256],
 [437,-26.1,57.8,252.2],
 [449,-23.7,56.6,248.2],
 [461,-21.9,55.7,243.8],
 [473,-22.4,55.8,237.9],
 [485,-24.1,56,231.2],
 [497,-24.7,56.2,225.8],
 [509,-23.9,56.7,220.8],
 [521,-22.8,57.8,216.2],
 [533,-22.3,59.6,212.1],
 [545,-22.1,62.2,208.2],
 [557,-21.8,65,203.4]
];
const splitCrest=[
 [320,35.6,42.5,306],
 [328,35.8,42.7,304.2],
 [336,36.4,42.5,301.4],
 [344,37.3,41.9,298.1],
 [352,38.5,41.2,294.6],
 [360,39.4,40.3,290.8],
 [368,40,39,286.9],
 [376,40.4,37.2,282.7],
 [384,40.9,35.5,278.2],
 [392,41.4,33.8,273.6],
 [400,42.1,31.1,269.4],
 [408,42.9,28.3,264.4],
 [416,43.4,24.9,258.6],
 [424,43,21.5,253.3],
 [432,42.3,18.9,249.8]
];
// XY centres of the narrow eastern edge at heights 225 through 351 m, every 18 m.
const litSpine=[
 [329,87.9,-9.0,92.1,-5.2,96.2,-1.5,100.4,1.8,104.5,4.0,106.6,4.4,104.8,2.6,101.9,-0.5],
 [351,91.3,-11.3,95.3,-8.0,99.4,-4.7,103.5,-1.5,107.3,0.9,109.1,1.8,107.4,0.5,105.0,-2.0],
 [373,93.7,-12.4,97.8,-9.6,102.0,-6.7,106.1,-3.7,109.8,-1.1,111.6,0.3,110.0,-0.5,108.4,-2.3],
 [395,95.3,-13.3,99.6,-11.0,104.1,-8.5,108.5,-5.8,112.4,-3.1,114.4,-1.2,113.3,-1.2,112.5,-2.2],
 [417,96.5,-14.7,101.3,-13.2,106.2,-11.2,111.1,-8.8,115.5,-5.9,117.8,-3.6,117.5,-2.7,118.1,-2.8],
 [439,99.2,-16.2,104.5,-15.5,109.6,-14.1,114.9,-11.8,119.7,-8.9,122.2,-6.0,122.7,-4.2,124.3,-3.2],
 [461,99.9,-17.7,105.8,-17.9,111.6,-17.1,117.7,-15.0,123.0,-11.8,125.7,-8.2,127.1,-5.5,129.7,-3.5],
 [483,100.1,-19.0,106.7,-20.2,113.2,-19.9,120.1,-18.1,125.7,-14.7,128.7,-10.4,130.4,-6.8,133.2,-3.8],
 [505,100.6,-20.2,107.7,-22.0,115.0,-22.4,122.7,-20.9,128.6,-17.3,131.8,-12.5,133.3,-8.0,135.8,-4.2],
 [527,102.0,-20.4,109.6,-22.6,117.7,-23.5,125.9,-22.5,132.1,-18.8,135.4,-13.6,136.6,-8.5,138.4,-3.9],
 [549,103.1,-20.0,111.4,-22.4,120.2,-23.9,128.7,-23.2,135.4,-19.6,138.9,-14.2,139.8,-8.7,140.8,-3.6],
 [571,103.8,-19.5,112.9,-22.0,122.3,-23.8,131.1,-23.4,138.1,-20.1,142.1,-14.8,142.9,-9.0,143.2,-3.3],
 [593,104.1,-18.7,114.1,-21.5,124.0,-23.4,133.2,-23.2,140.5,-20.2,145.0,-15.1,146.0,-9.1,145.6,-3.0],
 [601,104.1,-18.4,114.4,-21.2,124.6,-23.1,133.9,-23.1,141.2,-20.2,146.1,-15.2,147.1,-9.1,146.4,-2.8]
];
function spineAt(line,z){
 const u=Math.max(0,Math.min(7,(z-225.)/18.)),i=Math.min(6,Math.floor(u)),k=i*2,a=u-i;
 return [line[k]+a*(line[k+2]-line[k]),line[k+1]+a*(line[k+3]-line[k+1])];
}
function rimPower(n){
 const a=Math.max(0,Math.min(1,(n-328)/64.,(611-n)/75.));
 return a*a*(3.-2.*a);
}
// The bright tip at de Jong 386 travels below the outer return.
// Fit its end separately from the broad top of the crest.
const eastSpur=[
 [330,116.5,27.8,258.7],
 [335,117.6,28.4,256.1],
 [340,119.2,29.3,252.1],
 [345,120.6,30,247.5],
 [350,122,31,242.2],
 [355,123.4,32.6,236.5],
 [360,124.8,34.3,230.5],
 [365,126.3,35.5,224.3],
 [370,127.8,36.3,217.8],
 [375,129.3,36.7,210.8],
 [380,131.1,36.8,203.5],
 [385,133.1,36.6,195.9],
 [390,135.3,36.4,188],
 [395,137.3,36.3,181.1]
];

function spurAt(n){
 if(n<=330||n>=405)return [0,0,0,0];
 const [x,y,z]=knot(eastSpur,n),d=Math.max(0,n-395);
 const w=Math.min(1,(n-330)/14,(405-n)/26);
 return [x+.4*d,y,z-1.58*d,w*w*(3.-2.*w)];
}
const highFringe=[
 [426,41.8,24.7,320.1],
 [438,43.3,24.2,318.2],
 [450,45.4,23.7,316.9],
 [462,47.9,23.1,316.3],
 [474,50.8,21.7,315.1],
 [486,53.9,19.1,313.4],
 [498,56.9,17,311.9],
 [510,59.7,15.9,310.7],
 [522,62.5,15.1,309.4],
 [534,65.5,14.5,308],
 [546,68.6,14.1,306.4],
 [558,71.7,13.9,304.5],
 [570,75.5,12.7,301.9],
 [582,79.1,11.3,299.3],
 [594,81.7,9.9,297.2],
 [606,84.3,8.5,294.8],
 [618,87,7.8,292.9]
];
function knot(row,t){
 let i=0;while(i+2<row.length&&row[i+1][0]<t)i++
 let a=row[i],b=row[i+1],l=row[Math.max(0,i-1)],r=row[Math.min(row.length-1,i+2)]
 let dt=b[0]-a[0],f=Math.max(0,Math.min(1,(t-a[0])/dt)),f2=f*f,f3=f2*f,ret=[]
 for(let k=1;k<a.length;k++)ret.push(a[k]*(2*f3-3*f2+1)+b[k]*(3*f2-2*f3)+(b[k]-l[k])*dt/(b[0]-l[0])*(f3-2*f2+f)+(r[k]-a[k])*dt/(r[0]-a[0])*(f3-f2))
 return ret
}
// Trajectories of visible edges in tower coordinates. Treating an edge as
// a solid moving under gravity and linear air resistance is a hypothesis.
// The render and the flight plots share these fits and the 30 Hz clock.
const EdgeMotion=(()=>{
 const g=9.81;
 function travel(s,k){
  if(k<1e-6)return [s,.5*g*s*s];
  const q=-Math.expm1(-k*s)/k;
  return [q,g*(s-q)/k];
 }
 function fit(rows,k){
  const first=rows[0][0],last=rows.at(-1)[0],n=rows.length;
  const sum=[0,0,0],prod=[0,0,0];
  let a=0,b=0;
  for(const [tick,p] of rows){
   const [q,drop]=travel((tick-first)/30,k);
   a+=q;b+=q*q;
   for(let i=0;i<3;i++){
    const x=p[i]+(i===2?drop:0);
    sum[i]+=x;prod[i]+=x*q;
   }
  }
  const v=prod.map((x,i)=>(n*x-sum[i]*a)/(n*b-a*a));
  const p=sum.map((x,i)=>(x-v[i]*a)/n);
  function at(tick){
   const [q,drop]=travel((tick-first)/30,k);
   return [p[0]+v[0]*q,p[1]+v[1]*q,p[2]+v[2]*q-drop];
  }
  let err=0;
  for(const [tick,p] of rows){
   const x=at(tick);
   for(let i=0;i<3;i++)err+=(p[i]-x[i])**2;
  }
  // Solve the first descending crossing of a horizontal plane after
  // the fitted section. Roofs and collisions can truncate a flight.
  function crossing(h=0){
   let lo=last,hi=last+900;
   for(let i=0;i<36;i++){
    const mid=(lo+hi)/2;
    if(at(mid)[2]>h)lo=mid;else hi=mid;
   }
   return hi;
  }
  // Work backwards to the closest horizontal intersection with the
  // tower footprint. Reject a missed face or an impossible elevation.
  function origin(){
   const limits=[[1,0,31.75],[0,1,31.75],[1,1,61.4],[1,-1,61.4]];
   let q=-Infinity;
   for(const [x,y,r] of limits){
    const speed=x*v[0]+y*v[1];
    if(Math.abs(speed)>1e-7)q=Math.max(q,(-Math.sign(speed)*r-x*p[0]-y*p[1])/speed);
   }
   // In backward time the first face reached gives the smallest
   // upper bound on q, including the four chamfered corners.
   let edge=0;
   for(const [x,y,r] of limits){
    const speed=x*v[0]+y*v[1];
    if(Math.abs(speed)>1e-7)edge=Math.min(edge,(Math.sign(speed)*r-x*p[0]-y*p[1])/speed);
   }
   if(edge>=0||edge<q)return null;
   const tick=first+30*(k<1e-6?edge:-Math.log1p(-k*edge)/k);
   const pos=at(tick);
   if(tick<0||pos[2]<0||pos[2]>417||limits.some(([x,y,r])=>Math.abs(pos[0]*x+pos[1]*y)>r+1e-6))return null;
   return [tick,...pos];
  }
  return {first,last,at,k,crossing,origin,rms:Math.sqrt(err/n)};
 }
 function best(rows){
  let lo=0,hi=.3;
  for(let i=0;i<23;i++){
   const d=(hi-lo)/3;
   if(fit(rows,lo+d).rms<fit(rows,hi-d).rms)hi-=d;else lo+=d;
  }
  return fit(rows,(hi+lo)/2);
 }
 function observations(track,kind){
  const rows=[];
  track.samples.forEach((p,i)=>{
   const t=track.first+i;
   if(kind===0&&!p[3])return;
   if(kind===1&&!track.counts[t-track.start])return;
   rows.push([t,p]);
  });
  return rows;
 }
 return {fit,best,observations};
})();

// Earlier split on the north front. Three candidate sightlines per
// time in data/early-finger.csv, kept separate from the later fork.
// The dark edge beneath the other shoulder already follows panel C.
const earlyFinger=[
 [210,[9.989,76.276,318.664]],
 [212,[9.408,76.375,317.37]],
 [214,[9.384,76.321,315.848]],
 [216,[9.88,78.187,314.14]],
 [218,[9.473,78.5,313.494]],
 [220,[9.7,79.624,312.146]],
 [222,[10.046,80.74,310.171]],
 [224,[9.442,81.323,309.059]],
 [226,[9.235,82.449,307.952]],
 [228,[10.124,84.296,305.256]],
 [230,[8.895,84.455,304.102]],
 [232,[8.899,85.039,302.454]],
 [234,[9.949,87.694,300.357]],
 [236,[8.944,87.525,299.346]],
 [240,[10.605,90.692,292.847]],
 [246,[10.357,92.01,287.324]],
 [252,[10.357,93.498,282.183]],
 [258,[10.661,96.493,275.541]],
 [264,[10.792,98.686,267.66]],
 [270,[11.09,100.75,259.955]]
];
const fingerCurve=EdgeMotion.best(earlyFinger);
function fingerPose(n){
 const a=.06*(n-204),c=Math.cos(a),s=Math.sin(a);
 const tilt=.33*Math.sin(1.31*a),h=Math.sin(tilt),u=Math.cos(tilt);
 return {p:fingerCurve.at(n),x:[c*u,s*u,h],y:[-s,c,0],z:[-h*c,-h*s,u]};
}
// The two fitted tip series stay untouched. Additional heads describe
// visible margins, not identified steel or extra multi-camera detections.
// Positive X is east (left in ABC). All intervals use the 30 Hz clock.
const forkCache=new WeakMap();
function forkBranches(scene){
 if(forkCache.has(scene))return forkCache.get(scene);
 const arc=scene.counterArc,first=arc.first;
 const sample=keys=>{
  const first=keys[0][0],last=keys.at(-1)[0];
  return {first,samples:Array.from({length:last-first+1},(_,i)=>knot(keys,first+i))};
 };
 // Follow the short hook before the existing outer track begins.
 // Meet its first point and tangent without changing the recorded rows.
 const a=arc.samples[0],b=arc.samples[1];
 const hook=sample([[304,3,64,290],[327,9,78,278],[347,12.5,90.1,270.2],
  [first-1,...a.slice(0,3).map((x,i)=>2*x-b[i])],[first,...a.slice(0,3)]]);
 hook.samples.pop();
 hook.samples.push(...arc.samples);
 // The opposite shoulder is broad and broken in ABC 318–362. Depth
 // is approximate, guided by the overlapping return in Onno 377.
 const right=sample([[297,-24,42,298],[322,-39,64,270],[347,-49,82,247],
  [373,-55,97,222],[391,-59,105,204],[414,-63,113,179],[432,-66,118,158]]);
 // Separate east curtain above the foreground roof. Three irregular
 // margins within the group are illustrated by staggered short strips.
 const group=sample([[298,69,22,293],[321,89,32,275],[347,108,43,246],
  [373,120,51,211],[391,126,56,185],[412,131,60,152],[430,135,63,122]]);
 // A visible tip can be wider than its emitting fragments. Leave
 // the measured coordinates intact for the feature overlay and fit a
 // single curved flight through the supported observations only.
 const bright={...scene.fork,arc:EdgeMotion.best(EdgeMotion.observations(scene.fork,0))};
 hook.arc=EdgeMotion.best(EdgeMotion.observations(arc,1));
 const branches=[bright,hook,right];
 for(const k of [-1,0,1]){
  const samples=group.samples.map(([x,y,z],i)=>{
   const u=Math.min(1,i/68),s=u*u*(3-2*u);
   return [x+k*(2.3+5.4*s),y+k*2.3+s*(k===0?3:-1),z+s*(k===1?3.8:k===0?-1.6:1.4)];
  });
  branches.push({first:group.first,samples});
 }
 // The irregular steps describe a moving contour. Individual pieces
 // within it cannot be counted reliably, especially at the bottom.
 for(const u of [.32,.61,.78,.95]){
  const samples=hook.samples.map((p,j)=>hookBorder(hook.arc.at(hook.first+j),hook.first+j,u));
  branches.push({first:hook.first,samples,fringe:true});
 }
 forkCache.set(scene,branches);
 return branches;
}

// Relative to the measured hook. Linear fits of the first two steps
// from ABC and Siegel at ticks 377..398, checked against WB11.
// Outside that interval ease into an estimated opening and fall.
function hookContour(t){
 const dt=Math.min(9,Math.max(-12,t-389));
 const q=Math.min(1,Math.max(0,(t-320)/78)),open=q*q*(3-2*q);
 const a=Math.min(1,Math.max(0,(t-347)/30));
 const b=Math.min(1,Math.max(0,(421-t)/23));
 const weight=a*a*(3-2*a)*b*b*(3-2*b);
 const step=(u,x,y,z)=>{
  const free=[-u*(3.+6.3*u)*(.52+.48*open),1.+4.*u,-1.8-u*(15.+16.*open)];
  return [u,...[x,y,z].map((v,i)=>free[i]+weight*(v-free[i]))];
 };
 // In ABC the two lowest ends turn back into the curtain early,
 // then separate to the inside of the arch. These are inferred.
 const b1=Math.max(0,Math.min(1,(t-368)/23)),bend=1.-b1*b1*(3.-2.*b1);
 return [[0,0,0,0],
  step(.32,-3.07-.130*dt,-.86-.014*dt,-6.93-.267*dt),
  step(.61,-5.97-.167*dt,.52-.032*dt,-13.18-.290*dt),
  [.78,-4.7-4.2*open+2.35*bend,1.3+.76*Math.sin(.077*t),-11.5-10.4*open],
  [.95,-5.6-4.4*open+5.3*bend,2.4+.83*Math.cos(.105*t),-16.-14.3*open]];
}
function hookBorder(p,t,u,curve=hookContour(t)){
 return knot(curve,u).map((v,i)=>p[i]+v);
}
// Use the same continuation for a solid and for the position at which it
// released dust. All sampling is absolute, including reverse playback.
const forkPaths=new WeakMap();
function forkPath(track){
 if(forkPaths.has(track))return forkPaths.get(track);
 const {first,samples}=track,last=first+samples.length-1;
 const velocity=(a,b)=>FieldParts.diff(a,b).map(d=>d*30/7);
 const enter=velocity(samples[7],samples[0]),leave=velocity(samples.at(-1),samples.at(-8));
 const path={first,last,leave,at(t){
  if(track.arc)return track.arc.at(t);
  const n=Math.max(0,Math.min(last-first,t-first)),i=Math.floor(n);
  const p=FieldParts.blend(samples[i],samples[Math.min(i+1,last-first)],n-i);
  if(t<first){
   const age=(first-t)/30;
   for(let k=0;k<3;k++)p[k]-=age*enter[k];
   p[1]-=14*age*age;
  }else if(t>last){
   const age=(t-last)/30,push=-2.35*Math.expm1(-age/2.35);
   p[0]+=leave[0]*push;p[1]+=leave[1]*push;
   p[2]+=age*(leave[2]-4.905*age);
  }
  return p;
 }};
 forkPaths.set(track,path);
 return path;
}
// Velocity is in metres per tick. Integrate a rapidly damped share of
// that velocity, then let older dust settle slowly in the ambient flow.
function forkDrift(seconds,index){
 if(index===0||index===2)return -30*.46*.18*Math.expm1(-seconds/.18);
 return -30*.58*.29*Math.expm1(-seconds/.29);
}
// The falling curtain entrains the released material. Lateral flow
// separates the two sides of the opening. Integrate by parcel age so
// a change of direction at the tip never drags the old material along.
function forkFlow(i,age,stamp){
 const smooth01=x=>{x=Math.min(1,Math.max(0,x));return x*x*(3-2*x)};
 const roll=-Math.expm1(-age*2.1),down=age-.22*(1.-Math.exp(-age/.22));
 if(i===0){
  const shear=1.-Math.exp(-age*age*.78);
  const spread=Math.max(0,Math.min(1,(stamp-338)/38));
  const turn=Math.max(0,Math.min(1,(stamp-346)/19));
  // Closely spaced rolls shed from the central tip. Each turns and
  // loses momentum after release, leaving the broad arc intact.
  const phase=0.81*stamp+.61*Math.sin(.21*stamp)+3.6*Math.log1p(2.*age);
  const radius=0.87*(1.-Math.exp(-5.*age))*Math.exp(-.96*age);
  const x=(-7.85+3.45*spread)*roll+2.1*turn*turn*(3.-2.*turn)*shear;
  return [x+radius*Math.cos(phase),-23.*shear,-(1.1+2.6*smooth01((age-.53)/.95))*down+radius*Math.sin(phase)];
 }
 if(i===1||i>=6){
  // The hook spreads toward the opening after the notch turns down.
  const x=Math.max(0,Math.min(1,(stamp-377)/23));
  const sweep=x*x*(3-2*x)*(i===6?10.2:i===1?9.2:3.5);
  return [(11.3-sweep)*roll+1.8*down,-15.8*roll,-(i>=6?12.2:19.4)*down-4.7*Math.max(age-.62,0.)**2];
 }
 if(i===2)return [-3.8*roll+9.1*age,-3.*roll,(1.4-13.4*smooth01((age-.32)/.8))*down];
 return [-1.8*roll,-3.*roll,-9.*down];
}
function hookAt(n){
 const [x,y,z]=knot(hookTrack,n),d=Math.max(0,n-522);
 const a=Math.max(0,Math.min(1,(n-353)/43,(587-n)/70));
 return [x+.19*d,y+.02*d,z-.83*d,a*a*(3.-2.*a)];
}

// The sunlit lip, the second fold and the short return in the split.
const firstLip=[[157,22,48,356],[195,29,50,338],[231,32,49,327],
  [255,34.,49.,322],[274,34.7,48,317.3],[294,35.4,45.4,312.3],
  ...splitCrest];
const smallLip=[[157,8,48,357],[195,7,57,339],[231,7,65,324],
  [257,6.4,71,314.7],[274,5.,74,308.8],[294,4.7,78,299.1],
  [315,3.,83.,290.4],[344,.6,87.2,275.6],[365,-3.2,91.3,264.1],
  [390,-6.6,95.,254.8],[425,-7.5,97.,240.]];
// The short upright above the fork is still visible as the lower edge
// curves away. Its height is best seen from the north. The oblique view
// constrains its depth up to the point where it merges into the haze.
const shortCurl=[[181,-18.,65.,348.],[231,-13.,76.,335.],
 [250,-10.6,67.6,334.1],[268,-7.4,62.5,330.5],[284,-2.6,58.,325.8],
 [295,-.2,54.7,322.6],[307,2.2,51.,318.9],[316,4.2,48.,315.7],
 [329,7.1,43.4,310.4],[341,9.7,39.2,305.],[357,12.6,33.6,297.8],
 [368,14.2,30.1,292.9],[379,15.7,27.1,287.8],[390,16.9,24.6,282.6],
 [404,18.4,21.9,275.7],[415,19.4,19.9,270.],[436,21.3,16.1,258.8]];
// The higher outline is fitted to Main & Ballou and WCBS. WCBS alone
// guides the lower return. Its depth is estimated. These profiles can
// change shape without tracking a specific piece of debris.
const shadowRidge=[
 [178,-53,-2,342],[216,-72,-3,332],[240,-78,-6,328],
 [263,-86.7,-4.1,327.9],[276,-89.2,-3.3,327.6],[295,-84.3,-4.8,323.2],
 [316,-78.8,-6.5,318],[337,-73.5,-8.6,311.2],[357,-69.1,-11.8,304.2],
 [378,-65,-16,297],[399,-61.5,-20.2,289.3],[420,-58.2,-23.9,281.7],
 [442,-53.5,-25.8,273.5],[465,-47.9,-26.6,264.6],[485,-42.9,-27.1,256.6],
 [510,-36.5,-27.8,246.4],[544,-29,-30,226]];
const innerRidge=[
 [258,-45.5,-9,324.6],[284,-41.9,-9,315.2],[307,-38.6,-9,306.7],
 [327,-35.2,-9,299.3],[348,-30,-9,290.7],[371,-24.4,-9,280.9],
 [392,-20.9,-9,271.3],[412,-17.2,-9.2,261.8],[440,-11.5,-10.5,248.5],
 [470,-5.3,-11.7,234.3]];
function crestPose(inner,n){
 const f=inner?Math.min((n-248)/42,(470-n)/66):Math.min((n-246)/49,(544-n)/82);
 if(f<=0)return [0,0,0,0];
 const s=Math.min(1,f);
 return [...knot(inner?innerRidge:shadowRidge,n),s*s*(3.-2.*s)];
}
// Top of the continuous NW highlight on the two registered elevations.
// Fit the shared trend in BBC 16 and CBS 35. The short-lived bright
// speck beside the corner moves independently and is excluded here.
const visibleCorner=[[177,304],[206,282],[216,273],[226,271],[235,268],
 [246,255],[256,246],[266,238],[276,230],[286,215],[296,200],[306,186],
 [315,175],[323,162],[331,149]];
function cornerHeight(n){
 // BBC and NY1 still resolve the stripe a little above the leading
 // edge of the hanging dust. Continue its last slope as contrast fades.
 return n>331?149-(n-331)*1.625:knot(visibleCorner,n)[0];
}
// A single moving bright mark resolves in both west views. Height and
// lateral drift are much better constrained than the distance to the wall.
const fallingMark=[[206,-32.3,24,258.5,.32],[215,-32.7,22,248.5,.53],
 [226,-32.9,20,236.9,.37],[236,-33.8,20,225.2,.39],[244,-35.1,21.5,215.2,.10],
 [253,-35.9,23.5,204.4,.11],[262,-36.4,25,193.8,.42],[275,-37.5,27,178,.47],
 [287,-37.4,30,163.1,.35],[299,-37.3,31,148.9,.43],[311,-37.8,32,135.5,0]];
// A turning edge on the west side of the NW corner, resolved in BBC
// and CBS. Each sample describes the same diffuse edge. Neither the
// exact depth nor individual window openings can be resolved here.
const westReturn=[[206,-33.2,22,282,1.2],[212,-35.8,20,278,2.1],
 [217,-36.7,19,275,2.55],[226,-39,18.5,270.8,3.22],
 [232,-39.6,18,266.3,3.4],[238,-38.1,19,261,3.1],
 [245,-36.7,21,254.4,2.9],[252,-36.2,22,248,2.6],[260,-36,23,243.6,2.5]];
// North-west corner height on the disappearing highlight (302–373).
// Outside the measured part it is only a guide for the surrounding dust.
function rimCorner(n){
 const dt=n-310;
 if(dt<=0)return 171.61-1.689*dt-.00417*dt*dt;
 // Continue the measured slope without extrapolating a quadratic into
 // the hidden part of the descent. Match both derivatives at the join.
 const run=31,extra=.00834*run;
 return 171.61-1.689*dt-extra*(dt+run*Math.expm1(-dt/run));
}
// The WCBS Chopper 2 picks constrain the three projected ends. The
// opposing profile in Peter Damas gives a weaker depth constraint.
// Orientation, continuations and correspondence between views are
// estimates. None of these ends identifies a catalogued fragment.
const southTips=[
 // Fits to the WCBS image-plane ends in data/south-tips.csv, with
 // approximate depth from the opposing profile. Reference tick 297.
 // The upper two picks fall at -.44 and -.30 of the length from
 // centre, respectively. The lower pick is near the middle.
 {start:142,origin:[-24,22,344],first:267,last:324,p:[-130.82,40.42,245.69],v:[-17.43,2.42,-37.05],a:[1.46,0,-3.21],width:10.8,depth:3.6},
 {start:148,origin:[-26,15,341],first:273,last:318,p:[-125.57,35.43,234.88],v:[-13.98,2.82,-39.17],a:[2,.01,-3.05],width:6.1,depth:4.1},
 {start:152,origin:[-27,-4,336],first:267,last:317,p:[-118.6,27.11,213.23],v:[-16.04,-4.24,-38.13],a:[1,0,-3.12],width:4.5,depth:2.5},
 // Lower short edge in Chopper 2, ticks 219–277. The dark end in the
 // opposing view is partly screened. Keep its inferred depth separate
 // from the measured, wider grille J and the three higher ends.
 {start:131,origin:[-25,13,349],first:212,last:279,p:[-79.2,19,109.2],v:[-3.55,-3.16,-58.45],a:[.21,0,-4.08],width:21.8,depth:3.23}
];
// Continue the measured centreline with its exit velocity. A horizontal
// plate rests with its underside on the ground, even on a backwards seek.
// Sample the exact same pose for the solid, the face and the shed material.
for(const q of southTips){
 const t=(q.last-297)/30;
 const z=q.p[2]+t*(q.v[2]+q.a[2]*t),vz=q.v[2]+2*t*q.a[2];
 q.contact=q.last+30*(vz+Math.sqrt(vz*vz+19.62*(z-.185)))/9.81;
}
function southFace(i,n){
 const q=southTips[i];
 if(q.approach&&n<q.approach.join)return q.approach.pose(n);
 const t=(Math.min(q.last,Math.max(n,q.first))-297)/30;
 const end=Math.min(n,q.contact),dt=Math.max(0,(end-q.last)/30);
 const p=q.p.map((v,j)=>v+t*(q.v[j]+q.a[j]*t));
 if(n<q.first){
  const u=Math.min(1,(q.first-n)/(q.first-q.start));
  for(let j=0;j<3;j++)p[j]+=(q.origin[j]-p[j])*u*u*(3-2*u)-
   (q.first-q.start)/30*(q.v[j]+2*t*q.a[j])*u*(1-u)*(1-u);
 }else if(n>q.last){
  const travel=-2.6*Math.expm1(-dt/2.6);
  for(let j=0;j<3;j++)p[j]+=(q.v[j]+2*t*q.a[j])*(j===2?dt:travel);
  p[2]-=4.905*dt*dt;
 }
 const turn=(end-297)/30,b=Math.min(1,(q.contact-end)/25),settle=b*b*(3-2*b);
 const angle=i===3?-.92+.18*Math.sin(1.53*turn):.27+.29*i+.23*Math.sin(1.6*turn+i);
 const tilt=([-.048,.18,.67,-.41][i]+.12*Math.sin(2.1*turn+1.4*i))*settle;
 const c=Math.cos(angle),s=Math.sin(angle),d=Math.cos(tilt),h=Math.sin(tilt);
 return {p,x:[c*d,s*d,h],y:[-s,c,0],z:[-c*h,-s*h,d]};
}
// The two outer trails run close in projection but separate in depth.
// Use the actual leading-edge sample whenever it exists. Only the dust,
// never a solid fragment, is continued into the obscured intervals.
function dustSample(parts,k,n){
 const [a,b]=parts.spans[k],i=Math.max(a,Math.min(n,b));
 const v=parts.frames[i-parts.lo][k][0];
 if(i===n)return v;
 const step=i===a?6:-6,r=parts.frames[i+step-parts.lo][k][0],dt=n-i;
 return [v[0]+(r[0]-v[0])*dt/step,v[1]+(r[1]-v[1])*dt/step,
  v[2]+(r[2]-v[2])*dt/step-.0038*dt*dt];
}
// Lighting and translucent dust follow the same points between ticks.
function dustAt(parts,k,t){
 const n=Math.floor(t),q=t-n;
 const a=dustSample(parts,k,n),b=dustSample(parts,k,n+1);
 return [0,1,2].map(i=>a[i]+(b[i]-a[i])*q);
}
// A very thin core still has a physical radius. Only its opaque surface
// retreats into the exterior of the signed distance field. Otherwise
// surface noise can switch a whole path on in a single sample.
function denseRadius(r,air){
 if(!air||r>=2.62)return r;
 const t=r/2.62;
 return r-air*(1.-t*t*(3.-2.*t));
}
// Two smaller returns on the north shoulder. The lit crests are visible
// from the helicopter, Penn Plaza and the northeast. Depth and the
// continuation as the folds merge into the curtain are approximate.
function shoulderCurls(n){
 return knot([[284,5,84,286,5,99,261],[320,5.9,95.7,268,6,110,248.2],
   [355,8.4,108,248.9,12.3,118.4,235.4],[390,24.7,118,230.1,29.7,126,215.7],
   [426,38,126,210,43,134,202],[482,50,137,182,54,143,173]],n);
}
// The traced wall boundary alternates between the exposed ribs and the
// backs of passing lobes. Recover one moving surface for both the swept
// centres and the underside sampled by the renderer. Keep the raw tracks.
const rimFits=new WeakMap();
function curtainProfile(opening){
 if(!opening||rimFits.has(opening))return opening&&rimFits.get(opening);
 const {first,rows}=opening;
 const ease=x=>x<=0?0:x>=1?1:x*x*(3-2*x);
 const filtered=rows.map((row,i)=>row.map((_,j)=>{
  const n=first+i,u=2*j-32;
  // Symmetric sampling in material time avoids delaying the descent.
  // The spacing of the samples is two metres across the wrap.
  let h=0,w=0;
  for(let k=Math.max(0,i-8);k<=Math.min(rows.length-1,i+8);k++){
   const v=rows[k],a=1-((k-i)/9)**2;
   h+=a*a*(.5*v[j]+.25*(v[Math.max(0,j-1)]+v[Math.min(v.length-1,j+1)]));
   w+=a*a;
  }
  // Carry the lip over the projecting corner first. The middle of
  // the bank continues to fall as the outer return curves away.
  const corner=ease((u-3)/25)*(1-ease((u-26)/12));
  const middle=1-ease(Math.abs(u+2)/13);
  const wrap=ease((u+35)/20)*(1-ease((u-18)/21));
  const fall=ease((n-206)/19);
  const lead=10.5*corner*(1-ease((n-238)/30));
  const apron=4.1*wrap*(1-ease((n-245-.62*u)/28));
  const roll=6.7*middle*ease((n-229)/33)*(1-ease((n-269)/24));
  return h/w-fall*(lead+apron+roll);
 }));
 const fit={...opening,rows:filtered};
 rimFits.set(opening,fit);
 return fit;
}
// The near-wall returns and the wider bank overlap during the handoff.
// Apply the same vertical correction to both, measured in Sauret.
function crestOffset(n){
 return knot([[88,0],[105,1],[116,3.1],[126,5.2],[136,7.6],[146,9.2],
  [156,4.6],[166,1.7],[179,0]],n)[0];
}

// The narrow dark edge at the NW shoulder is much nearer than the
// dark finger of the crown. Fit the exposed end only. Its lower end,
// cross-section and motion behind the dust are illustrative.
const shoulderEdge=[
 [132,-32,30,367],[150,-39.1,32,363.1],[166,-41.84,35.4,361.03],
 [174,-42.42,35.57,360.8],[182,-42.27,35.52,360.28],[190,-42.18,36.4,359.37],
 [197,-41.94,37.3,358.54],[205,-41.04,38.8,357.28],[211,-40.42,39.7,355.43],
 // From here the possible continuation follows a lit spot below the cap.
 [216,-39.69,41.1,353.39],[226,-38.96,42.48,349.39],[236,-38.72,42.9,343.53],
 [246,-37.86,45.17,336.62],[271,-34,53,311.]
];
function shoulderEnd(t){return knot(shoulderEdge,t)}

// Independent short fit to the rotating fleck beyond the shoulder.
// The quadratic describes its motion only around the observed interval.
function tumblingCenter(n){
 const t=(n-210)/30,h=.5*t*t;
 // Only Sauret still resolves the piece as it leaves the frame.
 // Keep the depth estimate and ease out of the stereo acceleration.
 const s=Math.max(0,(n-244)/30),out=s+.13*Math.expm1(-s/.13);
 return [-62.2645-.46786*t+3.28749*h-3.22*out,11.43465-1.78850*t-1.50921*h,
         353.67123-6.64405*t-6.72289*h-1.1*(1.-Math.exp(-6.*out))];
}

// The visible fringe and the denser jet use one interpolated centre.
// Widths are rendering estimates. No change to measured positions or times.
function extraJetAt(n,face,path){
 const first=path[0][0],last=path.at(-1)[0];
 if(n<=first||n>=last+16)return;
 const eastWest=face==='E'||face==='W',sign=face==='S'||face==='W'?-1:1;
 const age=n-first,tail=Math.max(0,n-last),stage=Math.min(n,last);
 let i=1;
 while(i<path.length-1&&path[i][0]<stage)i++;
 const a=path[i-1],b=path[i],f=(stage-a[0])/(b[0]-a[0]);
 const end=b.slice(1,4).map((v,j)=>a[j+1]+(v-a[j+1])*f);
 const outward=eastWest?0:1,across=1-outward;
 const before=path[Math.max(0,path.length-6)];
 const speed=(path.at(-1)[outward+1]-before[outward+1])/(last-before[0]);
 end[outward]+=speed*tail*(1.-.022*tail);
 end[2]-=.008*tail*tail;
 const ease=x=>x<=0?0:x>=1?1:x*x*(3.-2.*x);
 const radius=(a[4]+(b[4]-a[4])*f)*(1.-ease(tail/16))*(1.+.024*tail);
 return {eastWest,sign,age,end,across,outward,radius,length:sign*end[outward]-31.58,loose:ease((n-last+9)/23)}
}
function makeField(shape, ridgeFit, refinement=1, emit=null, diffuse=null) {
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
const dustEdge=(k,n)=>dustSample(shape.parts,k,n);
let edgeC,edgeD;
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
  // Use the same emission times on consecutive frames. Stepping backwards
  // in twos from the current tick alternated between two entirely different
  // sets of puffs, most visibly where D passes the low front.
  const thread=[],flank=[];
  const release=smooth01((n-stop+16)/44);
  for(let j=0;j<=tail&&n-j>=first;j++){
   const row=dustEdge(k,n-j),s=j/tail,d=j/30,lag=.96*d*d;
   const fold=smooth01((j-4)/30),v=smooth01((n-j-first)/22);
   const flow=1.7*d+.022*j*Math.sin(1.19*d+k);
   // Roll the surface around each trail. Position and phase follow the
   // earlier sample rather than teleporting to the current panel pose.
   const phase=(n-j)*.17+d*2.40+k*3.7;
   let width=(rails?3.0+7.3*fold+2*s:3.2+4.6*fold+1.8*s);
   width*=(1.-.25*late+.18*after)*(1.+.092*Math.cos(phase*.72));
   const body=width*smooth01((n-first)/36)*v;
   const mix=1.-(1.-release)*(1.-smooth01((s-.68)/.32));
   const r=width*f*v*(1.-smooth01((s-.81)/.19))*(1.-.46*release);
   let x=row[0]+flow+(rails?-5.45-1.95*fold:2.65-1.8*fold)+body*.115*Math.sin(phase);
   let y=row[1]+(rails?.4:-2.9)+d*.6+body*.13*Math.sin(phase*.71);
   const lift=rails?4.3:9.9+late*8.8;
   const z=row[2]-lag+lift+(rails?1.:1.9)*s;
   if(z+body<0||z<tip[2]-3.)continue;
   const h=z-tip[2];
   if(fit>0.&&h<55){
    const [a,b,w]=stripeAt(h),pull=fit*(1.-smooth01((h-23.)/32.))*(.65+.23*w);
    x+=(a-(rails?2.9:.85)-.28*Math.max(0,h-30.)-x)*pull;
    y+=(b-1.25-y)*pull;
   }
   if(diffuse&&mix>0.&&body>.25){
    const density=.51*mix*(1.-smooth01((n-Math.min(stop+13,412))/31))*(1.-smooth01((s-.84)/.16));
    diffuse(x,y,z,body*(1.31+mix*.79)+mix*1.86,density);
   }
   puff(x,y,z,r,thread);
   // The white filaments lie on the outer lip and spread more slowly.
   const corner=rails?3.85:2.55;
   const dx=corner*(1.-.4*s)+.73*Math.sin(phase);
   puff(x+dx,y+body*.27,z+(rails?-1.45:1.48),r*(.53+.085*Math.cos(phase)),flank);
   if((n-j)%4===0){
    const a=phase*.68+1.7;
    puff(x+.73*body*Math.cos(a),y+.87*body*Math.sin(a),z+.86*s,r*smooth01(j/6)*(.46+.09*Math.cos(a*2.3)));
   }
   if(rails&&j>4){
    const w=r*(.54+.16*Math.sin(phase*.44))*smooth01((j-4)/6);
    puff(x-6.4-.14*j,y+3.8+s*6.9,z+1.8,w);
   }
  }
 }
}
// Read the western profiles for their own thin, independently moving wake.
let lipViews=null,lipPoint,lipWeight=0;
function prepareLip(n){
 const block=shape.parts?.rim;
 lipWeight=0;
 if(!block||n<block.first||n>block.last)return;
 lipWeight=smooth01((n-block.first)/38)*(1.-smooth01((n-303)/47));
 const v=(n-block.first)*.5,j=Math.floor(v),f=v-j;
 const at=a=>f?a[j].map((x,k)=>(x+a[j+1][k])*.5):a[j];
 lipPoint=at(block.centers);
 lipViews=block.planes.map(plane=>{
  return {b:at(plane.rows)}
 });
}
function valueAt(b,t,lo,hi){
 const k=clamp(t,lo,hi),i=Math.min(hi-1,Math.floor(k));
 return b[i]+(k-i)*(b[i+1]-b[i]);
}
function westernTrails(n){
 if(!lipWeight)return;
 // The thin strip and the broad lip move independently. The latter starts
 // above the strip and passes beneath it. Carry the wake from earlier ticks.
 for(const k of [4,5]){
  const strip=k===4,first=strip?153:193,last=strip?246:308;
  if(n<first||n>last+67)continue;
  const gain=smooth01((n-first)/25.)*(1.-smooth01((n-last)/52.));
  const tail=strip?62:80,front=dustEdge(k,n);
  const thread=[];
  for(let age=0;age<=tail&&n-age>=first;age++){
   const j=n-age;
   const p=dustEdge(k,j),u=age/tail,fold=smooth01(age/39.);
   // Stop laying down dense dust when the piece is lost. Earlier
   // emissions keep moving in place of an extrapolated falling line.
   const release=1.-smooth01((j-shape.parts.spans[k][1]+3.)/11.);
   const w=gain*release*smooth01((j-first)/17.)*(1.-smooth01((u-.62)/.38));
   const phase=j*.142+age*.086+2.61*k;
   const r=w*(strip?1.56+7.35*fold:3.04+8.87*fold)*(1.+.12*Math.sin(phase));
   if(r<minimumRadius)continue;
   let x=p[0]+.018*age+r*(.095*Math.cos(phase*.82)-.58*fold);
   let y=p[1]+.047*age+r*(.36*fold+.13*Math.sin(phase));
   let z=p[2]+(strip?5.45:4.25)-1.78*u*u;
   if(z<2||z<front[2])continue;
   puff(x,y,z,r,thread);
   puff(x-.47*r,y+.8*r,z+.12*r,r*(.48+.073*Math.cos(phase*1.37)));
   if(age>=4){
    puff(x+.57*r,y-.54*r,z+1.14,r*.66*smooth01((age-4)/6));
    if(!strip&&age>=8){
     const split=smooth01((age-8.)/29.),a=phase+1.07;
     puff(x-.38*r+1.27*Math.sin(a),y+1.35*r+split*6.,z+.33*r,r*(.53+.21*split)*smooth01((age-8)/6));
    }
   }
  }
 }
 // The wider fold is displaced towards the north. It separates from the
 // narrow tip in the northeast footage but lies inboard from West Street.
 const emergence=smooth01((n-171)/37.);
 if(emergence>0){
  const [X,Y,Z,crest]=lipPoint;
  // F hangs behind J in the west close view. The lower part of its
  // return feeds the near fold higher up, with only drifting dust
  // reaching across the broad dark edge before it fades from view.
  const turn=smooth01((n-207)/33.)*(1.-smooth01((n-293)/43.));
  for(let i=0;i<42;i++){
   const s=i/41.,a=n*.093-6.4*s,b=Math.sin(s*9.1-n*.063);
   // The two outer silhouettes cross once the lip is hidden. Sampling
   // those rows as one long arc traced a hook in empty space. Limit the
   // dense return to the high, common portion as the bank turns under.
   const roll=smooth01((n-287)/39.);
   const h=7.+crest*s*(.992-.51*roll);
   const u=valueAt(lipViews[1].b,(h-2.)*.25,0,41);
   const v=valueAt(lipViews[3].b,(h-2.)*.25,0,41);
   const depth=clamp((v-u)*1.98,13.,69.);
   const radius=(5.9+7.85*smooth01((h-4.)/49.))*(1.+.107*b+.08*Math.cos(a));
   const tuck=turn*(1.-smooth01((h-16.)/32.));
   const stop=1.-smooth01((n-292.-s*15.)/20.);
   const r=radius*emergence*stop*(1.-.31*tuck);
   // The inside edge keeps moving even as the dense surface dissolves.
   // Tying the centre to its diminishing radius pulled it back inwards.
   const outer=-(u+.176*depth-radius*smooth01((n-171)/37.))+.95*b;
   const gather=smooth01((n-255.)/40.)*(1.-smooth01((h-31.)/48.));
   const x=X+outer*(1.-.68*tuck)*(1.-.65*roll)+gather*11.;
   const y=Y+depth*(1.-.87*tuck)*(1.-.49*roll)*(1.-.54*gather)+2.17*Math.cos(a);
   const z=Z+h+2.45*Math.cos(a*.8)+roll*crest*.48;
   if(diffuse&&tuck>0.)diffuse(X+outer,Y+depth,z,radius*1.61,tuck*.16);
   const mix=smooth01((n-287-9.*s)/37.);
   if(diffuse&&mix)diffuse(x,y,z,radius*(1.17+.6*mix),mix*.61*(1.-smooth01((n-314)/32.)));
   puff(x,y,z,r);
   puff(x-.29*r,y+.83*r,z+1.5*b,r*(.61+.082*Math.sin(a*1.4)));
   if(i>2)puff(x-.33*r,y-.83*r,z+2.7,r*.57);
  }
 }
}
// Two narrow trails across the north face. Fit the first 42 m from ten
// cross sections per sample, then carry the older falling material behind
// the head. The two streaks at the curved panel keep their separate folds.
function wakeRise(z,h,n,measured){
 // The fitted sections end 42 or 53 m above the moving tip. Ease the
 // extension into the rolling shoulder before it breaks through the top.
 const free=Math.max(measured,shape.bands[n][0]-z-14.);
 const rise=Math.max(0.,h-free);
 return h-rise*rise/(rise+9.);
}
// A release point stays on the rotating panel. Sample its pose at the
// emission tick so the wake does not pivot with the current orientation.
// Outside the observed span only the dust trajectory is continued.
function released(k,t,u,v){
 const [a,b]=shape.parts.spans[k],p=dustEdge(k,t);
 const q=shape.parts.frames[clamp(t,a,b)-shape.parts.lo][k][0];
 return [p[0]+u*q[3]+v*q[6],p[1]+u*q[4]+v*q[7],p[2]+u*q[5]+v*q[8]];
}
function panelRoot(k,n,tip,row){
 const [a,b]=shape.parts.spans[k],bent=k===7;
 const strand=[];
 for(let age=0;age<=17;age++){
  const stamp=n-age;
  const weight=smooth01((stamp-a+6)/9)*(1.-smooth01((stamp-b+1)/6));
  if(!weight)continue;
  const phase=.32*stamp+2.1*k;
  const p=released(k,stamp,bent?-.19:-.22,(bent?.28:.42)+.065*Math.sin(phase));
  const h=p[2]-tip[2]+.064*age;
  const curl=smooth01((h+3.)/12.),growth=smooth01(age/9);
  const r=weight*(2.32+1.34*growth+.28*Math.sin(phase))* (1.-smooth01((h-10.)/9.));
  const x=p[0]+curl*(tip[0]+row[0]-p[0])+.38*growth*Math.sin(phase);
  const y=p[1]+curl*(tip[1]+row[1]-p[1])+.41*growth*Math.cos(phase);
  puff(x,y,tip[2]+h,r,strand);
  puff(x+.71*r*Math.cos(phase),y+.69*r*Math.sin(phase),tip[2]+h+.51,r*.72);
 }
}
// K, L and M have narrow lit edges. Deposit the denser material inside
// the measured sections, with a small, widening roll behind the glint.
function tipWakes(n){
 const trails=shape.parts?.tipTrails;
 if(!trails||n<219||n>341)return;
 for(let k=10;k<=12;k++){
  const [a,b]=shape.parts.spans[k];
  if(n<a||n>b+32)continue;
  const j=Math.min(n,b),row=trails[k-10][j-a],tip=dustEdge(k,j);
  const length=k===11?16:k===12?22:28,strand=[];
  for(let age=0;age<=32;age++){
   const stamp=n-age;
   if(stamp>b||stamp<a)continue;
   const p=dustEdge(k,stamp),h=p[2]-tip[2]+.046*age;
   if(h<0||h>length+8)continue;
   const level=clamp(h*.5,1,14),bin=Math.min(12,Math.floor(level)-1)*4;
   const f=level-1-bin/4;
   const section=l=>row[bin+l]+f*(row[bin+l+4]-row[bin+l]);
   const phase=.47*stamp+1.32*k+.14*age;
   const fit=.88*smooth01(h/5.)*(1.-smooth01((n-b)/14.));
   const turn=smooth01(age/13);
   const x=p[0]+fit*(section(0)-p[0])+turn*.52*Math.cos(phase);
   const y=p[1]+fit*(section(1)-p[1])-1.1+turn*.61*Math.sin(phase);
   const r=(2.23+1.65*turn+.33*Math.sin(phase)+.35*section(3))*
    smooth01((stamp-a)/6.)*smooth01((b-stamp)/5.)*smooth01((age+.9)/4.)*
    (1.-smooth01((h-length+5.)/13.))*(1.-smooth01((age-20)/12));
   puff(x,y,p[2]+.046*age,r,strand);
  }
 }
}
// The short west end peels away beneath the overhanging roll in
// WCBS 36. Earlier deposits spread beyond the edge, then slow down
// while the end continues down. Width and depth are estimates.
function westOverhang(n){
 if(n<147||n>=306)return;
 const saved=freeTip;
 freeTip=true;
 const crest=[],rim=[];
 for(let j=145;j<=Math.min(n,225);j++){
  const age=n-j;
  const birth=smooth01((j-145)/12)*(1.-smooth01((j-190)/35));
  const fill=smooth01(age/15),fade=(1.-smooth01((age-90)/45))*(1.-smooth01((n-268)/38));
  const strength=birth*fill*fade;
  if(!strength)continue;
  const {p,x}=southFace(3,j),prev=southFace(3,j-1).p;
  const drift=-46*Math.expm1(-age/46);
  const phase=.34*j+.058*age;
  const curl=smooth01((j-155)/14)*(1.-smooth01((j-170)/12));
  const spread=8.5+4.2*curl;
  const X=p[0]+(p[0]-prev[0])*drift-x[0]*8.3-(5.6+3.6*smooth01((age-16)/24))*curl*fill+(3.1+3.8*(1.-smooth01((j-154)/13)))*fill;
  const Y=p[1]+(p[1]-prev[1])*drift-x[1]*8.3+3.8*curl*fill;
  const Z=p[2]-x[2]*8.3*(1.-fill)+(p[2]-prev[2])*(-3.5*Math.expm1(-age/3.5))+.026*age-.00041*age*age;
  const r=strength*spread*(1.+.09*Math.sin(phase));
  puff(X,Y,Z,r,crest);
  puff(X+2.6,Y-7.-1.6*Math.cos(phase),Z-2.9,r*.78,rim);
  if(j%3===0)puff(X-.77*r,Y+.38*r*Math.cos(phase),Z+.54*r*Math.sin(phase),r*.27);
 }
 // A much smaller edge turns upward above the main crown in WCBS.
 const w=smooth01((n-172)/26)*(1.-smooth01((n-220)/31));
 if(w>0){
  const [x,y,z]=knot([[172,-33,22,357],[197,-39,25,355],[211,-42,26,348],
   [229,-46,28,339],[251,-50,26,323]],n);
  const strand=[];
  for(let j=0;j<=11;j++){
   const u=1.-(1.-j/11)*w,r=w*(2.72+6.7*u);
   puff(x+19*u,y-11*u,z-28*u-.85*Math.sin(.1*n+j),r,strand);
  }
 }
 freeTip=saved;
}

function southTrails(n){
 if(n<160||n>southTips[0].contact+102)return;
 // Independent falling ends in the southern and northeastern views.
 // Release dust from fixed places on the turning face. The outer wing is
 // nearly level, the centre return is rounded, the inner one falls steeply.
 const saved=freeTip;
 freeTip=true;
 for(let i=0;i<southTips.length;i++){
  const q=southTips[i],strands=[[],[],[]];
  const start=q.start+29;
  if(n<start||n>q.contact+102)continue;
  for(let age=Math.max(0,n-Math.floor(q.contact));age<=102;age++){
   const stamp=n-age;
   if(stamp<start)break;
   const {p,x,y}=southFace(i,stamp);
   const fill=smooth01(age/(i===2?16.:i===1?14.:23.)),join=smooth01((age-19.)/50.);
   const billow=.254*stamp+.087*age+1.7*i;
   // The speed of the new deposits is small compared with the leading
   // plate. The upper, older material curls in and joins the common bank.
   const strength=smooth01((stamp-start)/21)*(.70+.30*smooth01((stamp-q.first+25)/26))*(1.-smooth01((age-75.)/27.));
   const r=strength*(2.76+1.09*smooth01(age/5)+fill*[6.4,8.43,4.67,6.72][i]+join*6.7)*
    (1.+fill*(.105*Math.sin(billow)+.054*Math.cos(billow*1.61)));
   const roll=fill*(1.-.51*join),phase=billow*.81;
   const behind=smooth01(age/13.)*(1.-fill);
   const fall=Math.max(0,age-19.)/30.;
   const lip=smooth01(age/6.)*(1.-smooth01((age-23.)/34.));
   const u=p[0]+.32+age*.018+join*(i===3?7.:i===0?8.5:27.)+fill*2.3+[5.8,-2.36,.4,2.4][i]*behind+
    1.57*roll*Math.cos(phase)+[0.,-4.72,2.83,1.6][i]*lip;
   const v=p[1]-.039*age+1.9*fill*Math.cos(billow)-fill*(i===2?0.:i===3?6.:i===1?5.6:4.1);
   const h=p[2]+3.44+.032*age-4.23*fall*fall+.46*behind;
   for(let j=0;j<3;j++){
    const along=(j-1)*(.396*q.width+fill*(i===0?3.4:2.1));
    const across=(j===1?-.34:.29)*q.depth+fill*2.4*Math.sin(billow+j);
    const spread=(j===1?1.:.85)+.065*fill*Math.cos(phase+j);
    puff(u+along*x[0]+across*y[0],v+along*x[1]+across*y[1],
     h+along*x[2]+1.53*fill*Math.cos(billow+j),r*spread,strands[j]);
   }
   if(i===3){
    const spill=smooth01(age/9.);
    puff(u+5.8*spill,v-12.1*spill,h+.6,r*1.08*spill);
    puff(u+8.1*spill,v-18.3*spill,h-1.,r*.87*spill);
   }
   if(i<2){
    const spill=smooth01(age/13.);
    puff(u+5.4*spill,v-8.6*spill,h+.8+.17*r*Math.sin(phase),r*.91*spill);
    if(i===1){
     // Part of the inner return entrains the slower bank on its way
     // down. Carry it inward behind the turning edge, with a short
     // stagger between neighbouring strips.
     const mix=smooth01((age-2.)/16.)*smooth01((stamp-238.)/29.);
     const g=Math.sin(billow*.87),hump=1.6+1.64*g;
     if(mix>0.){
      puff(u+(9.+.8*g)*mix,v-3.9*mix,h+hump,r*(.93+.1*g)*mix);
      puff(u+(18.+1.08*g)*mix,v-7.1*mix,h-1.7,r*(.88+.11*Math.cos(phase))*mix);
     }
     const arch=spill*(1.-smooth01((age-37.)/21.));
     puff(u-6.77*arch,v+1.2*arch,h+.52*r,r*.82*arch);
    }
   }
  }
 }
 freeTip=saved;
}
// Broad turning rim. Follow individual strips on the folded face, then
// convect the shed material. The oldest rolls disperse into the main
// volume while the near wake retains the broken line of the wide edge.
function turningWake(n){
 if(n<195||n>FieldParts.lipHit+110)return;
 const saved=freeTip;
 freeTip=true;
 const streams=Array.from({length:8},()=>[]);
 for(let age=Math.max(0,n-Math.floor(FieldParts.lipHit));age<=110;age+=2){
  const stamp=n-age;
  if(stamp<195)break;
  const q=FieldParts.lipPose(stamp),fill=smooth01(age/23),mix=smooth01((age-21)/58);
  const rise=1.-Math.exp(-age/14),wind=(age/30)**2;
  const strength=smooth01((stamp-195)/27)*(1.-smooth01((age-74)/36));
  for(let j=0;j<streams.length;j++){
   const u=(j-3.5)*4.25,theta=.156*stamp+1.92*j+.061*age;
   const [x,y,z]=FieldParts.lipPoint(q,u,1.32+1.17*(j%3),.34);
   const r=(2.44+1.56*rise+3.75*fill+5.07*mix)*strength*(1.+(.058+.133*fill)*Math.cos(theta)+.06*Math.sin(theta*2.1+j));
   // Carry less downward momentum than the moving solid. The young
   // rolls lift from the back of each rib, then broaden as they turn.
   const d=fill*(.52+.48*rise);
   puff(x+rise*(.85*Math.sin(theta)-1.3)+2.22*d*Math.cos(theta+.43)+8.7*mix,
        y-.07*age+rise*(2.6+.63*Math.sin(theta))+d*(2.82*Math.sin(theta+.55)-6.5*mix),
        z+2.68-.27*age*rise-1.38*wind*smooth01((age-10)/47.)+d*1.55*Math.cos(theta-.91),r,streams[j]);
  }
 }
 freeTip=saved;
}
// CBS and Air 11 see a narrow, dark piece below the north puff.
// Keep the earlier puff at its own measured outlet. The connection to
// B before it clears the dust is uncertain. Once clear, the material
// comes off both shoulders and rolls back into a shared, wider wake.
function stripWake(n){
 if(n<177||n>=456)return;
 const saved=freeTip;
 freeTip=true;
 const lines=[[],[],[]];
 for(let age=0;age<=99;age+=2){
  const stamp=n-age;
  if(stamp<177)break;
  const {p,x,y}=FieldParts.basis(shape.parts,stamp,1);
  if(p[2]<1.3)continue;
  const phase=stamp*.239+age*.037,spin=1.-Math.exp(-age/18.);
  const growth=smooth01(age/29.),fold=smooth01((age-18.)/47.);
  const gain=smooth01((stamp-177)/15.)*(1.-smooth01((age-68.)/31.));
  const spread=(1.56+1.03*spin+2.94*growth+2.86*fold)*gain;
  for(let j=0;j<3;j++){
   const a=phase+2.*j,u=(j-1)*1.83+1.15*Math.max(0,x[2]);
   const v=(j===1?.53:-.44);
   const rise=1.63+.6*Math.abs(x[2]);
   puff(p[0]+u*x[0]+v*y[0]+spin*(.061*age+1.5*Math.cos(a)),
        p[1]+u*x[1]+v*y[1]+spin*(1.22*Math.sin(a)-.096*age),
        p[2]+u*x[2]+v*y[2]+rise+spin*(.76*Math.cos(.93*a)-.21*age),
        spread*(.92+.14*Math.sin(a)+.054*Math.cos(1.72*phase+j)),lines[j]);
  }
 }
 freeTip=saved;
}
function nearTrails(n){
 const bulk=shape.parts?.nearWakes;
 if(!bulk||n<195||n>405)return;
 for(const i of [0,1]){
  const k=6+i,[a,b]=shape.parts.spans[k],j=clamp(n,a,b);
  const time=smooth01((n-a+29)/32)*(1.-smooth01((n-b-4)/57));
  if(time<.01)continue;
  const tip=dustEdge(k,n),row=bulk[i][j-a];
  panelRoot(k,n,tip,row);
  const age=smooth01((n-b)/54),step=i?3.5:1.15;
  const weight=smooth01((n-a+15)/16)*(1.-age);
  const v=shape.parts.frames[j-shape.parts.lo][k][0];
  for(let h=step;h<100;h+=1.57){
   const u=clamp((h-6.)*.25,0,9),q=Math.min(8,Math.floor(u)),s=u-q;
   const val=l=>row[4*q+l]*(1.-s)+row[4*q+l+4]*s;
   const old=h/(i?1.57:1.68);
   const p=dustAt(shape.parts,k,n-old);
   const lift=wakeRise(tip[2],h,n,42.);
   const growth=smooth01((lift-30.)/51.);
   const fit=weight*(1.-smooth01((h-39.)/39.))*(.72+.28*val(3));
   const angle=.136*(n-old)+.29*old+i*2.6;
   const rim=smooth01((h-step)/11.);
   const r0=val(2)*(.69+.23*rim)*(1.+.09*Math.sin(angle));
   const r=time*(r0+(i?6.1:5.25)*growth)*(.68+.32*smooth01((h-step)/4.3))*
    (1.-smooth01((h-72.)/28.))*(1.+.45*age);
   if(r<minimumRadius)continue;
   let x=p[0]+(i?3.75:1.68)+.027*old,y=p[1]+(i?1.59:-.37)+.043*old;
   x+=(tip[0]+val(0)-x)*fit;
   y+=(tip[1]+val(1)-y)*fit;
   const z=tip[2]+lift-1.48*growth;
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
// Fit its turn in space from 12 transverse sections.
let gridWeight=0;
function gridWake(n,slot){
 const bulk=shape.parts?.nearWakes?.[2];
 if(!bulk||!gridWeight)return;
 const [a,b]=shape.parts.spans[8],m=clamp(n,a,b);
 const row=bulk[m-a];
 const [X,Y,Z]=slot;
 const late=smooth01((n-297)/58),rise=smooth01((n-215)/32);
 const shapeWeight=gridWeight*(1.-.55*late);
 for(let h=2;h<109;h+=1.53){
  const v=clamp((h-9.)*.25,0,11),i=Math.min(10,Math.floor(v)),f=v-i;
  const section=k=>row[4*i+k]*(1-f)+row[4*i+k+4]*f;
  const lift=wakeRise(Z,h,n,53.);
  const crest=smooth01((lift-35.)/57.),release=smooth01((h-49.)/38.);
  const blend=smooth01((h-3)/12.),toe=smooth01((h-4.)/8.);
  const wave=.111*n+.104*h;
  const live=shapeWeight*(1-smooth01((h-78.)/31.));
  // The glint curves into the torn end. Keep the long lower slot open.
  const x0=X+section(0)-2.5*(1.-blend)+release*(1.73*Math.sin(wave)-7.);
  const y0=Y+section(1)-2.65*(1.-blend)-release*(h-49.)*.32;
  const r0=section(2)*(.69+.35*toe)*(.82+.18*section(3))+.3;
  const z=Z+lift-.82*crest;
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
   const age=Math.round((h-2.)/1.6);
   const [x1,y1,z1]=released(8,n-age,u/32,w/18);
   const start=[3.87,1.85,-.16,-.45][k]+.81*Math.sin(.085*n+k)+late*2.3;
   const step=smooth01((h-start+1.4)/5.6);
   if(step<.055)continue;
   const reach=(30.5+4.1*blend+7.7*crest)*fraction;
   const weight=smooth01((h-start)/28.);
   let x=x1+weight*(x0-reach-x1)+bend;
   let y=y1+weight*(y0-5.21-.39*reach-y1)-.64+1.3*Math.cos(phi*.73);
   let r=(3.7+1.37*blend+6.83*crest)*step*live*(1.+.117*bend);
   if(k===3)r*=.78+.17*rise;
   const lag=1.-smooth01((h-2.)/21.);
   const height=z+lag*(z1+1.4+.12*age-z);
   puff(x,y,height,r);
   puff(x+.52*r*Math.cos(phi),y+.71*r,height+1.28*Math.sin(phi),r*(.54+.093*Math.cos(1.75*phi)))
  }
 }
}
// The observed boundary contributes a separate narrow ridge. Its
// neighbours keep their original paths even where the silhouettes overlap.
function lowerRim(n){
 const a=curtainProfile(shape.parts?.opening);
 if(!a||n<a.first-24||n>a.last+38)return;
 const fit={row:a.rows[clamp(n,a.first,a.last)-a.first],p:a.P,z:shape.bands[n][1],
  fade:smooth01((n-a.first+24)/29)*(1.-smooth01((n-a.last+5)/43))};
 const {row,p,z,fade}=fit;
 for(let m=0;m<row.length;m++){
  const u=2*m-32,phase=.32*u+.092*n;
  const gain=fade*smooth01((u+32)/9)*(1.-smooth01((u-43)/14));
  if(gain<.065)continue;
  const lng=Math.sin(phase*.37);
  const high=rimCorner(n);
  const carried=high-1.5-20.5*(1.-smooth01((u+35)/54))-14.*(1.-smooth01((u+26)/22));
  const edge=z+row[m];
  // The highest visible part of the façade stays behind the streaks.
  // The north photo resolves this step about three floors above the
  // old apparent edge. Later the separation is larger at the left grid.
  const step=smooth01((n-163.)/62.)*(1.-smooth01((n-302.)/48.));
  const rise=step*(10.4+15.7*smooth01((n-248.)/49.))*
    (1.-smooth01((Math.abs(u+3.)-17.)/27.));
  const low=edge+(carried-edge)*smooth01((n-273)/39)-.9+1.56*Math.sin(phase)+1.2*Math.cos(.671*phase)+rise;
  const away=clamp((u-25)/22,0,1);
  for(let j=0;j<3;j++){
   const age=j*.56;
   const depth=11.5+6.*lng-17.*away+j*(5.+4.*Math.sin(.43*phase))-step*(3.+3.7*j);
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
// Only the jet volume needs sub-metre roots. The falling field has
// its own sample threshold and never receives a jet as a control point.
let minimumRadius=.72;
let softEntry=0;
// The descending sheet is sampled separately as it clears the denser
// plume. Its old leading ridges broaden while their opacity falls.
let entrainment=0;
// The leading edges on opposite sides of the north face are independent.
// Fit the *body* behind them in three dimensions. Distances and radii are
// changed here, before construction of the volume, never in screen space.
let narrowFront=0,upperWaist=0,freeTip=false,lipCeiling=0;
const excess=(d,w)=>d<=-w?0:d>=w?d:(d+w)*(d+w)/(4*w);
function rimReference(frame){
 return knot([[272,312],[310,292],[352,272],[380,260],[420,247],[465,225],[498,212],[540,191],[570,168],[604,153],[675,122],[709,115]],frame)[0];
}
function adjustRoll(x,y,z,r){
 const n=frameIndex;
 if(narrowFront>0&&y+r>14&&z+r>105&&z-r<325){
  const h=lipCeiling-z;
  const fade=narrowFront*smooth01((y+r-14)/51)*smooth01((z+r-105)/72)*(1-smooth01((z-r-282)/43));
  // Transverse supports of the two overhangs follow the opposing skylines.
  const u=-.58335*x+.81222*y;
  const v=.6836*x+.7298*y;
  if(u+r>45){
   let limit=77.+.56*h-5.1*smooth01((n-324)/60.);
   limit-=excess(limit-105.5,12.);
   limit-=.34*excess(8-h,11.);
   const shift=fade*excess(u+1.09*r-limit,10.);
   x+=.58335*shift;y-=.81222*shift;
  }
  if(v+r>47){
   let limit=92.+.45*h+10.*smooth01((n-366)/65.);
   limit-=excess(limit-106.-13.*smooth01((n-380)/65.),10.);
   limit-=.37*excess(5.-h,10.);
   const shift=fade*excess(.6836*x+.7298*y+1.03*r-limit,12.);
   x-=.6836*shift;y-=.7298*shift;
  }
  const cap=(1.-smooth01((Math.abs(u-32.)-8)/31.))*smooth01((y-12.)/28.)*fade;
  z-=cap*excess(z+r-lipCeiling-6.,9.);
 }
 // On the receding side the upper rim leans in, while the lower
 // edge spreads. Move the centres before sampling the swept volume.
 if(earlyRoll>0&&emittingFall&&x-r< -15.&&z+r>235.){
  const u=-.91745*x+.39783*y;
  const v=.39783*x+.91745*y;
  const high=z-earlyHeight;
  const above=excess(high-2.,9.);
  const below=excess(-high-14.,10.);
  const limit=earlyWidth-.009*above*above-.0138*below*below;
  const fade=earlyRoll*smooth01((u+r-30.)/21.)*smooth01((v+r+42.)/36.)*
   smooth01((z+r-235.)/34.)*(1.-smooth01((z-r-379.)/20.));
  const shift=fade*Math.min(23.,excess(u+1.08*r-limit,9.));
  x+=.91745*shift;y-=.39783*shift;
  z+=fade*(1.-smooth01((high+18.)/17.))*Math.min(7.,excess(-high-25.,8.)*.4);
 }
 // A lower connecting crest opens between the two northern shoulders.
 // Let each small foreground branch keep its own direction and depth.
 if(saddle>0&&y+r>11.&&z+r>lipCeiling-11.&&z-r<lipCeiling+46.){
  const off=Math.abs(.958*x+.285*y-19.4);
  const gap=saddle*(1.-smooth01((off-.53*r)/21.))*smooth01((y+r-11.)/23.)*
   (1.-smooth01((z-lipCeiling-14.)/32.));
  const drop=gap*Math.min(22.,excess(z+r-lipCeiling+11.3,9.));
  z-=drop;
 }

 // The west side falls behind the smaller, lit northern roll. Carry
 // the top of each strand down with its underlying bank. Keep its
 // radius intact so the visible profile remains rounded as it turns.
 if(reachOfRoll>0&&emittingFall&&x-r< -16.){
  const dx=x-rollCentre[0],dy=y-rollCentre[1],dz=z-rollCentre[2];
  const west=smooth01((9.-dx+.25*r)/36.);
  const head=smooth01((dz+.4*r+92.)/73.)*(1.-smooth01((dz-18.)/34.));
  const far=1.-smooth01((dy-13.)/65.);
  const depth=7.+10.*smooth01((-dx-.24*dy)/35.);
  z-=reachOfRoll*head*west*far*depth;
 }
 if(upperWaist>0&&x+r>16&&z+r>95&&z-r<390){
  const q=.91745*x-.39783*y;
  const vertical=smooth01((z+r-95)/91)*(1.-smooth01((z-r-313)/77));
  const east=upperWaist*smooth01((q+r-54.)/56.)*vertical;
  const border=waistAt(z);
  const d=excess(q+r*1.08-border,12.)*east;
  const squeeze=Math.min(.29*r,.19*d);
  const offset=d-squeeze;
  x-=.91745*offset;y+=.39783*offset;r-=squeeze;
  if(brightPower>0&&!emittingFall&&x+r>70.&&z+r>213.&&z-r<359.){
   const [x0,y0]=spineAt(brightLine,z);
   const v=Math.abs(y-y0);
   const gain=brightPower*(.73+.27*smooth01((n-383)/51.))*smooth01((z+r-213.)/43.)*(1.-smooth01((z-r-310.)/49.))*
    (1.-smooth01((v-30.)/51.));
   // Recess the larger rolls that wrap around the bright margin.
   const limit=x0-.34*v-3.7+smooth01((z-296)/37.)*12.;
   const push=excess(x+1.1*r-limit,9.)*gain;
   const edge=Math.min(.25*r,.19*push);
   x-=push-edge;r-=edge;
  }
 }
 return [x,y,z,r];
}
// A slanted lower contour continuing into the broad upper plume.
let waistLevel,brightLine,brightPower=0;
function waistAt(z){
 const h=clamp((z-180.)/35.,0,4.999);
 const i=Math.floor(h);
 return waistLevel[i]+(waistLevel[i+1]-waistLevel[i])*(h-i);
}
let crestLag=0,earlyRoll=0,earlyWidth=0,earlyHeight=0,saddle=0;
let reachOfRoll=0,rollCentre;
function prepareRolls(frame,original){
 // The rise in Sauret passes from one peak to the next. Keep the
 // wider supporting bank below those peaks while they separate.
 crestLag=original?0:crestOffset(frame);
 earlyRoll=original?0:smooth01((frame-79)/30)*(1.-smooth01((frame-182)/45));
 if(earlyRoll)[earlyWidth,earlyHeight]=knot([[79,49,372],[111,55.,351.],[135,57.,339.],[157,62.,324.],[176,69.,309.],[202,78.,293],[227,93.,261]],frame);
 saddle=original?0:smooth01((frame-310)/43)*(1.-smooth01((frame-457)/62));
 narrowFront=original?0:smooth01((frame-270)/49)*(1.-smooth01((frame-455)/128));
 upperWaist=original?0:smooth01((frame-323)/91);
 if(narrowFront)lipCeiling=rimReference(frame);
 reachOfRoll=original?0:smooth01((frame-316)/41)*(1.-smooth01((frame-460)/95));
 if(reachOfRoll)rollCentre=knot(rightRoll,frame);
 brightPower=original?0:rimPower(frame);
 if(brightPower>0)brightLine=knot(litSpine,frame);
 if(upperWaist){
  waistLevel=knot([
   [323,104,104,105,107,110,124],
   [390,95,96,103,111,115,125],
   [426,92,96,103,108,118,131],
   [480,92,97,105,117,129,142],
   [535,94,102,110,127,146,164],
   [599,100,100,111,133,152,171],
   [685,102,100,107,128,157,178],
   [746,104,101,111,132,162,182],
   [836,118,117,122,143,172,195],
   [931,130,130,139,155,183,210],
   [1042,136,141,153,172,202,233]
  ],frame);
 }
}

// The tilted grid in the west, street and north views has a long face.
// Release a sheet from the bent rails at their past positions. The narrow
// streaks between the dense folds use this same plane in render.js.
function wideWake(frame){
 const parts=shape.parts;
 if(!parts||frame<163||frame>501)return;
 const saved=freeTip;
 freeTip=true;
 const column=Array.from({length:9},()=>[]);
 const on=163;
 for(let age=0;age<=94;age++){
  const stamp=frame-age;
  if(stamp<on)break;
  const {p,x,y,z}=FieldParts.basis(parts,stamp,9);
  const fill=smooth01(age/26.),turn=smooth01((age-27.)/51.);
  const exhaust=smooth01((stamp-on)/21.)*smooth01((p[2]-4.)/11.);
  if(!exhaust)continue;
  const grow=(1.-smooth01((age-70.)/24.))*exhaust;
  const dt=age/30.;
  const mix=1.-Math.exp(-.68*dt);
  for(let i=0;i<9;i++){
   const u=-15.+4.34*i,a=Math.max(0.,-u-7.3);
   const w=.213*stamp+2.45*i+1.74*dt,swirl=1.04*dt-1.42*i;
   const v=6.65+a*a*.096+1.13*Math.cos(.89*i)+.36*Math.sin(w);
   const d=-.52-.055*u+.45*Math.cos(1.6*i);
   const spread=.52+.48*Math.sin(i*1.72+.6);
   const r=(2.69+fill*(4.3+2.97*spread)+turn*6.4)*grow*
    (.94+.085*Math.sin(w)+.046*Math.cos(2.13*swirl));
   const X=p[0]+u*x[0]+v*y[0]+d*z[0]+mix*(3.7*Math.sin(w)+.24*u)+12.*turn;
   const Y=p[1]+u*x[1]+v*y[1]+d*z[1]+mix*(4.24*Math.cos(.72*w)-3.87+3.1*Math.sin(swirl));
   const Z=p[2]+u*x[2]+v*y[2]+d*z[2]+1.15-3.52*mix-1.42*dt*dt+fill*1.45*Math.sin(w);
   puff(X,Y,Z,r,column[i]);
   if(i%2===0){
    const head=smooth01(age/9.);
    puff(X+.43*r*Math.cos(w),Y+head*r*(.82+.28*Math.cos(swirl)),Z+.33*r*Math.sin(swirl),r*(.51+.23*spread)*head)
   }
  }
 }
 freeTip=saved;
}

function bankPuff(x,y,z,r,previous){
 puff(x,y,z,r,previous,true);
}
function puff(x,y,z,r,previous=null,bank=!freeTip){
 if(probing)return;
 // Emission is deliberately independent of all visibility tests. In
 // particular, a track or wake crossing the front must never steer or
 // resize another branch of the cloud to keep that object exposed.
 if(emittingFall&&frameIndex>420){
  const t=(frameIndex-420)/30;
  // Only the falling front descends. The upper lobes keep their own poses.
  z-=fallingBy;
  x*=expansion;y*=expansion;
  if(bodyFit){
   // Keep the descending branches in the same signed field as the
   // ground front. They expand and settle into it under their own motion.
   const late=Math.max(0,t-1.1);
   z-=1.34*late*late;
   r+=entrainment*(.096*r+2.45*smooth01(r/2.7));
  }else r*=1.-smooth01((t-2.96)/3.05);
 }
 if(r<minimumRadius||z+r<3||z-r>422){
  if(previous)previous.length=0;
  return
 }
 if(bodyFit&&emittingFall&&z-r<365.&&z+r>190.){
  // Move the swept sections themselves. The lower contour is shared
  // by all cameras, by the depth test and by the shadow probes.
  const rim=frontPhase*smooth01((y+39)/48)*(1.-smooth01((Math.abs(x)-64)/30));
  if(rim>0){
   const edge=floorAt(x,y)+8.*smooth01((y-18.)/32.)*(1.-smooth01((Math.abs(x)-17.)/22.));
   const rise=excess(edge-z+r,6.)*rim;
   z+=rise*.84;
   r-=Math.min(r*.24,.16*rise);
  }
 }
 // Leave the lower outline of the west overhang above the first
 // short and high streams. The outboard head remains below the shade.
 if(bodyFit&&bank&&frameIndex>84&&frameIndex<157&&x-r< -26&&z-r<339&&z+r>305){
  const phase=smooth01((frameIndex-84)/23)*(1.-smooth01((frameIndex-128)/29));
  const corner=smooth01((-x+r-26)/14)*smooth01((y+r-3)/17)*(1.-smooth01((y-r-32)/14));
  const edge=329.-.38*(frameIndex-117);
  const rise=Math.min(8.,excess(edge-z+r,4.))*phase*corner;
  z+=.83*rise;r-=Math.min(.13*r,.17*rise)
 }
 if(crestLag&&!freeTip&&z+r>347.&&y+r>18.){
  const high=smooth01((z+r-347.)/26.)*smooth01((y+r-18.)/19.);
  const north=1.-smooth01((Math.abs(x)-18.)/26.);
  z-=high*crestLag*north;
 }
 if(!freeTip&&(narrowFront>0||upperWaist>0||earlyRoll>0)){
  [x,y,z,r]=adjustRoll(x,y,z,r);
 }
 // In the two west aerial views the bank lags the protruding tips
 // before it spreads out under the hook. Only the bank sits farther
 // back. Released parcels and the trajectories keep their own depth.
 if(bank&&narrowFront&&frameIndex>320&&frameIndex<399&&y+r>72.){
  const inset=smooth01((frameIndex-320)/33)*(1.-smooth01((frameIndex-376)/26));
  const shoulder=smooth01((y+r-72)/23.)*smooth01((z+r-122.)/60.)*(1.-smooth01((z-r-244.)/26.));
  y-=inset*shoulder*(5.+5.*smooth01((z-205)/27));
 }
 x/=gridScale;y/=gridScale;
 if(emit){
  emit(x,y,z,r,previous?.length?previous:null,softEntry)
 }else{
  r=denseRadius(r,softEntry);
  // The software sampler mirrors the swept radius to sub-voxel accuracy.
  if(previous?.length){
   const [u,v,h,w]=previous;
   const count=Math.ceil(Math.hypot(u-x,v-y,h-z)/pitch*1.5);
   for(let i=1;i<count;i++){
    const a=i/count;
    stamp(x+(u-x)*a,y+(v-y)*a,z+(h-z)*a,r+(w-r)*a)
   }
  }
  stamp(x,y,z,r)
 }
 if(previous){
  previous[0]=x;previous[1]=y;previous[2]=z;previous[3]=r
 }
}
function stamp(x,y,z,r){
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
// The earlier two wall puffs were visual estimates. Keep them confined
// to the 13:52 comparison so they cannot double the fitted jet tips.
const originalPuffs=[
 [[4.47,-7,31,269,.45],[4.77,-7,35,268,2.55],[5.16,-7,39,266.5,3.8],[5.57,-7,43,264,5.3],[6.08,-6,46,259,6.4],[6.6,-5,49,250,6]],
 [[4.48,-31,27,269,.4],[4.77,-36,27,268,2.3],[5.16,-40,27,267,3.7],[5.62,-44,28,264,4.8],[6.1,-47,28,258,5.3],[6.56,-49,29,249,6]]
]
// Keep the measured wake, early drape and small jets as independent
// surfaces in the same field as the original multi-view branches.
const front=shape.parts?.early,flow=shape.parts?.jets,wakeA=shape.parts?.frameWake;
// Two narrow bright edges can be followed beside the open frame.
// Interpolate the moving horizontal sections at 3 m height intervals.
// Material caught in the open frame. The lower chord remains visible
// in the west and aerial views after the openings lose contrast. Emit
// into the volume along the falling basis, keeping the bottom edge clear.
// Follow each older sample for its own lifetime so the wake can spread
// through the openings and drift after the frame has gone behind a roof.
function frameMist(n){
 if(!diffuse||n<=216)return;
 const {frames,lo,spans}=shape.parts,last=spans[0][1];
 if(n>=last+69)return;
 for(let j=Math.min(last,n);j>Math.max(n-69,216);j--){
  const a=(n-j)/30,run=smooth01((j-216)/25),fold=smooth01((j-236)/24);
  const gain=run*(1.-smooth01((j-last+18)/18))*(1.-smooth01(a/2.3));
  if(!gain)continue;
  const q=frames[j-lo][0][0],spin=(j-212)*.084;
  const loft=3.6*a+2.1*a*a;
  for(let k=0;k<4;k++){
   const b=.035+.256*k,th=spin+.93*k+a*.9;
   const g=fold+(1.-fold)*(.68+.10*k);
   const h=.29+.05*Math.cos(th)+.10*b;
   const w=4.6+1.37*fold+.22*k+2.39*a;
   const x=q[0]+b*q[3]+h*q[6]-1.85+.93*Math.sin(th)+a*.9;
   const y=q[1]+b*q[4]+h*q[7]+1.71+1.03*Math.cos(th*.86)+a*1.76;
   const z=q[2]+b*q[5]+h*q[8]-loft;
   const density=g*gain/(1.+1.54*a);
   diffuse(x,y,z,w,.97*density);
   const upper=smooth01((j-239)/18);
   if(upper){
    // As the ribs turn edge-on, the near edge of the return rolls
    // behind the material caught by the cross pieces.
    diffuse(x+.53*q[6]-1.5,y+.53*q[7]+.78,z+.53*q[8],w*1.14,.96*density*upper);
    diffuse(x-.86,y+.84,z+.39*q[8],w*1.15,.91*density*upper);
   }
  }
 }
}
function frameTrails(n,sections){
 if(!wakeA||n<=112||n>=300)return;
 const {lo,frames,spans}=shape.parts;
 const frameEnd=frames[clamp(n,...spans[0])-lo][0][0];
 const {first,last,paths}=wakeA;
 const idx=clamp(n,first,last)-first;
 const gain=smooth01((n-112)/12)*(1.-smooth01((n-261)/39));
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
 const fade=smooth01((n-113)/9)*(1.-smooth01((n-253)/47));
 const length=Math.hypot(frameEnd[6],frameEnd[7],frameEnd[8]);
 if(fade>0.)for(let i=0;i<=21;i++){
  const u=i*.05,k=clamp(Math.floor(u*4.),0,3),f=clamp(u*4.-k,0.,1.);
  const a=u*11.84+n*.095;
  const first=edge[k]+(edge[k+1]-edge[k])*f;
  const wave=Math.sin(a+.78*Math.cos(u*6.-n*.127));
  const t=smooth01((n-177)/53.);
  const open=smooth01((n-163)/29.);
  const reach=first*(.74+.26*open)+.026+.071*open+.24*t+.051*wave-.096*smooth01((n-213)/38);
  const width=(2.11+.48*wave+.3*Math.cos(a*2.3)+1.17*u)*fade;
  for(let h=0;h<=7;h++){
   const s=h/7,phi=a-s*4.15;
   const v=reach+width/length+s*(1.04-reach);
   const c=l=>frameEnd[l]+u*frameEnd[l+3]+v*frameEnd[l+6];
   const r=width*(.82+.47*s+.11*Math.sin(phi*2.1));
   const x=c(0)+s*.91*Math.cos(phi);
   const y=c(1)+.22+2.41*s+.54*Math.cos(phi);
   const z=c(2)+s*s*6.65-1.13*s*wave+.23*Math.sin(phi);
   puff(x,y,z,r);
   if(i%2===0&&h%2===1)puff(x+.17*r*Math.sin(phi),y+.88*r,z+.53*r*Math.cos(phi),.55*r)
  }
 }
}
let frontPhase=0,frontPrev,frontNext,frontMix,bodyFit=false;
function setFront(n){
 frontPhase=front?smooth01((n-76)/20)*(1.-smooth01((n-173)/43)):0;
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
  // The broad centre stays behind the leading folds on either side.
  // Follow the same recess with the backing surface and the swept tips.
  const middle=bodyFit?1.-smooth01((Math.abs(x0)-17.)/23.):0;
  const radius=r0*frontPhase*k*(1.-.34*middle);
  const depth=y0+3.17*Math.cos(s*27.+t)-west*(14.+.16*(n-96))-middle*(10.+3.*Math.sin(angle));
  const h=floorAt(x0,depth)+middle*(9.+2.8*Math.sin(s*20.+t));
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
// Window-scale relief on the observed edge. The camera constraints are
// on clusters. The individual bays and short trajectories are inferred.
// Read only the attached end of each stream during a timing probe.
// Never stamp a future exterior puff into the current field.
let probing=null,interiorFlow=null;
function sampleOutlets(n,record){
 probing=record;
 try{jets(n);supplementaryJets(n)}
 finally{probing=null}
}
function insideRow(face,u,height,x,y,z,r){
 if(probing)probing(JetInterior.rowKey(face,u,height),x,y,z,r);
}
// Integrate successive releases from a fixed recess. The older material
// keeps moving as the feed weakens and separates from the façade.
function westJet(n,track){
 const end=westRelease(n,track);
 if(!end[3])return;
 const radius=end[3],stop=end[4],age=n-track.first;
 const base=jetOrigins.westJet,reach=Math.abs(end[0]-base[0]);
 // A west-facing release below the overhang. The bright core is fitted
 // independently of the north puff. The flare and fading root are estimates.
 for(let j=0;j<(probing?1:3);j++){
  const line=[],arm=j===0?0:j===1?1:-1;
  for(let k=probing?28:0;k<=28;k++){
   const u=k/28.,s=(1.-stop)*u;
   const phase=.13*age-2.5*s+arm*1.7;
   const cap=1.-smooth01(s*reach/(1.5*radius));
   const x=end[0]+s*(base[0]-end[0]);
   const y=end[1]+s*(base[1]-end[1])+arm*(s*.61+.59*radius*cap)+.115*radius*Math.sin(phase)*(1.-s);
   // Follow the curvature of the measured path back from the head.
   // The release starts higher than the body of the later plume.
   const rise=Math.min(1.,age/7)*(1.-stop);
   const z=end[2]+s*(base[2]-end[2])+rise*s*(1.-s)*(2.8-1.2*s)+(.29*arm+.12*Math.sin(phase))*radius*(1.-s);
   // Round head, narrow feed. Keep the head spreading as it thins.
   const stem=(.73-.39*s)*(1.-stop*u);
   const r=radius*(stem+(.99-stem)*cap)*(j?.72:1.)*(1.+.073*Math.sin(phase*2.15));
   puff(x,y,z,r,line);
   if(probing)probing('westJet',...base,r*(1.-smooth01(stop/.044)));
  }
 }
}
// A travelling release along the west wall. One continuous
// arrival curve sets the order of all floors. The individual window scale
// streams are inferred within that front, not independently timed events.
function cornerWave(n,rows){
 if(!rows||n<142||n>312)return;
 cornerProfiles(n,rows,(idx,x,y,z,r,pulse,q,height,h,phase,mouth)=>{
  // Once the last feed ends, advect the remaining dust away from the mouth.
  const drift=smooth01((h-12.15)/11.);
  if(probing&&drift>0)return;
  for(let arm=-1;arm<=1;arm++){
   const line=[];
   for(let k=probing?18:0;k<=18;k++){
    const s=k/18,roll=phase+.23*h-4.61*s+.81*arm;
    const u=x+(westMouth-x)*s*(1.-.41*drift);
    const v=y+(q-y)*s+arm*(1.034*s+.53*r*(1.-s))+.21*r*Math.sin(roll)*(1.-s);
    // The discrete openings stay on the building. Once clear of the
    // wall the three shoulders spread and roll into neighbouring feeds.
    const spread=smooth01((1.-s)*r*.99);
    const p=z+(height-z)*s+spread*(.32*r*Math.cos(roll*1.43)+arm*.23*r)
     -r*(1.-s)*(.38+.22*Math.sin(phase+.19*h));
    const tip=1.-smooth01(s/.39);
    // A broad contact patch breaks up into folds over the first bays.
    // The heads still roll down under their own weight farther out.
    const contact=smooth01((s-.36)/.64);
    const scale=(1.+.147*Math.sin(roll*2.1))*(arm?.76:1.);
    const width=r*(.329+.55*(1.-s)+.19*tip+.34*spread+.39*contact+.24*drift)*scale;
    puff(u,v,p,width,line);
    if(probing)insideRow('W',v,height,u,v,p,mouth*.719*scale);
    if(k===0||k===3)puff(u+.24*r,v+.59*width*Math.sin(roll),p-.59*width*Math.cos(roll),width*.64);
   }
  }
 });
 for(const [onset,z,count,strength,speed] of rows){
  const dt=n-onset;
  if(dt< -17||dt>43)continue;
  for(let i=-3;i<count;i++){
   const {primary,slot,root,phase,fan,start}=westFeed(onset,z,i);
   const tr=slot/(primary?count:4),a=n-start;
   if(a<=0.)continue;
   const stream=speed*(primary?1.:.26)*(1.+.114*Math.sin(phase*1.42)-.08*tr+.11*fan);
   const pulse=12.4+1.52*Math.cos(phase*.83)-.98*tr+1.6*fan;
   const life=pulse+17.4-1.1*tr;
   if(a>=life)continue;
   const grow=smooth01(a/1.42);
   const drain=1.-smooth01((a-pulse-1.8)/(life-pulse-1.8));
   const tail=Math.max(a-pulse,0.);
   const width=strength*grow*drain*(primary?1.16:.46)*(1.-.18*tr);
   const line=[];
   const tipA=1.+.19*Math.cos(phase*2.04);
   const jetCount=13;
   for(let k=probing?jetCount:0;k<=jetCount;k++){
    const s=k/jetCount,travel=a*(1.-s)+tail*s;
    const off=travel*stream/(1.+.049*travel);
    const next=a-travel,flow=phase+.231*travel-.37*next;
    const lip=1.-smooth01(s/.45);
    const flare=smooth01(off/3.4);
    const drift=off*(.077-.149*tr+.061*Math.sin(phase))+.31*flare*Math.cos(flow);
    const bend=smooth01(off/13.);
    const tumble=Math.sin(.39*slot+.407*z+.21*a-.32*next);
    // Neighbouring feeds turn over together as their heads slow down.
    // Most of the downward drift occurs clear of the window mouths.
    const h=z+.051*off-.013*travel*travel+flare*(.34*Math.sin(flow)+.23*Math.cos(.47*off+phase))
     +bend*(1.06*tumble+.58*fan-(primary?1.48:.42)*smooth01(travel/12.));
    const u=root+drift,v=31.63+off+.34*(1.-smooth01(off/2.));
    const feed=1.-smooth01((next-pulse*.76)/(.24*pulse));
    const mouth=1.-smooth01(off/6.);
    const rad=width*feed*(.318+.66*mouth+.079*off+flare*(.23+.41*lip*tipA+(primary?.24:.1)*bend))*(1.+.14*Math.sin(2.76*flow));
    // The short feeds roll over the lower edge of the same west face.
    // The north-facing groups below have their own registered outlets.
    const x=-v,y=u;
    puff(x,y,h,rad,line);
    if(probing)insideRow('W',root,z,x,y,h,rad);
    if(k===0||k===2||k===4){
     // Roll the leading material into the next stream while retaining
     // narrow outlets and a separate advancing toe on each floor.
     const dx=rad*.76*Math.cos(flow),dz=rad*.93*Math.sin(flow);
     puff(x-dx,y+dz,h+dx,rad*.72);
     if(primary){
      const curl=rad*(.77+.38*tumble);
      puff(x+dx,y-dx,h-curl,rad*(.72+.13*tumble));
     }
    }
   }
  }
 }
}
function westFold(n){
 if(n<=206||n>=262)return;
 // Lagging material stays above the turning edge. Vary the cross-section
 // at the floor pitch as the fold runs past each row, without cutting
 // channels in the dense cloud or generating new outlet locations.
 const fade=smooth01((n-206)/7)*(1.-smooth01((n-246)/16));
 for(let j=0;j<=4;j++){
  const age=j*2.1;
  const [x,y,z,r]=knot(westReturn,n-age);
  const phase=(z-280.52)*Math.PI*2/3.81;
  const w=r*fade*(1.-.12*j)*(.89+.11*Math.cos(phase));
  const line=[];
  for(let k=0;k<=6;k++){
   const s=k/6;
   const reach=s*(1.-.08*j);
   const h=z+.48*Math.sin(phase)*s+.82*(1.-s);
   puff(-31.65+(x+31.65)*reach,y+1.16*Math.sin(s*3.+.32*age),h,w*(.38+.61*s),line);
  }
 }
}
function vents(n){
 if(!shape.windows||n<98||n>314)return;
 westJet(n,shape.windows.westJet);
 if(!shape.showWindows)return;
 if(!probing)westFold(n);
 cornerWave(n,shape.windows.wave);
 for(const {t,z,bays,v,w} of shape.windows.groups){
  if(n<t||n>t+37)continue;
  for(let j=0;j<bays.length;j++){
   const {x,phase,onset}=northFeed(t,z,bays[j],j),turn=Math.sin(phase);
   const age=n-onset;
   const pulse=12.9+5.7*w+2.14*Math.cos(phase);
   const life=pulse+10.6+3.9*w;
   if(age<=0||age>=life)continue;
   const speed=v*(1.-.13*j+.147*turn);
   const flow=1.-smooth01((age-pulse-1.)/(life-pulse-1.));
   const width=flow*(1.-.13*j)*(.65+w*.7);
   const across=.053*Math.cos(phase*.66);
   const launch=.053*turn-.025;
   const tail=Math.max(0.,age-pulse),dt=age-tail,line=[];
   const count=Math.max(6,Math.min(36,Math.ceil(pulse*speed/.36)));
   for(let k=probing?count:0;k<=count;k++){
    const u=k/count,a=age-u*dt,release=age-a;
    const travel=speed*a*(1.-.008*a)*(1.+.044*Math.sin(phase+release*.41));
    const swirl=phase-.33*release+.145*a;
    const bend=.012*a*a+.0041*release*a;
    const drop=bend+1.26*smooth01((age-pulse)/16.);
    const flare=smooth01(travel/3.3);
    const px=x+across*a+flare*(.22*Math.sin(swirl)+.093*Math.sin(2.2*swirl));
    const py=31.61+travel;
    const pz=z+.23*turn+launch*a-drop+flare*.208*Math.cos(swirl);
    const feeding=1.-smooth01((release-pulse*.71)/(.29*pulse));
    const gain=width*smooth01(age/3.1)*feeding;
    // Fine throat and a broader, rolling front. Leave the ribs between
    // outlets intact. The stems can merge several metres farther out.
    const lip=1.-smooth01(u/.42);
    // Broaden the rolling heads beside the NW edge as they leave the
    // ribs. Keep the registered starts, individual speeds and mouths.
    const rim=smooth01((t-202)/11)*smooth01((-x-9)/9);
    const roll=rim*smooth01(travel/2.5)*(.29+.62*lip)/(1.+.08*travel);
    const rad=(.236+.067*travel+flare*(.195+.19*lip)+roll)*(1.+.139*Math.sin(2.6*swirl))*gain;
    puff(px,py,pz,rad,line);
    if(probing)insideRow('N',x,z,px,py,pz,rad);
    if(k===0||k===3||(k%3===0&&travel>1.1)){
     const off=rad*(.66+.19*turn);
     puff(px+off*Math.cos(swirl),py+.22*off,pz+off*Math.sin(swirl),rad*.63);
     puff(px-off*Math.sin(swirl),py-.16*off,pz-off*Math.cos(swirl),rad*.58)
    }
   }
  }
 }
}

// Surveyed contrast patches. The numbers describe a moving highlight,
// not a measured window. Release only into the detailed façade volume.
// Outward travel, cross-flow and the connection back to the wall are
// inferred, including the short roll-off after the last visible tip.
function supplementaryJets(n){
 if(!(shape.showCandidates||shape.showSouthTest)||!shape.jetTraces)return;
 for(const {id,face,u,z,path,tentative} of shape.jetTraces){
  if(!(tentative?shape.showSouthTest:shape.showCandidates))continue;
  const state=extraJetAt(n,face,path);
  if(!state)continue;
  const {eastWest,sign,age,end,across,outward,radius,length,loose}=state;
  const phase=.112*age+.59*u+.031*z;
  const steps=Math.max(5,Math.ceil(length/.41)),line=[];
  for(let k=0;k<=steps;k++){
   const s=loose+(1.-loose)*k/steps;
   const t=s*(1.-s),turn=phase-4.9*s;
   const shift=u+(end[across]-u)*s+radius*t*.67*Math.sin(turn);
   const h=z+(end[2]-z)*s+radius*t*(.68+.57*Math.cos(turn));
   const run=sign*(31.58+s*length),arm=eastWest?run:shift,side=eastWest?shift:run;
   // A thin stem joins the patch to the window only during feeding.
   // Keep its middle above the voxel pitch and leave the tip fit intact.
   const stem=(1.-smooth01((s-.38)/.47))*(1.-smooth01(loose/.09));
   const section=radius*(.19+.29*s+.36*smooth01((s-.54)/.39)+.1*Math.sin(2.*turn)+.055*Math.cos(3.8*turn+phase))
    +stem*.43*smooth01(radius/1.07);
   // Both WCBS patches turn down across the first few metres. Avoid
   // pinching the neck below a voxel in the steep part of that turn.
   // Broader east shoulders, with the same tip centre and aperture trace.
   const early=id==='eastOuter'||id==='eastUpper';
   const spread=early?1.+(id==='eastOuter'?.26:.14)*smooth01(s/.54):1.;
   const r=tentative?Math.max(section,stem*Math.min(.97,radius*.61)):section*spread;
   puff(arm,side,h,r,line);
   if(probing){
    probing(id,eastWest?sign*31.58:u,eastWest?u:sign*31.58,z,r*(1.-smooth01(loose/.06)));
    break;
   }
  }
  if(probing)continue;
  // Three uneven rolls fold back around the advancing edge. Give each
  // its own phase so two adjacent crests do not appear as identical jets.
  for(let k=0;k<3;k++){
   const p=end.slice();
   const angle=k*2.23+u+.28*phase;
   const turn=phase+k*1.71+Math.sin(phase*.31);
   p[across]+=radius*(.7+.23*Math.cos(turn))*Math.cos(angle);
   p[outward]-=sign*radius*(.46+.57*Math.cos(turn));
   p[2]+=radius*(.08+.82*Math.sin(angle)+.22*Math.sin(turn));
   puff(...p,radius*(.58+.17*Math.sin(turn)));
   p[outward]-=sign*.67*radius;
   p[2]+=.19*radius*Math.sin(turn);
   puff(...p,radius*(.28+.13*Math.sin(turn+.63)));
  }
 }
}

function jets(n){
 vents(n);
 if(!flow)return;
 if(n>=250){
  const tr=flow.northJet;
  if(!tr||n<=tr.first-2||n>=tr.last+16)return;
  const i=clamp(n-tr.first,0,tr.last-tr.first),tail=Math.max(0,n-tr.last);
  const a=tr.points[i],before=tr.points[Math.max(0,i-6)];
  const tip=a.slice(0,3).map((x,k)=>x+tail*(x-before[k])/6);
  tip[2]-=tail*tail*.009;
  const growth=smooth01(Math.min((n-tr.first+2)/2,(tr.last+16-n)/16))*(1+tail*.02);
  const row=tr.lobes[i];
  // Diffuse middle of the seven overlapping supports.
  puff(...tip,a[3]*growth*.94);
  for(let k=0;!probing&&k<row.length;k+=4){
   const p=[tip[0]+row[k]*growth,tip[1]+row[k+1]*growth,tip[2]+row[k+2]*growth];
   const line=[];
   puff(...tip,a[3]*growth*.69,line);
   puff(...p,row[k+3]*growth*1.04,line);
  }
  // The late puff separates. Only the leading part of this narrow
  // connection is identifiable. Its underside and breakup are inferred.
  const origin=jetOrigins.northJet,line=[];
  const width=a[3]*growth,release=smooth01((n-267)/18);
  for(let k=probing?15:0;k<=15;k++){
   const s=k/15,phase=6.7*s+(n-251)*.19;
   const p=tip.map((v,j)=>v+s*(origin[j]-v));
   p[0]+=.17*width*Math.sin(phase)*Math.sin(s*Math.PI);
   p[2]-=.16*width*Math.sin(phase*1.6)*Math.sin(s*Math.PI);
   const rad=width*(.73-.42*s+.096*Math.cos(2.3*phase))*(1.-smooth01(release*(1.+s*.58)));
   puff(...p,rad,line);
   if(probing)probing('northJet',...p,rad);
  }
  return
 }
 if(n<88||n>210)return;
 function track(key,wall,outer,base,seed,linger){
  const {points,first,last,rays,half}=flow[key],dt=n-last;
  if(n<first-5||dt>linger)return;
  const at=clamp(n,first,last),end=points[at-first],prev=points[Math.max(0,at-first-7)];
  const onset=smooth01((n-first+5)/5),decay=1.-smooth01(dt/linger);
  const past=Math.max(0,dt),fade=onset*decay;
  const dir=wall?0:1,perp=wall?1:0,sign=wall?-1.:1.;
  // Follow the measured end into the obscured interval, then merge it
  // smoothly into the curtain. Stop displaying markers at the last fit.
  const center=end.slice(0,3);
  for(let i=0;i<3;i++)center[i]+=past*(end[i]-prev[i])/7;
  center[2]-=.0062*past*past;
  const rad=end[3]*(1.+.016*past);
  if(n<first)for(let i=0;i<3;i++)center[i]=base[i]+onset*(center[i]-base[i]);
  if(outer)center[dir]-=sign*rad*.78*onset;
  const gap=Math.abs(base[dir]-center[dir]);
  const travel=Math.min(38.,Math.max(1,n-first+3));
  const age=(n-first)/30.;
  const bend=half?smooth01((n-116)/24):0.;
  const reach=key==='short'?1.-smooth01((n-123)/27):1.;
  if(rays&&!probing){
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
  if(half&&!probing){
   // The orientation of the bright patch changes through the turn.
   // Fit a tapered end along its estimated moving major axis.
   const axis=half[at-first];
   for(let i=-5;i<=5;i++){
    const a=i*.2;
    const q=center.map((v,k)=>v+.87*a*axis[k]*onset);
    q[2]+=.43*rad*a*a*Math.cos(seed+age*2.4);
    puff(...q,rad*fade*(.94-.39*a*a+.09*Math.cos(a*8.-age*3.1)))
   }
  }
  // Fixed material samples keep the connecting thread continuous as the
  // tip moves across the wall and the trail behind it bends.
  const count=32,line=[];
  for(let i=probing?count:0;i<=count;i++){
   const s=i/count,k=Math.sin(s*Math.PI),tip=1.-smooth01(s/.38);
   const h=clamp(at-first-s*travel,0,points.length-1),index=Math.floor(h);
   const history=points[index],next=points[Math.min(index+1,points.length-1)];
   const here=k=>history[k]+(next[k]-history[k])*(h-index);
   const wave=seed+age*2.4+s*7.7;
   const q=center.map((p,h)=>p+(base[h]-p)*s);
   q[2]+=.29*k*(here(2)-q[2])+k*.21*rad*Math.sin(wave*.66);
   q[perp]+=.64*k*(here(perp)-q[perp])+k*.28*rad*Math.cos(wave-.8);
   if(bend){
    q[2]+=bend*3.1*Math.sin(2.63*Math.min(s/.39,1.19));
    q[dir]+=sign*bend*gap*(s-Math.pow(s,1.86))
   }
   const roll=1.+.084*Math.sin(wave*1.89)+.067*Math.cos(wave*3.2);
   const interrupted=1.-(1.-reach)*smooth01((s-.22)/.25);
   // The paired early puffs fan into a common shoulder just behind
   // their tips. Leave the fitted ends and wall outlets fixed.
   const fan=wall ? .095*k : .22*k*(1.-.42*tip);
   const width=rad*fade*roll*(.34+.25*(1.-s)+.37*tip+fan)*interrupted;
   const taper=rays?(key==='north'?.91:1.-.24*smooth01((n-121)/25))*(1.-.6*tip):1.;
   const r=width*taper+.17*fade*interrupted;
   puff(...q,r,line);
   if(probing){probing(key,...q,r);continue}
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
   if(i%3===0&&i>0&&i<30){
    // A second, much finer fold tears away from the feeder.
    const phi=seed+1.8*s+1.05*age,offset=(.55+.52*k)*r;
    const fine=q.slice();
    fine[2]+=offset*(Math.sin(phi)-.51*k);
    fine[perp]+=offset*Math.cos(phi);
    puff(...fine,r*(.39+.08*Math.cos(2.7*wave)));
   }
   if(i%2===0){
    const b=wave*2.37+.76*Math.sin(wave);
    q[perp]+=Math.cos(b)*r*.84;
    q[2]+=Math.sin(b)*r*.68;
    puff(...q,r*(.56+.08*Math.sin(b*1.13)))
   }
  }
 }
 track('eastLobe',false,false,jetOrigins.eastLobe,1.73,25);
 track('westLobe',false,false,jetOrigins.westLobe,4.51,24);
 track('short',true,false,jetOrigins.short,3.4,22);
 track('high',true,true,jetOrigins.high,1.17,27);
 track('low',true,true,jetOrigins.low,4.09,22);
 track('north',false,false,jetOrigins.north,2.14,25);
}
function updateCloud(frame,mode=0,sections=null,original=false){
 entrainment=smooth01((frame-451)/204.);
 const n=Math.min(frame,420);
 frameIndex=frame;
 prepareRolls(frame,original||mode===2);
 softEntry=original||mode===2?0:7.35*smooth01((frame-157)/42)*(1.-smooth01((frame-424)/65));
 minimumRadius=mode===2&&!original ? .095 : softEntry ? .08 : .72;
 setFront(frame);
 bodyFit=!original&&mode===1;
 prepareLip(frame);
 gridWeight=shape.parts?.nearWakes?.[2]?smooth01((frame-207)/34)*(1.-smooth01((frame-316)/57)):0;
 const slot=gridWeight?dustEdge(8,frame):null;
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
 if(mode===2&&!original){
  jets(frame);
  supplementaryJets(frame);
  if(shape.showInterior){
   interiorFlow??=JetInterior.motion(shape.jetPaths,sampleOutlets);
   interiorFlow(frame,(shape.showWindows?1:0)+(shape.showCandidates?2:0)+(shape.showSouthTest?4:0),puff);
  }
  return volume
 }
 if(t>=1.22&&frame<=(original?604:824)){
  let rnd=i=>{let r=Math.sin(i*716.3+43.1)*11152.451;return r-Math.floor(r)}
  // A lofted cluster leaves a progressively wider, slowly settling trail.
  function stream(keys,ind,jet){
   let start=keys[0][0],end=keys[keys.length-1][0],age=t-start
   if(age<0||t>end+.48)return
   let fade=1-smooth01((t-end)/.48)
   if(ind===5&&!original){
    // The upper, dense streak disperses into the moving volume before
    // its old key sequence ends. It never holds at the last key.
    fade*=smooth01((frame-174)/10.)*(1.-smooth01((frame-231)/39.));
    if(!fade)return;
   }
   if(!jet&&(ind===3||ind===4))fade*=1-.75*smooth01((t-8.8)/3.85)
   // The older central wisp runs below the small turned-over return.
   // Its previous upper end projected through the hollow on the west.
   if(!original&&ind===4)fade*=1.-.39*smooth01((frame-184)/63)*(1.-smooth01((frame-298)/64));
   const join=!original&&!jet&&ind===5?[]:null;
   let dur=jet?1.1:ind===5?2.65:3.3
   for(let k=0;k<=24;k++){
    let u=Math.min(age,dur)*k/24, [x,y,z,r]=knot(keys,t-u)
    let frac=u/dur
    if(!jet&&(ind===3||ind===4))z-=(1-fade)*53
    const radius=r*(1-.62*frac)*(1+.11*Math.sin(k*.82+ind));
    r*=fade*(1-.62*frac)*(1+.11*Math.sin(k*.82+ind))
    z-=u*u*(jet?1.5:ind===5?2:1.2)
    x+=Math.sin(u*5+ind)*r*.22;y+=Math.cos(3*u+ind)*r*.19
    puff(x,y,z,r,join)
    if(join&&diffuse&&frame>224){
     const released=smooth01((frame-224)/26);
     diffuse(x,y,z,radius*(1.22+released*.61),released*fade*(1.-frac)*.87);
    }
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
  if(mode===2){
   originalPuffs.forEach((v,j)=>stream(v,j,true))
   return volume
  }
  // A separate, solved bright feature. Taper a wake behind it on the visible interval.
  if(n>=41&&n<220)for(let k=0;k<23&&n-k>=41;k++){
    const q=shape.jet[Math.min(n,174)-k-41];if(!q)continue;
    const dt=Math.max(0,n-174)/30;
    const curl=original?0:smooth01((n-116)/43);
    const young=original?0:1.-smooth01((n-75)/54);
    const x=q[0]+dt*6.1,y=q[1]-dt*3.4,z=q[2]-dt*1.55,r=q[3]*(1-k/28)*(1-smooth01(dt/1.43))*(1.-.50*curl-.21*young);
    puff(x,y,z,r)
    if(k===0){
     // The tracked highlight is part of a rising fold. Follow the crest into
     // the nearest shoulder until its base becomes indistinct.
     for(let l=1;l<=15;l++){
      const w=l/15;
      const tilt=smooth01((n-110)/64);
      // The short bright return bends back into the hollow. The tracked
      // end stays in place as the foot turns under the rising shoulder.
      const bend=smooth01(w/.48)*curl;
      const spread=young*smooth01(w/.67);
      const carry=smooth01((n-123)/46);
      const foot=x+w*(6.8+tilt*18-30.*curl)-3.6*bend+Math.sin(w*6)*1.9*(1.-curl);
      // Keep the return in contact with the rising shoulder behind it.
      // Only move the foot. The measured bright end stays on its track.
      const drop=clamp(z-shape.bands[n][0]+11,7,34);
      puff(foot+spread*(6.6*w-2.3)-carry*w*3.8,y+(5.-tilt*11+16.*curl+12.5*carry)*w,
       z-w*(drop+carry*(16.-drop))+spread*2.4,
       r*(.86+1.11*w+.18*Math.cos(w*9))*(1.-.33*bend-.47*spread+.84*carry*smooth01(w/.46)))
     }
    }
  }
  // The old third streak was a radius around the centre of A. Its
  // captured ribs now supply the whole wake, including the two ends.
  wisps.forEach((v,j)=>{if(j!==2||original)stream(v,j+3,false)})
  if(!original)frameMist(frame);
  if(original&&mode===0)originalPuffs.forEach((v,j)=>stream(v,j,true))
  const age=t-1.25, band=shape.bands[n],mid=band[1],bottom=band[2],top=band[0]
  const main=knot([[1.25,30],[2,37],[3,47],[4.8,63],[6.5,81],[8.5,101],[10,115],[12,128],[14,145]],t)[0]
  const fac=smooth01(age/2.4)
  // Directions and lengths follow the separable ribs in the northern and oblique records.
  // The occluded arc interpolates the silhouette, not an identification of individual pieces.
  const branches=[[-10,1.01,.82],[4,1.01,.49],[18,1.08,.86],[29,.94,.68],[42,.98,.45],[57,1.04,.57],[73,1.07,.31],[86,1.10,.24],[103,.95,.38],[119,.88,.52],[138,.92,.43],[155,.99,.83],[172,1.01,.58],[190,.95,.7],[209,1.0,.44],[226,.96,.63],[241,.95,.95],[260,1.03,.50],[275,1.05,.38],[292,1.02,.74],[302,1.05,.91],[318,.97,.56],[333,1.02,.8]]
  // Approximate first outward motion, in branch order at 30 Hz. The
  // north and west heads separate in WTCI 25 and CBS Dub 7. The hidden
  // sides interpolate their neighbours. These are not new jet events.
  const release=[66,64,65,59,56,61,65,69,72,70,68,71,73,68,65,66,63,62,61,65,65,74,66];
  const leading=original?0:smooth01((frame-268)/61)*(1.-smooth01((frame-395)/57));
  const retraction=original?0:smooth01((frame-143)/74)*(1.-smooth01((frame-305)/89));
  for(let j=0;j<branches.length;j++){
   let [theta,size,fall]=branches[j],a=theta*rad,l=age-.06-.94*rnd(j+20)
   if(l<=0||(!original&&n<=release[j]))continue
   let start=smooth01(l/1.6)
   let width=(main*.132+3.25)*(.76+.52*rnd(j*2))*start
   let reach=main*size-width*.65+fac*(5+5*Math.sin(a+1.3))
   // Rising rim above the falling front. From tick 310 the visible rim
   // follows the multi-view height curve, independently of the lower tips.
   const rim0=knot([[0,0],[4.5,0],[6.3,4],[8.4,6],[10.33,4],[11.53,13.2]],t)[0]
   const rim=rim0+(crestAt(n)-top-rim0)*smooth01((n-310)/28)
   const arch=.25+.75*smooth01((t-5.75)/3.1)
   const z0=top+rim-(.11+.13*rnd(j+9))*(top-mid)*(1-.84*arch)-width*.79+fac*(rnd(j+83)-.5)*18
   const cutback=retraction*(1.-smooth01((Math.abs(theta-8.)-7.)/27.));
   const westSide=smooth01((-Math.sin(a)-.63)/.34);
   const xWest=westSide*smooth01((n-76)/34)*(1.-smooth01((n-169)/72))*7.2;
   // Both builds use the 13:52 descent. The corner highlight locates
   // one opening, not the ends of all 23 independently moving branches.
   const drop=fall+(1-fall)*.51*smooth01((t-8.65)/4.55)
   // The early outlines separate into distinct lobes before joining
   // below the rim. The outer rolls lead the bank at the north face.
   const early=original?0:smooth01((n-62)/39)*(1.-smooth01((n-183)/57));
   const northSide=smooth01((Math.cos(a)+.15)/.92);
   // Street cameras see the upper shoulder against the dark plume.
   // Hold the outward curl there, retaining the short drop underneath.
   const rising=early*(1.-smooth01((n-163.)/32.))*smooth01((n-86.)/32.);
   const rollIn=early*(.53+.47*northSide)*(1.-.82*rising);
   const lag=rollIn*(.35+.65*(1.-fall));
   width*=1.-.23*rollIn-.13*lag;
   reach-=rollIn*(3.2+5.4*(1.-fall));
   // The exposed grid leads the north roll. The west skirt turns
   // sooner, leaving a short point outside the visible corner.
   const spread=bodyFit?smooth01((frame-148)/82)*(1.-smooth01((frame-276)/86)):0;
   const west=smooth01((-Math.sin(a)-.15)/.66);
   const east=smooth01((Math.sin(a)-.34)/.48);
   const rear=smooth01((-Math.cos(a)-.29)/.61);
   const skirt=spread*(.41*west+.29*east+.14*northSide+.39*rear*(1.-west));
   reach-=spread*(12.7*east+6.4*west);
   width*=1.-.105*spread*(west+east);
   const dz=Math.max(6,z0-mid+(mid-bottom)*drop-width*.64-(mid-bottom)*(.11*rollIn+.19*lag+skirt))
   const inset=cutback*width*(.74+.27*Math.sin(j*2.7));
   if(retraction>0){
    const east=.5+.5*Math.sin(a),north=.5+.5*Math.cos(a);
    reach-=retraction*(.94+.18*east)*(.61+.39*north)*(.17*main+2.);
   }
   let u0=31.8/Math.max(Math.abs(Math.cos(a)),Math.abs(Math.sin(a)))
   // Each existing roll starts at the square wall. The crest travels
   // quickly at first and slows as it broadens, while the underside
   // turns down. Retain the measured outer path as the roll matures.
   const elapsed=(n-release[j])/30;
   const launch=original?0:1.-smooth01((elapsed-.61)/1.84);
   const drive=original?0:smooth01(elapsed/.27)*(1.-smooth01((n-124)/84));
   const initial=357.2+3.1*Math.sin(2.4*j+.6)+(j===1?-5.:0.);
   const shoulderLift=drive*(j===0?3.6:j===1?1.4:j===2?-3.9:j===3?-2.6:0.);
   const skirtRoll=original?0:smooth01((n-268)/56.)*(1.-smooth01((n-365)/55.));
   const westWake=original?0:west*smooth01((n-226)/46.)*
     (1.-smooth01((n-324)/51.)*smooth01((-Math.cos(a)-.08)/.56));
   const crestPhase=2.31*j-.8*t;
   // Short outward impulse, then entrainment. Use the same elapsed
   // time for displacement and widening so the tip leads the wake.
   const speed=21.+6.1*rnd(90+j);
   const flight=speed*elapsed/(1.+.98*elapsed);
   const opening=smooth01(elapsed/.21);
   const pulse=elapsed*(3.7+.46*rnd(j+38))+.83*j;
   const head=.44+.11*Math.sin(pulse);
   const wakeWidth=.22+.06*Math.cos(1.71*j);
   const wallX=u0*Math.sin(a),wallY=u0*Math.cos(a);
   const nx=clamp(wallX/31.8,-1,1),ny=clamp(wallY/31.8,-1,1);
   const normalX=nx*nx*nx,normalY=ny*ny*ny;
   let f0=Math.min(reach*.82,u0+fac*6)
   // Trail age is encoded by s. Tops lag, leading ends descend and spread.
   let count=38
   // Two independent curves for each finger. Never join consecutive
   // fingers or carry a previous point across a time sample.
   const body=original?null:[],strand=original?null:[],fold=original?null:[];
   // Roll the upper part of each shoulder outwards and back under
   // itself. Stagger the roll around the rim, clear of the tips below.
   const curlAge=original?0:smooth01((frame-367)/128.);
   const bulge=.59+.76*rnd(74+3*j);
   const shoulder=Math.sin(2.37*j+ageAfter*.64);
   // In the northeast view the 29-degree shoulder turns down below the
   // short hook. Its crest is lower through the opening of the curl.
   const lowLip=theta===29 ? smooth01((frame-393)/48.)*(1.-smooth01((frame-489)/58.)) : 0.;
   const lip=.225+.159*rnd(j+27)+.045*Math.sin(.68*ageAfter+j*2.4);
   const arc=(frame-418)*.021+4.7*j,run=.083+.06*rnd(j+12);
   for(let k=0;k<=count;k++){
    let s=k/count
    let wave=1.36*(l+1.65*(1-Math.exp(-ageAfter/1.65)))-5.1*s+j*3.11
    let r=width*(.92+.18*Math.sin(4.4*s+.31*j)+.084*Math.cos(wave))*(1-.69*s*s*s*s)
    r*=1.-cutback*.27*(1.-s*s);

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
    rho-=cutback*(9.+14.*(1.-s));
    // The outer shoulder rounds under the high lip. It is still
    // receding in depth as the adjoining curtains take over below.
    if(!original&&xWest>0){
     const roll=smooth01((s-.08)/.41)*(1.-smooth01((s-.72)/.28));
     rho-=xWest*(.35+.65*roll);
    }
    let h=z0-dz*s*s+r*.14*Math.sin(s*8+2*j)-inset*(1.-s*s)
    if(early>0){
     // Round over the skirt in the direction of travel. Leave a
     // recess between the rising lip and each descending shoulder.
     const bend=(s-.37)*4.1-.76*(n-127)/57.;
     rho+=rollIn*width*(.36*Math.cos(bend)-.26*s);
     h+=rising*(1.-smooth01((s-.12)/.55))*northSide*4.6;
     h+=rollIn*width*(.41*Math.sin(2.1-bend)-.23*s);
     r*=1.+rollIn*(.15*Math.cos(1.7*bend)-.07*s);
    }
    let turn=0,under=0;
    if(curlAge>0.){
     const v=(s-lip)/run,cap=Math.exp(-v*v);
     turn=curlAge*cap;
     under=curlAge*Math.exp(-1.6*(v-1.43)*(v-1.43));
     rho+=width*(turn*bulge*(.63+.21*Math.cos(arc))-.29*under);
     const crest=curlAge*(1.-smooth01((s-.17)/.46));
     h+=width*(crest*(.35*shoulder-.12)+turn*(.19+.17*Math.sin(arc))-.25*under);
     h-=lowLip*width*(.22*crest+.35*turn);
     psi+=.08*turn*shoulder;
     r*=1.+.14*turn-.14*under;
    }
    const narrow=original?0:smooth01((s-.38)/.62);
    const taper=1.-narrow*(.13+.095*rnd(j+341)+.13*smooth01((s-.9)/.1));
    let sizeAt=r*(taper+.063*narrow*Math.sin(j*2.4+17.*s+.91*wave));
    // Anchor the narrowing underside on the shared path (h - r).
    h+=sizeAt-r;
    if(leading>0&&s>.68){
     // Sharpen along the swept curve. Move the centre into the space
     // vacated by the rounded end, keeping the leading height intact.
     const u=Math.max(0,1.-(1.-s)/(.24+.08*rnd(j+67)));
     const trim=leading*u*u*(.42-.12*rnd(j+327));
     const lead=sizeAt*trim;
     h-=lead;
     rho+=lead*(.13+.25*fall);
     sizeAt-=lead;
     r*=1.-trim;
    }
    let x=rho*Math.sin(psi),y=rho*Math.cos(psi)
    if(drive>0.||launch>0.){
     const along=(s-head)/wakeWidth;
     const turn=Math.exp(-along*along);
     const lip=Math.sin(s*3.44+.14);
     if(launch>0.){
      // Sweep the same cross sections from a short feed to a broad
      // overturning head. The trailing end stays at the façade first.
      const travel=flight*(.07+.82*lip+.34*s)+1.23*turn*opening-1.56;
      const drift=opening*(1.15*Math.sin(.87*pulse+4.1*s)+.047*flight*Math.sin(a*4.));
      const z=initial+opening*(2.9*lip+2.5*turn-3.9*s)
       +flight*(.42*lip-.21*s*s)-4.9*elapsed*elapsed*(.08+1.17*s*s*s);
      x+=launch*(wallX+travel*normalX+drift*ny-x);
      y+=launch*(wallY+travel*normalY-drift*nx-y);
      h+=launch*(z-h);
      const breadth=opening*(1.95+.255*flight)*(.79+.21*lip+.18*turn+.09*Math.sin(pulse+s*10.));
      sizeAt+=launch*(breadth-sizeAt);
      r+=launch*(breadth-r);
     }
     // A ridge rides over the head and feeds into the faster fall.
     // Keep its roots and the bottom tips on their existing paths.
     h+=shoulderLift*(1.-smooth01((s-.48)/.48));
     const spin=drive*Math.sin(Math.PI*s)*Math.sin(Math.PI*s);
     // Material rolls up over the shoulder before travelling down the
     // outer face. Only the thin leading end falls at the full rate.
     const phase=8.3*s-.51*pulse;
     const sweep=smooth01((elapsed-.73)/1.28);
     h+=drive*sweep*5.9*Math.sin(Math.PI*s)*smooth01(s/.5);
     const out=spin*sizeAt*(.19*Math.cos(phase)+.057*Math.cos(2.1*phase));
     x+=out*normalX;y+=out*normalY;
     h-=spin*sizeAt*.18*Math.sin(phase);
     sizeAt*=1.+.13*spin*Math.cos(phase+.83);
     if(j===2||j===3)sizeAt*=1.-.24*drive;
    }
    if(skirtRoll>0.){
     // The rolls merge behind the moving lower edge. A fixed fraction
     // of the growing drop made every tip into a long parallel tube.
     // Widen the upper wake in proportion to distance behind the tip,
     // allowing only a short tapered end as the curtain lengthens.
     const back=dz*(1.-s*s);
     const fan=skirtRoll*smooth01((s-.36)/.4)*smooth01(back/27.);
     const returnFlow=fan*(.5+.5*Math.cos(crestPhase+back*.129));
     sizeAt+=fan*Math.min(5.6,width*.275)+returnFlow*3.8;
     const pull=fan*(4.8+4.5*rnd(j+87))-2.8*returnFlow;
     x-=pull*Math.sin(psi);y-=pull*Math.cos(psi);
    }
    if(westWake>0.){
     // The body recedes behind the three west trails, particularly
     // below the middle tip. Shorten the drop of the broad bank here.
     const curl=westWake*smooth01((s-.25)/.56);
     const rise=dz*curl*(.24+.15*west);
     // The bulk follows the wall inside the free-falling wing. Its
      // earlier return to the radial profile overtook the outer tips.
      const gather=curl*smooth01((n-289)/60.)*smooth01((dz*s-26.)/95.);
      x+=curl*(8.+sizeAt*.28)+gather*22.;h+=rise;
      y-=gather*8.*smooth01((y-11.)/39.);
     sizeAt*=1.-.10*curl;
    }
    // In the Memorial street view the lower north bank rolls over
    // well above the falling grid and the wall is still legible below.
    // Shorten the angular skirt at its source. The falling grid, its
    // own wake and the next pair of rolls have independent trajectories.
    const foldBack=original?0:smooth01((n-166.)/61.)*(1.-smooth01((n-316.)/74.))*
      smooth01((y-35.)/21.)*(1.-smooth01((Math.abs(x-2.)-30.)/31.))*smooth01((s-.37)/.61);
    const pass=smooth01((n-232.)/58.);
    h+=foldBack*(27.8+22.5*pass);
    y-=foldBack*(9.4+7.9*pass);
    sizeAt*=1.-.12*foldBack;
    puff(x,y,h,sizeAt,body)
    if(original&&k%3===0&&s<.79){
     const b=psi+1.24*Math.sin(s*19+j*1.7)
     puff(x+r*.79*Math.sin(b),y+r*.79*Math.cos(b),h+.33*r*Math.sin(b*6.7),r*(.48+.17*Math.sin(k+j)))
    }
    if(!original&&s<.91){
     // A narrow crest wraps partway around a broad roll. Its height and
     // radius vary continuously instead of adding a ball every third point.
     const curl=s*(12.+6.*rnd(j+37))+j*1.7-drive*1.17*Math.sin(.53*pulse);
     const b=psi+.88*Math.sin(curl)+.28*Math.sin(curl*.41+j);
     const out=sizeAt*(.87+.136*Math.sin(1.46*curl+.46*wave));
     const rr=Math.min(sizeAt*.56,3.42+.19*sizeAt)*(.94+.19*Math.sin(curl+.74*wave)-.125*Math.cos(curl*1.92));
     const spin=drive*(1.-smooth01((s-.48)/.4));
     const tip=6.2*s-.86*pulse;
     const edge=out*(1.+spin*(.22*Math.cos(tip)-.08));
     const rise=h+.19*r*Math.sin(curl*1.15+j)+.56*sizeAt*spin*Math.sin(tip);
     puff(x+edge*Math.sin(b),y+edge*Math.cos(b),rise,rr*(1.-smooth01((s-.64)/.27)),fold)
     if(turn>0.&&k%3===0){
      // The rounded lobes ride over the lip. Their shadowed roots stay
      // inside the parent as the smaller curls lift and separate.
      for(let i=-1;i<=1;i+=2){
       const u=arc+.87*k+i*1.2;
       const a=psi+i*(.79+.36*Math.sin(u*.65));
       const radial=(.905+.216*Math.cos(u))*sizeAt;
       const cap=turn*sizeAt*(.656+.164*Math.sin(u+1.4));
       const lift=(.27+.39*Math.sin(u))*(1.-.72*lowLip);
       puff(x+radial*Math.sin(a),y+radial*Math.cos(a),h+sizeAt*lift,cap);
      }
     }
    }
    if(s>.37&&j%3!==1){
     let q=(s-.37)*1.59,ang=psi+(j%2?1:-1)*q*.12
     let dist=rho+(.49+1.0*q)*r+q*q*5.3*fac
     let rad0=r*(.355+.09*q)*(1+.16*Math.sin(q*14+j+t*.7))
     if(!original){
      // Scale the subsidiary streak separately from its parent. Retain
      // a wide root, an irregular edge and a slender, diminishing tail.
      const curl=.82*wave+q*(18.+4.*rnd(j+171))+j;
      const streak=Math.min(r*.55,2.25+.127*r)*(.9+.25*rnd(111+j));
      rad0+=(streak*(1.+.18*Math.sin(curl)+.083*Math.cos(2.26*curl))*(1.-.23*q*q)-rad0)*smooth01(q/.42);
      ang=psi+(ang-psi)*(.45+.34*rnd(j+79))+.014*q*Math.cos(.83*curl);
      ang+=.57*retraction*(psi-ang);
      dist=rho+sizeAt*(.55+.53*q+.113*Math.sin(curl))+
       q*q*(1.+3.6*rnd(j+120))*fac-retraction*q*(.38*sizeAt+3.)
      if(launch>0.)rad0*=1.-launch;
     }
     let X=dist*Math.sin(ang),Y=dist*Math.cos(ang),H=h+q*9
     if(drive>0.||launch>0.||westWake>0.||foldBack>0.){
      X+=x-rho*Math.sin(psi);Y+=y-rho*Math.cos(psi);
     }
     puff(X,Y,H,rad0,strand)
     if(original&&k>15&&dz>72){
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
 if(original){
  emittingFall=false;
  if(frame>=60)upperLobes(frame,true);
  return volume
 }
 westernTrails(frame);
 emittingFall=false;
 wideWake(frame);
 // At the lip, the darkest lower edge stays just ahead of the dust.
 // Keep this thin ribbon attached to the rotating chord as it steepens.
 if(lipWeight&&frame>=214&&frame<=308){
  const i=clamp(frame,224,294),v=dustEdge(5,frame),r=shape.parts.frames[i-shape.parts.lo][5][0];
  const w=smooth01((frame-214)/14.)*(1.-smooth01((frame-294)/14.));
  for(let j=0;j<10;j++){
    const h=3.23+1.18*j,theta=.119*frame-.38*j;
   const x=v[0]+.137*h+.48*Math.sin(theta),y=v[1]-.86+.78*Math.cos(theta);
   const radius=(1.6+.15*j)*w;
   for(const u of [-.21,.15]){
    puff(x+r[3]*u,y+r[4]*u,v[2]+h+r[5]*u,radius*(1.+.093*Math.sin(theta+j*.73)))
   }
  }
 }
 lowShoulders(frame);
 eastCurtain(frame);
 lowerRim(frame);
 rimMist(frame);
 if(frame>=60)upperLobes(frame)
 railTrails(frame);
 earlyBanks(frame);
 recedingCrests(frame);
 tipWakes(frame);
 westOverhang(frame);
 southTrails(frame);
 turningWake(frame);
 stripWake(frame);
 nearTrails(frame);
 if(slot)gridWake(frame,slot);
 drape(frame);
 frameTrails(frame,sections);
 if(mode!==1)jets(frame);
 return volume
}
// Loose material on the two sides of the opening. The part close to
// the wall trails the corner while the near side turns over the front.
// Keep a clear channel between them, especially just above the roofs.
function rimMist(n){
 if(!diffuse||n<=202||n>=409)return;
 const on=smooth01((n-202)/69)*(1.-smooth01((n-353)/56));
 const age=(n-301)/30,level=shape.bands[n][1],toe=rimCorner(n);
 for(const sign of [-1,1]){
  for(let i=0;i<6;i++){
   const depth=9.+i*14.5+age*4.7;
   const u=21.6+.432*depth+age*1.08;
   const foot=level+12.-age*9.48-6.*i;
   const base=foot+(toe-foot)*smooth01((n-251)/67.)*(.59+.079*i);
   for(let j=0;j<6;j++){
    const p=j/5,phase=age*1.77+i*1.73+.8*j+sign;
    const r=12.5+1.27*i+2.5*p+1.44*Math.sin(phase);
    const x=sign*(13.4-7.1*p+2.9*Math.cos(phase))-u;
    const z=base+9.3*j+4.3*Math.cos(phase*.71)-4.1;
    const strength=on*(.275+.061*p)*(.99+.39*Math.sin(phase*.63));
    diffuse(x,31.75+depth+2.5*Math.sin(phase),z,r,strength);
   }
  }
 }
}
// The old western lip rolls in under the two dark crests. Below the
// measured tips the shoulder widens into the bank as it descends.
function recedingCrests(n){
 if(n<=246||n>=544)return;
 const saved=freeTip;
 freeTip=true;
 for(let i=0;i<2;i++){
  const [x,y,z,gain]=crestPose(i,n);
  if(!gain)continue;
  const late=smooth01((n-292)/162),age=(n-278)/30;
  const bend=i?1.4-2.75*smooth01((n-340)/28):-1.4*smooth01((n-344)/94);
  const width=i?.92:1.055-.34*late+.027*smooth01((n-367)/26);
  const depth=i?77:92;
  const stem=[];
  for(let k=0;k<=30;k++){
   const s=k/30,h=4.84+s*depth-1.48*late,full=smooth01(h/35),base=smooth01((h-24)/53);
   const roll=.32*h-age*1.8+2.35*i;
   const u=x+bend*full+base*(i?4.:-15.)+full*.93*Math.cos(roll*.62);
   const v=y+(i?0.:.88)+(.85+age*.3)*Math.sin(roll*.48)*full+base*(i?4.3:-6.);
   const radius=width*(5.28+3.91*smooth01((h-3)/9.4)+.15*full)+(i?7.:10.3)*base;
   const r=radius*gain*(1.+.06*Math.sin(roll)+.039*Math.cos(.46*h+.4*age));
   puff(u,v,z-h,r,stem);
   // The second top is broad, briefly splitting over the upright.
   // The adjoining roll is shallower and loses its outline first.
   if(i&&k<6){
    const side=4.7-9.4*smooth01((n-337)/39);
    puff(u+side,v+.9,z-h-.33,r*(.91+.08*Math.sin(roll)));
   }
   const a=.49*h+1.4*i-1.53*age;
   for(let j=0;j<2;j++){
    const phase=a+j*2.46;
    const offset=r*(.44+.14*Math.sin(roll*1.23+j));
    puff(u+offset*Math.cos(phase),v+offset*Math.sin(phase),
     z-h+.16*r*Math.sin(phase),r*(.59+.14*Math.cos(roll+j)));
   }
  }
 }
 freeTip=saved;
}
// The two shoulders first separate over the NE corner. The broader
// skirt hangs behind C, then opens away from A. The upper sunlit curl
// approaches the saddle much more slowly than those leading tips.
function earlyBanks(n){
 if(n<=157||n>=425||!shape.parts)return;
 const age=(n-231)/30;
 const on=smooth01((n-157)/61),late=smooth01((n-232)/115);
 // Unoccluded peaks in the two northern views and Onno's northeast view.
 // The return on the right appears late, breaking through the shadow.
 const [x,y,h]=knot(firstLip,n);
 const [u,v,z]=knot(smallLip,n);
 const old=freeTip;
 freeTip=true;
 const split=smooth01((n-169)/35)*(1.-smooth01((n-268)/44));
 function sweep(curve,amplitude,seed,rough=1,release=0){
  if(amplitude<.014&&!release)return;
  const previous=[];
  for(let i=1;i<curve.length;i++){
   const a=curve[i-1],b=curve[i];
   for(let k=i===1?0:1;k<=6;k++){
    const s=k/6,at=j=>a[j]+(b[j]-a[j])*s;
    const phase=seed+(i-1+s)*2.52-age*1.24;
    const full=at(3)*(1.+rough*.106*Math.sin(phase)*Math.cos(phase*.37));
    const r=full*amplitude;
    const along=(i-1+s)/(curve.length-1);
    const elapsed=release?n-release-9.*along:0;
    const mix=release?smooth01((elapsed+17.)/36.):0;
    const step=full*(amplitude+(1.-amplitude)*mix)*.096*rough;
    const X=at(0)+step*Math.cos(phase*.71),Y=at(1)+step*Math.sin(phase*.93),Z=at(2)+step*Math.sin(phase);
    // Transfer the trailing material into suspended dust. It continues
    // along the same curve, spreads across it and loses optical depth.
    if(diffuse&&mix>0){
     const spread=smooth01((elapsed+9.)/64.);
     const width=full*(1.31+.72*spread)+spread*2.8;
     const density=mix*(1.-smooth01((elapsed-18.)/59.))*(.53+.17*Math.sin(phase*.93))*
                  (1.-smooth01((n-389.)/36.));
     diffuse(X+.79*spread,Y+1.54*spread,Z-6.7*spread,width,density*(1.-.54*spread));
    }
    puff(X,Y,Z,r,previous);
    if(r>4.&&k%3===2){
     const a=phase*.78+seed;
     puff(at(0)+.68*r*Math.sin(a),at(1)+.81*r*Math.cos(a),at(2)+.55*r*Math.sin(a*1.79),r*.41);
    }
   }
  }
 }
 const lip=on*(1.-smooth01((n-307)/62));
 const light=on*(1.-smooth01((n-329)/81));
 const rise=smooth01((n-240)/44)*(1.-smooth01((n-307)/46));
 // Irregular turned-over lip and the thinner arc which crosses the notch.
 const crest=h+4.1*rise-2.2*(1.-smooth01((n-227)/29));
 sweep([[x+42,y-6,h-31,12],[x+32,y+4,crest-18,10.2],[x+21,y+6,crest-12,9.5],
  [x+12,y+5,crest-9,7.9],[x+6,y+3,crest-9,6.2],[x+1,y+2,crest-4,4.3],[x-4,y+2,crest-7,3.7],[x-9,y+4,h-16,5.4]],lip,1.3,1,334);
 // The outer fold is still tucked against the bank in Air 11 at
 // 6–8 s. Spread and lengthen it with the descending edge. A fixed
 // 41 m offset left the entire lower strand suspended out in the sky.
 const unfurl=smooth01((n-196)/120),fall=smooth01((n-189)/90);
 sweep([[x+22,y+8,h-17,9.2],[x+17,y+10+7*unfurl,h-10,7.6],
  [x+15,y+13+13*unfurl,h-15,8.],[x+16,y+15+18*unfurl,h-25-2*fall,9.1],
  [x+16,y+18+21*unfurl,h-31-18*fall,8.8],[x+18,y+14+27*unfurl,h-38-30*fall,6.3]],
  lip,4.75,1.15,320);
 sweep([[x+32,y+11,crest-18,4.1],[x+24,y+10,crest-9,4.4],[x+13,y+10,crest-7,3.4],
  [x+6,y+6,crest-6,2.9],[x+1,y+6,crest-3,3.4],[x-4,y+7,crest-4,2.1],
  [(x+u)*.5,(y+v)*.5,crest*.55+z*.45+1,1.91],[u+4,v-4,z-3,3.7]],lip,6.9,1.11,327);
 // The upper return is separate from the faster fold below it. The
 // short tip moves back while the lower roll continues to spread.
 const [sx,sy,sz]=knot(shortCurl,n);
 const spray=smooth01((n-191)/58)*(1.-smooth01((n-308)/51));
 sweep([[sx+13,sy-3,sz-20,4.4],[sx+6,sy+3,sz-18,5.7],[sx+2,sy+7,sz-18,6.2],
  [sx-5,sy+9,sz-22,4.3],[sx-11,sy+13,sz-26,3.8],[sx-16,sy+15,sz-31,2.1]],spray,5.1,1.3,322);
 sweep([[sx+4,sy+7,sz-20,3.5],[sx+1,sy+12,sz-24,3.4],[sx-3,sy+17,sz-31,3.1],
  [sx-4,sy+19,sz-44,1.7]],spray,2.9,1,309);
 // A shallow ridge crosses behind the early descending tip. Its
 // upper flecks drift sideways while the bright end moves down.
 if(split>0){
  const [a,b,c]=knot([[169,27,49,319],[187,34,61,314],[210,38,74,314],
   [226,39,80,317],[246,39,87,316],[270,36,96,309],[312,31,107,290]],n);
  // At first this ridge only grazes the main fold. Carry it
  // outward with the lower edge as that edge broadens in Air 11.
  const outerB=b-12.6*(1.-smooth01((n-226)/61));
  sweep([[a+23,outerB-4,c-9,6.3],[a+10,outerB+1,c-6,6.7],[a+4,outerB+4,c-3,4.8],
   [a,outerB+4,c,3.7],[a-6,outerB+3,c+1.7,3.4],[a-12,outerB+3,c,2.7],[a-18,outerB-1,c-3,2.55]],split,3.2,.94);
  const [l,m,h]=knot([[169,53,33,314],[187,64,46,312],[210,71,56,314],
   [222,74,60,312],[240,80,66,309],[269,86,73,298],[312,99,82,273]],n);
  sweep([[l-16,m-12,h+8,5.6],[l-6,m-6,h+6,5.4],[l,m,h,4.1],
   [l+1,m,h-6,4.3],[l+2,m-1,h-12,4.]],split,5.37,1.21);
  const [e,g,q]=knot([[169,-5,49,324],[187,-4,58,320],[210,-1,66,324],
   [223,0,71,325],[242,1,77,324],[258,2,83,320],[278,1,90,313],[312,-4,99,298]],n);
  sweep([[e+14,g-4,q-5,4.7],[e+9,g-1,q+.5,4.2],[e+4,g+3,q+1,3.8],
   [e,g+4,q,3.2],[e-4,g+7,q-5,2.9],[e-5,g+7,q-13,2.25]],split,2.46,.8);
  // Sample the emitting edge in the past. The trail broadens a few
  // metres above the end, slowing and bending towards the inner lip.
  const cord=[];
  for(let stamp=184;stamp<=Math.min(n,284);stamp+=2){
   const dt=(n-stamp)/30;
   if(dt>=1.85)continue;
   const p=fingerCurve.at(stamp),v=FieldParts.diff(fingerCurve.at(stamp+1),p);
   const flow=-1.*Math.expm1(-dt*3.6),carry=forkDrift(dt,0);
   const roll=.78*stamp+2.3*dt,eddy=flow*Math.sin(roll);
   const r=split*smooth01((stamp-184)/20)*smooth01((284-stamp)/18)*
     (1.-smooth01((dt-1.05)/.8))*(1.46+2.76*flow+.43*eddy);
   const X=p[0]+carry*v[0]+flow*(.5+.98*Math.cos(roll));
   const Y=p[1]+carry*v[1]+.9*eddy,Z=p[2]+carry*v[2]+.68*eddy+.88;
   puff(X,Y,Z,r,cord);
   if(r>2.5)puff(X+r*.66*Math.sin(roll),Y+.53*r,Z+.33*r*Math.cos(roll),r*.54);
  }
 }
 // This small fold overtakes the return and trails down the front.
 const tip=z-23.-43.*smooth01((n-214)/83)+23.*smooth01((n-306)/114);
 sweep([[u-16,v-17,z-16,10.],[u-6,v-7,z-8,7.3],[u+1,v-2,z-6.,5.7],
  [u+5,v+5,z-13,5.2],[u+7,v+9,z-25,4.9],[u+9,v+12,(tip+z)*.5-10,4.4],
  [u+9,v+14,tip,3.6]],light*(1.-.68*split),.54,1.11,351);
 sweep([[u-12,v+5,z-8,3.4],[u-5,v+5,z-4,3.7],[u+2,v+6,z-2.7,3.4],
  [u+6,v+9,z-9,3.7],[u+10,v+15,z-20,3.4],[u+11,v+19,(tip+z)*.5-9,3.2],
  [u+12,v+20,tip-2,2.7]],light*(1.-.65*split),2.1,1,347);
 // Broken arc curling back on the shadowed side of the split.
 sweep([[u+4,v-15,z-10,6.7],[u-5,v-10,z-6,5.6],[u-11,v-8,z-5,3.3],
  [u-17,v-5,z-8.,3.5],[u-20,v,z-14.,3.1],[u-21,v+3,z-23.,1.9]],
  on*(1.-smooth01((n-312)/60)),1.69,1.29,328);
 const skirt=on*(1.-smooth01((n-304)/82));
 if(n<399){
  const [a,b,c]=dustEdge(2,n);
  // Broad light and dark rolls overlap along the inner side of C.
  // Their lower edge separates from the longer wake nearer the corner.
  const d=Math.min(c+11,h-40);
  const front=16.+10.*late;
  // As the end pulls away, carry the middle of the roll with it only
  // part of the way. A fixed offset from C puts a kink across this wake.
  const inner=[],outer=[];
  for(let i=0;i<=6;i++){
   const s=i/6,bend=1.-(1.-s)*(1.-.6*s);
   const roll=late*Math.sin(Math.PI*s);
   const left=x+22+(a-14-x-22)*bend-10.8*s*s*smooth01((n-185)/48)*(1.-smooth01((n-271)/57))+roll*(2.5*Math.sin(3.5*s-age*.81)-1.9);
   const depth=y+13.+(b+front-y-13.)*s+5.2*Math.sin(Math.PI*s)+2.7*roll*Math.sin(s*6.3);
   const level=h-19.+s*(d-h+19.);
   inner.push([left,depth,level,[9.,11.,12.,12.4,12.1,11.6,8.6][i]*(1.-.17*roll)]);
   outer.push([left+1.4-5.*s-4.*roll,depth+10.-roll*2.,level+1.5,[5.,6.2,6.4,6.3,5.5,5.,4.][i]]);
  }
  sweep(inner,skirt,3.1,1.24,313);
  sweep(outer,skirt,6.2,1.54,310);
 }
 // The bright stripe inboard of C descends with K. Its edge remains
 // separate as the lip above it continues to fall more slowly.
 const k=smooth01((n-203)/43)*(1.-smooth01((n-312)/39));
 if(n>203&&n<398){
  const [a,b,c]=dustEdge(10,n),[d,e,f]=dustEdge(10,n-18);
  const h0=Math.max(f+17,h-31);
  sweep([[x+17,y+8,h-20.,8.1],[x+9,y+24,h-28.,11.2],
   [d+14,e+5,h0-10,11.],[d+11,e+8,f+12,8.6],[d+8,e+8,f-7,7.9],
   [a+7,b+6,c+10.,6.5],[a+6,b+5,c+3.,5.2]],k,1.85,1.23,312);
 }
 const west=smooth01((n-181)/72)*(1.-smooth01((n-259)/49));
 if(west>0){
  const [a,b,c]=knot(shadowRidge,n);
  // ABC and Penn Plaza resolve the changing slope below the high point.
  // The lip folds back under itself first. As the crest turns in, the
  // lower material continues out and down, then joins the falling bank.
  const turn=smooth01((n-271)/90),swing=smooth01((n-300)/85);
  const curl=smooth01((n-185)/48)*(1.-smooth01((n-251)/58));
  const shoulder=6.*curl+4.*swing;
  const extension=22.*turn+27.*swing;
  sweep([[a+43,b-6,c-34,14.],[a+21,b-5,c-21,13.],[a+11,b,c-12,9.1],
   [a+3,b+1,c-9,7.6],[a,b,c-6.7,5.2],[a-3+2.*swing,b+1,c-13,8.5],
   [a-7+.56*shoulder,b+1,c-24-8.*swing,11.2],
   [a-12+shoulder-.51*extension,b-3,c-43-14.*turn-11.*swing,15.2],
   [a-19+19.*curl-extension,b-7,c-65-21.*turn-23.*swing,14.3+3.*swing]],west,6.73,1.23);
  sweep([[a+11,b-3,c-15,6.],[a+12,b+6,c-22,9.],[a+5,b+13,c-38,12.],
   [a+9,b+19,c-61,16.]],west,3.1);
 }
 freeTip=old;
}

// Interpolate the fitted motion of the small upper features. Never bind
// these to the height field of the faster, descending lower curtain.
function upperLobes(frame,original=false){
 // Two stepped returns above the falling east curtain. The upper
 // shelf rises gradually, the lower edge projects farther outwards.
 const shelf=original?0:smooth01((frame-146)/44)*(1.-smooth01((frame-278)/65));
 if(shelf>0){
  const [east,crest,low]=knot([[146,69,343,326],[169,84,351,328],
   [194,95,355,329],[210,101,357,330],[229,106,360,331],
   [254,112,363,332],[277,117,365,334],[316,125,368,336],[343,128,369,338]],frame);
  const age=(frame-210)/30;
  for(let j=0;j<2;j++){
   const spine=[];
   for(let k=0;k<=23;k++){
    const u=k/23,turn=6.5*u-.8*age+2.1*j;
    const x=43.+(east-43.-(j?4:5))*u;
    const y=27.+12.*Math.sin(u*2.8)+j*4.+1.35*Math.cos(turn);
    const top=j?low:crest;
    const z=top-(j?24.:35.)*(1.-u)**1.19-10.3*u**6+1.28*Math.sin(turn);
    const r=shelf*((j?9.4:10.2)-4.7*u+1.1*Math.cos(1.76*turn));
    puff(x,y,z,r,spine);
    const theta=2.2*k+.86*age;
    puff(x,y+.79*r,z+.44*r*Math.sin(theta),r*(.43+.1*Math.cos(theta)));
    if(k%2===0)puff(x+.32*r,y-.35*r,z-.76*r,r*.57);
    if(!j){
     // Partially obscured recess between the two sunlit margins.
     const b=shelf*(12.5-4.*u);
     puff(x-9.,y-10.,z-12.5,b);
     if(diffuse)diffuse(x-2.,y+2.,z-13.,b*2.1,.27*shelf);
    }
   }
  }
 }
 // Short scalloped bank behind the leaning edge. The far finger
 // is a separate, later landmark. The two overlap in the north view.
 if(!original&&frame>137&&frame<279){
  const [x,y,z]=shoulderEnd(frame);
  const gain=smooth01((frame-137)/29)*(1.-smooth01((frame-214)/65));
  const age=(frame-175)/30,roll=smooth01((frame-180)/55);
  const recess=smooth01((frame-156)/39);
  for(let j=0;j<3;j++){
   const spine=[];
   for(let i=0;i<=12;i++){
    const u=i/12,phase=i*1.41+j*2.41-1.85*age;
    const a=x-2.6-j*4.6+u*(12.+roll*4.)+roll*2.6+1.12*Math.sin(phase)+recess*(1.7+3.*u);
    const depth=recess*(9.+j*4.3)*(1.-.27*u);
    const b=y-10.1-j*4.+u*4.-roll*8.7+1.1*Math.cos(phase)-depth;
    const h=z-4.1-j*j*.83-u*(26.+roll*6.)+roll*6.4+.19*depth;
    const w=(6.3+u*4.9+.71*Math.cos(phase*1.13)-recess*1.1)*gain;
    puff(a,b,h,w,spine);
    puff(a+.88*Math.sin(phase),b+.68*w,h+.42*w*Math.cos(phase),w*.46);
   }
  }
 }
 // Thin rolling lip along the upper section. It lags the descending
 // highlight and broadens as the exposed length disappears.
 if(!original&&frame>151&&frame<268){
  const gain=smooth01((frame-151)/22)*(1.-smooth01((frame-231)/37));
  const turn=smooth01((frame-174)/61),age=(frame-175)/30;
  const [x,y,z]=shoulderEnd(frame);
  const prev=[];
  for(let j=0;j<12;j++){
   const a=1.35*j,b=1.78*j-3.*age;
   const r=gain*(1.6+.27*a+.34*Math.sin(b)+turn*1.46);
   puff(x+.54*a+1.45+.32*Math.sin(b),y-1.95-(.13+turn*.89)*a,
        z-.83*a-1.38+.64*Math.cos(b)+turn*4.,r,prev);
  }
 }
 // The near fold overtakes the base first. Its crest stays higher
 // than the descending glint, eventually obscuring the whole edge.
 if(!original&&frame>187&&frame<293){
  const [x,y,z]=knot([[187,-31.,28.,341.],[210,-33.,35.,341.],
   [228,-35.,40.,338.],[245,-38.,44.,335.],[265,-39.,47.,329.],[293,-42.,52.,318.]],frame);
  const gain=smooth01((frame-187)/49)*(1.-smooth01((frame-249)/44));
  const prev=[];
  for(let j=0;j<=9;j++){
   const phase=j*2.2-.063*frame;
   const r=(8.7+.34*j+.61*Math.sin(phase))*gain;
   puff(x+.84*j+.68*Math.cos(phase),y+1.14*Math.sin(phase),z-2.*j,r,prev);
  }
 }
 // The smaller sunlit edge curls up left of the central summit in
 // Sauret. Its wider base stays attached underneath the main fold.
 if(shelf>0){
  const turn=smooth01((frame-169)/62),age=(frame-205)/30;
  const strength=shelf*smooth01((frame-167)/36);
  const spine=[];
  for(let k=0;k<=15;k++){
   const s=k/15,theta=1.31*k+age*1.7;
   const x=19.+15.*s+5.2*turn;
   const y=55.-9.*s+5.*Math.sin(2.6*s);
   const z=356.+turn*2.4+2.5*Math.cos(4.*s)+5.7*s*s-age*2.9;
   const r=strength*(6.+.84*Math.sin(theta));
   puff(x,y,z,r,spine);
   puff(x+.45*Math.sin(theta),y+.62*r,z+.65*r+1.25*Math.sin(theta),r*.54);
  }
 }
 const data=shape.crown;
 const n=(frame-60)*.5,i=Math.floor(n),frac=n-i,count=55;
 const a=i*count*4,b=Math.min(i+1,491)*count*4;
 const read=k=>(data[a+k]+(data[b+k]-data[a+k])*frac)*.01;
 const row=[];
 // The early extension of the eastern shoulder starts inside the parent
 // cloud. Let the whole group emerge together so its tiny initial radii
 // cannot appear as a row of detached beads well below the surface.
 const tucked=original?0.:1.-smooth01((frame-113)/67.);
 const curl=original?0.:smooth01((frame-172)/61)*(1.-smooth01((frame-391)/108));
 // The Sauret and WTCI close views resolve a pair of shoulders below
 // the tracked cap. The outer one turns over before the lower one.
 const open=original?0:smooth01((frame-112)/46)*(1.-smooth01((frame-223)/63));
 const turn=smooth01((frame-153)/67);
 // Seen in the two north close-ups and CBS. A broad column underneath
 // the bright lip moves much more slowly than the descending skirt.
 const lifted=original?0:smooth01((frame-115)/59)*(1.-smooth01((frame-292)/104));
 for(let j=0;j<count;j++){
  const k=j*4;
  let x=read(k)-250,y=read(k+1)-250,z=read(k+2);
  if(j>=29&&j<54&&tucked>0){
   x+=(36.-x)*.76*tucked;
   z+=Math.max(0.,348.-z)*tucked
  }
  let r=read(k+3)*(j<20?.81:j<28?.81:j<29?.85:j<39?.88:1);
  if(!original&&j>=25&&j<=28&&frame<185){
   // In the WTCI close view the bright lower curl stays over the
   // glowing strip while the neighbouring skirt is already descending.
   // Shorten the underside of this support, keeping its top connected.
   const hold=smooth01((frame-70)/38)*(1.-smooth01((frame-122)/63));
   const lift=hold*(j===28?1.:j===27?.49:.19);
   z+=lift*13.8;
   x-=lift*2.6;
   y+=lift*2.2;
   r*=1.-lift*.29;
  }
  // The northwest-facing tip resolves into a small head and a lower
  // return in the Penn Plaza and Sauret close views. The centre follows
  // the tracked crest, with room for the return on its inboard side.
  if(j===54){
   const turn=smooth01((frame-255)/97);
   // The rim peeks out against the sky in both northern close-ups.
   // The material underneath turns back toward the body as the tip rises.
   r*=1.-curl*(.27+.13*turn)+.43*lifted;
   z+=curl*(2.28+3.17*turn)+4.95*lifted;
   x-=3.7*lifted;
  }
  // The raised veil sits behind the lit lip. Its soft outer margin
  // should not project as a second solid ridge in front of the fall.
 if(!original&&j>0&&j<54){
   // In the aerial view the eastern shoulder opens sideways below
   // the highest return, then catches up with it. Keep the leading rim.
   const roll=open*smooth01((x-32.)/17.)*smooth01((z-334.)/29.);
   z-=roll*(18.-lifted*(j>=29&&j<=39?18.9:6.3));
   if(j>=29&&j<=33){
    x-=5.8*lifted;
    y+=6.4*lifted;
    r*=1.+.34*lifted;
   }
   x+=roll*5.6;
   y+=roll*3.2;
   r*=1.-.14*roll;
   const veil=smooth01((frame-149)/69)*(1.-smooth01((frame-316)/116))*smooth01((370.-z)/46.);
   const back=j>=29?1.:.48;
   x-=veil*back*(4.+14.*smooth01((x-55.)/40.));
   z+=veil*back*3.;
   r*=1.-veil*back*.084;
  }
  if(open>0&&j<29){
   // Close the short lateral return into the rising crown while it
   // still shares a base with the neighbouring lobes in the aerial view.
   if(j>0){
    const shoulder=open*smooth01((9.-x)/13.)*smooth01((z-341.)/17.)*(1.-.47*turn);
    x+=11.6*shoulder*(1.-.89*lifted);
    y+=4.8*shoulder;
    z+=2.9*shoulder;
    r*=1.+.19*shoulder;
   }
   // Keep support 0 on its measured path. Separate the smaller rear
   // returns in depth and allow them to descend behind the near rim.
   if(j===4||j===5||j===9){
    const edge=j===5?1:j===4?.54:.28;
    x-=open*edge*(10.6+3.4*turn);
    y-=open*edge*(4.2+8.*turn);
    z+=open*edge*(3.4-11.*turn);
    r*=1.+open*edge*.23;
   }
   if(j===1||j===2||j===3||j===6||j===7){
    z-=open*(1.-turn)*(j===1?2.8:1.6);
    r*=1.-open*.15;
   }
   if(j===8||j===10||j===11||j===15||j===18||j===19){
    const phase=.046*(frame-155)+.65*(j%3);
    y+=open*(2.6+2.1*Math.sin(phase));
    z+=open*(1.3+2.5*Math.cos(phase));
    if(j===18)x-=open*2.8;
   }
   if(j>=20){
    y-=open*(5.6+2.4*turn)*(1.-.92*lifted);
    r*=1.-.12*open;
   }
  }
  if(lifted&&j>0&&j<29){
   // Broaden the stem on its shaded side, keeping the isolated
   // uppermost return (0) on the original measured crest.
   r*=1.+lifted*(j>13?.19:j===1||j===2?.08:.105);
   if(j>13&&j<27)x-=(j%3===1?4.2:1.2)*lifted;
   if(j===1||j===3||j===4)y+=lifted*4.8;
  }
  if(shelf&&j>=29&&j<=53){
   // Keep the supporting volume behind both projecting edges. The
   // original vertically stacked supports filled in the cleft.
   const out=smooth01((x-39.)/28.)*shelf;
   x-=out*(j<34?7.:6.);
   z-=out*(j<34?15.:5.);
   y-=out*6.;
   r*=1.-out*(j<34?.35:.31);
  }
  if(shelf&&j<29){
   const cap=shelf*smooth01((frame-179)/59)*smooth01((z-333.)/33.);
   const wing=smooth01((x-21.)/12.);
   x-=2.1*cap*(1.-wing);
   z-=cap*(4.8*wing+1.2*(1.-wing));
   r*=1.-.11*cap*wing;
  }
  row.push([x,y,z,r]);
  puff(x,y,z,r);
  if(r<2.3)continue;
  // Sub-lobes are display detail, registered to the moving supports.
  const age=(frame-252)/30;
  for(let h=0;h<8;h++){
   const spin=j*2.563+h*2.40+age*(j%2?.11:-.075);
   const roll=j<20?open:0;
   const v=.92-.26*h,arc=roll*(turn-.35)*1.42;
   const rxy=r*(.91+.12*roll)*Math.sqrt(1-v*v);
   const dy=rxy*Math.sin(spin),dz=.9*r*v;
   puff(x+rxy*Math.cos(spin),y+dy*Math.cos(arc)+dz*Math.sin(arc),z+dz*Math.cos(arc)-dy*Math.sin(arc),r*(.32+.116*Math.sin(j*2.3+h*1.975)+.059*roll));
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
 if(lifted>.001){
  // Thicker shaded root to the right of the upper return. Stagger
  // the rising lobes in depth, so the same mass also reads in profile.
  const anchor=row[0];
  const swell=smooth01((frame-180)/140),turn=(frame-191)/30;
  const back=row[54];
  if(back[3]>.1){
   const [x,y,z,r]=back,span=lifted*r;
   const reach=smooth01(span/4.5);
   const prev=[];
   for(let k=0;k<14;k++){
    const age=k/13*reach;
    const w=span*(1.03+.71*age);
    const u=x+12.*age+reach*1.42*Math.sin(7*age+turn);
    const v=y+8.3*age;
    const h=z-1.9*reach-30.*age;
    puff(u,v,h,w,prev);
    if(k%2===0)puff(u-w*.54,v+w*.61,h+1.25*Math.cos(k+turn),w*.64);
   }
   puff(x+span*.69,y+2.1*reach,z+span*.44,.73*span);
  }
  const stream=[
   [-6,6,-8,6.3],[-12,3,-13,7.6],[-4,9,-13,8.2],[-10,7,-21,12.6],
   [1,9,-24,12.4],[-14,4,-31,13.1],[-3,7,-35,13.4],[-8,9,-46,15.8],
   [-12,8,-60,15.4],[7,7,-28,11.3],[7,11,-44,16.6],[3,18,-59,14.4]
  ];
  for(let j=0;j<stream.length;j++){
   const [dx,dy,dz,size]=stream[j];
   const r=size*lifted*(1.+.17*swell)*(j>5?.78:j>1?.88:1.),phase=3.832*j+.43*turn;
   const x=anchor[0]+dx+(1.5+1.5*swell)*Math.sin(phase);
   const y=anchor[1]+dy+2.3*Math.sin(phase*.98)-(j>4?3.31:0);
   const z=anchor[2]+dz*(1.+.24*swell)+1.41*Math.cos(phase);
   puff(x,y,z,r);
   for(let k=0;k<6;k++){
    const a=k*2.4+phase,f=(k%3)*.19+.47;
    puff(x+r*Math.sin(a)*f,y+r*(.53+.27*Math.cos(1.41*a)),z+r*Math.cos(a)*.79,r*(.32+.087*Math.cos(a*1.17)));
   }
  }
 }
 // The hanging strands stretch down and fold inwards as the front recedes.
 // Upper ends ride the fitted lobes. The hidden lower ends are inferred.
 const age=(frame-252)/30;
 // Lower folds run from the shoulders into the V under the two bright tufts.
 // Let these grow as the two lobes overlap, leaving the cleft at the top.
 const fill=smooth01((frame-212)/118)*(1.-.76*smooth01((frame-605)/290));
 function fold(a,b,thick,drop,pull){
  const A=row[a],B=row[b],len=Math.hypot(...[0,1,2].map(k=>B[k]-A[k]));
  const count=original?clamp(Math.ceil(len/1.85),6,36):36;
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
  // The space under the lip deepens as the banks part. Carry the
  // connecting dust behind both shoulders instead of across their faces.
  fold(4,31,.88*early*(1.-.36*open),9+9*open,-14*open);
  fold(16,32,1.24*early*(1.-.27*open),3+10*open,1-16*open);
  fold(22,45,1.21*early*(1.-.18*open),5+8*open,2-12*open);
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
 if(!original&&frame>155&&frame<444){
  // The hollow under the lit lobes is in shade and backed by smoke.
  const back=smooth01((frame-155)/70)*(1.-smooth01((frame-346)/98));
  fold(32,16,1.41*back,7.,-17.);
  fold(45,22,1.36*back,11.,-17.);
  fold(53,26,1.33*back,9.,-19.);
 }
 const [dx,dy,dz,dr]=row[54];
 if(dr>1.){
  const length=clamp(dz-foot,19,145);
  if(curl>0.){
   const roll=smooth01((frame-220)/134);
   // The second roll turns underneath the head and merges at its base.
   // Sweep the connection so that both halves travel together.
   const stem=[];
   for(let k=0;k<=9;k++){
    const u=k/9;
    const a=(12.-5.4*roll)*Math.sin(1.72*u);
    const b=(5.3+8.1*roll)*Math.pow(u,.76);
    puff(dx+a,dy+.21*a,dz-b,dr*curl*(.73+.21*Math.cos(7*u)),stem)
   }
  }
  for(let k=1;k<26;k++){
   const f=k/25;
   const r=dr*(.82+.87*f+.14*Math.cos(10*f))*(1.+.44*curl*smooth01(f*3.));
   const x=dx+dr*(1.7*f+Math.sin(f*5.14)*.29)+curl*(5.4*smooth01(f*5.)+2.1*f),y=dy+dr*1.98*f;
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
// The steep, shadowed return and the lighter fan below it diverge in
// the northern and northeast recordings. They have separate trajectories.
// Centre lines follow bands of local contrast. Radii, the rear surface,
// and the continuation below roofs are estimates.
function eastCurtain(n){
 if(n<=311||n>=632)return;
 const after=Math.max(0,n-527);
 const age=(n-349)/30;
 const weight=smooth01((n-311)/37)*(1.-smooth01((n-512)/120));
 const [level,...lip]=knot(eastRoll,n),low=knot(eastSpray,n).slice(1);
 const base=level-after*.84;
 const turn=smooth01((n-335)/105);
 const rise=1.+.18*turn+.19*smooth01((n-447)/75);
 function edge(row,i){return [row[2*i]+after*.14,row[2*i+1]+after*.067]}
 // Sweep the segments through the atlas. Carry the smaller eddies along
 // their parent line, even where the bright margin blends into the next.
 function strip(points,seed,scale,rough=1){
  const prev=[];
  for(let i=1;i<points.length;i++){
   const a=points[i-1],b=points[i];
   for(let j=i===1?0:1;j<=4;j++){
    const s=j*.25,h=i-1+s,at=k=>a[k]+s*(b[k]-a[k]);
    const spin=h*2.52-.86*age+seed,phase=1.75*spin-.87*h;
    const r=at(3)*scale*(1.+rough*(.067*Math.sin(phase)+.047*Math.cos(1.83*spin)));
    const x=at(0)+rough*.118*r*Math.sin(spin),y=at(1)+rough*.136*r*Math.cos(spin),z=at(2)+rough*r*.095*Math.sin(.73*spin);
    bankPuff(x,y,z,r,prev);
    if(r>2.4&&j%2===1){
     const a=phase+seed;
     bankPuff(x+.79*r*Math.sin(a),y+.79*r*Math.cos(a),z+.38*r*Math.sin(phase*1.58),r*(.31+.1*rough));
    }
   }
  }
 }
 freeTip=true;
 fallingEdge();
 function fallingEdge(){
  const drop=[0,5,10,16,22,28,35,42,50,58];
  const rim=[],ridge=[],bridge=[],flute=[],bank=[],frill=[],outer=[];
  for(let i=0;i<drop.length;i++){
   const [x,y]=edge(lip,i),h=drop[i],z=base-h;
   const r=[7.5,6.9,5.3,5.9,6.7,7.7,7.3,5.6,4.3,2.8][i];
   const dir=.33*Math.sin(i+age);
   rim.push([x-2.1,y-2.,z-4.3,r]);
   frill.push([x+4.7+dir,y+2.3+1.23*Math.sin(age+i*.57),z-3.6,r*.5]);
   outer.push([x+4+.083*h+dir,y+5.+.145*h,z+1.6,[2.8,2.6,2.2,2.6,3.1,2.7,2.1,1.8,1.4,.86][i]]);
   ridge.push([x-8.3+dir,y+4.7+1.23*Math.sin(2.4*age+i),z-3.2,r*.54]);
   flute.push([x-17.+2.23*Math.cos(i),y+9.4,z-(i<5?2.:5.),r*.99]);
   bank.push([x-27.,y+2.,z-9.,r*1.41+3.2]);
   bridge.push([x-6.2,y-16.,z-7.6,r*1.55+1.2]);
  }
  const [x0,y0]=edge(lip,0);
  rim.unshift([x0-15,y0-7,base-8.1,10.6]);
  const [x1,y1]=edge(lip,drop.length-1);
  rim.push([x1+2.5,y1+2.,base-71,2.2]);
  strip(bank,.4,weight*rise);
  strip(bridge,4.55,weight);
  strip(flute,7.31,weight*rise);
  strip(rim,1.2,weight*rise,.89);
  strip(frill,5.3,weight,1.26);
  strip(outer,3.75,weight*(1.-.31*turn),.64);
  strip(ridge,2.7,weight*(.74+.24*turn));
  // Beyond the turn the separate streaks spread down and out. A shorter
  // forward edge leads the broader, slower cloud in the roof gap.
  const spray=[],fringe=[],infill=[],rear=[],curl=[];
  for(let i=0;i<low.length/2;i++){
   const [sx,y]=edge(low,i),z=base-30.-10.*i;
   const x=sx+[6.,10.4,9.6,4.8,2.3,1.1,.4,0,0][i]*(.6+.4*turn);
   const r=[3.1,4.7,6.2,7.4,7.5,8.4,8.8,7.4,5.7][i];
   const side=2.3*Math.sin(.76*i-age);
   spray.push([x-2,y-1.3,z,r]);
   fringe.push([x-7.2,y+9.7+side,z+1.5,r*.65]);
   rear.push([x-14.2,y+2.1+side,z-4.4,r*1.21+2.]);
   infill.push([x-21.,y+13.2,z-13.,r*1.48+3.]);
   curl.push([x+.5+side,y-8.4,z+2.3,[1.8,2.9,3.45,3.9,3.6,2.9,1.9,.6,0][i]]);
  }
  const [sx,sy]=edge(low,0),[endX,endY]=edge(low,8);
  infill.unshift([x0-6,y0,base-8,12],[sx-20,sy+9,base-19.,10.],[sx-16,sy+10,base-28.,9.]);
  rear.unshift([x0,y0-9,base-8,6],[sx-26,sy+1,base-14.,7.7],[sx-15.,sy+1,base-22.,8.7]);
  fringe.unshift([x0+3,y0-11,base-4,4.7],[sx-19,sy+9,base-10,5.],[sx-9,sy+7,base-19.,4.1],[sx-5,sy+7,base-22.,3.2]);
  spray.unshift([sx-21,sy,base-11,5.8],[sx-11,sy+2.,base-17.,6.7],[sx-2.7,sy,base-24.,5.8]);
  curl.unshift([sx-11,sy-2.,base-18.,2.3],[sx-1.,sy-6.,base-24.,2.7]);
  spray.push([endX+3,endY+2,base-127.,3.5],[endX+5.,endY+3.,base-143.,1.4]);
  infill.push([endX-15.,endY+14.,base-138.,11],[endX-10.,endY+15.,base-160.,6]);
  rear.push([endX-9.,endY+4.,base-128.,8],[endX-1.,endY+9.,base-149.,3]);
  strip(infill,2.8,weight*rise,1.3);
  strip(rear,9.3,weight*rise,1.34);
  strip(fringe,1.3,weight*rise,1.25);
  strip(spray,6.6,weight*rise,1.31);
  strip(curl,3.7,weight,1.08);
  const tip=[];
  for(let k=0;k<9;k++){
   const [x,y,z,r]=spray[k+1],f=k/8;
   tip.push([x+2.3+2.8*f,y+4.2+2.7*Math.sin(.43*k+.89*age),z+1.,.81+.29*r*(1.-f*f)]);
  }
  strip(tip,.25,weight*.93,1.23);
 }
 if(n>330&&n<405){
  // The small projection curves back into the larger arc, with
  // a slower counter-curl carrying the top of the join.
  const [x,y,z,w]=spurAt(n);
  const bend=1.+.32*Math.sin(age*1.63);
  strip([[x-13.,y-12.,z+30.,8.],[x+1,y-14.,z+24.,7.],[x+7.,y-13.,z+15.,6.5],
   [x+9.,y-14.,z+7.2,6.],[x+13.,y-15.,z-1.,6.2],[x+17.,y-14.,z-10.,6.8],
   [x+21.,y-14.,z-24.,7.7],[x+25.,y-19.,z-37.,9.]],1.4,w,1.27);
  strip([[x-13.,y-8.,z+34.,6.8],[x-6.,y-6.3,z+31.,5.7],[x+.8,y-2.,z+26.,3.9],
   [x+3.2*bend,y+2.2,z+23.,2.7],[x+3.1*bend,y+1.5,z+16.,2.6],
   [x+1.45*bend,y+.4,z+9.,2.1],[x+.42,y+.3,z+5.,2.14],[x,y,z+2.3,1.79]],2.3,w,.88);
  strip([[x-3.8,y-11.,z+28.,7.8],[x+.3,y-6.3,z+24.,5.4],[x+1.8,y-3.8,z+19.,3.7],
   [x+.9,y+.3,z+14.,1.5]],.71,w,1.09);
 }
 if(n>353&&n<587){
  const [x,y,z,f]=hookAt(n);
  const l=smooth01((n-426)/73.);
  // The outer lip turns back over the darker face. Let the tapered
  // trailing end emerge progressively and roll down with the fold.
  const arc=f*smooth01((n-382)/56.)*(1.-smooth01((n-495)/51.));
  const end=9.5+8.5*l;
  strip([[x+14,y+10,z-18,3.7],[x+14,y+15,z-10,3.4],[x+10.3,y+16.7,z-4.8,2.9],
   [x+5.2,y+17.1,z-2.6,2.5],[x+.7,y+16.,z-3.6,2.15],[x-3,y+15.,z-6.6,1.88],
   [x-5.7,y+13.6,z-9.1,1.75],[x-7.,y+11.2,z-end,1.2]],2.02,arc,.86);
  // Follow the lit edge that first clears the rounded shoulder, then
  // descends through the gap. Its shaded underside opens as it turns.
  strip([[x-13,y-11,z-23,14],[x-6,y-6,z-11,10.6],[x,y,z-7.,7.3],[x+5,y+4,z-11.,7.8],[x+10,y+5,z-21.,9.8],[x+10,y+6,z-38.,9.]],3.1,f,.6);
  strip([[x-9.,y+6.,z-8.,2.],[x-6.,y+10.,z-3.,2.7],[x+1.,y+12.,z-2.7,3.2],[x+6,y+12.,z-5.5,3.9],[x+10,y+13.,z-9.,3.6],[x+13,y+14,z-17.,3.],[x+14.,y+14.,z-25.-6*l,1.85]],.9,f,.99);
  strip([[x+9.,y+8.,z-10.,3.],[x+11.,y+15.,z-9.8,3.7],[x+12.5,y+17.,z-14.,3.],[x+13.8,y+16.,z-19.,2.9],[x+13.1,y+17.,z-23.,1.8]],.2,f,1.11);
 }
 if(n>317&&n<625){
  const [x,y,h]=knot(rightRoll,n),z=h-.51*Math.max(0,n-557);
  const a=smooth01((n-317)/35.)*(1.-smooth01((n-545)/80.));
  strip([[x+18,y-5,z-21,12],[x+9,y+1,z-12,11],[x,y,z-8,8.8],[x-7,y+1,z-12,9.],[x-15,y+1,z-22,9],[x-21,y+2,z-37,6.]],1.1,a);
  strip([[x+16,y+11,z-16,4.8],[x+8,y+9,z-8,6.2],[x+1,y+9,z-5,6.6],[x-4,y+12,z-7,5.6],[x-9,y+14,z-14,6.3],[x-17,y+15,z-21,5.5],[x-19.,y+17.,z-29,2.2]],2.5,a,1.25);
  strip([[x+16,y+15,z-22,5.1],[x+9,y+19,z-13,6.8],[x+6,y+22,z-16,7],[x,y+20,z-18,5],[x-4,y+19,z-29,5.5],[x-12,y+21,z-36,3.7]],4.4,a,1.43);
  strip([[x-1,y+15,z-9,3.],[x-6,y+19,z-7,4.7],[x-12,y+20,z-11,4.1],[x-17,y+21,z-16,3.3],[x-23,y+22,z-27,2.2],[x-24,y+21,z-30,1.1]],.731,a,1.4);
 }
 if(n>315&&n<450){
  const [x,y,h]=knot(splitCrest,n),z=h-.65*Math.max(0,n-432);
  const a=smooth01((n-315)/29.)*(1.-smooth01((n-425)/25.));
  strip([[x+12,y-9,z-26,12.],[x+9,y,z-16,8.7],[x+5,y+1,z-9,5.3],[x+.6,y,z-3,3.4],[x-3.8,y-2,z-7,3.1],[x-8,y-4,z-10,2.7],[x-8,y-8,z-18,5.1]],.89,a,.87);
  strip([[x+11,y+5,z-19,5],[x+6,y+4,z-8.,2.4],[x+.6,y+2.5,z-2.,1.8]],3.11,a);
 }
 if(n>415&&n<632){
  // The small bright return above the folds descends more slowly
  // than the lower edge. Keep its shaded backing attached to the plume.
  const [x,y,z]=knot(highFringe,n);
  const a=smooth01((n-415)/49.)*(1.-smooth01((n-578)/54.));
  const size=smooth01((n-430)/76.)*.38+.62;
  strip([[x+18,y-29,z+37,25.],[x+7,y-25,z+17,24.],[x+2,y-17,z-1,16.4],[x+4,y-13,z-14,15.],[x+5,y-14,z-37,13],[x+9,y-18,z-50,13.]],3.56,a,1.07);
  strip([[x+6,y+5,z-61,6.5],[x+6,y+5,z-52,6.],[x+4,y+2,z-42,6.7],[x+3,y+1,z-31,6.3],[x+4,y+2,z-19,5.8],[x+2,y+1,z-11,6.2],[x,y,z-3.,5.2],[x-3,y-3,z+3,4.3],[x-6,y-8,z+6,3.6]],1.39,a,1.37);
  strip([[x+5,y+4,z-9.,2.7],[x+4,y+6,z-4.,3.1],[x+.8,y+5.5,z+.5,3.3],[x-4.,y+2.,z+4.,2.4],[x-8.,y-5.,z+6.,1.7]],3.31,a*size,1.11);
 }
 // A narrow sunlit edge peels away from the darker interior. Its
 // inclination changes with height and time across the northern views.
 if(brightPower>0){
  const lip=[],fold=[],root=[],streak=[],returning=[];
  const strength=brightPower;
  for(let k=0;k<=18;k++){
   const z=225.+k*7.,phase=.76*k+.56*age;
   const [x,y]=spineAt(brightLine,z);
   const a=Math.sin(phase),b=Math.cos(.46*phase);
   const r=3.4+.87*a+3.6*smooth01((z-292.)/31.)+.84*b;
   const taper=smooth01((z-217)/25.);
   lip.push([x-.86+a*.37,y+.3*b,z,r*taper]);
   streak.push([x+1.12+.48*b,y+2.5+a,z+.68*b,(r*.41+.96)*taper]);
   fold.push([x-6.3-.7*a,y+2.4+b,z-1.,(r*.85+4.86)*taper]);
   root.push([x-16.+b,y+2.4,z+1.,10.8+r]);
   returning.push([x-13.+.9*b,y+12.+a,z-5.,r*.66+.88]);
  }
  strip(root,1.55,strength,.89);
  strip(fold,6.2,strength,1.12);
  strip(lip,2.1,strength,.71);
  strip(streak,3.6,strength,.98);
  strip(returning,3.42,strength,1.32);
  // Rounded folds complete the back of the funnel as the front drops
  // clear. Keep them behind the short projecting arc and the upright.
  const h=base+6.,drift=(n-389)*.14;
  strip([[61+drift,-19,h+97,22],[66+drift,-14,h+71,25],[66+drift,-12,h+44,24],
   [63+drift,-12,h+21,22],[60+drift,-9,h,23],[64+drift,-2,h-28,22],[69+drift,3,h-55,19.]],3.81,strength,1.1);
  // The bottom rolls travel more slowly than the overhanging edge.
  const phase=smooth01((n-374)/71.),level=base+4.3*phase;
  const centre=75.-16.*phase+.09*Math.max(0,n-440);
  const rise=smooth01((n-328)/25.)*(1.-smooth01((n-506)/76.));
  strip([[centre-2,1,level+57,13.],[centre,5,level+38,16.],[centre-1,12,level+21,15.3],
   [centre,12,level+6,16.6],[centre-2,13,level-7,17.],[centre-1,11,level-20,13.]],2.7,rise,1.1);
  strip([[centre-10,12,level+31,8.],[centre-11,14,level+15,9.],[centre-13,15,level+4,9.7],
   [centre-14,14,level-12,13.8]],4.35,rise,1.22);
  strip([[centre+12,12,level+17,11.6],[centre+12,13,level+3,11.7],[centre+14,14,level-10,13.2]],.92,rise,1.12);
  strip([[39+drift,-10,h+75,21],[43+drift,-13,h+48,21],[45+drift,-12,h+29,19],
   [43+drift,-10,h+12,16],[37+drift,-14,h-16,21],[41+drift,-12,h-39,17]],1.17,strength,.96);
 }
 // As the slope opens, the thinner side of the foreground sheet
 // hangs from the rim for a few frames, then merges into the fall.
 if(n>328&&n<518){
  const a=smooth01((n-328)/41.)*(1.-smooth01((n-423)/95.));
  // The high rim here is the tracked counter-arc. The lower,
  // trailing fold rolls away behind it without crossing its tip.
  const x=18+.064*(n-382),y=101+.15*(n-382),h=lipCeiling;
  strip([[x+18,y-1,h-17,4],[x+19,y+7,h-22,5.6],[x+13,y+14,h-32,6.2],[x+11,y+16,h-42,5.7],[x+14,y+17,h-53,4.],[x+14,y+17,h-65,2.9]],4.18,a,.92);
 }
 freeTip=false;
}

function lowShoulders(frame){
 if(frame<272||frame>811)return;
 const fall=rimReference;
 const age=(frame-352)/30,entrance=smooth01((frame-272)/56);
 function chain(knots,phase,strength,ruffle,edge,overhang=false){
  const spine=[];
  let last=knots[0];
  for(let k=1;k<knots.length;k++){
   const next=knots[k];
   // A fixed set of material samples keeps the smaller eddies attached
   // to the same part of each roll as the distance between knots changes.
   const count=10;
   for(let j=k===1?0:1;j<=count;j++){
    const f=j/count,s=(k-1+f)/(knots.length-1),blend=i=>last[i]+(next[i]-last[i])*f;
    // A fold rolls out of the near face from crest to tip. Before the
    // turn the end travels with its parent, behind the visible margin.
    // It cannot form a full-length detached line below that margin.
    const bend=overhang?1.-smooth01((frame-266.-39.*s*s)/51.):0.;
    const h=blend(2)+bend*excess(rimCorner(frame)+14.-blend(2),9.);
    const q=h*.145+age*.91+phase;
    const r=blend(3)*strength*(1.-.51*bend)*(1+ruffle*.055*Math.sin(q*1.44));
    const x=blend(0)+.088*r*ruffle*Math.sin(q);
    // The lobe is already close to the surface as it turns. Allow the
    // roll to spread through the fringe before the dense part arrives.
    const y=blend(1)+.046*r*ruffle*Math.cos(q*.75)-bend*(10.+12.*s);
    if(overhang&&diffuse&&frame<372&&r>.5){
     const reach=1.-smooth01((frame-325)/47.);
     diffuse(x,y+.31*r,h,1.38*r+1.8,.059*strength*reach*(.49+.54*bend));
    }
    bankPuff(x,y,h,r,spine);
    if(j%2===0&&r>2.7){
     const spin=phase+h*.26+age*.59;
     const side=.72+.11*Math.sin(q);
     bankPuff(x+r*side*Math.sin(spin),y+r*side*Math.cos(spin),h+.13*r*Math.sin(q),r*(.31+.055*ruffle));
     if(edge)bankPuff(x+.76*r,y+.5*r*Math.cos(q*.51),h,r*(.46+.091*Math.sin(q*1.75)));
    }
   }
   last=next;
  }
 }
 if(frame>=324&&frame<=811){
  const {inside,inner,high,low,rising,other}=movingFolds(frame);
  freeTip=true;
  if(inside){
   const path=inner.map(([x,y,z],i)=>[x+3.12*inside,y+3.3*inside+[4.2,2.6,-.91,-1.73,-3.9][i],z,[4.3,4.64,5.4,5.2,6.8][i]]);
   const [x0,y0]=path[0],[x1,y1]=path[4];
   path.unshift([x0-3,y0-4,195,9.3]);
   const turn=1.-smooth01((frame-379)/47);
   for(const q of path){
    q[0]+=4.8*turn;q[1]-=5.7*turn;
   }
   path.push([x1-4+6.2*turn,y1-5-5.7*turn,255,7.1]);
   chain(path,2.07,inside,1.83,true);
  }
  // At the waist the side-lit ridges begin farther back, become
  // exposed, then drift past one another. Keep the hollow between them.
  if(high){
   const lean=smooth01((frame-497)/91.);
   const path=rising.map(([x,y,z],i)=>{
    const dz=frame-520;
    const drift=[-3.1,-.45,.2,-.96,.55,-1.7][i];
    const seam=1.-smooth01((frame-570)/48.);
    const r=[5.3,8.35,8.8,7.,5.8,3.1][i]*(1.-seam*[0.,.04,.19,.21,.24,.29][i]);
    const offset=high*(10.12+1.7*lean+2.3*Math.sin(.026*dz+.74*i));
    return [x+.398*offset-2.9+drift,y+.917*offset+.63*drift,z,r];
   });
   const [x,y]=path[0];
   path.unshift([x-2,y-2,192,6.8]);
   chain(path,13.2,high,1.54,true);
  }
  if(low){
   const spread=smooth01((frame-501)/143);
   const path=other.map(([x,y,z],i)=>{
    const offset=low*(3.85+spread*6.8);
    const height=smooth01((frame-439)/89.)*(1.-smooth01((z-254)/34.)*(1.-smooth01((frame-521)/94)));
    return [x+.398*offset-5.3,y+.917*offset-4.1,z,[12.,14.9,13.4,10.7,6.1][i]*(.86+.41*spread)*height];
   });
   const [x,y]=path[0];
   path.unshift([x+4,y-1,186,8.4]);
   chain(path,7.35,low,1.45,true);
  }
  freeTip=false;
 }

 if(frame>709)return;
 const top=fall(frame),outside=entrance*(1.-smooth01((frame-516)/157));
 if(outside>.005){
  // Near shoulder rolls over at roof height. A narrow lit edge separates
  // it from the previously continuous curtain in the northern footage.
  const X=knot([[272,12],[335,9],[385,12],[432,14],[512,18],[567,21],[687,29]],frame)[0];
  const Y=knot([[272,75],[330,97],[360,109],[405,117],[465,127],[533,136],[680,150]],frame)[0];
  const size=1+.41*smooth01((frame-392)/148);
  const fork=smooth01((frame-307)/49)*(1.-smooth01((frame-409)/72));
  // The wider avalanche is behind the two leading trajectories.
  // Its edge rolls away from the faster inside branch as they separate.
  const lipX=X+14.7*fork,lipY=Y-19.4*fork;
  chain([[X+6,Y-35,top-12,13],[X+1,Y-13,top-8,9],[lipX,lipY,top-9,10.5],
   [lipX+3,lipY+6,top-14,11.5],[lipX+8,lipY+11,top-27,14],[lipX+13,lipY+18,top-54,15],
   [lipX+16,lipY+24,top-89,13],[lipX+21,lipY+32,top-129,7]],1,outside*size*(1.-.27*fork),1.1,true,true);
  // Lay short rolling crests across the long shoulder. Start within the
  // parent roll, emerge outwards and spread into it as they turn under.
  if(frame>285&&frame<482){
   const crests=shoulderCurls(frame);
   freeTip=true;
   for(let i=0;i<2;i++){
    const open=smooth01((frame-285-4*i)/35);
    const fade=smooth01((frame-357-7*i)/104);
    const x=crests[3*i]+2.5*(1.-open)+fork*(11.4-3.*i),h=crests[3*i+2];
    // The shoulder rolls behind the leading edge in both west views.
    const y=crests[3*i+1]-10.*(1.-open)-6.*fade+1.5-fork*(i?19.:10.);
    const strength=outside*open*(1.-fade);
    const span=1.+.34*smooth01((frame-329)/95);
    const r=4.42*span*(1.-.36*fork);
    const phase=1.77*i+.028*(frame-331);
    chain([[x+17,y-13,h-13,r*2.13],[x+14,y-5,h-8,r*1.69],[x+13,y+4,h-6,r*1.36],
       [x+10,y+6,h-2,r],[x+4,y+5,h-1,r*.95],
       [x+.3,y+2.7,h-2.35,r*.84],[x-1.3,y-.1,h-4.1,r*.68]],phase,strength,1.16,false);
    chain([[x+14,y-7,h-6,r*1.76],[x+11,y+5,h-8,r*1.14],
       [x+7,y+4,h-14,r*.77],[x+5,y+1,h-17,r*.68]],phase+2.31,strength,1.32,false);
    if(diffuse)diffuse(x+8,y+5,h-6,6.+8.*fade,
         .27*open*(1.-fade)*smooth01((frame-366)/47));
   }
   freeTip=false;
  }
  // Second shoulder sits farther back, with its own later, brighter
  // descending tuft tracked between the two tall foreground buildings.
  const x=knot([[273,-33],[352,-26],[380,-24],[425,-21],[500,-31],[557,-35],[616,-36],[678,-37]],frame)[0];
  const y=knot([[273,62],[352,67],[380,72],[430,76],[510,86],[577,100],[680,109]],frame)[0];
  const z=top+knot([[273,1],[352,-3],[382,5],[436,7],[498,10],[556,15],[617,12],[680,3]],frame)[0];
  chain([[x+20,y-28,z-27,13],[x+7,y-10,z-14,13],[x,y,z-13,14.6],[x-6,y+9,z-23,17.3],[x-10,y+11,z-39,16],[x-19,y+21,z-66,17],[x-17,y+23,z-90,12],[x-24,y+36,z-129,6.8]],3.7,outside,1.23,true,true);
  const rim=outside*smooth01((frame-361)/64);
  // Several staggered turns on the western cap in ABC 339. Carry
  // each one out, over, and down the face with the rolling crest.
  // Widths and spacing along the sightline are inferred.
  if(fork>0){
   freeTip=true;
   for(let j=0;j<8;j++){
    const phase=.058*(frame-348)+j*.92,flow=Math.sin(phase);
    const curve=[];
    for(let k=0;k<=7;k++){
     const u=k/7,b=4.*u*(1.-u),wave=Math.sin(phase+u*4.);
     const r=(2.03+1.46*b+.55*wave)*(1.-.017*j);
     curve.push([x+2.-16.*u-.64*j+flow*3.4+5.*Math.tanh((frame-382)/29),y+9.5+8.3*b+1.72*j+2.1*wave,
       z+7.7-6.1*j-3.7*(1.-b)+2.6*Math.cos(phase+u*2.6)-2.*flow,r]);
    }
    chain(curve,phase,outside*fork,1.4,false);
   }
   freeTip=false;
  }
  chain([[x-1,y+3,z-14,7.8],[x-4,y+5,z-9,7.9],[x-7,y+7,z-3,5.7],[x-11,y+5,z+.7,3.4]],6,rim,1.54,true);
  const crown=outside*smooth01((frame-292)/51.)*(1.-smooth01((frame-425)/71.));
  // The rolled-over crown sits behind the two thin, illuminated edges.
  const recess=8.6*(1.-smooth01((frame-353)/51));
  chain([[x+14,y-19,top+1.-recess,10.],[x+7,y-9,top-1.-recess,12.3],
         [x+2,y,top-7.-.62*recess,14.5],[x-2,y+6,top-17.,14.]],1.99,crown,.83,true);
  // A narrow transverse fold closes over the opening. Its shadow
  // separates the bright spray from the larger bank behind it.
  const lift=knot(smallLip,frame)[2];
  const lean=smooth01((frame-353)/60);
  const waist=lift+2.5-4.1*lean;
  const crest=88+11*lean;
  chain([[28,crest-3,waist-9,5],[21,crest+1,waist-1.,5.9],
    [15,crest,waist+.6,5.7],[8,crest-4,waist-.2,6.2],[1,crest-2,waist-2,7]],
    1.52+.034*frame,fork*outside,1.11,true);
  const bridge=1.-smooth01((frame-372)/34);
  if(bridge>0)chain([[16,crest-10,waist-2.,6.],[9,crest-7,waist-1,6.2],
    [-1,crest-7,waist-3,7.4],[-12,crest-14,waist,12.]],
    3.1+.041*frame,fork*outside*bridge,.88,true);
  const bridging=outside*smooth01((frame-348)/66);
  chain([[X-1,Y-11,top-13,10],[0,Y-15,top-16,14],[-21,y+11,top-20,12],[x,y,top-20,14]],4,bridging,.82,false);
 }
 // Build the opaque cores from the same releases as the fine spray.
 // Successive frames reuse the same emission ticks. Only the material
 // from each tick travels, rolls and disperses. The new tips stay clear.
 if(frame>=287&&frame<524){
  const branches=forkBranches(shape);
  freeTip=true;
  for(let i=0;i<branches.length;i++){
   const track=branches[i];
   const path=forkPath(track),hook=i===1,fan=i===2,group=i>=3&&i<6,fringe=track.fringe;
   const start=path.first-(i===0?25:0),end=path.last+12;
   const life=fringe?59:group?74:fan?84:hook?66:72;
   const spine=[];
   for(let stamp=start;stamp<=Math.min(frame,end);stamp+=2){
    const ticks=frame-stamp;
    if(ticks>=life)continue;
    const age=ticks/30,drag=forkDrift(age,i),flow=forkFlow(i,age,stamp);
    const enter=smooth01((stamp-start)/19)*(1.-smooth01((stamp-end+27)/27));
    const fade=enter*(1.-smooth01((ticks-life*.52)/(.48*life)));
    const a=path.at(stamp),v=FieldParts.diff(path.at(stamp+1),a);
    if(!i)a[1]-=6.3;
    else if(!fringe)a[1]+=1.08;
    // A wake starts as a narrow stream. Successive pulses shed from
    // its sides roll back into the core as the parcel entrains air.
    const roll=1.-Math.exp(-2.9*age);
    const phase=2.77*i+(i===0?0.81:.44)*stamp+.94*age+.9*Math.sin(.19*stamp);
    const scale=fringe?.68:group?1.06:fan?1.05:hook?.92:.61;
    const r=scale*(1.6+4.6*roll+1.5*age)*(.98+.18*Math.cos(phase))*fade*smooth01(ticks/6);
    const x=a[0]+flow[0]+v[0]*drag+roll*(1.62*Math.cos(phase)+(fan?-1.:group?1.5:fringe?1.1:0.));
    const y=a[1]+flow[1]+v[1]*drag+roll*(1.4*Math.sin(.8*phase)-1.25);
    const z=a[2]+flow[2]+v[2]*drag+roll*(.97+.97*Math.sin(phase))-.56*age*age;
    puff(x,y,z,r,spine);
    // A short lateral return from the last two steps rejoins the
    // curtain. Keep the narrow dark clefts between the fresh ends.
    if(i>=8&&r){
     const fold=roll*(1.-smooth01((age-1.12)/.8));
     const rise=3.4*Math.cos(phase);
     puff(x+6.8*fold,y-4.2*fold,z+rise,r*1.12);
     puff(x+12.2*fold,y-9.7*fold,z+rise-3.*roll,r*1.22);
    }
    if(!r)continue;
    for(let j=0;j<(fan?4:fringe?1:2);j++){
     const phi=j*2.45+stamp*.26+1.7*i;
     const turn=2.42*age+.73*Math.sin(phi*1.86)+.32*Math.sin(7.3*age+phi);
     const spread=r*(.72+.38*Math.sin(phi))*(1.+.34*Math.sin(turn));
     const dx=Math.cos(phi+turn*.54),dy=Math.sin(phi+turn*.54);
     const lobe=r*(.59+.18*Math.cos(phi*.78+2.36*age));
     puff(x+spread*dx,y+spread*dy,z+.64*r*Math.cos(turn+phi),lobe);
    }
   }
  }
  freeTip=false;
 }
 // This lower bank was already present under the bright lip. Its
 // leading margin descends on the cloud clock, independently of the
 // much faster solids. The skirt recedes behind the upper dark edge.
 if(frame>=286&&frame<499){
  const f=smooth01((frame-286)/45)*(1.-smooth01((frame-432)/67));
  const [x,y,h]=knot([[286,-14,58,269],[316,-16,82,251],[347,-19,101,231],
   [371,-21,115,209],[395,-23,128,188],[423,-25,136,163],[461,-29,144,142],[499,-33,150,119]],frame);
  freeTip=true;
  for(let i=0;i<4;i++){
   const s=i/3,u=x+11.*s,v=y-3.*s-10.;
   chain([[u-8,v-44,h+31,11],[u-5,v-23,h+21,13],[u-2,v-7,h+9,13],
    [u,v,h-6,13.9],[u+3,v+5,h-26,14.2],[u+5,v+8,h-51,11]],2.3+i*.71,f,.72,false);
  }
  freeTip=false;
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
