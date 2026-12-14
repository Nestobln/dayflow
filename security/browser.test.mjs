import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { resolve, extname, sep } from 'node:path';
const root=resolve('dist'),mime={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.json':'application/json','.webmanifest':'application/manifest+json','.svg':'image/svg+xml'};
const server=createServer(async(req,res)=>{try{const u=new URL(req.url,'http://127.0.0.1');if(u.pathname==='/fixture.html'){res.setHeader('content-type','text/html');res.end('<!doctype html><title>Synthetic fixture</title>');return}const file=resolve(root,'.'+(u.pathname==='/'?'/index.html':u.pathname));if(!file.startsWith(root+sep))throw Error('Path');res.setHeader('content-type',mime[extname(file)]||'application/octet-stream');res.end(await readFile(file))}catch{res.statusCode=404;res.end('Not found')}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://localhost:'+server.address().port;
const browser=await chromium.launch({headless:true,args:['--no-sandbox']});
try{
 const context=await browser.newContext({viewport:{width:393,height:873},acceptDownloads:true});
 await context.route('**/*',route=>route.request().url().startsWith(origin)?route.continue():route.abort());
 const page=await context.newPage();page.on('dialog',d=>d.accept());const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto(origin+'/fixture.html');
 await page.evaluate(async()=>{
   localStorage.setItem('df:wealth',JSON.stringify([{date:'2026-01-01',amount:12345}]));
   localStorage.setItem('df:notes',JSON.stringify([{id:'note-test',title:'Synthetic only',html:'<p>Test</p>',created:1,updated:1}]));
   const db=(name,setup)=>new Promise((ok,fail)=>{const r=indexedDB.open(name,1);r.onupgradeneeded=()=>setup(r.result);r.onsuccess=()=>ok(r.result);r.onerror=()=>fail(r.error)});
   const txDone=t=>new Promise((ok,fail)=>{t.oncomplete=ok;t.onerror=()=>fail(t.error);t.onabort=()=>fail(t.error)});
   let p=await db('dayflow-private-photos',d=>d.createObjectStore('albums')),t=p.transaction('albums','readwrite'),done=txDone(t);t.objectStore('albums').put([new File([new Uint8Array([0,2,255])],'fixture.jpg',{type:'image/jpeg',lastModified:123})],'selected');await done;p.close();
   p=await db('dayflow-ticket-wallet',d=>{const s=d.createObjectStore('tickets',{keyPath:'id'});s.createIndex('hash','hash',{unique:true})});t=p.transaction('tickets','readwrite');done=txDone(t);t.objectStore('tickets').put({id:'ticket-test',title:'Synthetic only',hash:'abc',pdf:new Blob(['%PDF-fake'],{type:'application/pdf'}),category:'Bahn',created:1,analysisVersion:2});await done;p.close();
 });
 await page.goto(origin+'/index.html');await page.locator('#df43Unlock').waitFor({state:'visible',timeout:30000});
 assert.equal(await page.locator('main').isVisible(),false);
 const pass='synthetic local vault 2026';
 await page.locator('#df43Pass').fill(pass);await page.locator('#df43PassConfirm').fill(pass);await page.locator('#df43ClaimInput').check();await page.locator('#df43Unlock').click();
 await page.locator('#df43Migration').waitFor({state:'visible',timeout:30000});
 const downloaded=page.waitForEvent('download');await page.locator('#df43Backup').click();const download=await downloaded;assert.ok(download.suggestedFilename().endsWith('.dfvault'));
 await page.locator('#df43Cleanup').click();await page.locator('main').waitFor({state:'visible',timeout:30000});
 const proof=await page.evaluate(async()=>({original:localStorage.getItem('df:wealth'),wealth:window.dayflowStorage.getItem('df:wealth'),photos:Array.from(new Uint8Array(await (await window.dayflowFiles.photos())[0].arrayBuffer())),pdf:await (await window.dayflowFiles.ticketOp('readonly',x=>x.get('ticket-test'))).pdf.text(),owner:window.dayflowVaultOwner}));
 assert.equal(proof.original,null);assert.ok(proof.wealth.includes('12345'));assert.deepEqual(proof.photos,[0,2,255]);assert.equal(proof.pdf,'%PDF-fake');
 await page.evaluate(async()=>{window.dayflowStorage.setItem('df:securityFixture','persisted');await window.dayflowStorage.flush()});
 await page.evaluate(()=>void window.dayflowLock());await page.locator('#df43Unlock').waitFor({state:'visible',timeout:30000});
 await page.locator('#df43Profile').selectOption(proof.owner);
 await page.locator('#df43Pass').fill('incorrect synthetic pass');await page.locator('#df43Unlock').click();await page.waitForFunction(()=>document.getElementById('df43GateStatus').dataset.error==='true');assert.match(await page.locator('#df43GateStatus').textContent(),/Passphrase stimmt nicht/);assert.equal(await page.locator('main').isVisible(),false);assert.equal(await page.locator('#df43Pass').inputValue(),'incorrect synthetic pass');await page.locator('#df43ShowPass').check();assert.equal(await page.locator('#df43Pass').getAttribute('type'),'text');await page.locator('#df43ShowPass').uncheck();
 await page.locator('#df43Pass').fill(pass);await page.locator('#df43Unlock').click();await page.locator('main').waitFor({state:'visible',timeout:30000});
 assert.equal(await page.evaluate(()=>window.dayflowStorage.getItem('df:securityFixture')),'persisted');
 // Exercise real WebAuthn PRF in Chromium with a virtual platform authenticator.
 const cdp=await context.newCDPSession(page);await cdp.send('WebAuthn.enable');
 const {authenticatorId}=await cdp.send('WebAuthn.addVirtualAuthenticator',{options:{protocol:'ctap2',ctap2Version:'ctap2_1',transport:'internal',hasResidentKey:true,hasUserVerification:true,hasPrf:true,isUserVerified:true,automaticPresenceSimulation:true}});
 await page.evaluate(()=>document.getElementById('df43VaultDialog').showModal());
 await page.locator('#df43DevicePass').fill(pass);await page.locator('#df43VaultDevice').click();
 try{await page.waitForFunction(()=>document.getElementById('df43VaultInfo').textContent.includes('Geräteentsperrung eingerichtet'),undefined,{timeout:30000})}catch(e){console.error('WebAuthn fixture result:',await page.locator('#df43VaultInfo').textContent());throw e}
 await page.locator('#df43VaultClose').click();
 await page.evaluate(()=>void window.dayflowLock());await page.locator('#df43Unlock').waitFor({state:'visible',timeout:30000});
 await page.locator('#df43Profile').selectOption(proof.owner);
 await page.locator('#df43Device').click();await page.locator('main').waitFor({state:'visible',timeout:30000});
 assert.equal(await page.evaluate(()=>window.dayflowStorage.getItem('df:securityFixture')),'persisted');
 await cdp.send('WebAuthn.removeVirtualAuthenticator',{authenticatorId});await cdp.send('WebAuthn.disable');
 console.log('Virtual platform WebAuthn PRF enrollment and encrypted vault unlock passed.');

 await page.evaluate(async()=>{const p=await import('./vendor/pdf.min.mjs');p.GlobalWorkerOptions.workerSrc='./vendor/pdf.worker.min.mjs';const objects=['<< /Type /Catalog /Pages 2 0 R >>','<< /Type /Pages /Kids [3 0 R] /Count 1 >>','<< /Type /Page /Parent 2 0 R /MediaBox [0 0 100 100] >>'];let pdf='%PDF-1.4\n',offsets=[0];for(let i=0;i<objects.length;i++){offsets.push(pdf.length);pdf+=(i+1)+' 0 obj\n'+objects[i]+'\nendobj\n'}const xref=pdf.length;pdf+='xref\n0 4\n0000000000 65535 f \n'+offsets.slice(1).map(x=>String(x).padStart(10,'0')+' 00000 n \n').join('')+'trailer\n<< /Size 4 /Root 1 0 R >>\nstartxref\n'+xref+'\n%%EOF';const task=p.getDocument({data:new TextEncoder().encode(pdf),isEvalSupported:false,enableXfa:false});const doc=await task.promise;if(doc.numPages!==1)throw Error('PDF fixture not parsed');const pg=await doc.getPage(1),v=pg.getViewport({scale:1}),canvas=document.createElement('canvas');canvas.width=v.width;canvas.height=v.height;await pg.render({canvasContext:canvas.getContext('2d'),viewport:v}).promise;await pg.getTextContent();await task.destroy()});
 await page.evaluate(()=>void window.dayflowLock());await page.locator('#df43Unlock').waitFor({state:'visible',timeout:30000});
 await page.locator('#df43Profile').selectOption({label:'Neues lokales Profil'});await page.locator('#df43Pass').fill(pass);await page.locator('#df43PassConfirm').fill(pass);await page.locator('#df43Unlock').click();await page.locator('#df43Migration').waitFor({state:'visible',timeout:30000});await page.locator('#df43Keep').click();await page.locator('main').waitFor({state:'visible',timeout:30000});
 assert.ok(!(await page.evaluate(()=>window.dayflowStorage.getItem('df:wealth')||'')).includes('12345'));
 await page.evaluate(()=>void window.dayflowLock());await page.locator('#df43Unlock').waitFor({state:'visible',timeout:30000});
 await page.locator('#df43Profile').selectOption(proof.owner);
 await page.locator('#df43Pass').fill(pass);await page.locator('#df43Unlock').click();await page.locator('main').waitFor({state:'visible',timeout:30000});
 await page.waitForFunction(()=>!!navigator.serviceWorker.controller,undefined,{timeout:30000});
 await context.setOffline(true);
 await page.evaluate(()=>void window.dayflowLock());await page.locator('#df43Unlock').waitFor({state:'visible',timeout:30000});
 await page.locator('#df43Profile').selectOption(proof.owner);await page.locator('#df43Pass').fill(pass);await page.locator('#df43Unlock').click();await page.locator('main').waitFor({state:'visible',timeout:30000});
 assert.ok((await page.evaluate(()=>window.dayflowStorage.getItem('df:wealth'))).includes('12345'));
 console.log('Browser migration, encrypted photo/PDF, locking, wrong password, account switch, PDF engine and offline startup passed. Page errors:',errors);
 assert.deepEqual(errors,[]);
 await context.close();
 // Regression: an existing signed-in cloud account with legacy local data, as on Android.
 // All cloud responses are synthetic and intercepted; never contact the real account.
 const cloud=await browser.newContext({viewport:{width:393,height:873},serviceWorkers:'block'});
 const owner='00000000-0000-4000-8000-000000000043',project='https://bcbvbfqraqocnmdzyixc.supabase.co';
 const user={id:owner,aud:'authenticated',role:'authenticated',email:'fixture@example.invalid',app_metadata:{},user_metadata:{},created_at:'2026-01-01T00:00:00Z',factors:[]};
 const encode=o=>Buffer.from(JSON.stringify(o)).toString('base64url'),exp=Math.floor(Date.now()/1000)+3600;
 const token=encode({alg:'HS256',typ:'JWT'})+'.'+encode({sub:owner,role:'authenticated',aal:'aal1',exp,iat:exp-3600,session_id:owner})+'.fixture';
 const session={access_token:token,refresh_token:'fixture-refresh',expires_at:exp,expires_in:3600,token_type:'bearer',user};
 await cloud.route('**/*',async route=>{
  const u=new URL(route.request().url());if(u.origin===origin)return route.continue();
  if(u.origin!==project)return route.abort();
  const response=(json,status=200)=>route.fulfill({status,contentType:'application/json',headers:{'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*','Access-Control-Allow-Methods':'GET,POST,OPTIONS'},body:JSON.stringify(json)});
  if(route.request().method()==='OPTIONS')return response({});
  if(u.pathname==='/auth/v1/user')return response(user);
  if(u.pathname==='/auth/v1/token')return response(session);
  if(u.pathname.startsWith('/functions/v1/'))return response({connected:false,events:[],items:[],articles:[]});
  if(u.pathname.startsWith('/rest/v1/'))return response([]);
  return response({});
 });
 const cp=await cloud.newPage();cp.on('dialog',d=>d.accept());const cloudErrors=[];cp.on('pageerror',e=>cloudErrors.push(e.message));
 await cp.goto(origin+'/fixture.html');
 await cp.evaluate(({session})=>{localStorage.setItem('sb-bcbvbfqraqocnmdzyixc-auth-token',JSON.stringify(session));localStorage.setItem('df:wealth',JSON.stringify([{date:'2026-01-01',amount:54321}]));},{session});
 await cp.goto(origin+'/index.html');
 await cp.locator('#df43Account').filter({hasText:'fixture@example.invalid'}).waitFor({state:'visible',timeout:30000});
 await cp.locator('#df43Pass').fill(pass);await cp.locator('#df43PassConfirm').fill(pass);await cp.locator('#df43ClaimInput').check();await cp.locator('#df43Unlock').click();
 await cp.locator('#df43Migration').waitFor({state:'visible',timeout:30000});await cp.locator('#df43Keep').click();
 try{await cp.locator('main').waitFor({state:'visible',timeout:30000})}catch(e){console.error('Cloud fixture startup:',await cp.locator('#df43GateStatus').textContent(),cloudErrors);throw e}
 assert.equal(await cp.evaluate(()=>window.dayflowVaultOwner),owner);
 assert.ok((await cp.evaluate(()=>window.dayflowStorage.getItem('df:wealth'))).includes('54321'));
 await cp.evaluate(()=>void window.dayflowLock());await cp.locator('#df43Unlock').waitFor({state:'visible',timeout:30000});
 await cp.locator('#df43Pass').fill(pass);await cp.locator('#df43Unlock').click();
 try{await cp.locator('main').waitFor({state:'visible',timeout:30000})}catch(e){console.error('Cloud fixture retry:',await cp.locator('#df43GateStatus').textContent(),cloudErrors);throw e}
 assert.equal(await cp.evaluate(()=>window.dayflowVaultOwner),owner);
 assert.ok((await cp.evaluate(()=>window.dayflowStorage.getItem('df:wealth'))).includes('54321'));
 assert.deepEqual(cloudErrors,[]);
 console.log('Existing signed-in account migration and unlock after reload passed.');
 await cloud.close();
}finally{await browser.close();await new Promise(r=>server.close(r))}
