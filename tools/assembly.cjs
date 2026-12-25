// Evaluate the same pure functions as the viewer, with no GPU or DOM.
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const base=path.join(__dirname,'..');
const text=f=>fs.readFileSync(path.join(base,f),'utf8');
const read=f=>JSON.parse(text('data/'+f+'.json'));
const files=['objects','fragments','core-layout','spire','falling','origins','frame-a','hat-truss','core-frame','field','render'];
const c=vm.runInNewContext(files.map(f=>text(f+'.js')).join('\n')+
 '\n;({FieldParts,SmallParts,CoreLayout,Spire,FallingSections,OriginFit,FrameA,HatTruss,CoreFrame,Graphics})');
const {FieldParts:P,SmallParts:S,CoreLayout:L,Spire,FallingSections:F,OriginFit:O,HatTruss:H,CoreFrame:C,Graphics:R}=c;
const s=read('scene'),stock=read('core-stock'),ground=read('fronts');
s.fork=ground.fork;s.counterArc=ground.counterArc;
module.exports={FrameA:c.FrameA,base,read,s,stock,P,S,L,Spire,F,O,H,C,R};
