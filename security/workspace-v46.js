// Local account workspaces: convenience isolation, not encryption or device access control.
(()=>{const native=window.localStorage,authKey='sb-bcbvbfqraqocnmdzyixc-auth-token',ownerKey='df46:workspace-owner',legacyKey='df43:legacy-owner';
const valid=x=>typeof x==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(x);
function cached(){try{const v=JSON.parse(native.getItem(authKey)||'null');return valid(v?.user?.id)?v.user.id:null}catch{return null}}
const legacyOwner=native.getItem(legacyKey),last=native.getItem(ownerKey),owner=cached()||(valid(last)?last:null);
const modeKey=owner?'df46:workspace-mode:'+owner:null,mode=modeKey?native.getItem(modeKey):null;
const unassigned=x=>!x||/^offline-[a-zA-Z0-9_-]+$/.test(x);
const legacy=owner?owner===legacyOwner&&mode!=='separate':unassigned(legacyOwner);
const prefix=legacy?'':'df46:'+(owner||'guest')+':';
const isApp=k=>typeof k==='string'&&k.startsWith('df:');
const hasLegacyData=Array.from({length:native.length},(_,i)=>native.key(i)).some(k=>isApp(k)&&k!=='df:even-auth');
function keys(){const result=[];for(let i=0;i<native.length;i++){const k=native.key(i);if(k!==null&&k.startsWith(prefix)&&isApp(k.slice(prefix.length)))result.push(k.slice(prefix.length))}return result}
let switching=false;
function physical(k){k=String(k);if(!isApp(k))throw Error('Ungültiger lokaler Speicherschlüssel');return prefix+k}
const storage={get length(){return keys().length},key(i){return keys()[i]??null},getItem(k){return native.getItem(physical(k))},setItem(k,v){if(switching)throw Error('Kontowechsel läuft.');native.setItem(physical(k),String(v))},removeItem(k){if(switching)throw Error('Kontowechsel läuft.');native.removeItem(physical(k))}};
const dbName=name=>legacy?name:name+'-v46-'+(owner||'guest');
function switchTo(uid){if(uid!==null&&!valid(uid))return;native.setItem(ownerKey,uid||'guest');if(uid===owner&&native.getItem(legacyKey)===legacyOwner&&(!modeKey||native.getItem(modeKey)===mode))return;switching=true;location.reload()}
function authChanged(event,session){const uid=session?.user?.id;if(valid(uid))switchTo(uid);else if(event==='SIGNED_OUT')switchTo(null)}
function canAdopt(uid){return valid(uid)&&uid===owner&&unassigned(native.getItem(legacyKey))&&!legacy}
function adopt(uid){if(!canAdopt(uid))throw Error('Lokale Altdaten sind bereits zugeordnet oder das Konto ist nicht bestätigt.');native.setItem(legacyKey,uid);native.removeItem(modeKey);switchTo(uid)}
function canSwitch(uid){return valid(uid)&&uid===owner&&legacyOwner===uid&&Array.from({length:native.length},(_,i)=>native.key(i)).some(k=>k?.startsWith('df46:'+uid+':df:'))}
function changeMode(uid){if(!canSwitch(uid))throw Error('Kein alternativer Datenstand.');if(legacy)native.setItem(modeKey,'separate');else native.removeItem(modeKey);switchTo(uid)}
function guard(uid){if(switching||uid!==owner)throw Error('Kontowechsel läuft. Bitte DAYFLOW neu laden.')}
window.dayflowWorkspace=Object.freeze({storage,owner,legacy,hasLegacyData,dbName,evenKey:legacy?'df:even-auth':prefix+'df:even-auth',canAdopt,adopt,canSwitch,changeMode,authChanged,guard});
window.addEventListener('storage',e=>{if([authKey,ownerKey,legacyKey,modeKey].includes(e.key)){const uid=cached();if(uid!==owner||native.getItem(legacyKey)!==legacyOwner||(modeKey&&native.getItem(modeKey)!==mode)){switching=true;location.reload()}}});
})();