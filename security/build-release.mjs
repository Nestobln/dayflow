import {readFileSync,writeFileSync,mkdirSync,cpSync,rmSync,mkdtempSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
const root=process.cwd(),dist=join(root,'dist'),tmp=mkdtempSync(join(tmpdir(),'dayflow-v43-'));
const digest=(algorithm,bytes)=>createHash(algorithm).update(bytes).digest('base64');
const packages=[{name:'@supabase/supabase-js',version:'2.49.4',paths:{'package/dist/umd/supabase.js':'supabase.js'}},{name:'pdfjs-dist',version:'4.10.38',paths:{'package/build/pdf.min.mjs':'pdf.min.mjs','package/build/pdf.worker.min.mjs':'pdf.worker.min.mjs'}}];
const manifest=[];
try{
  rmSync(dist,{recursive:true,force:true});mkdirSync(join(dist,'vendor'),{recursive:true});
  for(const p of packages){
    const spec=p.name+'@'+p.version;
    const result=JSON.parse(execFileSync('npm',['pack',spec,'--ignore-scripts','--json','--pack-destination',tmp],{encoding:'utf8'}))[0];
    const tar=join(tmp,result.filename),actual='sha512-'+digest('sha512',readFileSync(tar));
    if(actual!==result.integrity)throw Error('Package integrity mismatch: '+spec);
    for(const [path,name] of Object.entries(p.paths)){
      const buffer=execFileSync('tar',['-xOzf',tar,path],{maxBuffer:32*1024*1024});
      if(!buffer.length)throw Error('Empty asset '+name);
      writeFileSync(join(dist,'vendor',name),buffer);
      manifest.push({package:spec,packageIntegrity:actual,file:name,integrity:'sha384-'+digest('sha384',buffer)});
    }
  }
  let html=readFileSync('index.html','utf8').replace(/\r\n?/g,'\n');
  const supabase=manifest.find(x=>x.file==='supabase.js');
  html=html.replace('src="https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.49.4/dist/umd/supabase.js"','src="./vendor/supabase.js" integrity="'+supabase.integrity+'" crossorigin="anonymous"');
  html=html.replaceAll('https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/','./vendor/');
  if(html.includes('cdn.jsdelivr.net'))throw Error('Unvendored runtime dependency');
  if(/\son[a-z]+\s*=/i.test(html.match(/<[^>]+>/g).filter(x=>!x.startsWith('<script')).join('\n')))throw Error('Inline event handler');
  const hashes=[...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)].filter(m=>!/\bsrc=/.test(m[1])).map(m=>"'sha256-"+digest('sha256',m[2])+"'");
  const connect=["'self'","https://api.open-meteo.com","https://geocoding-api.open-meteo.com","https://bcbvbfqraqocnmdzyixc.supabase.co","https://ffwmjhsnznsefphkvndz.supabase.co","wss://bcbvbfqraqocnmdzyixc.supabase.co","wss://ffwmjhsnznsefphkvndz.supabase.co","https://commons.wikimedia.org","https://www.tagesschau.de","https://v6.vbb.transport.rest"];
  const csp=["default-src 'none'","script-src 'self' "+hashes.join(' '),"script-src-attr 'none'","style-src 'self' 'unsafe-inline'","img-src 'self' https: data: blob:","font-src 'self' data:","connect-src "+connect.join(' '),"media-src 'self' https: blob:","frame-src 'self' blob:","worker-src 'self' blob:","manifest-src 'self'","object-src 'none'","base-uri 'none'","form-action 'self'"].join('; ');
  html=html.replace('<meta charset="utf-8">','<meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="'+csp+'"><meta name="referrer" content="no-referrer">');
  writeFileSync(join(dist,'index.html'),html);
  for(const name of ['icon.svg','manifest.webmanifest'])cpSync(name,join(dist,name));
  const sw=readFileSync('sw.js','utf8').replace('dayflow-shell-v42','dayflow-shell-v43').replace("'./manifest.webmanifest']","'./manifest.webmanifest','./vendor/supabase.js','./vendor/pdf.min.mjs','./vendor/pdf.worker.min.mjs']").replace("if(e.request.mode!=='navigate'||!e.request.url.startsWith(self.registration.scope))return;","if(!e.request.url.startsWith(self.registration.scope))return;if(e.request.mode!=='navigate'){const u=new URL(e.request.url);if(u.pathname.startsWith(new URL('vendor/',self.registration.scope).pathname))e.respondWith(caches.match(e.request).then(r=>r||fetch(e.request)));return;}");
  writeFileSync(join(dist,'sw.js'),sw);writeFileSync(join(dist,'vendor-integrity.json'),JSON.stringify(manifest,null,2));writeFileSync(join(dist,'.nojekyll'),'');
  console.log('Release candidate built; '+hashes.length+' inline script hashes; '+manifest.length+' locally hosted assets.');
}finally{rmSync(tmp,{recursive:true,force:true})}
