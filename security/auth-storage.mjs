// Storage adapter for SDK sessions. Only used while the local vault is unlocked.
// Bootstrap values are held in memory; no writes to native localStorage.
export function makeAuthStorage(scope,bootstrap={}){
  if(!['dayflow','even'].includes(scope))throw Error('Invalid auth storage scope');
  const record='auth/'+scope,values=new Map(Object.entries(bootstrap));let vault=null,queue=Promise.resolve(),failure=null,closed=false,paused=false;
  const snapshot=()=>Object.fromEntries(values);
  const write=()=>{if(!vault)return Promise.resolve();const target=vault,data=snapshot();queue=queue.catch(()=>{}).then(()=>target.write(record,data)).then(()=>{failure=null},e=>{failure=e;throw e});void queue.catch(()=>{});return queue};
  const guard=()=>{if(closed||paused)throw Error('Session storage locked')};
  function validMap(x){return x&&typeof x==='object'&&!Array.isArray(x)&&Object.entries(x).every(([k,v])=>typeof k==='string'&&typeof v==='string')}
  return {
    async getItem(k){guard();return values.get(String(k))??null},
    async setItem(k,v){guard();values.set(String(k),String(v));await write()},
    async removeItem(k){guard();values.delete(String(k));await write()},
    async attach(target,{preferStored=true}={}){
      guard();if(vault&&vault!==target)throw Error('Session storage already attached');
      const stored=await target.read(record);
      if(stored!==undefined&&!validMap(stored))throw Error('Invalid encrypted session storage');
      if(preferStored&&stored!==undefined){values.clear();for(const [k,v] of Object.entries(stored))values.set(k,v)}
      vault=target;await write();
      return stored!==undefined;
    },
    async clear(){guard();values.clear();await write()},
    async flush(){await queue;if(failure)throw failure},
    pause(){paused=true},
    async retry(){if(!vault||closed)throw Error('Session storage unavailable');await write()},
    close(){closed=true;paused=true;values.clear();vault=null},
  };
}
export function legacyAuthSnapshot(storage,key){
  const out=Object.create(null);for(let i=0;i<storage.length;i++){const k=storage.key(i);if(k!==key&&!(typeof k==='string'&&k.startsWith(key+'-')))continue;const value=storage.getItem(k);if(value!==null)out[k]=value}return out
}
// Compare before deleting to avoid removing a newer session written by an older tab.
export function removeLegacyAuthSnapshot(storage,original){
  for(const [k,v] of Object.entries(original))if(storage.getItem(k)!==v)throw Error('Existing sign-in session changed; close other windows and sign in again.');
  for(const k of Object.keys(original))storage.removeItem(k);
}
