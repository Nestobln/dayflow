import { createClient } from "npm:@supabase/supabase-js@2.120.0";
import { ImapFlow } from "npm:imapflow@2.6.0";
import PostalMime from "npm:postal-mime@4.3.1";
import { Buffer } from "node:buffer";
const origin="https://nestobln.github.io";
const headers={"Access-Control-Allow-Origin":origin,"Access-Control-Allow-Headers":"authorization, apikey, content-type, x-client-info","Access-Control-Allow-Methods":"POST, OPTIONS","Content-Type":"application/json","Cache-Control":"no-store","Vary":"Origin"};
const reply=(data:unknown,status=200)=>new Response(JSON.stringify(data),{status,headers});
const admin=createClient(Deno.env.get("SUPABASE_URL")!,Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,{auth:{persistSession:false,autoRefreshToken:false}});
async function rpc(name:string,args:Record<string,unknown>){const {data,error}=await admin.rpc(name,args);if(error)throw Error("Tresorzugriff fehlgeschlagen");return data}
async function imap(c:{email:string,password:string},run:(client:any)=>Promise<any>){const client=new ImapFlow({host:"imap.gmx.net",port:993,secure:true,auth:{user:c.email,pass:c.password},logger:false,connectionTimeout:8000,greetingTimeout:8000,socketTimeout:20000,disableAutoIdle:true});try{await client.connect();return await run(client)}finally{client.close()}}
const ticket=/ticket|boarding.?pass|bordkarte|fahrkarte|fahrgast|eintrittskarte|eintritt|flugbuchung|flight confirmation|booking confirmation|buchungsbestätigung|reservierungsbestätigung|reisebestätigung|hotelbuchung|e.?ticket/i;
function category(t:string){return /boarding|flug|flight|airline|bordkarte/i.test(t)?"Flüge":/bahn|fahrkarte|train|ice\b|ic\b/i.test(t)?"Bahn":/hotel|unterkunft/i.test(t)?"Hotel":/konzert|event|eintritt|theater|festival/i.test(t)?"Events":"Sonstige"}
// Parse only bounded messages and preserve the existing ticket filter, PDF validation and response format.
export async function parseTicketAttachments(source:Uint8Array,subject:string){
  if(source.byteLength>12*1024*1024)throw Error("Ticket email too large");
  const parsed=await PostalMime.parse(source,{attachmentEncoding:"arraybuffer",maxNestingDepth:32,maxHeadersSize:256*1024,maxPartCount:512,maxRfc822NestingDepth:5,maxForwardedAddresses:2048});
  const found=[];let size=0;
  for(const a of parsed.attachments){
    const name=a.filename||"Ticket.pdf";
    if(a.mimeType!=="application/pdf"&&!/\.pdf$/i.test(name))continue;
    if(!(a.content instanceof ArrayBuffer))throw Error("Invalid attachment content");
    const bytes=Buffer.from(a.content);
    if(!ticket.test(subject+" "+name)||bytes.subarray(0,5).toString()!=="%PDF-")continue;
    if(bytes.byteLength>4*1024*1024)throw Error("Ticket PDF too large");
    size+=bytes.byteLength;
    if(size>8*1024*1024)throw Error("Ticket email too large");
    found.push({title:subject.slice(0,200)||name,filename:name,category:category(subject+" "+name),data:bytes.toString("base64")});
  }
  return {found,size};
}
async function mfaSatisfied(admin:any,token:string,userId:string){
  // The token is decoded only after auth.getUser(token) has verified it.
  try{
    const part=token.split('.')[1];if(!part)return false;
    const payload=JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(part.replace(/-/g,'+').replace(/_/g,'/').padEnd(Math.ceil(part.length/4)*4,'=')),c=>c.charCodeAt(0))));
    if(payload.sub!==userId)return false;
    if(payload.aal==='aal2')return true;
    if(payload.aal!=='aal1')return false;
    const {data,error}=await admin.auth.admin.mfa.listFactors({userId});
    if(error||!Array.isArray(data?.factors))return false;
    return !data.factors.some((f:any)=>f.status==='verified');
  }catch{return false}
}
Deno.serve(async req=>{if(req.method==="OPTIONS")return new Response(null,{status:204,headers});if(req.method!=="POST")return reply({error:"Method not allowed"},405);const token=req.headers.get("Authorization")?.replace(/^Bearer /i,"");if(!token)return reply({error:"Bitte in DAYFLOW anmelden"},401);const {data:{user},error}=await admin.auth.getUser(token);if(error||!user)return reply({error:"Bitte erneut anmelden"},401);if(user.is_anonymous||!await mfaSatisfied(admin,token,user.id))return reply({error:"Zweiter Faktor erforderlich"},403);const quota=await admin.rpc("dayflow_rate_limit",{p_subject:user.id,p_endpoint:"gmx"});if(quota.error)return reply({error:"Kontingentprüfung nicht verfügbar"},503);if(quota.data!==true)return reply({error:"Zu viele Anfragen"},429);try{const body=await req.json();const key={p_user:user.id};if(body.action==="disconnect"){await rpc("dayflow_mail_secret_delete",key);return reply({connected:false})}if(body.action==="connect"){const email=String(body.email||"").trim(),password=String(body.password||"");if(!/^[^@\s]+@(?:gmx\.(?:de|net|at|ch|com)|gmxmail\.de)$/i.test(email)||!password||password.length>256)return reply({error:"Ungültige GMX-Zugangsdaten"},400);try{await imap({email,password},async()=>true)}catch{return reply({error:"GMX-Anmeldung fehlgeschlagen. IMAP und App-Passwort prüfen."},400)}await rpc("dayflow_mail_secret_set",{...key,p_secret:JSON.stringify({email,password})});return reply({connected:true,email})}const secret=await rpc("dayflow_mail_secret_get",key);if(!secret)return reply({connected:false});const c=JSON.parse(secret);if(body.action==="status")return reply({connected:true,email:c.email});if(body.action!=="import")return reply({error:"Unbekannte Aktion"},400);
const now=Date.now(),start=Number(body.since),end=Number(body.until),since=Number.isFinite(start)&&start>0&&start<=now?start:now-30*86400000,until=Number.isFinite(end)&&end>=since&&end<=now?end:now;
const cursor=body.cursor||{};const results=await imap(c,async client=>{const out:any[]=[];let total=0,scanned=0;const mailboxes=await client.list();const folders=mailboxes.filter((m:any)=>/^(INBOX|Tickets|Reise)$/i.test(m.path)&&!m.flags?.has("\\Noselect")).map((m:any)=>m.path).sort();for(const folder of folders){if(cursor.folder&&folder<cursor.folder)continue;const lock=await client.getMailboxLock(folder,{readOnly:true});try{const uids=await client.search({since:new Date(since)},{uid:true});if(!Array.isArray(uids))throw Error("IMAP search");let last=cursor.folder===folder?Number(cursor.uid)||0:0;for(const uid of uids.sort((a:number,b:number)=>a-b)){if(uid<=last)continue;if(scanned>=10||total>=4*1024*1024)return {tickets:out,cursor:{folder,uid:last}};scanned++;const msg=await client.fetchOne(uid,{envelope:true,bodyStructure:true,size:true,internalDate:true},{uid:true});if(!msg)throw Error("IMAP fetch");const received=new Date(msg.internalDate).getTime();if(!Number.isFinite(received))throw Error("IMAP date");if(received<since||received>=until){last=uid;continue}const subject=msg.envelope?.subject||"",structure=JSON.stringify(msg.bodyStructure||{});if(!ticket.test(subject+" "+structure)||!/pdf/i.test(structure)){last=uid;continue}if(msg.size>12*1024*1024)throw Error("Ticket email too large");const full=await client.fetchOne(uid,{source:true},{uid:true});if(!full?.source)throw Error("IMAP source");const {found,size}=await parseTicketAttachments(full.source,subject);if(total+size>8*1024*1024)return {tickets:out,cursor:{folder,uid:last}};out.push(...found);total+=size;last=uid}}finally{lock.release()}}return {tickets:out,cursor:null}});return reply({connected:true,...results,until});
}catch{return reply({error:"GMX-Abruf oder Serverspeicherung fehlgeschlagen."},502)}});
