export function integrateVault(html,markup,css,hash){
  const files={},appScripts=[];
  function replace(a,b){if(html.split(a).length!==2)throw Error('Vault integration marker missing: '+a.slice(0,100));html=html.replace(a,b)}
  const config=html.match(/client=window\.supabase\.createClient\('([^']+)','([^']+)'\)/);
  if(!config||!config[2].startsWith('sb_publishable_'))throw Error('Expected public cloud configuration');
  replace(config[0],'client=window.dayflowBootClient');
  replace("async function user(){return check(await client.auth.getUser()).user}","async function user(){const u=check(await client.auth.getUser()).user;if(!u||u.id!==window.dayflowVaultOwner)throw Error('Cloud-Konto gehört nicht zu diesem Tresor.');return u}");
  for(const [a,b] of [["cloudin","cloudregister"],["cloudregister","cloudout"],["cloudreset","cloudupdate"]]){
    const from=html.indexOf("$('"+a+"').onclick="),to=html.indexOf("$('"+b+"').onclick=",from);
    if(from<0||to<from)throw Error('Cloud action integration failed: '+a);
    html=html.slice(0,from)+"$('"+a+"').onclick=()=>window.dayflowSwitchAccount();"+html.slice(to);
  }
  replace("auth:{storageKey:'df:even-auth',detectSessionInUrl:false}","auth:{storageKey:'df:even-auth',detectSessionInUrl:false,storage:window.dayflowEvenAuthStorage,persistSession:true}");
  replace("client.auth.onAuthStateChange((_,session)=>{account(session?.user.id||null);setTimeout(refresh,0)})","window.dayflowEvenClient=client;client.auth.onAuthStateChange((_,session)=>{account(session?.user.id||null);setTimeout(refresh,0)});void window.dayflowConfirmEvenMigration?.(client)");
  html=html.replaceAll('location.reload();','await window.dayflowFlushReload();');
  const from=html.indexOf("const request=indexedDB.open('dayflow-private-photos',1)"),to=html.indexOf('function orient()',from);
  if(from<0||to<from)throw Error('Photo adapter missing');
  html=html.slice(0,from)+"window.dayflowFiles.photos().then(list=>{photos=list;show()}).catch(()=>{$('photoStatus').textContent='Verschlüsselter Fotospeicher nicht verfügbar.'});"+html.slice(to);
  const a=html.indexOf('function save(next){if(!db)'),b=html.indexOf("$('photoPick').onclick",a);
  if(a<0||b<a)throw Error('Photo write adapter missing');
  html=html.slice(0,a)+"async function save(next){try{await window.dayflowFiles.savePhotos(next);photos=next;index=0;rotations={};store.set('photoRotations',rotations);show();$('photoStatus').textContent='Verschlüsselt auf diesem Gerät gespeichert.'}catch{$('photoStatus').textContent='Speichern fehlgeschlagen. Vorherige Fotos bleiben erhalten.'}}"+html.slice(b);
  const t=html.indexOf('const openDB=()=>new Promise'),u=html.indexOf('const sorted=()=>items.slice()',t);
  if(t<0||u<t)throw Error('Ticket adapter missing');
  html=html.slice(0,t)+"const openDB=async()=>window.dayflowFiles;const request=(mode,fn)=>window.dayflowFiles.ticketOp(mode,fn);\n"+html.slice(u);
  replace('<button id="cloudLocalRestore" type="button">','<button id="df43LockNow" type="button" hidden>App sperren</button><button id="df43VaultSettings" type="button" hidden>Lokaler Tresor und Sicherung</button><button id="cloudLocalRestore" type="button">');
  replace('<body>','<body class="df43-locked">'+markup);
  replace('</head>','<style id="df43GateStyle">'+css+'</style></head>');
  let i=0;
  html=html.replace(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi,(full,attrs,body)=>{
    if(/\bsrc=/.test(attrs)||/id="(?:voice-capture|steps-capture)"/.test(attrs))return full;
    const source=body.replace(/\bwindow\.localStorage\b|\blocalStorage\b/g,'window.dayflowStorage');
    if(/\bindexedDB\.open\b/.test(source))throw Error('Unconverted legacy IndexedDB access');
    new Function(source);
    const name='app-'+String(++i).padStart(2,'0')+'.js';files[name]=source;
    appScripts.push({path:'./'+name,integrity:'sha384-'+hash('sha384',source)});
    return '';
  });
  if(appScripts.length<40)throw Error('App script count unexpectedly low');
  const js='export const projectUrl='+JSON.stringify(config[1])+';\nexport const publishableKey='+JSON.stringify(config[2])+';\nexport const appScripts='+JSON.stringify(appScripts)+';\n';
  files['boot-config.mjs']=js;
  replace('</body></html>','<script type="module" src="./boot.mjs"></script></body></html>');
  return {html,files,appScripts};
}
