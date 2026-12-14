import {openRepository,createProfile,unlockProfile,encryptedRecords,addDeviceUnlock,unlockDevice} from './profile-vault.mjs';
const E=id=>document.getElementById(id);
let repo,owner,pass,vault,phase=0,busy=false;
const fixture={note:'Nur Testdaten',wealth:12345,photos:[1,2,3]};
function status(t){E('status').textContent=t}
function sync(){E('prepare').disabled=busy;E('enroll').disabled=busy||phase!==1;E('unlock').disabled=busy||phase!==2;E('fallback').disabled=busy||phase!==3}
const action=fn=>async()=>{if(busy)return;busy=true;sync();try{await fn()}catch(e){status('Test nicht bestanden: '+(e?.message||'Unbekannter Fehler'))}finally{busy=false;sync()}};
function assertData(x){if(JSON.stringify(x)!==JSON.stringify(fixture))throw Error('Testdaten stimmen nicht überein.')}
E('prepare').onclick=action(async()=>{if(!isSecureContext||!crypto.subtle)throw Error('Sicherer Browser-Kontext fehlt.');vault?.lock();repo?.close();repo=await openRepository();owner='offline-test-'+crypto.randomUUID();pass='TEST-'+crypto.randomUUID();vault=encryptedRecords(repo,owner,await createProfile(repo,owner,pass));await vault.write('fixture',fixture);assertData(await vault.read('fixture'));phase=1;status('1/4 bestanden: Testdaten verschlüsselt gespeichert und korrekt gelesen.')});
E('enroll').onclick=action(async()=>{if(phase!==1)return;await addDeviceUnlock(repo,owner,pass);phase=2;status('2/4 bestanden: Geräteentsperrung mit WebAuthn PRF eingerichtet.')});
E('unlock').onclick=action(async()=>{if(phase!==2)return;vault.lock();vault=encryptedRecords(repo,owner,await unlockDevice(repo,owner));assertData(await vault.read('fixture'));phase=3;status('3/4 bestanden: Nach dem Sperren per Gerät entsperrt; Daten unverändert.')});
E('fallback').onclick=action(async()=>{if(phase!==3)return;vault.lock();vault=encryptedRecords(repo,owner,await unlockProfile(repo,owner,pass));assertData(await vault.read('fixture'));vault.lock();pass=null;phase=4;status('4/4 BESTANDEN – Verschlüsselung, Geräteentsperrung und Passphrase funktionieren auf diesem Gerät. Bitte teile dieses Ergebnis mit ChatGPT.')});
sync();
