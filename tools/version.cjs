// The top entry in CHANGELOG.md is the version shown on every page.
// Use --write to stamp the static pages. No runtime network request.
const fs=require('node:fs'),path=require('node:path');
const root=path.join(__dirname,'..');
const read=f=>fs.readFileSync(path.join(root,f),'utf8');
const versions=Array.from(read('CHANGELOG.md').matchAll(/^## v(\d+\.\d+\.\d+)\s*$/gm),m=>m[1]);
if(!versions.length)throw Error('Add a version heading to CHANGELOG.md');
for(let i=1;i<versions.length;i++){
 if(versions[i-1].localeCompare(versions[i],'en',{numeric:true})<=0)throw Error('Releases must be newest first');
}
const version=versions[0];
for(const file of fs.readdirSync(root).filter(s=>s.endsWith('.html'))){
 const html=read(file);
 if(html.split('<span class="version">').length!==2||!/<a class="brand" href="\.\/"/.test(html))throw Error('Check the home link on '+file);
 const next=html.replace(/(<span class="version">)v[^<]+/,(_,a)=>a+'v'+version)
  .replace(/((?:href|src)="[\w.-]+\.(?:css|js))(\?v=[^"]+)?"/g,(_,a)=>a+'?v='+version+'"');
 if(next===html)continue;
 if(!process.argv.includes('--write'))throw Error('Stale version on '+file+'. Run node tools/version.cjs --write');
 fs.writeFileSync(path.join(root,file),next)
}
console.log('North Tower v'+version);
