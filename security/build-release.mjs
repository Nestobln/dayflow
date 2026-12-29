import {readFileSync,writeFileSync,mkdirSync,cpSync,rmSync,mkdtempSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
const root=process.cwd(),dist=join(root,'dist'),tmp=mkdtempSync(join(tmpdir(),'dayflow-v43-'));
const digest=(algorithm,bytes)=>createHash(algorithm).update(bytes).digest('base64');
const packages=[{name:'@supabase/supabase-js',version:'2.120.0',paths:{'package/dist/umd/supabase.js':'supabase.js'}},{name:'pdfjs-dist',version:'6.5.438',paths:{'package/build/pdf.min.mjs':'pdf.min.mjs','package/build/pdf.worker.min.mjs':'pdf.worker.min.mjs'}}];
const manifest=[];
const locked=JSON.parse(readFileSync('security/vendor-lock.json','utf8'));
try{
  rmSync(dist,{recursive:true,force:true});mkdirSync(join(dist,'vendor'),{recursive:true});
  for(const p of packages){
    const spec=p.name+'@'+p.version;
    const result=JSON.parse(execFileSync('npm',['pack',spec,'--ignore-scripts','--json','--pack-destination',tmp],{encoding:'utf8'}))[0];
    const tar=join(tmp,result.filename),actual='sha512-'+digest('sha512',readFileSync(tar));
    if(actual!==result.integrity||!locked.some(x=>x.package===spec&&x.packageIntegrity===actual))throw Error('Package integrity mismatch: '+spec);
    for(const [path,name] of Object.entries(p.paths)){
      const buffer=execFileSync('tar',['-xOzf',tar,path],{maxBuffer:32*1024*1024});
      if(!buffer.length)throw Error('Empty asset '+name);
      writeFileSync(join(dist,'vendor',name),buffer);
      manifest.push({package:spec,packageIntegrity:actual,file:name,integrity:'sha384-'+digest('sha384',buffer)});
    }
  }
  if(JSON.stringify(manifest)!==JSON.stringify(locked))throw Error('Vendor asset digest differs from approved lock');
  let html=readFileSync('index.html','utf8').replace(/\r\n?/g,'\n');
  const supabase=manifest.find(x=>x.file==='supabase.js');
  html=html.replace('src="https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.49.4/dist/umd/supabase.js"','src="./vendor/supabase.js" integrity="'+supabase.integrity+'" crossorigin="anonymous"');
  html=html.replaceAll('https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/','./vendor/');
  if(html.includes('cdn.jsdelivr.net'))throw Error('Unvendored runtime dependency');
  if(/\son[a-z]+\s*=/i.test(html.match(/<[^>]+>/g).filter(x=>!x.startsWith('<script')).join('\n')))throw Error('Inline event handler');
  // V44: normal application startup; retain vault reader only on explicit recovery page.
  const modules=['vault.mjs','profile-vault.mjs','legacy-migration.mjs','archive.mjs','recover-v44.mjs','recover-v44.html','workspace-v46.js','foodscan-symbols.js'];
  for(const name of modules)cpSync(join('security',name),join(dist,name));
  // V50: ship original pre-generated AI symbol images as local WebP assets.
  const foodImageManifest=readFileSync('security/foodscan-images.json','utf8');
  const foodImages=JSON.parse(foodImageManifest);
  const foodAssetPaths=[];
  mkdirSync(join(dist,'foodscan-images'),{recursive:true});
  for(const [name,base64] of Object.entries(foodImages)){
    if(!/^[a-z]+$/.test(name)||typeof base64!=='string')throw Error('Invalid food asset');
    const bytes=Buffer.from(base64,'base64');
    if(bytes.subarray(0,4).toString()!=='RIFF'||bytes.subarray(8,12).toString()!=='WEBP'||bytes.length>100000)throw Error('Invalid WebP '+name);
    const path='foodscan-images/'+name+'.webp';
    writeFileSync(join(dist,path),bytes);
    foodAssetPaths.push('./'+path);
  }
  const hashes=[...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)].filter(m=>!/\bsrc=/.test(m[1])).map(m=>"'sha256-"+digest('sha256',m[2])+"'");
  const connect=["'self'","https://api.open-meteo.com","https://geocoding-api.open-meteo.com","https://bcbvbfqraqocnmdzyixc.supabase.co","https://ffwmjhsnznsefphkvndz.supabase.co","wss://bcbvbfqraqocnmdzyixc.supabase.co","wss://ffwmjhsnznsefphkvndz.supabase.co","https://commons.wikimedia.org","https://www.tagesschau.de","https://v6.vbb.transport.rest"];
  const csp=["default-src 'none'","script-src 'self' "+hashes.join(' '),"script-src-attr 'none'","style-src 'self' 'unsafe-inline'","img-src 'self' https: data: blob:","font-src 'self' data:","connect-src "+connect.join(' '),"media-src 'self' https: blob:","frame-src 'self' blob:","worker-src 'self' blob:","manifest-src 'self'","object-src 'none'","base-uri 'none'","form-action 'self'"].join('; ');
  html=html.replace('<meta charset="utf-8">','<meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="'+csp+'"><meta name="referrer" content="no-referrer">');
  writeFileSync(join(dist,'index.html'),html);
  for(const name of ['icon.svg','manifest.webmanifest'])cpSync(name,join(dist,name));
  const assets=['./','./index.html','./icon.svg','./manifest.webmanifest','./vendor/supabase.js','./vendor/pdf.min.mjs','./vendor/pdf.worker.min.mjs',...modules.map(n=>'./'+n),...foodAssetPaths];
  const cacheVersion='dayflow-shell-v46-'+createHash('sha256').update(html+modules.map(n=>readFileSync(join(dist,n),'utf8')).join('')+JSON.stringify(manifest)+foodImageManifest).digest('hex').slice(0,16);
  const sw="const CACHE="+JSON.stringify(cacheVersion)+",ASSETS="+JSON.stringify(assets)+";self.addEventListener('install',e=>e.waitUntil(caches.open(CACHE).then(c=>c.addAll(ASSETS)).then(()=>self.skipWaiting())));self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('dayflow-shell-')&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));self.addEventListener('fetch',e=>{if(e.request.method!=='GET'||!e.request.url.startsWith(self.registration.scope))return;if(e.request.mode==='navigate'){e.respondWith(fetch(e.request,{cache:'no-store'}).catch(()=>caches.open(CACHE).then(c=>c.match('./index.html'))));return}if(ASSETS.some(x=>new URL(x,self.registration.scope).href===e.request.url))e.respondWith(fetch(e.request,{cache:'no-store'}).catch(()=>caches.open(CACHE).then(c=>c.match(e.request))))})";
  writeFileSync(join(dist,'sw.js'),sw);writeFileSync(join(dist,'vendor-integrity.json'),JSON.stringify(manifest,null,2));writeFileSync(join(dist,'.nojekyll'),'');
  console.log('Release candidate built; normal startup; '+hashes.length+' inline script hashes; '+manifest.length+' locally hosted assets.');
}finally{rmSync(tmp,{recursive:true,force:true})}
