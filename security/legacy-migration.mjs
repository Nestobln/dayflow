const enc=new TextEncoder(),dec=new TextDecoder('utf-8',{fatal:true});
const equal=(a,b)=>a.length===b.length&&a.every((v,i)=>v===b[i]);
const jsonBytes=v=>enc.encode(JSON.stringify(v));
const sharedKeys=new Set(['cfg','tasks','mealplan','notes','noteCategories','wealth','contracts','travel','photoRotations','design','wallpaper','glassTransparency','audioVoice','audioRate','newsCache','newsBookmarks','reminder-links-v1','departureFavorites','mobilityFavorites','stepsLocal','stepsGoalLocal','evenSeen','noteTrash','noteLayout']);
export function legacyKeyBelongs(key,owner,claimShared){
  if(typeof key!=='string'||!key.startsWith('df:')||key==='df:even-auth')return false;
  const name=key.slice(3);
  if(sharedKeys.has(name)||/^backup:\d+$/.test(name))return claimShared===true;
  if(name.startsWith('evenSeen:'))return claimShared===true;
  const prefixes=['calendarCache:v1:','parcels:','parcelMail:v2:','gmailSync:','gmxSync:'];
  return prefixes.some(p=>name===p+owner||name.startsWith(p+owner+':'));
}
export function legacyLocalSnapshot(storage,owner,claimShared){
  const result=Object.create(null);
  for(let i=0;i<storage.length;i++){const k=storage.key(i);if(legacyKeyBelongs(k,owner,claimShared)){const value=storage.getItem(k);if(value!==null)result[k]=value}}
  return result;
}
const req=r=>new Promise((resolve,reject)=>{r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error)});
const done=t=>new Promise((resolve,reject)=>{t.oncomplete=resolve;t.onerror=()=>reject(t.error);t.onabort=()=>reject(t.error||Error('Transaction aborted'))});
async function openExisting(name,factory){
  if(factory.databases){const dbs=await factory.databases();if(!dbs.some(x=>x.name===name))return null}
  const r=factory.open(name);let absent=false;r.onupgradeneeded=()=>{absent=true;r.transaction.abort()};
  try{return await req(r)}catch(e){if(absent)return null;throw e}
}
export async function readLegacyFiles(factory=globalThis.indexedDB){
  const result={photos:[],tickets:[]};
  const photos=await openExisting('dayflow-private-photos',factory);
  if(photos)try{const t=photos.transaction('albums'),p=done(t);result.photos=(await req(t.objectStore('albums').get('selected')))||[];await p}finally{photos.close()}
  const tickets=await openExisting('dayflow-ticket-wallet',factory);
  if(tickets)try{const t=tickets.transaction('tickets'),p=done(t);result.tickets=await req(t.objectStore('tickets').getAll());await p}finally{tickets.close()}
  if(!Array.isArray(result.photos)||!Array.isArray(result.tickets))throw Error('Legacy file format invalid');
  return result;
}
export async function packFile(meta,blob){
  if(!(blob instanceof Blob))throw Error('Invalid original file');
  const head=jsonBytes(meta),body=new Uint8Array(await blob.arrayBuffer());
  if(head.length>16*1024*1024)throw Error('File metadata too large');
  const out=new Uint8Array(4+head.length+body.length);
  new DataView(out.buffer).setUint32(0,head.length);out.set(head,4);out.set(body,4+head.length);return out;
}
export function unpackFile(bytes){
  if(!(bytes instanceof Uint8Array)||bytes.length<4)throw Error('Invalid encrypted file');
  const n=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength).getUint32(0);
  if(n>16*1024*1024||4+n>bytes.length)throw Error('Invalid encrypted metadata');
  const meta=JSON.parse(dec.decode(bytes.subarray(4,4+n)));
  if(!meta||typeof meta!=='object')throw Error('Invalid file metadata');
  return {meta,blob:new Blob([bytes.subarray(4+n)],{type:typeof meta.type==='string'?meta.type:''})};
}
export function photoMeta(blob){return {name:typeof blob.name==='string'?blob.name:'Foto',type:blob.type||'',lastModified:Number(blob.lastModified)||0}}
export async function packTicket(ticket){if(!ticket||typeof ticket.id!=='string'||!(ticket.pdf instanceof Blob))throw Error('Invalid ticket');const {pdf,...meta}=ticket;return packFile({ticket:meta,type:pdf.type},pdf)}
export function unpackTicket(bytes){const {meta,blob}=unpackFile(bytes);if(!meta.ticket||typeof meta.ticket.id!=='string')throw Error('Invalid ticket metadata');return {...meta.ticket,pdf:blob}}
async function copy(vault,name,bytes){const old=await vault.readBytes(name);if(old!==undefined&&!equal(old,bytes))throw Error('Migration conflict: '+name);if(old===undefined)await vault.writeBytes(name,bytes);const back=await vault.readBytes(name);if(!back||!equal(back,bytes))throw Error('Readback failed: '+name)}
// A migration is a copy first. The legacy data is never removed automatically.
export async function migrateLegacy({vault,storage,owner,claimShared,files,onProgress=()=>{}}){
  if(claimShared&&storage.getItem('df43:legacy-owner')&&storage.getItem('df43:legacy-owner')!==owner)throw Error('Legacy data already assigned to a different profile');
  const local=legacyLocalSnapshot(storage,owner,claimShared),source=claimShared?files:{photos:[],tickets:[]};
  const photoNames=source.photos.map((_,i)=>'photo/legacy-'+i);
  const ticketIds=source.tickets.map(x=>x.id);
  if(new Set(ticketIds).size!==ticketIds.length)throw Error('Duplicate original ticket IDs');
  let doneCount=0,total=source.photos.length+source.tickets.length+2;
  for(let i=0;i<source.photos.length;i++){const file=source.photos[i];await copy(vault,photoNames[i],await packFile(photoMeta(file),file));onProgress(++doneCount,total)}
  for(const ticket of source.tickets){await copy(vault,'ticket/'+ticket.id,await packTicket(ticket));onProgress(++doneCount,total)}
  await copy(vault,'photos',jsonBytes(photoNames));onProgress(++doneCount,total);
  await copy(vault,'local-storage',jsonBytes(local));onProgress(++doneCount,total);
  const report={version:1,owner,claimShared,localKeys:Object.keys(local),photos:photoNames,tickets:ticketIds,verified:total,at:Date.now()};
  await vault.write('migration-report',report);
  const back=await vault.read('migration-report');if(back?.verified!==total||back.owner!==owner)throw Error('Migration marker verification failed');
  if(claimShared)storage.setItem('df43:legacy-owner',owner);
  return report;
}
// Optional explicit cleanup. First verify *all* originals against the encrypted copy.
// Do not use during normal operation or while another V42 tab can write legacy data.
export async function verifyLegacy({vault,storage,owner,files}){
  const report=await vault.read('migration-report');if(!report||report.owner!==owner)throw Error('No verified migration');
  const local=await vault.read('local-storage');
  for(const k of report.localKeys)if(storage.getItem(k)!==local[k])throw Error('Original local data changed: '+k);
  if(report.claimShared){
    if(files.photos.length!==report.photos.length||files.tickets.length!==report.tickets.length)throw Error('Original files changed');
    for(let i=0;i<files.photos.length;i++)if(!equal(await packFile(photoMeta(files.photos[i]),files.photos[i]),await vault.readBytes(report.photos[i])))throw Error('Original photo changed');
    for(const t of files.tickets)if(!report.tickets.includes(t.id)||!equal(await packTicket(t),await vault.readBytes('ticket/'+t.id)))throw Error('Original ticket changed');
  }
  return report;
}
export function encryptedFiles(vault,onPending=()=>{}){
  let queue=Promise.resolve(),pending=0,failure=null,closed=false,frozen=false;
  const enqueue=fn=>{if(closed||frozen)return Promise.reject(Error('Vault locked'));pending++;onPending(pending);const task=queue.catch(()=>{}).then(fn);queue=task.then(()=>{failure=null},e=>{failure=e;throw e}).finally(()=>{pending--;onPending(pending,failure)});void queue.catch(()=>{});return task};
  async function tickets(){const names=(await vault.names()).filter(n=>n.startsWith('ticket/'));const result=[];for(const name of names){const bytes=await vault.readBytes(name);if(bytes)result.push(unpackTicket(bytes))}return result}
  return {
    photos(){return enqueue(async()=>{const names=await vault.read('photos')||[];const items=[];for(const n of names){const data=await vault.readBytes(n);if(!data)throw Error('Missing encrypted photo');const {meta,blob}=unpackFile(data);items.push(typeof File==='function'?new File([blob],meta.name||'Foto',{type:meta.type,lastModified:meta.lastModified}):blob)}return items})},
    savePhotos(items){return enqueue(async()=>{const old=await vault.read('photos')||[],names=[];for(const b of items){const name='photo/'+crypto.randomUUID();await vault.writeBytes(name,await packFile(photoMeta(b),b));names.push(name)}await vault.write('photos',names);for(const n of old)await vault.remove(n).catch(()=>{})})},
    ticketOp(mode,fn){return enqueue(async()=>{let op=null;const choose=(kind,value)=>{if(op)throw Error('Multiple ticket operations');op={kind,value};return {}};fn({getAll:()=>choose('all'),get:id=>choose('get',id),put:v=>choose('put',v),add:v=>choose('add',v),delete:id=>choose('delete',id)});if(!op)throw Error('Missing ticket operation');if(op.kind==='all')return tickets();if(op.kind==='get'){const b=await vault.readBytes('ticket/'+op.value);return b?unpackTicket(b):undefined}if(mode!=='readwrite')throw Error('Read-only operation');if(op.kind==='delete')return vault.remove('ticket/'+op.value);const v=op.value,all=await tickets();if(all.some(x=>(op.kind==='add'&&x.id===v.id)||(x.id!==v.id&&x.hash===v.hash)))throw new DOMException('Duplicate ticket','ConstraintError');await vault.writeBytes('ticket/'+v.id,await packTicket(v));return v.id})},
    async flush(){await queue;if(failure)throw failure},
    get pending(){return pending},freeze(){frozen=true},lock(){if(pending||failure)throw Error('Pending file operations');closed=true}
  };
}

// Explicit cleanup is allowed only after a successful readback and while the
// application is still stopped. A crash can leave duplicates, never the only copy.
export async function removeVerifiedLegacy({vault,storage,owner,factory=globalThis.indexedDB}){
  const files=await readLegacyFiles(factory),report=await verifyLegacy({vault,storage,owner,files});
  if(report.claimShared){
    const photos=await openExisting('dayflow-private-photos',factory);
    if(photos)try{const t=photos.transaction('albums','readwrite'),p=done(t);t.objectStore('albums').delete('selected');await p}finally{photos.close()}
    const tickets=await openExisting('dayflow-ticket-wallet',factory);
    if(tickets)try{const t=tickets.transaction('tickets','readwrite'),p=done(t);for(const id of report.tickets)t.objectStore('tickets').delete(id);await p}finally{tickets.close()}
  }
  for(const k of report.localKeys)storage.removeItem(k);
  await vault.write('migration-cleaned',{at:Date.now(),owner});
  return report;
}
