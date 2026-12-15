// Local account workspaces: convenience isolation, not encryption or device access control.
(()=>{const native=window.localStorage,authKey='sb-bcbvbfqraqocnmdzyixc-auth-token',ownerKey='df46:workspace-owner',legacyKey='df43:legacy-owner';
const valid=x=>typeof x==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(x);
function cached(){try{const v=JSON.parse(native.getItem(authKey)||'null');return valid(v?.user?.id)?v.user.id:null}catch{return null}}
const legacyOwner=native.getItem(legacyKey),last=native.getItem(ownerKey),owner=cached()||(valid(last)?last:null);
const legacy=owner?owner===legacyOwner:!legacyOwner;
const prefix=legacy?'':'df46:'+(owner||'guest')+':';
const isApp=k=>typeof k==='string'&&k.startsWith('df:');
function keys(){const result=[];for(let i=0;i<native.length;i++){const k=native.key(i);if(k!==null&&k.startsWith(prefix)&&isApp(k.slice(prefix.length)))result.push(k.slice(prefix.length))}return result}
function physical(k){k=String(k);if(!isApp(k))throw Error('Ungültiger lokaler Speicherschlüssel');return prefix+k}
const storage={get length(){return keys().length},key(i){return keys()[i]??null},getItem(k){return native.getItem(physical(k))},setItem(k,v){native.setItem(physical(k),String(v))},removeItem(k){native.removeItem(physical(k))}};
const dbName=name=>legacy?name:name+'-v46-'+(owner||'guest');
let switching=false;function switchTo(uid){if(uid!==null&&!valid(uid))return;native.setItem(ownerKey,uid||'guest');if(uid===owner&&native.getItem(legacyKey)===legacyOwner)return;switching=true;location.reload()}
function authChanged(event,session){const uid=session?.user?.id;if(valid(uid))switchTo(uid);else if(event==='SIGNED_OUT')switchTo(null)}
function canAdopt(uid){return valid(uid)&&uid===owner&&!native.getItem(legacyKey)&&!legacy}
function adopt(uid){if(!canAdopt(uid))throw Error('Lokale Altdaten sind bereits zugeordnet oder das Konto ist nicht bestätigt.');native.setItem(legacyKey,uid);switchTo(uid)}
function guard(uid){if(switching||uid!==owner)throw Error('Kontowechsel läuft. Bitte DAYFLOW neu laden.')}
window.dayflowWorkspace=Object.freeze({storage,owner,legacy,dbName,evenKey:legacy?'df:even-auth':prefix+'df:even-auth',canAdopt,adopt,authChanged,guard});
window.addEventListener('storage',e=>{if([authKey,ownerKey,legacyKey].includes(e.key)){const uid=cached();if(uid!==owner||native.getItem(legacyKey)!==legacyOwner){switching=true;location.reload()}}});
})();