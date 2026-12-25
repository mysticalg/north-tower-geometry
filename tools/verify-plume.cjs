// Regression test for the suspended column seen from Hoboken.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const assert=require('node:assert/strict');
const read=f=>fs.readFileSync(path.join(__dirname,'..',f));
const code=read('render.js').toString();
const prepare=vm.runInNewContext('('+code.slice(code.indexOf('function suspendedSections('),
 code.indexOf('// The four silhouette measurements'))+')');
const source=read('data/hanging.bin'),copy=Buffer.from(source),fit=prepare(source);
assert.deepEqual(source,copy);
assert.equal(fit.length,source.length);
const stride=218*4;
for(let i=0;i<fit.length;i++){
 const n=2*Math.floor(i/stride),j=i%436;
 assert.ok(Number.isFinite(fit[i])&&fit[i]>=0&&fit[i]<=1);
 if(n<=426||n>=884||j>=200||j%4===3||((i%stride)>=436&&j%4===2))
  assert.equal(fit[i],Math.fround(source[i]/255),'unaffected channel '+i)
}
// Rightmost extent of the fitted section in the Hoboken direction, in metres.
function edge(n,j,revised){
 const i=n/2*stride+4*j,b=k=>revised?255*fit[i+k]:source[i+k],x=-.68349504,y=-.72995516;
 return x*(b(0)-30)+y*(b(1)-202)+b(2)/2+(x*x-y*y)*(b(436)-128)/4+x*y*(b(437)-128)/2
}
function jump(revised,step){
 let max=0;
 for(let n=554;n<=904-step;n+=2)for(let j=13;j<42;j++)
  max=Math.max(max,Math.abs(edge(n+step,j,revised)-edge(n,j,revised)));
 return max
}
const before=jump(false,24),after=jump(true,24),short=jump(true,2);
console.log('Hoboken, maximum change in 0.8 s (m)',before.toFixed(2),'->',after.toFixed(2),'and in 2 ticks',short.toFixed(2));
assert.ok(before>40&&after<11&&short<2);
