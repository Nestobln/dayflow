// V43 cryptographic storage foundation. No legacy data is deleted by this module.
const enc = new TextEncoder(), dec = new TextDecoder('utf-8', {fatal:true});
const rounds = 600000;
const validOwner = owner => typeof owner === 'string' && /^[a-zA-Z0-9_-]{1,128}$/.test(owner);
const validRecord = record => typeof record === 'string' && record.length > 0 && record.length <= 512;
const bytes = x => x instanceof Uint8Array;
function context(owner, record) {
  if (!validOwner(owner) || !validRecord(record)) throw new TypeError('Invalid vault identity');
  return enc.encode(JSON.stringify(['DAYFLOW',1,owner,record]));
}
export function randomSalt(cryptoApi=globalThis.crypto) {
  return cryptoApi.getRandomValues(new Uint8Array(32));
}
export async function deriveVaultKey(passphrase,salt,cryptoApi=globalThis.crypto) {
  if(typeof passphrase!=='string'||passphrase.length<12||passphrase.length>1024||!bytes(salt)||salt.length!==32)throw new TypeError('Invalid passphrase or salt');
  const material=await cryptoApi.subtle.importKey('raw',enc.encode(passphrase),'PBKDF2',false,['deriveKey']);
  return cryptoApi.subtle.deriveKey({name:'PBKDF2',hash:'SHA-256',salt,iterations:rounds},material,{name:'AES-GCM',length:256},false,['encrypt','decrypt']);
}
export async function seal(key,owner,record,plaintext,cryptoApi=globalThis.crypto) {
  if(!bytes(plaintext))throw new TypeError('Expected bytes');
  const iv=cryptoApi.getRandomValues(new Uint8Array(12));
  const ciphertext=new Uint8Array(await cryptoApi.subtle.encrypt({name:'AES-GCM',iv,additionalData:context(owner,record),tagLength:128},key,plaintext));
  return {version:1,owner,record,iv,ciphertext};
}
export async function unseal(key,owner,record,envelope,cryptoApi=globalThis.crypto) {
  if(!envelope||envelope.version!==1||envelope.owner!==owner||envelope.record!==record||!bytes(envelope.iv)||envelope.iv.length!==12||!bytes(envelope.ciphertext)||envelope.ciphertext.length<16)throw new Error('Vault identity or format mismatch');
  return new Uint8Array(await cryptoApi.subtle.decrypt({name:'AES-GCM',iv:envelope.iv,additionalData:context(owner,record),tagLength:128},key,envelope.ciphertext));
}
export async function sealJSON(key,owner,record,value,cryptoApi=globalThis.crypto) {
  const json=JSON.stringify(value);if(json===undefined)throw new TypeError('Invalid JSON');
  return seal(key,owner,record,enc.encode(json),cryptoApi);
}
export async function unsealJSON(key,owner,record,envelope,cryptoApi=globalThis.crypto) {
  return JSON.parse(dec.decode(await unseal(key,owner,record,envelope,cryptoApi)));
}
// A platform credential can use biometrics or the OS device PIN. It is not
// automatically a hardware-backed encryption key. PRF support must be confirmed.
export async function platformVerificationAvailable() {
  return !!(globalThis.isSecureContext && globalThis.PublicKeyCredential &&
    await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable());
}
export async function derivePrfVaultKey(prfOutput,owner,salt,cryptoApi=globalThis.crypto) {
  if(!bytes(prfOutput)||prfOutput.length!==32||!bytes(salt)||salt.length!==32||!validOwner(owner))throw new TypeError('Invalid PRF material');
  const material=await cryptoApi.subtle.importKey('raw',prfOutput,'HKDF',false,['deriveKey']);
  return cryptoApi.subtle.deriveKey({name:'HKDF',hash:'SHA-256',salt,info:context(owner,'platform-vault-key')},material,{name:'AES-GCM',length:256},false,['encrypt','decrypt']);
}
