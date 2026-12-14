import {openRepository,createProfile,unlockProfile,encryptedRecords,memoryStorage,addDeviceUnlock,unlockDevice} from './profile-vault.mjs';
import {readLegacyFiles,legacyLocalSnapshot,migrateLegacy,removeVerifiedLegacy,encryptedFiles} from './legacy-migration.mjs';
import {exportProfile,inspectArchive,restoreProfile} from './archive.mjs';
import {projectUrl,publishableKey,appScripts} from './boot-config.mjs';
import {makeAuthStorage,legacyAuthSnapshot,removeLegacyAuthSnapshot} from './auth-storage.mjs';
const E=id=>document.getElementById(id),gate=E('df43Gate');
function status(t,error=false){const el=E('df43GateStatus');el.textContent=t||'Entsperrung nicht abgeschlossen. Bitte erneut versuchen.';el.dataset.error=error?'true':'false';if(error)el.scrollIntoView({block:'nearest',behavior:'smooth'})}
function errorMessage(e){if(e?.name==='OperationError')return 'Die Tresor-Passphrase stimmt nicht oder der verschlüsselte Datensatz ist beschädigt. Bitte die ursprüngliche Passphrase exakt eingeben. Keine Daten löschen.';if(e?.name==='QuotaExceededError')return 'Nicht genügend lokaler Speicher. Die Originaldaten bleiben erhalten. Bitte keine DAYFLOW-Browserdaten löschen.';if(e?.name==='InvalidStateError'||e?.name==='TransactionInactiveError')return 'Der lokale Speicher ist vorübergehend nicht verfügbar. Bitte DAYFLOW neu laden.';return typeof e?.message==='string'&&e.message.trim()?e.message:'Entsperrung fehlgeschlagen ('+(e?.name||'unbekannter Fehler')+'). Die Originaldaten wurden nicht gelöscht.'}
const nativeStorage=window.localStorage;
let repo,client,session=null,activeOwner=null,vault=null,storage=null,files=null,started=false,locking=false,busy=false,mfaFactor=null,recovery=false,migrationChoice=null,lastActivity=Date.now(),authReady=false;
let leaseRelease,cloudAuth,evenAuth,pendingAuthOwner=null,authOwner=null,appScriptsStarted=false,startupFailed=false;
const cloudKey='sb-'+new URL(projectUrl).hostname.split('.')[0]+'-auth-token';
const legacyCloud=legacyAuthSnapshot(nativeStorage,cloudKey),legacyEven=legacyAuthSnapshot(nativeStorage,'df:even-auth');
function showGate(){document.body.classList.add('df43-locked');gate.hidden=false;for(const d of document.querySelectorAll('dialog[open]'))d.close();window.speechSynthesis?.cancel();for(const m of document.querySelectorAll('video,audio'))try{m.pause()}catch{}}
function setBusy(value){busy=value;for(const b of gate.querySelectorAll('button'))b.disabled=value;if(!value&&startupFailed){E('df43Unlock').disabled=true;E('df43Device').disabled=true;E('df43Reload').hidden=false;}}
async function run(fn){if(busy)return;setBusy(true);try{await fn()}catch(e){if(appScriptsStarted&&!started){startupFailed=true;E('df43Reload').hidden=false;}status(errorMessage(e),true)}finally{setBusy(false)}}
async function lease(){if(!navigator.locks)throw Error('Dieser Browser unterstützt keine sichere Mehrfenster-Sperre. Bitte einen aktuellen Browser verwenden.');let resolve;const acquired=new Promise(r=>resolve=r);navigator.locks.request('dayflow-v43-vault-workspace',{ifAvailable:true},async lock=>{resolve(!!lock);if(lock)await new Promise(r=>leaseRelease=r)}).catch(()=>resolve(false));if(!await acquired)throw Error('DAYFLOW ist in einem anderen Fenster geöffnet. Bitte dort schließen und neu laden.')}
function check(r){if(r.error)throw r.error;return r.data}
function chooseOwner(){return session?.user?.id||E('df43Profile').value}
async function updateGate(){
  const owners=await repo.keys('profiles'),select=E('df43Profile'),prev=select.value;
  select.replaceChildren();for(const owner of owners){const opt=document.createElement('option');opt.value=owner;opt.textContent=owner.startsWith('offline-')?'Lokales Profil '+owner.slice(8,16):'Konto '+owner.slice(0,8);select.append(opt)}
  const local=document.createElement('option');local.value=prev.startsWith('offline-')&&!owners.includes(prev)?prev:'offline-'+crypto.randomUUID();local.textContent='Neues lokales Profil';select.append(local);
  if(owners.includes(prev)||prev===local.value)select.value=prev;
  E('df43Account').textContent=session?'Angemeldet: '+(session.user.email||'DAYFLOW-Konto'):'Offline / ohne Cloud-Anmeldung';
  E('df43ProfileLabel').hidden=!!session;E('df43Profile').hidden=!!session;E('df43CloudForm').hidden=!!session;E('df43CloudLogout').hidden=!session;
  const owner=chooseOwner(),p=await repo.get('profiles',owner);
  E('df43PassConfirm').hidden=!!p;E('df43Claim').hidden=!!p&&p.migration==='ready';
  E('df43Device').hidden=!p?.device;E('df43Unlock').textContent=p?'Tresor entsperren':'Verschlüsseltes Profil erstellen';
  E('df43Recovery').hidden=!recovery;E('df43UnlockForm').hidden=recovery||!!mfaFactor;E('df43MfaGate').hidden=!mfaFactor;
}
async function readSession(paint=true){
  authReady=false;const r=await client.auth.getSession();session=r.data?.session||null;
  mfaFactor=null;
  if(session&&!recovery&&navigator.onLine){
    const level=await client.auth.mfa.getAuthenticatorAssuranceLevel();
    if(level.error)throw Error('Authentifizierungsstatus konnte nicht geprüft werden.');
    if(level.data.nextLevel==='aal2'&&level.data.currentLevel!=='aal2'){
      const factors=check(await client.auth.mfa.listFactors());
      mfaFactor=factors.totp.find(f=>f.status==='verified')?.id||null;
      if(!mfaFactor)throw Error('Zweiter Faktor erforderlich. Keine unterstützte Methode gefunden.');
    }
  }
  authReady=true;if(paint&&!migrationChoice)await updateGate();
}
function passphrase(){const p=E('df43Pass').value;if(p.length<12)throw Error('Tresor-Passphrase muss mindestens 12 Zeichen enthalten.');return p}
function clearPass(){E('df43Pass').value='';E('df43PassConfirm').value='';E('df43DevicePass').value='';E('df43ShowPass').checked=false;E('df43Pass').type='password';E('df43PassConfirm').type='password'}
async function migrate(owner,key,p){
  vault=encryptedRecords(repo,owner,key);
  let profile=await repo.get('profiles',owner);
  if(profile.migration!=='ready'){
    const claim=E('df43ClaimInput').checked;
    if(!claim&&nativeStorage.getItem('df43:legacy-owner')!==owner){
      const originals=legacyLocalSnapshot(nativeStorage,owner,true);
      if(Object.keys(originals).length&&!confirm('Ein leeres Profil erstellen, ohne die vorhandenen lokalen Daten zu übernehmen? Die alten Daten bleiben erhalten.'))throw Error('Übernahme abgebrochen.');
    }
    const legacy=await readLegacyFiles();
    if(!claim&&(legacy.photos.length||legacy.tickets.length)&&!confirm('Vorhandene Fotos und Tickets nicht übernehmen? Die Originale bleiben erhalten.'))throw Error('Übernahme abgebrochen.');
    const report=await migrateLegacy({vault,storage:nativeStorage,owner,claimShared:claim,files:legacy,onProgress:(n,total)=>status('Verschlüsselt und geprüft: '+n+' von '+total)});
    profile={...profile,migration:'ready',migrationReviewed:false};await repo.put('profiles',owner,profile);
    reviewMigration(owner,report);return;
  }
  if(profile.migrationReviewed===false){const report=await vault.read('migration-report');if(report){reviewMigration(owner,report);return}}
  await startApp(owner);
}
function reviewMigration(owner,report){migrationChoice={owner,report};E('df43Migration').hidden=false;E('df43UnlockForm').hidden=true;E('df43CloudForm').hidden=true;E('df43CloudLogout').hidden=true;E('df43MigrationInfo').textContent=report.verified+' Datensätze geprüft. Originale wurden noch nicht entfernt. Erstelle eine verschlüsselte Sicherungsdatei, bevor du die Originale entfernst.';status('Migration erfolgreich geprüft.');}
async function finishMigration(owner){const p=await repo.get('profiles',owner);await repo.put('profiles',owner,{...p,migrationReviewed:true});migrationChoice=null;await startApp(owner)}
async function startApp(owner){
  if(started||!vault)throw Error('Profil nicht verfügbar');
  if(session?.user?.id&&session.user.id!==owner)throw Error('Cloud-Konto und Tresor stimmen nicht überein.');
  if(authOwner&&authOwner!==owner)throw Error('Bitte die Seite neu laden, bevor du das Konto wechselst.');
  if(!authOwner){
    const hadSession=!!session;if(!hadSession)await cloudAuth.clear();
    await cloudAuth.attach(vault,{preferStored:!hadSession});authOwner=owner;
    await readSession(false);
    if(session?.user?.id&&session.user.id!==owner){await cloudAuth.clear();session=null;throw Error('Gespeicherte Anmeldung gehört zu einem anderen Konto. Bitte neu laden.')}
  }
  if(!authReady)throw Error('Anmeldestatus konnte nicht bestätigt werden.');
  if(mfaFactor){pendingAuthOwner=owner;E('df43Migration').hidden=true;E('df43UnlockForm').hidden=true;E('df43CloudForm').hidden=true;E('df43CloudLogout').hidden=false;E('df43MfaGate').hidden=false;status('Bitte den zweiten Faktor bestätigen.');return}
  pendingAuthOwner=null;
  const migration=await vault.read('migration-report'),cleaned=await vault.read('migration-cleaned');
  evenAuth=makeAuthStorage('even',migration?.claimShared?legacyEven:{});await evenAuth.attach(vault);
  // Old sessions are removed only after explicit migration cleanup and encrypted readback.
  if(cleaned?.owner===owner&&session?.user?.id===owner&&navigator.onLine){
    try{const u=check(await client.auth.getUser()).user;if(u?.id===owner){await cloudAuth.flush();removeLegacyAuthSnapshot(nativeStorage,legacyCloud)}}catch{status('Alte Cloud-Anmeldung konnte nicht sicher entfernt werden. Bitte später prüfen.')}
  }
  window.dayflowEvenAuthStorage=evenAuth;
  window.dayflowConfirmEvenMigration=async evenClient=>{if(cleaned?.owner!==owner||!migration?.claimShared||!navigator.onLine)return;try{const u=await evenClient.auth.getUser();if(!u.error&&u.data.user){await evenAuth.flush();removeLegacyAuthSnapshot(nativeStorage,legacyEven)}}catch{}};
  const initial=await vault.read('local-storage');if(!initial||typeof initial!=='object'||Array.isArray(initial))throw Error('Verschlüsselte Daten unvollständig.');
  activeOwner=owner;
  let storagePending=0,filePending=0,storageError=null,fileError=null;
  function showPending(){const banner=E('df43SaveState');if(!banner)return;banner.hidden=!storagePending&&!filePending&&!storageError&&!fileError;banner.textContent=storageError||fileError?'Speicherfehler – bitte Sicherung prüfen.': 'Verschlüsselte Speicherung läuft …';if(locking&&(storageError||fileError))status('Speicherfehler. App bleibt gesperrt.')}
  storage=memoryStorage(vault,initial,(n,e)=>{storagePending=n;storageError=e;showPending()});
  files=encryptedFiles(vault,(n,e)=>{filePending=n;fileError=e;showPending()});
  window.dayflowStorage=storage;window.dayflowFiles=files;window.dayflowBootClient=client;window.dayflowVaultOwner=owner;
  window.dayflowFlushReload=lock;
  window.dayflowLock=lock;window.dayflowSwitchAccount=lock;
  status('Tresor entsperrt. DAYFLOW wird geladen …');appScriptsStarted=true;
  let startupError=null;const capture=e=>{if(typeof e.filename==='string'&&/\/app-\d+\.js(?:$|\?)/.test(e.filename))startupError=e.error||Error(e.message||'App-Start fehlgeschlagen')};window.addEventListener('error',capture);try{for(const entry of appScripts){await new Promise((ok,fail)=>{const s=document.createElement('script');s.src=entry.path;s.integrity=entry.integrity;s.crossOrigin='anonymous';s.async=false;s.onload=ok;s.onerror=()=>fail(Error('App-Datei konnte nicht geladen werden: '+entry.path));document.head.append(s)});if(startupError)throw startupError}}finally{window.removeEventListener('error',capture)}
  started=true;client.auth.startAutoRefresh();lastActivity=Date.now();gate.hidden=true;document.body.classList.remove('df43-locked');clearPass();
  E('df43LockNow').hidden=false;E('df43LockNow').onclick=()=>void lock();
  E('df43VaultSettings').hidden=false;E('df43VaultSettings').onclick=()=>{E('df43VaultDialog').showModal()};
  E('df43VaultClose').onclick=()=>E('df43VaultDialog').close();
  E('df43VaultBackup').onclick=()=>run(async()=>{await storage.flush();await files.flush();await downloadArchive(owner);E('df43VaultInfo').textContent='Verschlüsselte Sicherung erstellt.'});
  E('df43VaultDevice').onclick=async()=>{const p=E('df43DevicePass').value;E('df43DevicePass').value='';try{await addDeviceUnlock(repo,owner,p);E('df43VaultInfo').textContent='Geräteentsperrung eingerichtet. Passphrase als Rückfall behalten.'}catch(e){E('df43VaultInfo').textContent=e.message||'Geräteentsperrung nicht verfügbar.'}};
  E('df43VaultDialog').addEventListener('close',()=>{E('df43DevicePass').value=''});
}
async function lock(){
  if(!started||locking)return;locking=true;showGate();E('df43UnlockForm').hidden=true;E('df43Migration').hidden=true;E('df43CloudForm').hidden=true;E('df43RetryLock').hidden=true;status('App gesperrt. Änderungen werden verschlüsselt gespeichert.');
  try{await client.auth.stopAutoRefresh();await window.dayflowEvenClient?.auth.stopAutoRefresh();cloudAuth.pause();evenAuth?.pause();storage.freeze?.();files.freeze?.();await cloudAuth.flush();await evenAuth?.flush();await storage.flush();await files.flush();cloudAuth.close();evenAuth?.close();files.lock();storage.lock();clearPass();location.reload()}
  catch{E('df43RetryLock').hidden=false;status('Speicherung nicht bestätigt. App bleibt gesperrt. Bitte erneut speichern.')}
}
async function downloadArchive(owner){
  const archive=await exportProfile(repo,owner,vault),url=URL.createObjectURL(archive),a=document.createElement('a');a.href=url;a.download='DAYFLOW-verschluesselt-'+new Date().toISOString().slice(0,10)+'.dfvault';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000)
}
E('df43UnlockForm').onsubmit=e=>{e.preventDefault();void run(async()=>{if(startupFailed)throw Error('Bitte DAYFLOW neu laden.');if(!authReady||mfaFactor||recovery)throw Error('Anmeldung zuerst abschließen.');const owner=chooseOwner(),p=passphrase(),profile=await repo.get('profiles',owner);if(!profile&&p!==E('df43PassConfirm').value)throw Error('Passphrasen stimmen nicht überein.');status(profile?'Passphrase wird geprüft …':'Verschlüsselter Tresor wird erstellt …');const key=profile?await unlockProfile(repo,owner,p):await createProfile(repo,owner,p);clearPass();status('Passphrase bestätigt. Daten werden geprüft …');await migrate(owner,key,p)})};
E('df43ShowPass').onchange=()=>{const type=E('df43ShowPass').checked?'text':'password';E('df43Pass').type=type;E('df43PassConfirm').type=type};
E('df43Reload').onclick=()=>location.reload();
E('df43Device').onclick=()=>run(async()=>{if(!authReady||mfaFactor||recovery)throw Error('Anmeldung zuerst abschließen.');const owner=chooseOwner();await migrate(owner,await unlockDevice(repo,owner),'')});
E('df43Profile').onchange=()=>{E('df43ClaimInput').checked=false;clearPass();void updateGate()};
E('df43Backup').onclick=()=>run(async()=>{if(!migrationChoice)throw Error('Keine Migration');await downloadArchive(migrationChoice.owner);E('df43Cleanup').hidden=false;status('Verschlüsselte Datei erstellt. Prüfe, dass sie sicher gespeichert ist.')});
E('df43Cleanup').onclick=()=>run(async()=>{if(!migrationChoice||!confirm('Sind die verschlüsselte Sicherung und deine Passphrase sicher gespeichert und alle anderen DAYFLOW-Fenster geschlossen? Erst dann werden die überprüften alten Klartextkopien entfernt.'))return;await removeVerifiedLegacy({vault,storage:nativeStorage,owner:migrationChoice.owner});E('df43Cleanup').hidden=true;status('Überprüfte alte Klartextkopien entfernt.');await finishMigration(migrationChoice.owner)});
E('df43Keep').onclick=()=>run(async()=>{if(!migrationChoice)return;if(!confirm('Die ursprünglichen Klartextdaten bleiben auf dem Gerät. Der vollständige lokale Datenschutz ist dann noch nicht erreicht. Trotzdem fortfahren?'))return;await finishMigration(migrationChoice.owner)});
E('df43Restore').onchange=e=>void run(async()=>{const f=e.target.files?.[0];if(!f)return;const p=passphrase(),info=await inspectArchive(f);if(session&&session.user.id!==info.owner)throw Error('Sicherung gehört zu einem anderen Konto.');await restoreProfile(repo,f,p,info.owner);clearPass();status('Verschlüsselte Sicherung wiederhergestellt. Profil auswählen und entsperren.');await updateGate();if(!session)E('df43Profile').value=info.owner});
E('df43CloudForm').onsubmit=e=>{e.preventDefault();void run(async()=>{const email=E('df43Email').value.trim(),password=E('df43CloudPass').value;E('df43CloudPass').value='';check(await client.auth.signInWithPassword({email,password}));await readSession();status(mfaFactor?'Bitte zweiten Faktor bestätigen.':'Cloud-Konto verbunden. Jetzt Tresor entsperren.')})};
E('df43CloudRegister').onclick=()=>run(async()=>{const email=E('df43Email').value.trim(),password=E('df43CloudPass').value;E('df43CloudPass').value='';if(password.length<12)throw Error('Mindestens 12 Zeichen verwenden.');check(await client.auth.signUp({email,password,options:{emailRedirectTo:location.origin+location.pathname}}));await readSession();status('Registrierung angefragt. Bitte E-Mail bestätigen.')});
E('df43CloudReset').onclick=()=>run(async()=>{check(await client.auth.resetPasswordForEmail(E('df43Email').value.trim(),{redirectTo:location.origin+location.pathname}));status('Falls ein Konto besteht, wird eine Reset-Mail versendet.')});
E('df43CloudLogout').onclick=()=>run(async()=>{check(await client.auth.signOut());session=null;try{removeLegacyAuthSnapshot(nativeStorage,legacyCloud)}catch{}if(authOwner){await cloudAuth.flush();location.reload();return}await readSession();status('Cloud-Konto abgemeldet. Lokale Tresore bleiben erhalten.')});
E('df43MfaGate').onsubmit=e=>{e.preventDefault();void run(async()=>{if(!mfaFactor)throw Error('Kein Faktor ausgewählt');const code=E('df43MfaGateCode').value;E('df43MfaGateCode').value='';if(!/^\d{6}$/.test(code))throw Error('Sechsstelligen Code eingeben.');const challenge=check(await client.auth.mfa.challenge({factorId:mfaFactor}));check(await client.auth.mfa.verify({factorId:mfaFactor,challengeId:challenge.id,code}));await readSession(!pendingAuthOwner);status('Zweiter Faktor bestätigt.');if(pendingAuthOwner&&!mfaFactor)await startApp(pendingAuthOwner)})};
E('df43Recovery').onsubmit=e=>{e.preventDefault();void run(async()=>{const password=E('df43NewCloudPass').value;E('df43NewCloudPass').value='';if(password.length<12)throw Error('Mindestens 12 Zeichen verwenden.');check(await client.auth.updateUser({password}));recovery=false;await readSession();status('Cloud-Passwort geändert.')})};
E('df43RetryLock').onclick=async()=>{try{await cloudAuth.retry();await evenAuth?.retry();storage.retry();await storage.flush();await files.flush();cloudAuth.close();evenAuth?.close();files.lock();storage.lock();location.reload()}catch{status('Speicherung noch nicht bestätigt. Seite nicht schließen.')}};
for(const name of ['pointerdown','keydown','touchstart'])document.addEventListener(name,()=>{if(started&&!locking)lastActivity=Date.now()},{passive:true,capture:true});
setInterval(()=>{if(started&&!locking&&Date.now()-lastActivity>180000)void lock()},1000);
document.addEventListener('visibilitychange',()=>{if(document.hidden&&started)void lock()});
window.addEventListener('pagehide',()=>{if(started)showGate()});
window.addEventListener('pageshow',e=>{if(e.persisted&&started){showGate();location.reload()}});
window.addEventListener('beforeunload',e=>{if(storage?.pending||files?.pending){e.preventDefault();e.returnValue=''}});
try{
  if(!globalThis.crypto?.subtle||!isSecureContext)throw Error('Sicherer Kontext fehlt.');
  await lease();repo=await openRepository();
  cloudAuth=makeAuthStorage('dayflow',legacyCloud);
  client=window.supabase.createClient(projectUrl,publishableKey,{auth:{storageKey:cloudKey,storage:cloudAuth,persistSession:true,autoRefreshToken:false}});
  client.auth.onAuthStateChange((event,s)=>{
    if(event==='PASSWORD_RECOVERY')recovery=true;
    if(started&&((s?.user?.id||null)!==(session?.user?.id||null))){session=s;void lock();return}
    session=s;if(!started&&!migrationChoice)setTimeout(()=>{if(!busy)readSession().catch(e=>status(e.message))},0)
  });
  await readSession();status('Wähle dein Profil und entsperre es mit deiner Tresor-Passphrase.');
}catch(e){status(errorMessage(e),true);setBusy(true);E('df43Reload').hidden=false;E('df43Reload').disabled=false;}
