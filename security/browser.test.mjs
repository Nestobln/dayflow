import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { resolve, extname, sep } from 'node:path';
const root=resolve('dist'),mime={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.json':'application/json','.webmanifest':'application/manifest+json','.svg':'image/svg+xml','.webp':'image/webp'};
const server=createServer(async(req,res)=>{try{const u=new URL(req.url,'http://localhost');if(u.pathname==='/fixture.html'){res.setHeader('content-type','text/html');res.end('<!doctype html><title>Synthetic fixture</title>');return}const file=resolve(root,'.'+(u.pathname==='/'?'/index.html':u.pathname));if(!file.startsWith(root+sep))throw Error('Path');res.setHeader('content-type',mime[extname(file)]||'application/octet-stream');res.end(await readFile(file))}catch{res.statusCode=404;res.end('Not found')}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://localhost:'+server.address().port;
const browser=await chromium.launch({headless:true,args:['--no-sandbox']});
try {
 const context=await browser.newContext({viewport:{width:393,height:873}});
 await context.route('**/*',r=>r.request().url().startsWith(origin)?r.continue():r.abort());
 const page=await context.newPage();page.on('dialog',d=>d.accept());const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto(origin+'/fixture.html');
 await page.evaluate(async()=>{
  const {openRepository,createProfile,encryptedRecords}=await import('/profile-vault.mjs');
  const {encryptedFiles}=await import('/legacy-migration.mjs');
  const repo=await openRepository(),owner='offline-test-44',key=await createProfile(repo,owner,'synthetic local vault 2026'),v=encryptedRecords(repo,owner,key);
  await v.write('local-storage',{'df:wealth':JSON.stringify([{id:'restored-wealth',date:'2026-01-01',amount:54321}]),'df:noteLayout':'grid'});
  const f=encryptedFiles(v);await f.savePhotos([new File([new Uint8Array([0,2,255])],'fixture.jpg',{type:'image/jpeg',lastModified:123})]);await f.ticketOp('readwrite',x=>x.add({id:'ticket-test',title:'Synthetic only',hash:'abc',pdf:new Blob(['%PDF-fake'],{type:'application/pdf'}),category:'Bahn',created:1,analysisVersion:2}));
  v.lock();repo.close();localStorage.setItem('df:wealth',JSON.stringify([{id:'legacy-wealth',date:'2026-01-01',amount:12345}]));
 });
 await page.goto(origin+'/index.html');await page.locator('main').waitFor({state:'visible',timeout:30000});
 assert.equal(await page.locator('#df43Gate').count(),0);
 assert.ok((await page.evaluate(()=>localStorage.getItem('df:wealth'))).includes('12345'));
 assert.equal(await page.evaluate(()=>document.getElementById('assistantPrivate').checked),true);
 await page.goto(origin+'/recover-v44.html');await page.waitForFunction(()=>document.getElementById('profile').value==='offline-test-44');
 await page.locator('#pass').fill('incorrect synthetic pass');await page.locator('#read').click();await page.waitForFunction(()=>document.getElementById('status').textContent.includes('Passphrase stimmt nicht'));
 await page.locator('#pass').fill('synthetic local vault 2026');await page.locator('#read').click();await page.locator('#actions').waitFor({state:'visible'});
 await page.locator('#restore').click();await page.waitForFunction(()=>document.getElementById('status').textContent.startsWith('Übernommen:'));
 assert.ok((await page.evaluate(()=>localStorage.getItem('df:wealth'))).includes('12345'));
 const proof=await page.evaluate(async()=>{const {readLegacyFiles}=await import('/legacy-migration.mjs');const f=await readLegacyFiles();return {photo:[...new Uint8Array(await f.photos[0].arrayBuffer())],pdf:await f.tickets[0].pdf.text(),layout:localStorage.getItem('df:noteLayout')}});
 assert.deepEqual(proof.photo,[0,2,255]);assert.equal(proof.pdf,'%PDF-fake');assert.equal(proof.layout,'grid');
 await page.locator('#replace').click();await page.waitForFunction(()=>localStorage.getItem('df:wealth').includes('54321'));
 assert.ok(await page.evaluate(()=>Object.keys(localStorage).some(k=>k.startsWith('df:backup-before-v44-restore:'))));
 await page.goto(origin+'/index.html');await page.locator('main').waitFor({state:'visible'});
 assert.ok((await page.evaluate(()=>localStorage.getItem('df:wealth'))).includes('54321'));
 assert.equal(await page.locator('#df43Gate').count(),0);
 await page.evaluate(async()=>{const {openRepository,unlockProfile,encryptedRecords}=await import('/profile-vault.mjs');const r=await openRepository(),v=encryptedRecords(r,'offline-test-44',await unlockProfile(r,'offline-test-44','synthetic local vault 2026'));if(!(await v.read('local-storage'))['df:wealth'].includes('54321'))throw Error('Encrypted original changed');v.lock();r.close()});

 // V48: wealth is finance-only, including expanded and layout-editing views.
 const wealthTile=page.locator('#dashboard > [data-key="wealth"]');
 const tab=area=>page.locator('#df40Nav button[data-area="'+area+'"]');
 assert.equal(await wealthTile.count(),1);
 assert.equal(await wealthTile.isVisible(),false);
 await page.locator('#df40More').click();
 assert.equal(await wealthTile.isVisible(),false);
 assert.equal(await page.locator('#dayflowQuickNav [data-tile-jump="wealth"]').count(),0);
 await page.evaluate(()=>document.getElementById('dashboard').classList.add('editing'));
 assert.equal(await wealthTile.isVisible(),false);
 await page.evaluate(()=>document.getElementById('dashboard').classList.remove('editing'));
 await page.locator('#df40More').click();
 await tab('finance').click();
 await wealthTile.waitFor({state:'visible'});
 assert.equal(await page.evaluate(()=>location.hash),'#finanzen');
 for(const area of ['plan','services','home']){
   await tab(area).click();
   assert.equal(await wealthTile.isVisible(),false);
 }
 assert.equal(await page.evaluate(()=>window.dayflowOpenVoiceView('wealth')),true);
 await wealthTile.waitFor({state:'visible'});
 assert.equal(await page.evaluate(()=>location.hash),'#finanzen');
 assert.equal(await page.evaluate(()=>window.dayflowWealthLatest().amount),54321);
 console.log('V48 finance-only wealth: normal, expanded, editing, other tabs and voice navigation passed.');

 // Planning notes: direct access, preview, editor, persistence, route and responsive layout.
 await tab('plan').click();
 const planNotes=page.locator('#notePlanSection'),noteFixture='Planung Testnotiz';
 await planNotes.waitFor({state:'visible'});
 assert.equal(await page.locator('#df40AreaLinks button').filter({hasText:/^Notizen$/}).count(),1);
 assert.equal(await page.locator('#notePlanPreview .plan-note-card').count(),0);
 await page.locator('#notePlanQuick').click();
 await page.locator('#notesPage').waitFor({state:'visible'});
 assert.equal(await tab('plan').getAttribute('aria-current'),'page');
 await page.locator('#noteTitle').fill(noteFixture);
 await page.locator('#noteBody').fill('Synthetische Notiz für den Planungstest');
 await page.locator('#notePlanBack').click();
 await planNotes.waitFor({state:'visible'});
 assert.equal(await page.evaluate(()=>location.hash),'#planung');
 assert.equal(await page.locator('#notePlanPreview .plan-note-card').filter({hasText:noteFixture}).count(),1);
 for(const width of [360,393,820,1440]){
   await page.setViewportSize({width,height:873});
   const box=await planNotes.boundingBox();
   assert.ok(box&&box.x>=-1&&box.x+box.width<=width+1,'Planning notes overflow '+width);
 }
 await page.setViewportSize({width:393,height:873});
 await page.locator('#notePlanPreview .plan-note-card').filter({hasText:noteFixture}).click();
 await page.locator('#noteEditor').waitFor({state:'visible'});
 assert.equal(await page.locator('#noteTitle').inputValue(),noteFixture);
 await page.locator('#notePlanBack').click();
 await page.reload();await planNotes.waitFor({state:'visible'});
 assert.equal(await page.locator('#notePlanPreview .plan-note-card').filter({hasText:noteFixture}).count(),1);
 await page.locator('#notePlanAll').click();
 await page.locator('#notesPage').waitFor({state:'visible'});
 assert.equal(await tab('plan').getAttribute('aria-current'),'page');
 await page.locator('#noteCards .note-card').filter({hasText:noteFixture}).click();
 await page.locator('#noteDelete').click();
 await page.locator('#notePlanBack').click();
 assert.equal(await page.locator('#notePlanPreview .plan-note-card').filter({hasText:noteFixture}).count(),0);
 // Compact note wall: optional title, hidden category, all pages, touch swipe and page controls.
 await page.evaluate(()=>{for(let i=1;i<=8;i++)window.dayflowAssistantNote({title:'Notiz Raster '+i,text:'Synthetischer Inhalt '+i,category:'Arbeit',pin:i===1});window.dayflowAssistantNote({title:'',text:'Synthetischer Text ohne Titel',category:'Privat',pin:false})});
 const noteWall=page.locator('#notePlanPreview'),notePages=noteWall.locator('.plan-note-page'),noteDots=page.locator('#notePlanDots .plan-page-dot');
 assert.equal(await notePages.count(),3);
 assert.equal(await noteWall.locator('.plan-note-card').count(),9);
 assert.equal(await notePages.first().locator('.plan-note-card').count(),4);
 assert.equal(await notePages.nth(1).locator('.plan-note-card').count(),4);
 assert.equal(await notePages.nth(2).locator('.plan-note-card').count(),1);
 assert.equal(await notePages.first().locator('.plan-note-card').first().getAttribute('data-pinned'),'true');
 assert.equal(await noteWall.locator('.plan-note-pin').count(),1);
 const untitled=noteWall.locator('.plan-note-card').filter({hasText:'Synthetischer Text ohne Titel'});
 assert.equal(await untitled.locator('strong').count(),0);
 assert.equal(await untitled.innerText(),'Synthetischer Text ohne Titel');
 assert.equal(await noteWall.locator('.plan-note-card small').count(),0);
 assert(!/Ohne Titel|Privat|Arbeit/.test(await noteWall.innerText()));
 const notePageAt=async i=>{await page.waitForFunction(i=>{const p=document.getElementById('notePlanPreview'),d=document.querySelectorAll('#notePlanDots button');return d[i]?.getAttribute('aria-current')==='true'&&Math.abs(p.scrollLeft-(p.children[i].offsetLeft-p.children[0].offsetLeft))<3},i)};
 await noteDots.nth(2).click();await notePageAt(2);
 await noteWall.focus();await noteWall.press('ArrowLeft');await notePageAt(1);
 await noteWall.press('Home');await notePageAt(0);
 // A real horizontal Chromium touch gesture must move the native scroll-snap carousel.
 await noteWall.scrollIntoViewIfNeeded();const bounds=await noteWall.boundingBox(),cdp=await context.newCDPSession(page);
 await cdp.send('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:1});
 const sx=Math.round(bounds.x+bounds.width*.84),ex=Math.round(bounds.x+bounds.width*.12),sy=Math.round(bounds.y+bounds.height*.3);
 await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:sx,y:sy}]});
 for(let n=1;n<=10;n++){await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:Math.round(sx+(ex-sx)*n/10),y:sy}]});await page.waitForTimeout(22)}
 await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await notePageAt(1);
 await cdp.send('Emulation.setTouchEmulationEnabled',{enabled:false});await cdp.detach();
 await noteDots.first().click();await notePageAt(0);
 const originalDesign=await page.evaluate(()=>document.body.dataset.design);
 for(const design of ['glass','editorial','midnight']){
   await page.evaluate(d=>document.body.dataset.design=d,design);
   for(const width of [360,393,820,1440]){
     await page.setViewportSize({width,height:873});
     const dimensions=await notePages.evaluateAll(els=>els.map(e=>({w:e.getBoundingClientRect().width,h:e.getBoundingClientRect().height,cols:getComputedStyle(e).gridTemplateColumns.split(' ').length})));
     assert.equal(dimensions.length,3);assert.ok(dimensions.every(x=>x.cols===2&&Math.abs(x.h-dimensions[0].h)<1&&Math.abs(x.w-dimensions[0].w)<1),'Note pages have equal dimensions and two columns '+design+' '+width);
     assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),'Notes page overflow '+design+' '+width);
   }
 }
 await page.evaluate(d=>document.body.dataset.design=d,originalDesign);await page.setViewportSize({width:393,height:873});
 // A blank, unpinned draft remains in the archive but cannot crowd out real notes in the widget.
 await page.evaluate(()=>window.dayflowAssistantNote({title:'',text:'',category:'Privat',pin:false}));
 assert.equal(await noteWall.locator('.plan-note-card').count(),9);
 const singleNav=async active=>{
   await page.waitForFunction(a=>{const legacy=document.getElementById('bottomNav'),nav=document.getElementById('df40Nav'),b=nav.querySelector('[data-area="'+a+'"]');return getComputedStyle(legacy).display==='none'&&legacy.getClientRects().length===0&&getComputedStyle(nav).display==='grid'&&b?.getAttribute('aria-current')==='page'},active);
   assert.equal(await page.locator('#bottomNav').isVisible(),false);
   assert.equal(await page.locator('#df40Nav').isVisible(),true);
   assert.equal(await page.locator('#df40Nav button[aria-current="page"]').count(),1);
   const v=await page.locator('#df40Nav').evaluate(el=>({bg:getComputedStyle(el).backgroundImage,color:getComputedStyle(el).backgroundColor,b:el.getBoundingClientRect().toJSON(),padding:parseFloat(getComputedStyle(document.querySelector('main')).paddingBottom)}));
   assert(v.b.x>=0&&v.b.right<=await page.evaluate(()=>innerWidth)+1,'Navigation must remain within viewport');
   assert(v.padding>v.b.height,'Main needs bottom clearance');
   assert(v.bg!=='none'||v.color!=='rgba(0, 0, 0, 0)','Navigation must have its own surface');
 };
 for(const design of ['glass','editorial','midnight']){
   await page.evaluate(d=>document.body.dataset.design=d,design);
   await tab('plan').click();await singleNav('plan');
   const visuals=await page.locator('#notePlanPreview .plan-note-card').evaluateAll(cards=>cards.slice(0,4).map(el=>({background:getComputedStyle(el).backgroundImage,border:getComputedStyle(el).borderTopColor,radius:getComputedStyle(el).borderRadius})));
   assert(visuals.every(v=>v.background.startsWith('linear-gradient')&&v.border!=='rgba(0, 0, 0, 0)'&&parseFloat(v.radius)>=12),'Each note shows a colored surface, visible border and rounded edges in '+design);
   assert.notEqual(visuals[0].background,visuals[1].background,'Separate colored cards '+design);
   assert((await page.locator('#notePlanQuick').evaluate(el=>getComputedStyle(el).backgroundImage)).startsWith('linear-gradient'),'Colored add button '+design);
   assert((await page.locator('#notePlanAll').evaluate(el=>getComputedStyle(el).backgroundColor))!=='rgba(0, 0, 0, 0)'||await page.locator('#notePlanAll').evaluate(el=>getComputedStyle(el).backgroundImage)!=='none');
   await page.locator('#notePlanAll').click();await page.locator('#notesPage').waitFor({state:'visible'});await singleNav('plan');
   const archiveUntitled=page.locator('#noteCards .note-card').filter({hasText:'Synthetischer Text ohne Titel'});
   assert.equal(await archiveUntitled.locator('strong').count(),0);
   assert.equal(await archiveUntitled.locator('.note-excerpt').innerText(),'Synthetischer Text ohne Titel');
   assert.equal(await page.locator('#noteCards .note-card[aria-label="Leere Notiz"]').count(),1);
   await tab('news').click();await page.locator('#newsMagazine').waitFor({state:'visible'});await singleNav('news');
   await tab('plan').click();await page.locator('#df40AreaLinks').getByRole('button',{name:'Aufgaben',exact:true}).click();await page.locator('#todoPage').waitFor({state:'visible'});await singleNav('plan');
   await tab('plan').click();await page.locator('#df40AreaLinks').getByRole('button',{name:'Tickets',exact:true}).click();await page.locator('#ticketsPage').waitFor({state:'visible'});await singleNav('plan');
   await tab('services').click();await page.locator('#df40AreaLinks').getByRole('button',{name:'DHL',exact:true}).click();await page.locator('#parcelPage').waitFor({state:'visible'});await singleNav('services');
   for(const area of ['home','finance','services','foodscan']){await tab(area).click();await singleNav(area)}
 }
 await page.evaluate(d=>document.body.dataset.design=d,originalDesign);await tab('plan').click();
 console.log('Single navigation across all primary and detail routes, opaque note card styling, titleless archive and blank draft protection passed in all three designs.');
 console.log('Compact note wall: 2×2 pages, 9 notes, titleless notes, no categories, pinned first, real touch swipe, dots, keyboard, three designs and four widths passed.');
 await tab('services').click();
 assert.equal(await planNotes.isVisible(),false);
 assert.equal(await page.locator('#df40AreaLinks button').filter({hasText:/^Notiz(archiv|en)$/}).count(),0);
 await tab('finance').click();
 assert.equal(await planNotes.isVisible(),false);
 console.log('Planning notes: direct new note, editor, persistence, archive, removal from services, and four viewport widths passed.');

 // Food diary home widget: empty data, native layout controls, navigation, illustration and design switching.
 const nutrition=page.locator('#dashboard > [data-key="nutrition"]');
 assert.equal(await nutrition.isVisible(),false);await tab('home').click();await nutrition.waitFor({state:'visible'});
 assert.equal(await page.locator('#nutritionValueKcal').textContent(),'—');
 assert.equal(await page.locator('#nutritionHomePhoto').getAttribute('src'),'./foodscan-images/bowl.webp');
 assert.equal(await page.locator('#nutritionHomeCaption').textContent(),'Beispielbild');
 await page.locator('header [data-df43-settings]').click();
 await page.locator('#widgets [data-widget="nutrition"]').uncheck();assert.equal(await nutrition.isVisible(),false);
 await page.locator('#widgets [data-widget="nutrition"]').check();assert.equal(await nutrition.isVisible(),true);
 await page.locator('#settings [data-df43-close]').click();
 for(const design of ['glass','editorial','midnight']){
   await page.locator('header [data-df43-settings]').click();await page.locator('#designSelect').selectOption(design);await page.locator('#settings [data-df43-close]').click();
   for(const width of [360,393,820,1440]){
     await page.setViewportSize({width,height:873});
     const box=await nutrition.boundingBox();assert.ok(box&&box.x>=-1&&box.x+box.width<=width+1,'Nutrition home card overflow '+design+' '+width);
     assert.equal(await nutrition.locator('.nutrition-ring').count(),3);
   }
   await page.setViewportSize({width:393,height:873});
   await page.locator('#nutritionHomeOpen').click();await page.locator('#foodScanPage').waitFor();
   assert.equal(await page.evaluate(()=>location.hash),'#food-scan');
   const styles=await page.locator('#foodScanPage').evaluate(el=>({card:getComputedStyle(el.querySelector('#fsOverview')).backgroundColor,surface:getComputedStyle(el).getPropertyValue('--fs-surface').trim(),ink:getComputedStyle(el).getPropertyValue('--fs-text').trim()}));
   assert.ok(styles.surface&&styles.ink,'Missing theme tokens '+design);
   if(design==='editorial')assert.equal(styles.surface,'#fff');if(design==='midnight')assert.ok(styles.surface.includes('gradient')||styles.surface.includes('#'));
   await page.locator('#fsBack').click();await nutrition.waitFor({state:'visible'});
 }
 await page.locator('header [data-df43-settings]').click();await page.locator('#designSelect').selectOption('editorial');await page.locator('#settings [data-df43-close]').click();
 console.log('Nutrition home widget: empty state, toggle, all three themes, full Food Scan navigation, four responsive widths passed.');
 // V49: Food Scan is a separate responsive page; photos are never persisted.
 await page.locator('#nutritionHomeOpen').click();
 await page.locator('#foodScanPage').waitFor({state:'visible'});
 assert.equal(await page.evaluate(()=>location.hash),'#food-scan');
 assert.equal(await page.locator('#dashboard').isVisible(),false);
 for(const width of [360,393,820,1440]){
   await page.setViewportSize({width,height:873});
   const box=await page.locator('#foodScanPage').boundingBox();
   assert.ok(box&&box.x>=0&&box.x+box.width<=width+1,'Food Scan page overflows viewport '+width);
 }
 await page.setViewportSize({width:393,height:873});
 // V50: pre-generated illustrations follow the recognized dish and never reuse original photos.
 await page.locator('#fsManual').click();
 await page.locator('#fsName').fill('Penne mit Tomatensauce');
 await page.locator('#fsAiPhoto').waitFor({state:'visible'});
 await page.waitForFunction(()=>document.getElementById('fsAiPhoto').naturalWidth>0);
 assert.equal(await page.locator('#fsAiPhoto').getAttribute('src'),'./foodscan-images/pasta.webp');
 assert.ok((await page.locator('#fsAiLabel').innerText()).includes('KI-Symbolbild'));
 await page.locator('#fsName').fill('Hähnchen mit Reis und Avocado');
 assert.equal(await page.locator('#fsAiPhoto').getAttribute('src'),'./foodscan-images/bowl.webp');
 await page.locator('#fsNotes').fill('Ohne Reis, mit Pommes');
 assert.equal(await page.locator('#fsAiPhoto').isVisible(),false);
 await page.locator('#fsNotes').fill('');
 for(const dish of ['Spaghetti Carbonara','Hähnchen mit Pommes','Gemüse-Pizza','Apfel','Thunfisch-Sandwich','Unbekanntes Gericht XYZ']){
   await page.locator('#fsName').fill(dish);
   assert.equal(await page.locator('#fsAiPhoto').isVisible(),false,'Unexpected symbol for '+dish);
 }
 await page.locator('#fsNotes').fill('Hähnchen');
 assert.equal(await page.locator('#fsAiPhoto').isVisible(),false);
 await page.locator('#fsNotes').fill('');
 await page.locator('#fsName').fill('Unbekanntes Gericht XYZ');
 assert.equal(await page.locator('#fsAiPhoto').isVisible(),false);
 await page.locator('#fsCancel').click();
 // Simulate a successful authenticated image analysis without accessing a real user or remote provider.
 await page.evaluate(()=>{
   window.__foodScanOriginalFetch=window.fetch;
   window.__foodScanOriginalClient=window.dayflowCloudClient;
   window.dayflowCloudClient={auth:{getSession:async()=>({data:{session:{user:{id:window.dayflowWorkspace.owner},access_token:'synthetic-fixture'}}}),onAuthStateChange:()=>({data:{subscription:{unsubscribe(){}}}})}};
   window.fetch=async (url,options)=>{
     if(String(url).includes('/functions/v1/dayflow-food-scan')){
       window.__foodScanMockProof={original:document.getElementById('fsPhoto').getAttribute('src'),input:document.getElementById('fsGalleryInput').value,action:JSON.parse(options.body).action};
       return new Response(JSON.stringify({name:'Pizza Margherita',grams:300,kcal:620,protein:42,carbs:65,fat:21,source:'KI-Schätzung'}),{status:200,headers:{'Content-Type':'application/json'}});
     }
     return window.__foodScanOriginalFetch(url,options);
   };
 });
 const foodPng=await page.evaluate(()=>{const canvas=document.createElement('canvas');canvas.width=12;canvas.height=12;canvas.getContext('2d').fillRect(0,0,12,12);return canvas.toDataURL('image/png').split(',')[1]});
 await page.locator('#fsGalleryInput').setInputFiles({name:'synthetic-analysed.png',mimeType:'image/png',buffer:Buffer.from(foodPng,'base64')});
 await page.locator('#fsPhoto').waitFor({state:'visible'});
 assert.equal(await page.locator('#fsAiPhoto').isVisible(),false);
 // V56: photo analysis starts directly from its button, with no inline warning or added dialog.
 assert.equal(await page.locator('#fsPhotoConfirm p').count(),0);
 assert.equal(await page.locator('#fsStatus').innerText(),'');
 await page.evaluate(()=>{window.__foodConfirmOriginal=window.confirm;window.confirm=()=>{throw new Error('Unexpected photo confirmation')}});
 await page.locator('#fsAnalyze').click();
 await page.locator('#fsAiPhoto').waitFor({state:'visible'});
 await page.evaluate(()=>{window.confirm=window.__foodConfirmOriginal;delete window.__foodConfirmOriginal});
 await page.locator('#fsAiPhoto').waitFor({state:'visible'});
 await page.waitForFunction(()=>document.getElementById('fsAiPhoto').naturalWidth>0);
 assert.equal(await page.locator('#fsAiPhoto').getAttribute('src'),'./foodscan-images/pizza.webp');
 assert.equal(await page.locator('#fsPhoto').getAttribute('src'),null);
 assert.deepEqual(await page.evaluate(()=>window.__foodScanMockProof),{original:null,input:'',action:'photo'});
 assert.equal(await page.locator('#fsGalleryInput').inputValue(),'');
 // V51: a second dish requests a new photo from recognized text only, and the result is in-memory.
 await page.locator('#fsCancel').click();
 await page.evaluate(()=>{
   window.__foodImageCalls=[];
   window.__foodScanCount=0;
   window.fetch=async (url,options)=>{
     if(!String(url).includes('/functions/v1/dayflow-food-scan'))return window.__foodScanOriginalFetch(url,options);
     const body=JSON.parse(options.body);
     if(body.action==='generate-image'){
       window.__foodImageCalls.push({body,original:document.getElementById('fsPhoto').getAttribute('src'),input:document.getElementById('fsGalleryInput').value});
       if(window.__foodScanCount===3)return new Response(JSON.stringify({error:'Kostenloses Tageskontingent erreicht'}),{status:429,headers:{'Content-Type':'application/json'}});
       const c=document.createElement('canvas');c.width=12;c.height=12;const ctx=c.getContext('2d');ctx.fillStyle=window.__foodScanCount===1?'green':'orange';ctx.fillRect(0,0,12,12);
       const bytes=await new Promise(r=>c.toBlob(r,'image/jpeg'));
       return new Response(bytes,{status:200,headers:{'Content-Type':'image/jpeg'}});
     }
     window.__foodScanCount++;
     const name=window.__foodScanCount===1?'Penne mit Tomaten':window.__foodScanCount===2?'Hähnchen-Bowl':'Gemüse-Pizza';
     return new Response(JSON.stringify({name,grams:300,kcal:620,protein:42,carbs:65,fat:21,source:'KI-Schätzung',notes:'private fixture notes must not be forwarded',imageDescription:'Sichtbare Zutaten '+name,imageGenerationAvailable:true}),{status:200,headers:{'Content-Type':'application/json'}});
   };
 });
 const scanPicture=async()=>{await page.locator('#fsGalleryInput').setInputFiles({name:'fictional-meal.png',mimeType:'image/png',buffer:Buffer.from(foodPng,'base64')});await page.locator('#fsAnalyze').click()};
 await scanPicture();
 await page.waitForFunction(()=>document.getElementById('fsAiLabel').textContent==='KI-Bild · individuell erstellt'&&document.getElementById('fsAiPhoto').naturalWidth===12);
 const firstNewImage=await page.locator('#fsAiPhoto').getAttribute('src');
 assert.ok(firstNewImage.startsWith('blob:'));
 assert.deepEqual(await page.evaluate(()=>window.__foodImageCalls[0]),{body:{action:'generate-image',allowCloud:true,allowImage:true,dish:'Penne mit Tomaten',description:'Sichtbare Zutaten Penne mit Tomaten'},original:null,input:''});
 assert.equal(await page.locator('#fsPhoto').getAttribute('src'),null);
 await scanPicture();
 await page.waitForFunction(()=>document.getElementById('fsAiLabel').textContent==='KI-Bild · individuell erstellt'&&document.getElementById('fsAiPhoto').naturalWidth===12);
 const secondNewImage=await page.locator('#fsAiPhoto').getAttribute('src');assert.ok(secondNewImage.startsWith('blob:')&&firstNewImage!==secondNewImage);
 assert.equal(await page.evaluate(()=>window.__foodImageCalls.length),2);
 // Changing nutrient values must not silently replace the generated dish.
 await page.locator('#fsEditKcal').fill('610');assert.equal(await page.locator('#fsAiPhoto').getAttribute('src'),secondNewImage);
 await page.locator('#fsNotes').fill('Ohne Avocado, mit Pommes');
 assert.equal(await page.locator('#fsAiPhoto').isVisible(),false,'Editing ingredients must invalidate generated image');
 // A quota response retains nutrition results without showing an incompatible local fallback.
 await scanPicture();
 await page.waitForFunction(()=>document.getElementById('fsImageStatus').textContent.includes('Tageskontingent'));
 assert.equal(await page.locator('#fsAiPhoto').isVisible(),false);
 assert.ok((await page.locator('#fsImageStatus').innerText()).includes('Kein passendes Symbolbild'));
 assert.equal(await page.locator('#fsKcal').innerText(),'620 kcal');
 await page.evaluate(()=>{window.fetch=window.__foodScanOriginalFetch;window.dayflowCloudClient=window.__foodScanOriginalClient;delete window.__foodImageCalls;delete window.__foodScanCount;delete window.__foodScanMockProof;delete window.__foodScanOriginalFetch;delete window.__foodScanOriginalClient});
 console.log('V51 text-only fresh AI image, independent successive dishes, quota fallback, and unchanged nutrients verified.');
 await page.locator('#fsCancel').click();
 assert.equal(await page.locator('#fsAiPhoto').getAttribute('src'),null);
 console.log('V50 dish-specific local AI illustrations, photo deletion before request, symbol after successful analysis, correction and cancel passed.');
 await page.locator('#fsManual').click();
 await page.locator('#fsName').fill('Synthetic Food Scan bowl');
 await page.locator('#fsEditKcal').fill('620');
 await page.locator('#fsEditProtein').fill('42');
 await page.locator('#fsEditCarbs').fill('65');
 await page.locator('#fsEditFat').fill('21');
 await page.locator('#fsEditor button[type=submit]').click();
 await page.locator('#fsEntries').getByText('Synthetic Food Scan bowl').waitFor();
 assert.equal(await page.locator('#fsTotal').innerText(),'620 kcal');
 assert.equal(await page.locator('#nutritionValueKcal').textContent(),'620 kcal');
 assert.equal(await page.locator('#nutritionValueProtein').textContent(),'42 g');
 assert.equal(await page.locator('#nutritionValueCarbs').textContent(),'65 g');
 assert.equal(await page.locator('#nutritionHomePhoto').getAttribute('src'),null);
 await page.reload();await page.locator('#fsEntries').getByText('Synthetic Food Scan bowl').waitFor();
 await page.locator('#fsGalleryInput').setInputFiles({name:'synthetic-food.png',mimeType:'image/png',buffer:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScLbtAAAAABJRU5ErkJggg==','base64')});
 await page.locator('#fsPhoto').waitFor({state:'visible'});
 await page.locator('#fsDiscard').click();
 assert.equal(await page.locator('#fsPhoto').getAttribute('src'),null);
 assert.equal(await page.locator('#fsGalleryInput').inputValue(),'');
 assert.equal(await page.evaluate(()=>{const a=JSON.parse(window.dayflowWorkspace.storage.getItem('df:food-scan-v1'));return a.some(entry=>Object.keys(entry).some(k=>/image|photo/i.test(k))) }),false);
 await page.locator('#fsEntries').getByText('Bearbeiten').click();
 await page.locator('#fsName').fill('Synthetic corrected bowl');
 await page.locator('#fsEditor button[type=submit]').click();
 await page.locator('#fsEntries').getByText('Synthetic corrected bowl').waitFor();
 await page.locator('#fsEntries').getByText('Löschen',{exact:true}).click();
 assert.equal(await page.locator('#fsTotal').innerText(),'0 kcal');
 assert.equal(await page.locator('#nutritionValueKcal').textContent(),'—');
 // Compatible existing symbol image, not a stored user photo.
 await page.locator('#fsManual').click();await page.locator('#fsName').fill('Penne mit Tomatensauce');await page.locator('#fsEditKcal').fill('430');await page.locator('#fsEditor button[type=submit]').click();
 assert.equal(await page.locator('#nutritionHomePhoto').getAttribute('src'),'./foodscan-images/pasta.webp');
 assert.equal(await page.locator('#nutritionHomeCaption').textContent(),'KI-Symbolbild');
 assert.equal(await page.locator('#nutritionValueKcal').textContent(),'430 kcal');
 await page.locator('#fsEntries').getByText('Löschen',{exact:true}).click();
 assert.equal(await page.locator('#nutritionValueKcal').textContent(),'—');
 
 // V55: single-page dashboard, quick entry actions and the two new meal categories.
 assert.equal(await page.locator('#fsOverview').isVisible(),true);
 assert.equal(await page.locator('#fsScanCard').isVisible(),true);
 await page.locator('#fsDescribeJump').click();
 assert.equal(await page.locator('#fsTextDetails').getAttribute('open'),'');
 await page.locator('#fsDescribeJump').click();
 await page.locator('#fsBarcodeJump').click();
 assert.equal(await page.locator('#fsBarcodeDetails').getAttribute('open'),'');
 await page.locator('#fsBarcodeJump').click();
 for(const category of ['Zwischenessen','Getränke']){
   await page.locator('#fsManual').click();
   await page.locator('#fsName').fill('Synthetic '+category);
   await page.locator('#fsMeal').selectOption(category);
   await page.locator('#fsEditKcal').fill('100');
   await page.locator('#fsEditor button[type=submit]').click();
   await page.locator('#fsEntries').getByRole('heading',{name:category,exact:true}).waitFor();
 }
 assert.equal(await page.locator('#fsTotal').innerText(),'200 kcal');
 await page.reload();
 await page.locator('#fsEntries').getByRole('heading',{name:'Getränke',exact:true}).waitFor();
 assert.equal(await page.locator('#fsTotal').innerText(),'200 kcal');
 assert.equal(await page.locator('#fsHistoryChart .fs-point-hit').last().locator('.fs-point-value').textContent(),'200');
 // Existing Snack entries are displayed as Zwischenessen without rewriting storage.
 await page.evaluate(()=>{const ws=window.dayflowWorkspace,a=JSON.parse(ws.storage.getItem('df:food-scan-v1'));a.find(x=>x.meal==='Zwischenessen').meal='Snack';ws.storage.setItem('df:food-scan-v1',JSON.stringify(a));});
 await page.reload();
 await page.locator('#fsEntries').getByRole('heading',{name:'Zwischenessen',exact:true}).waitFor();
 assert.equal(await page.evaluate(()=>JSON.parse(window.dayflowWorkspace.storage.getItem('df:food-scan-v1')).some(x=>x.meal==='Snack')),true);

 // V52: exact logged-day history, gaps, older entries, selectable nutrient and DGE line.
 await page.evaluate(()=>{
  const ws=window.dayflowWorkspace;ws.guard(ws.owner);
  const day=n=>{const d=new Date();d.setDate(d.getDate()+n);return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')};
  const rows=[[-90,725],[-34,1456],[-8,1032],[-6,2150],[-5,1870],[-4,2105],[-3,2260],[-1,1925],[0,2340],[0,120]].map(([n,kcal],i)=>({id:'history-'+i,date:day(n),name:'Synthetic history '+i,grams:400,meal:'Mittagessen',source:'Manuell',notes:'',kcal,protein:42,carbs:65,fat:21}));
  ws.storage.setItem('df:food-scan-v1',JSON.stringify(rows));
 });
 await page.reload();await page.locator('#fsHistory').waitFor();
 const historyPoints=page.locator('#fsHistoryChart .fs-point-hit');
 assert.equal(await historyPoints.count(),7);
 assert.equal(await historyPoints.last().getAttribute('data-value'),'2460');
 assert.equal(await historyPoints.nth(4).getAttribute('data-value'),'');
 assert.equal(await page.locator('#fsHistoryAvg').innerText(),'2.128,3 kcal');
 assert.equal(await page.locator('#fsDgeLine').getAttribute('data-value'),'2300');
 assert.equal(await page.locator('#fsPointValue').innerText(),'2.460 kcal');
 assert.equal(await page.locator('#fsReferenceCaption').innerText(),'DGE-Referenz · Beispiel');
 for(const width of [360,393,820,1440]){
  await page.setViewportSize({width,height:873});
  await page.locator('#fsHistory').scrollIntoViewIfNeeded();
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),'V52 no page overflow '+width);
 }
 await page.setViewportSize({width:393,height:873});
 await historyPoints.nth(4).evaluate(el=>el.dispatchEvent(new MouseEvent('click',{bubbles:true})));
 assert.equal(await page.locator('#fsPointValue').innerText(),'—');
 await page.locator('[data-range="30"]').click();
 assert.equal(await historyPoints.count(),30);
 await page.locator('#fsHistoryPrev').click();
 assert((await page.locator('#fsHistoryList').innerText()).includes('1.456 kcal'));
 await page.locator('[data-range="all"]').click();
 assert((await page.locator('#fsHistoryList').innerText()).includes('725 kcal'));
 await page.locator('[data-metric="protein"]').click();
 assert.equal(await page.locator('#fsDgeLine').getAttribute('data-value'),'57');
 await page.locator('#fsRefToggle').click();
 assert.equal(await page.locator('#fsDgeLine').count(),0);
 await page.locator('#fsDgeSettings summary').click();
 await page.locator('#fsDgePal').selectOption('1.6');
 await page.locator('#fsDgeWeight').fill('75');
 await page.locator('#fsDgeForm button[type=submit]').click();
 assert.equal(await page.locator('#fsDgeLine').getAttribute('data-value'),'60');
 await page.locator('[data-metric="kcal"]').click();
 assert.equal(await page.locator('#fsDgeLine').getAttribute('data-value'),'2700');
 await page.locator('[data-range="custom"]').click();
 await page.locator('#fsRangeFrom').fill('2026-01-01');
 await page.locator('#fsRangeTo').fill('2026-01-03');
 await page.locator('#fsApplyRange').click();
 assert.equal(await historyPoints.count(),3);
 assert.equal(await page.locator('#fsHistoryBounds').innerText(),'01.01.2026 – 03.01.2026');
 await page.reload();await page.locator('#fsHistory').waitFor();
 assert.equal(await page.locator('#fsDgeLine').getAttribute('data-value'),'2700');
 assert.equal(await page.locator('#fsTotal').innerText(),'2.460 kcal');

 // V53: one nutrition card and per-meal corrections/deletion directly beneath its chart.
 assert.equal(await page.locator('#fsHistory #fsDayDetails #fsEntries').count(),1);
 assert.equal(await page.locator('#foodScanPage article.fs-card').count(),2);
 const meal=page.locator('#fsEntries .fs-entry').filter({hasText:'Synthetic history 8'});
 await meal.getByText('Nährwerte ändern',{exact:true}).click();
 await meal.locator('input[name="kcal"]').fill('2400.5');
 await meal.locator('input[name="protein"]').fill('42.5');
 await meal.locator('form button[type="submit"]').click();
 assert.equal(await page.locator('#fsTotal').innerText(),'2.520,5 kcal');
 assert.equal(await page.locator('#nutritionValueKcal').textContent(),'2.520,5 kcal');
 assert.equal(await page.locator('#fsHistoryChart .fs-point-hit').last().getAttribute('data-value'),'2520.5');
 assert.equal(await page.evaluate(()=>JSON.parse(window.dayflowWorkspace.storage.getItem('df:food-scan-v1')).find(x=>x.id==='history-8').protein),42.5);
 await page.locator('#fsEntries .fs-entry').filter({hasText:'Synthetic history 9'}).getByText('Löschen',{exact:true}).click();
 assert.equal(await page.locator('#fsTotal').innerText(),'2.400,5 kcal');
 await page.reload();await page.locator('#fsHistory #fsEntries').waitFor();
 assert.equal(await page.locator('#fsTotal').innerText(),'2.400,5 kcal');
 assert.equal(await page.evaluate(()=>JSON.parse(window.dayflowWorkspace.storage.getItem('df:food-scan-v1')).some(x=>x.id==='history-0')),true);
 console.log('V53 combined nutrition diary, inline per-nutrient update, single meal deletion, recalculation and persistence passed.');
 await page.evaluate(()=>{const ws=window.dayflowWorkspace;ws.guard(ws.owner);ws.storage.removeItem('df:food-scan-v1');ws.storage.removeItem('df:food-scan-reference-v1')});
 console.log('V52 exact values, unlogged-day gaps, 7/30/all/custom, older data, nutrient selector, DGE reference, persistence, and four viewport widths passed.');

 await tab('finance').click();
 await wealthTile.waitFor({state:'visible'});
 assert.equal(await page.locator('#foodScanPage').isVisible(),false);
 assert.equal(await nutrition.isVisible(),false);
 console.log('V49 Food Scan responsive navigation, manual entry, persistence, edit, delete, and discarded photo passed.');

 // V45: a complete entry persists before clearing; incomplete/failed saves stay editable.
 const fields=['trade','dkb','oskar','cash'],field=k=>page.locator('#wealthAccount-'+k);
 const openEntry=async()=>{await page.evaluate(()=>{document.getElementById('wealthEntryPanel').open=true});await field('trade').waitFor({state:'visible'})};
 const assertEmpty=async()=>{for(const k of fields)assert.equal(await field(k).inputValue(),'')};
 const fillAmounts=async values=>{for(let i=0;i<fields.length;i++)await field(fields[i]).fill(String(values[i]))};
 const clickSave=()=>page.locator('#wealthAccountsForm button[type=submit]').click();
 await openEntry();await assertEmpty();
 await field('trade').fill('1000');await page.evaluate(()=>document.getElementById('wealthEntryPanel').open=false);await openEntry();assert.equal(await field('trade').inputValue(),'1000');
 await fillAmounts([1000,2000,3000,0]);const entryDate=await page.locator('#wealthAccountsDate').inputValue();
 await clickSave();await page.waitForFunction(()=>document.getElementById('wealthAutoStatus').textContent.includes('Eingabefelder geleert'));await assertEmpty();
 const saved=()=>page.evaluate(date=>window.dayflowWealthRows().find(x=>x.date===date),entryDate);
 assert.equal((await saved()).amount,6000);assert.equal((await saved()).accounts.cash,0);
 await page.evaluate(()=>{document.getElementById('wealthEntryPanel').open=false;window.dayflowRenderAccounts()});await openEntry();await assertEmpty();
 await page.evaluate(date=>window.dayflowEditAccounts(window.dayflowWealthRows().find(x=>x.date===date)),entryDate);
 assert.equal(await field('trade').inputValue(),'1000');await field('trade').fill('1100');await field('dkb').fill('2200');assert.equal(await field('trade').inputValue(),'1100');await clickSave();await assertEmpty();assert.equal((await saved()).amount,6300);
 await fillAmounts([1,2,3,-4]);await page.evaluate(()=>{window.originalWealthSave=window.dayflowSaveAccounts;window.dayflowSaveAccounts=()=>{throw Error('Synthetic storage failure')}});await clickSave();assert.equal(await field('trade').inputValue(),'1');assert.equal(await field('cash').inputValue(),'-4');assert.equal((await saved()).amount,6300);
 await page.evaluate(()=>{window.dayflowSaveAccounts=window.originalWealthSave;delete window.originalWealthSave;document.getElementById('wealthEntryPanel').open=false});await page.waitForFunction(()=>document.getElementById('wealthAutoStatus').textContent.includes('Eingabefelder geleert'));await openEntry();await assertEmpty();assert.equal((await saved()).amount,2);
 await page.reload();await page.locator('main').waitFor({state:'visible'});await openEntry();await assertEmpty();assert.equal((await saved()).amount,2);
 console.log('V45 wealth: blank new form, retained incomplete and failed input, saved then cleared, history edit, auto-save on close, persistence after reload passed.');

 // V53: real historical snapshots, per-account chart and exact figures, partial-account removal.
 await page.evaluate(()=>window.dayflowOpenVoiceView('wealth'));await wealthTile.waitFor({state:'visible'});
 const hist=await page.evaluate(()=>{
  const day=n=>{const d=new Date();d.setDate(d.getDate()+n);return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')};
  const old=day(-65),recent=day(-19);window.dayflowSaveAccounts(old,{trade:1050.25,dkb:2000,oskar:3000,cash:400},false);
  window.dayflowSaveAccounts(recent,{trade:1450.75,dkb:2200,oskar:3100,cash:500},false);
  return {old,recent,oldId:window.dayflowWealthRows().find(x=>x.date===old).id,recentId:window.dayflowWealthRows().find(x=>x.date===recent).id};
 });
 const wp=date=>page.locator('#wealthChart .wv53-point[data-date="'+date+'"]');
 assert.equal(await page.locator('#df40Periods').count(),0);
 assert.equal(await page.locator('.wv53-panel #wealthRange').isVisible(),true);
 assert.equal(await page.locator('.wv53-panel #wealthAllocation #wealthAccountFilters button').count(),5);
 assert.equal(await page.locator('#wealthAccountFilters [data-account="total"]').getAttribute('aria-pressed'),'true');
 assert.equal(await page.locator('#wealthAccountFilters [data-account="total"] small').innerText(),'Gesamt');
 assert.equal(await wp(hist.old).getAttribute('data-value'),'6450.25');
 // Modern history disclosure: collapsed by default, compact snapshot rows, nested account and editing actions.
 const historyPanel=page.locator('#wealthV53History'),historySummary=historyPanel.locator(':scope > summary'),historyList=page.locator('#wealthHistoryList');
 const oldHistoryRow=historyList.locator('.wv53-day[data-id="'+hist.oldId+'"]');
 assert.equal(await historyPanel.evaluate(el=>el.open),false);
 assert.equal(await historyList.isVisible(),false);
 await historySummary.click();await historyList.waitFor({state:'visible'});
 assert.match(await page.locator('#wealthHistoryCount').innerText(),/Eintr/);
 assert.equal(await oldHistoryRow.evaluate(el=>el.open),false);
 assert.match(await oldHistoryRow.locator(':scope > summary').innerText(),/6.450,25/);
 assert.equal(await oldHistoryRow.getByRole('button',{name:'Anzeigen',exact:true}).isVisible(),false);
 await oldHistoryRow.locator(':scope > summary').click();
 await oldHistoryRow.getByRole('button',{name:'Anzeigen',exact:true}).waitFor({state:'visible'});
 await oldHistoryRow.locator('.wv53-accounts > summary').click();
 assert.equal(await oldHistoryRow.locator('.wv53-detail-row').first().isVisible(),true);
 await oldHistoryRow.getByRole('button',{name:'Anzeigen',exact:true}).click();
 assert.match(await page.locator('#wealthValue').innerText(),/6.450,25/);
 assert.equal(await oldHistoryRow.evaluate(el=>el.open),true);
 assert.equal(await oldHistoryRow.locator('.wv53-accounts').evaluate(el=>el.open),true);
 await historySummary.click();assert.equal(await historyList.isVisible(),false);
 await historySummary.click();assert.equal(await oldHistoryRow.evaluate(el=>el.open),true);
 await page.locator('#wealthAccountFilters [data-account="trade"]').click();
 assert.equal(await wp(hist.old).getAttribute('data-value'),'1050.25');
 assert.equal(await wp(hist.recent).getAttribute('data-value'),'1450.75');
 await page.locator('#wealthRange').selectOption('30d');
 assert.equal(await wp(hist.old).count(),0);
 assert.equal(await wp(hist.recent).count(),1);
 await page.locator('#wealthRange').selectOption('0');
 const money=()=>page.locator('#wealthValue').innerText().then(s=>s.replace(/\s/g,' '));
 await wp(hist.old).evaluate(el=>el.dispatchEvent(new MouseEvent('click',{bubbles:true})));
 assert.equal(await money(),'1.050,25 €');
 if(!await oldHistoryRow.evaluate(el=>el.open))await oldHistoryRow.locator(':scope > summary').click();
 await oldHistoryRow.getByRole('button',{name:'Bearbeiten',exact:true}).click();
 await page.locator('#wealthSingleAmount').fill('1234.56');
 await page.locator('#wealthSingleForm button[type=submit]').click();
 const historicRow=id=>page.evaluate(id=>window.dayflowWealthRows().find(x=>x.id===id),id);
 assert.equal((await historicRow(hist.oldId)).accounts.trade,1234.56);
 assert.equal((await historicRow(hist.oldId)).accounts.dkb,2000);
 assert.equal((await historicRow(hist.oldId)).amount,6634.56);
 assert.equal(await wp(hist.old).getAttribute('data-value'),'1234.56');
 await page.locator('#wealthDeletePoint').click();
 let afterDelete=await historicRow(hist.oldId);assert.equal(afterDelete.accounts.trade,undefined);assert.equal(afterDelete.accounts.dkb,2000);assert.equal(afterDelete.partial,true);
 assert.equal(await wp(hist.old).getAttribute('data-value'),'');
 await page.locator('#wealthAccountFilters [data-account="total"]').click();
 assert.equal(await wp(hist.old).getAttribute('data-value'),'');
 assert.equal(await wp(hist.recent).getAttribute('data-value'),'7250.75');
 await page.locator('#wealthAccountFilters [data-account="dkb"]').click();
 assert.equal(await wp(hist.old).getAttribute('data-value'),'2000');
 await page.locator('#wealthAccountFilters [data-account="trade"]').click();
 await wp(hist.old).evaluate(el=>el.dispatchEvent(new MouseEvent('click',{bubbles:true})));
 await page.locator('#wealthEditPoint').click();
 await page.locator('#wealthSingleAmount').fill('1300');
 await page.locator('#wealthSingleForm button[type=submit]').click();
 assert.equal((await historicRow(hist.oldId)).partial,undefined);
 assert.equal((await historicRow(hist.oldId)).amount,6700);
 await page.locator('#wealthAccountFilters [data-account="total"]').click();
 await page.locator('#wealthRange').selectOption('custom');
 await page.locator('#wealthRangeFrom').fill(hist.old);
 await page.locator('#wealthRangeTo').fill(hist.old);
 await page.locator('#wealthApplyRange').click();
 assert.equal(await page.locator('#wealthChart .wv53-point').count(),1);
 assert.equal(await wp(hist.old).getAttribute('data-value'),'6700');
 const wealthDesign=await page.evaluate(()=>document.body.dataset.design);
 for(const design of ['glass','editorial','midnight']){
   await page.evaluate(d=>document.body.dataset.design=d,design);
   for(const width of [360,393,820,1440]){await page.setViewportSize({width,height:873});await wealthTile.scrollIntoViewIfNeeded();assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),'Wealth no page overflow '+design+' '+width);assert(await page.locator('#wealthRange').isVisible());assert(await page.locator('#wealthAccountFilters [data-account="total"]').isVisible());assert(await historyList.isVisible());const box=await historySummary.boundingBox();assert(box&&box.x>=-1&&box.x+box.width<=width+1,'History summary overflow '+design+' '+width)}
 }
 await page.evaluate(d=>document.body.dataset.design=d,wealthDesign);
 console.log('History collapses, rows expand, account breakdown and direct edit work, three themes and four widths passed.');
 await page.setViewportSize({width:393,height:873});
 await page.locator('#wealthDeletePoint').click();
 assert.equal(await historicRow(hist.oldId),undefined);
 assert.equal((await historicRow(hist.recentId)).accounts.trade,1450.75);
 await page.reload();await page.locator('main').waitFor({state:'visible'});await page.evaluate(()=>window.dayflowOpenVoiceView('wealth'));await wealthTile.waitFor({state:'visible'});
 assert.equal((await historicRow(hist.recentId)).accounts.trade,1450.75);
 assert.equal(await historicRow(hist.oldId),undefined);
 assert.equal((await saved()).amount,2);
 assert.equal(await historyPanel.evaluate(el=>el.open),false);
 assert.equal(await historyList.isVisible(),false);
 console.log('V53 wealth account chart, exact historical amounts, partial account deletion without false totals, single account edit, custom date range, whole snapshot deletion, persistence, four viewport widths passed.');

 await page.waitForFunction(()=>!!navigator.serviceWorker.controller,undefined,{timeout:30000});
 await context.setOffline(true);await page.reload();await page.locator('main').waitFor({state:'visible',timeout:30000});assert.equal(await page.locator('#df43Gate').count(),0);
 assert.deepEqual(errors,[]);
 console.log('V44 normal startup, old data preservation, optional encrypted recovery, conflict handling and offline restart passed.');
 await context.close();
 // Existing associated account, a second account, and the logged-out workspace.
 // Use synthetic offline identities so no personal account or cloud data is accessed.
 const scopeContext=await browser.newContext({viewport:{width:393,height:873},serviceWorkers:'block'});
 await scopeContext.route('**/*',r=>r.request().url().startsWith(origin)?r.continue():r.abort());
 const sp=await scopeContext.newPage(),scopeErrors=[];sp.on('pageerror',e=>scopeErrors.push(e.message));
 const A='00000000-0000-4000-8000-000000000043',B='00000000-0000-4000-8000-000000000044';
 await sp.goto(origin+'/fixture.html');
 await sp.evaluate(A=>{localStorage.setItem('df43:legacy-owner',A);localStorage.setItem('df46:workspace-owner',A);localStorage.setItem('df:wealth',JSON.stringify([{id:'original',date:'2026-01-01',amount:54321}]));localStorage.setItem('df:notes',JSON.stringify([{id:'old-note',title:'Private fixture A',html:'<p>Test</p>'}]));},A);
 await sp.goto(origin+'/index.html');await sp.locator('main').waitFor({state:'visible'});
 assert.equal(await sp.evaluate(()=>window.dayflowWorkspace.owner),A);
 assert.equal(await sp.evaluate(()=>window.dayflowWealthLatest().amount),54321);
 assert.equal(await sp.evaluate(()=>window.dayflowWorkspace.dbName('dayflow-ticket-wallet')),'dayflow-ticket-wallet');
 // Midnight Crystal: real controls, reversible theme selection, persisted per account.
 const openDesign=()=>sp.locator('header [data-df43-settings]').click();
 await openDesign();
 await sp.locator('[data-design-choice="midnight"]').click();
 assert.equal(await sp.locator('#designSelect').inputValue(),'midnight');
 assert.equal(await sp.locator('[data-design-choice="midnight"]').getAttribute('aria-pressed'),'true');
 assert.equal(await sp.locator('body').getAttribute('data-design'),'midnight');
 await sp.locator('#settings [data-df43-close]').click();
 assert.equal(await sp.locator('#theme').isVisible(),false);
 const material=await sp.locator('#dashboard [data-key="brief"]').evaluate(el=>({bg:getComputedStyle(el).backgroundImage,shadow:getComputedStyle(el).boxShadow}));
 assert.match(material.bg,/gradient/);assert.match(material.shadow,/inset/);
 for(const width of [360,393,820,1440]){
   await sp.setViewportSize({width,height:873});
   for(const selector of ['#df40Nav','#dashboard [data-key="brief"]']){
     const box=await sp.locator(selector).boundingBox();assert.ok(box&&box.x>=-1&&box.x+box.width<=width+1,'Midnight Crystal overflow '+selector+' '+width);
   }
 }
 await sp.setViewportSize({width:393,height:873});
 await sp.reload();await sp.locator('main').waitFor({state:'visible'});
 assert.equal(await sp.locator('body').getAttribute('data-design'),'midnight');
 await openDesign();
 for(const design of ['glass','editorial','midnight']){
   await sp.locator('#designSelect').selectOption(design);
   assert.equal(await sp.locator('body').getAttribute('data-design'),design);
   assert.equal(await sp.locator('[data-design-choice="'+design+'"]').getAttribute('aria-pressed'),'true');
 }
 await sp.locator('#settings [data-df43-close]').click();
 assert.equal(await sp.evaluate(()=>window.dayflowWealthLatest().amount),54321);
 console.log('Midnight Crystal: reversible persisted selection, crystal material, four viewport widths, preserved wealth passed.');

 await sp.goto(origin+'/fixture.html');await sp.evaluate(B=>localStorage.setItem('df46:workspace-owner',B),B);await sp.goto(origin+'/index.html');await sp.locator('main').waitFor({state:'visible'});
 assert.equal(await sp.evaluate(()=>window.dayflowWorkspace.owner),B);
 assert.notEqual(await sp.locator('body').getAttribute('data-design'),'midnight');
 assert.equal(await sp.evaluate(()=>window.dayflowWealthLatest()),null);
 assert.ok(!(await sp.evaluate(()=>window.dayflowWorkspace.storage.getItem('df:notes')||'')).includes('Private fixture A'));
 assert.notEqual(await sp.evaluate(()=>window.dayflowWorkspace.dbName('dayflow-ticket-wallet')),'dayflow-ticket-wallet');
 await sp.evaluate(()=>window.dayflowSaveAccounts('2026-01-01',{trade:1,dkb:2,oskar:3,cash:4}));
 assert.equal(await sp.evaluate(()=>window.dayflowWealthLatest().amount),10);
 await sp.goto(origin+'/fixture.html');await sp.evaluate(A=>localStorage.setItem('df46:workspace-owner',A),A);await sp.goto(origin+'/index.html');await sp.locator('main').waitFor({state:'visible'});
 assert.equal(await sp.evaluate(()=>window.dayflowWealthLatest().amount),54321);
 assert.equal(await sp.locator('body').getAttribute('data-design'),'midnight');
 await sp.goto(origin+'/fixture.html');await sp.evaluate(()=>localStorage.setItem('df46:workspace-owner','guest'));await sp.goto(origin+'/index.html');await sp.locator('main').waitFor({state:'visible'});
 assert.equal(await sp.evaluate(()=>window.dayflowWealthLatest()),null);
 assert.equal(await sp.locator('#df43Gate').count(),0);
 assert.deepEqual(scopeErrors,[]);
 console.log('V46 browser: existing local data preserved, distinct account workspaces and signed-out mode verified, no vault.');
 await scopeContext.close();
 // Check actual profile UI when signed out and the real MFA script with a synthetic SDK.
 const mc=await browser.newContext({viewport:{width:393,height:873},serviceWorkers:'block'});await mc.route('**/*',r=>r.request().url().startsWith(origin)?r.continue():r.abort());
 const mp=await mc.newPage();await mp.goto(origin+'/index.html');await mp.locator('#profileOpen').click();await mp.locator('#df43Mfa').waitFor({state:'visible'});await mp.waitForFunction(()=>document.getElementById('df43MfaStatus').textContent.includes('anmelden'));assert.equal(await mp.locator('#df43MfaEnroll').isVisible(),false);
 const html=await readFile('dist/index.html','utf8'),markup=html.match(/<details class="df40-disclosure" id="df43Mfa"[\s\S]*?<\/details>/)[0],script=html.match(/<script id="dayflow-v43-mfa">([\s\S]*?)<\/script>/)[1];
 await mp.goto(origin+'/fixture.html');await mp.setContent('<dialog id="cloudpanel" open>'+markup+'</dialog>');
 await mp.evaluate(()=>{let verified=false,aal='aal1';window.dayflowCloudClient={auth:{getSession:async()=>({data:{session:{user:{id:'fixture'}}}}),onAuthStateChange(){},mfa:{getAuthenticatorAssuranceLevel:async()=>({data:{currentLevel:aal}}),listFactors:async()=>({data:{totp:verified?[{id:'factor',status:'verified'}]:[]}}),enroll:async()=>({data:{id:'factor',totp:{qr_code:'data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%2F%3E',secret:'SYNTHETICKEYONLY'}}}),challenge:async()=>({data:{id:'challenge'}}),verify:async({code})=>{if(code!=='123456')return {error:{message:'invalid'}};verified=true;aal='aal2';return {data:{}}}}}}});
 await mp.addScriptTag({content:script});await mp.locator('#df43MfaEnroll').waitFor({state:'visible'});await mp.locator('#df43MfaEnroll').click();await mp.locator('#df43MfaSecret').waitFor({state:'visible'});assert.equal(await mp.locator('#df43MfaSecret').textContent(),'SYNTHETICKEYONLY');await mp.locator('#df43MfaCode').fill('000000');await mp.locator('#df43MfaForm button').click();await mp.waitForFunction(()=>document.getElementById('df43MfaStatus').textContent.includes('ungültig'));await mp.locator('#df43MfaCode').fill('123456');await mp.locator('#df43MfaForm button').click();await mp.locator('#df43MfaRemove').waitFor({state:'visible'});assert.equal(await mp.locator('#df43MfaSecret').textContent(),'');console.log('V47 MFA profile visibility, synthetic enrollment, invalid-code handling and successful verification passed.');await mc.close();
}finally{await browser.close();await new Promise(r=>server.close(r))}
