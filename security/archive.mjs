import {deriveVaultKey,unseal} from './vault.mjs';
const enc=new TextEncoder(),dec=new TextDecoder('utf-8',{fatal:true});
const magic='DAYFLOW-VAULT-1',recordId=(owner,name)=>JSON.stringify([owner,name]);
const validOwner=s=>typeof s==='string'&&/^[a-zA-Z0-9_-]{1,128}$/.test(s);
const validName=s=>typeof s==='string'&&s.length>0&&s.length<=512;
const arr=b=>Array.from(b);
const b64=b=>{let s='';for(let i=0;i<b.length;i+=8192)s+=String.fromCharCode(...b.subarray(i,i+8192));return btoa(s)};
const from64=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
const sha=async(b,c)=>Array.from(new Uint8Array(await c.subtle.digest('SHA-256',b)),x=>x.toString(16).padStart(2,'0')).join('');
function envelopeMeta(e){return {version:e.version,owner:e.owner,record:e.record,iv:arr(e.iv),ciphertext:arr(e.ciphertext)}}
function decodeMeta(e,owner,record){if(e?.version!==1||e.owner!==owner||e.record!==record||!Array.isArray(e.iv)||e.iv.length!==12||!Array.isArray(e.ciphertext)||e.ciphertext.length!==48||[...e.iv,...e.ciphertext].some(n=>!Number.isInteger(n)||n<0||n>255))throw Error('Invalid archive key');return {...e,iv:Uint8Array.from(e.iv),ciphertext:Uint8Array.from(e.ciphertext)}}
export async function exportProfile(repo,owner,vault,cryptoApi=globalThis.crypto){
  if(!vault?.sealManifest)throw Error('Unlock profile before backup');
  const p=await repo.get('profiles',owner);if(!p||!validOwner(owner))throw Error('Unknown profile');
  const records=[],parts=[];
  for(const k of await repo.keys('records')){
    const [u,n]=JSON.parse(k);if(u!==owner||n.startsWith('auth/'))continue;const e=await repo.get('records',k);
    if(!e||!validName(n)||e.owner!==owner||e.record!==n||e.version!==1)throw Error('Invalid encrypted record');
    records.push({name:n,iv:arr(e.iv),length:e.ciphertext.byteLength,sha256:await sha(e.ciphertext,cryptoApi)});parts.push(e.ciphertext)
  }
  const signed=await vault.sealManifest({magic,owner,records});
  const manifest={iv:arr(signed.iv),ciphertext:b64(signed.ciphertext)};
  const header=enc.encode(JSON.stringify({magic,owner,profile:{version:1,salt:arr(p.salt),envelope:envelopeMeta(p.envelope),migration:p.migration,created:p.created},records,manifest}));
  if(header.length>4*1024*1024)throw Error('Archive index too large');
  const length=new Uint8Array(4);new DataView(length.buffer).setUint32(0,header.length);
  return new Blob([length,header,...parts],{type:'application/octet-stream'});
}
export async function inspectArchive(file){
  if(!(file instanceof Blob)||file.size<5)throw Error('Invalid backup');
  const h=new DataView(await file.slice(0,4).arrayBuffer()).getUint32(0);
  if(!h||h>4*1024*1024||h+4>file.size)throw Error('Invalid backup header');
  const v=JSON.parse(dec.decode(await file.slice(4,4+h).arrayBuffer()));
  if(v.magic!==magic||!validOwner(v.owner)||v.profile?.version!==1||!Array.isArray(v.profile.salt)||v.profile.salt.length!==32||v.profile.salt.some(n=>!Number.isInteger(n)||n<0||n>255)||!Array.isArray(v.records)||v.records.length>10000)throw Error('Invalid backup format');
  const seen=new Set();let offset=4+h;
  for(const r of v.records){if(!validName(r.name)||r.name.startsWith('auth/')||seen.has(r.name)||typeof r.sha256!=='string'||!/^[a-f0-9]{64}$/.test(r.sha256)||!Number.isSafeInteger(r.length)||r.length<16||!Array.isArray(r.iv)||r.iv.length!==12||r.iv.some(n=>!Number.isInteger(n)||n<0||n>255))throw Error('Invalid backup record');seen.add(r.name);r.offset=offset;offset+=r.length;if(offset>file.size)throw Error('Truncated backup')}
  if(offset!==file.size||!seen.has('local-storage')||!seen.has('photos'))throw Error('Incomplete backup');
  if(!v.manifest||!Array.isArray(v.manifest.iv)||v.manifest.iv.length!==12||v.manifest.iv.some(n=>!Number.isInteger(n)||n<0||n>255)||typeof v.manifest.ciphertext!=='string'||v.manifest.ciphertext.length>4*1024*1024)throw Error('Missing authenticated archive manifest');
  return v;
}
// Verify every ciphertext before committing the new profile. Existing profiles are never overwritten.
export async function restoreProfile(repo,file,passphrase,expectedOwner,cryptoApi=globalThis.crypto){
  const v=await inspectArchive(file),owner=v.owner;if(owner!==expectedOwner||await repo.get('profiles',owner))throw Error('Backup belongs to another or existing profile');
  const salt=Uint8Array.from(v.profile.salt),envelope=decodeMeta(v.profile.envelope,owner,'profile-key'),wrap=await deriveVaultKey(passphrase,salt,cryptoApi),seed=await unseal(wrap,owner,'profile-key',envelope,cryptoApi);
  let key;try{key=await cryptoApi.subtle.importKey('raw',seed,'AES-GCM',false,['decrypt'])}finally{seed.fill(0)}
  const manifestBytes=await unseal(key,owner,'archive-manifest',{version:1,owner,record:'archive-manifest',iv:Uint8Array.from(v.manifest.iv),ciphertext:from64(v.manifest.ciphertext)},cryptoApi);
  let manifest;try{manifest=JSON.parse(dec.decode(manifestBytes))}finally{manifestBytes.fill(0)}
  const unsigned=v.records.map(({name,iv,length,sha256})=>({name,iv,length,sha256}));
  if(manifest.magic!==magic||manifest.owner!==owner||JSON.stringify(manifest.records)!==JSON.stringify(unsigned))throw Error('Archive inventory authentication failed');
  const added=[];
  try{
    for(const r of v.records){const e={version:1,owner,record:r.name,iv:Uint8Array.from(r.iv),ciphertext:new Uint8Array(await file.slice(r.offset,r.offset+r.length).arrayBuffer())};if(await sha(e.ciphertext,cryptoApi)!==r.sha256)throw Error('Archive record digest mismatch');const plaintext=await unseal(key,owner,r.name,e,cryptoApi);plaintext.fill(0);const k=recordId(owner,r.name);await repo.put('records',k,e,true);added.push(k)}
    await repo.put('profiles',owner,{version:1,salt,envelope,created:Date.now(),migration:'ready',restored:true},true);
  }catch(e){for(const k of added)await repo.del('records',k).catch(()=>{});throw e}
  return owner;
}
