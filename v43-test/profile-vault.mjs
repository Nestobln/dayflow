import {randomSalt,deriveVaultKey,derivePrfVaultKey,seal,unseal,sealJSON,unsealJSON} from './vault.mjs';
const request = r => new Promise((ok,fail)=>{r.onsuccess=()=>ok(r.result);r.onerror=()=>fail(r.error)});
const complete = t => new Promise((ok,fail)=>{t.oncomplete=ok;t.onerror=()=>fail(t.error);t.onabort=()=>fail(t.error||Error('Transaction aborted'))});
const id=(owner,name)=>JSON.stringify([owner,name]);
const validOwner=s=>typeof s==='string'&&/^[a-zA-Z0-9_-]{1,128}$/.test(s);
const eq=(a,b)=>a.length===b.length&&a.every((v,i)=>v===b[i]);
export async function openRepository(factory=globalThis.indexedDB) {
  const r=factory.open('dayflow-v43-device-check-fixtures',1);
  r.onupgradeneeded=()=>{r.result.createObjectStore('records');r.result.createObjectStore('profiles')};
  const db=await request(r);
  db.onversionchange=()=>db.close();
  async function get(store,k){const t=db.transaction(store),done=complete(t),v=await request(t.objectStore(store).get(k));await done;return v}
  async function put(store,k,v,add=false){const t=db.transaction(store,'readwrite'),done=complete(t);try{const result=await request(t.objectStore(store)[add?'add':'put'](v,k));await done;return result}catch(e){await done.catch(()=>{});throw e}}
  async function del(store,k){const t=db.transaction(store,'readwrite'),done=complete(t);t.objectStore(store).delete(k);await done}
  async function keys(store){const t=db.transaction(store),done=complete(t),v=await request(t.objectStore(store).getAllKeys());await done;return v}
  return {get,put,del,keys,close:()=>db.close()};
}
async function dataKey(seed,cryptoApi){return cryptoApi.subtle.importKey('raw',seed,'AES-GCM',false,['encrypt','decrypt'])}
export async function createProfile(repo,owner,passphrase,cryptoApi=globalThis.crypto){
  if(!validOwner(owner))throw Error('Invalid profile');
  const salt=randomSalt(cryptoApi),seed=randomSalt(cryptoApi),wrap=await deriveVaultKey(passphrase,salt,cryptoApi);
  try{const envelope=await seal(wrap,owner,'profile-key',seed,cryptoApi);const key=await dataKey(seed,cryptoApi);
    await repo.put('profiles',owner,{version:1,salt,envelope,created:Date.now(),migration:'pending'},true);
    return key;
  }finally{seed.fill(0)}
}
export async function unlockProfile(repo,owner,passphrase,cryptoApi=globalThis.crypto){
  const profile=await repo.get('profiles',owner);if(profile?.version!==1)throw Error('Unknown profile');
  const wrap=await deriveVaultKey(passphrase,profile.salt,cryptoApi),seed=await unseal(wrap,owner,'profile-key',profile.envelope,cryptoApi);
  try{return await dataKey(seed,cryptoApi)}finally{seed.fill(0)}
}
export function encryptedRecords(repo,owner,key,cryptoApi=globalThis.crypto){
  if(!validOwner(owner)||!key)throw Error('Invalid profile');
  let activeKey=key;key=null;
  const requireKey=()=>{if(!activeKey)throw Error('Vault locked');return activeKey};
  return {
    async read(name){const k=requireKey(),v=await repo.get('records',id(owner,name));if(k!==activeKey)throw Error('Vault locked');const result=v===undefined?undefined:await unsealJSON(k,owner,name,v,cryptoApi);if(k!==activeKey)throw Error('Vault locked');return result},
    async write(name,value){const k=requireKey(),v=await sealJSON(k,owner,name,value,cryptoApi);if(k!==activeKey)throw Error('Vault locked');await repo.put('records',id(owner,name),v)},
    async readBytes(name){const k=requireKey(),v=await repo.get('records',id(owner,name));if(k!==activeKey)throw Error('Vault locked');const result=v===undefined?undefined:await unseal(k,owner,name,v,cryptoApi);if(k!==activeKey){result?.fill(0);throw Error('Vault locked')}return result},
    async writeBytes(name,value){const k=requireKey(),v=await seal(k,owner,name,value,cryptoApi);if(k!==activeKey)throw Error('Vault locked');await repo.put('records',id(owner,name),v)},
    async sealManifest(value){const k=requireKey();const envelope=await sealJSON(k,owner,'archive-manifest',value,cryptoApi);if(k!==activeKey)throw Error('Vault locked');return envelope},
    async names(){requireKey();return (await repo.keys('records')).flatMap(k=>{try{const [u,n]=JSON.parse(k);return u===owner?[n]:[]}catch{return []}})},
    async remove(name){requireKey();await repo.del('records',id(owner,name))},
    lock(){activeKey=null}
  };
}
// Every migration record is verified byte-for-byte before marking the copy complete.
// No original is deleted here, even if a write or verification fails.
export async function copyLegacyRecords(vault,source,onProgress=()=>{}){
  if(!Array.isArray(source))throw TypeError('Expected source array');
  const seen=new Set();
  for(const entry of source){if(!entry||typeof entry.name!=='string'||seen.has(entry.name)||!(entry.bytes instanceof Uint8Array))throw Error('Invalid or duplicate migration record');seen.add(entry.name)}
  let done=0;
  for(const entry of source){const old=await vault.readBytes(entry.name);if(old!==undefined&&!eq(old,entry.bytes))throw Error('Existing encrypted record differs: '+entry.name);if(old===undefined)await vault.writeBytes(entry.name,entry.bytes);const back=await vault.readBytes(entry.name);if(!back||!eq(back,entry.bytes))throw Error('Migration verification failed');onProgress(++done,source.length)}
  for(const entry of source){const back=await vault.readBytes(entry.name);if(!back||!eq(back,entry.bytes))throw Error('Migration readback failed')}
  return {verified:done,total:source.length};
}
export function memoryStorage(vault,initial,onPending=()=>{}){
  const values=new Map(Object.entries(initial||{}));let queue=Promise.resolve(),pending=0,failure=null,closed=false,frozen=false;
  const schedule=()=>{if(closed)throw Error('Vault locked');const snapshot=Object.fromEntries(values);pending++;onPending(pending,failure);queue=queue.catch(()=>{}).then(()=>vault.write('local-storage',snapshot)).then(()=>{failure=null},e=>{failure=e;throw e}).finally(()=>{pending--;onPending(pending,failure)});void queue.catch(()=>{})};
  return {get length(){return values.size},key(i){return [...values.keys()][i]??null},getItem(k){return values.get(String(k))??null},setItem(k,v){if(closed||frozen)throw Error('Vault locked');k=String(k);v=String(v);if(values.get(k)===v)return;values.set(k,v);schedule()},removeItem(k){if(closed||frozen)throw Error('Vault locked');if(values.delete(String(k)))schedule()},async flush(){await queue;if(failure)throw failure},retry(){schedule()},freeze(){frozen=true},get pending(){return pending},lock(){if(pending||failure)throw Error('Unsaved changes');closed=true;values.clear();vault.lock()}}
}
export async function addDeviceUnlock(repo,owner,passphrase,credentials=globalThis.navigator?.credentials,cryptoApi=globalThis.crypto){
  if(!globalThis.isSecureContext||!credentials||!globalThis.PublicKeyCredential)throw Error('Device authentication unavailable');
  const profile=await repo.get('profiles',owner);if(profile?.version!==1)throw Error('Unknown profile');
  const wrap=await deriveVaultKey(passphrase,profile.salt,cryptoApi),seed=await unseal(wrap,owner,'profile-key',profile.envelope,cryptoApi);
  const prfSalt=randomSalt(cryptoApi),challenge=randomSalt(cryptoApi);
  try{
    const c=await credentials.create({publicKey:{challenge,rp:{name:'DAYFLOW Gerätetest'},user:{id:cryptoApi.getRandomValues(new Uint8Array(32)),name:'DAYFLOW TEST '+owner.slice(-8),displayName:'DAYFLOW Gerätetest'},pubKeyCredParams:[{type:'public-key',alg:-7},{type:'public-key',alg:-257}],authenticatorSelection:{authenticatorAttachment:'platform',residentKey:'preferred',userVerification:'required'},timeout:60000,attestation:'none',extensions:{prf:{eval:{first:prfSalt}}}}});
    if(!c||!c.getClientExtensionResults().prf?.enabled)throw Error('Device does not support cryptographic unlock; keep passphrase');
    // Require a separate successful assertion before persisting a PRF wrapper.
    const assertion=await credentials.get({publicKey:{challenge:randomSalt(cryptoApi),allowCredentials:[{type:'public-key',id:c.rawId}],userVerification:'required',timeout:60000,extensions:{prf:{eval:{first:prfSalt}}}}});
    const p=assertion?.getClientExtensionResults().prf?.results?.first;
    if(!p)throw Error('Device did not provide cryptographic key material');
    const deviceKey=await derivePrfVaultKey(new Uint8Array(p),owner,prfSalt,cryptoApi),envelope=await seal(deviceKey,owner,'device-key',seed,cryptoApi);
    const check=await unseal(deviceKey,owner,'device-key',envelope,cryptoApi);if(!eq(check,seed))throw Error('Device key verification failed');check.fill(0);
    await repo.put('profiles',owner,{...profile,device:{credentialId:new Uint8Array(c.rawId),prfSalt,envelope}});
  }finally{seed.fill(0)}
}
export async function unlockDevice(repo,owner,credentials=globalThis.navigator?.credentials,cryptoApi=globalThis.crypto){
  const profile=await repo.get('profiles',owner),d=profile?.device;if(!d||!credentials)throw Error('Device unlock not configured');
  const assertion=await credentials.get({publicKey:{challenge:randomSalt(cryptoApi),allowCredentials:[{type:'public-key',id:d.credentialId}],userVerification:'required',timeout:60000,extensions:{prf:{eval:{first:d.prfSalt}}}}});
  if(!assertion||!eq(new Uint8Array(assertion.rawId),d.credentialId))throw Error('Wrong device credential');
  const p=assertion.getClientExtensionResults().prf?.results?.first;if(!p)throw Error('Device key unavailable');
  const key=await derivePrfVaultKey(new Uint8Array(p),owner,d.prfSalt,cryptoApi),seed=await unseal(key,owner,'device-key',d.envelope,cryptoApi);
  try{return await dataKey(seed,cryptoApi)}finally{seed.fill(0)}
}
