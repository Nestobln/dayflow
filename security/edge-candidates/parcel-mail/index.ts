import {createClient} from "npm:@supabase/supabase-js@2.120.0";
import {ImapFlow} from "npm:imapflow@2.6.0";
import PostalMime from "npm:postal-mime@4.3.1";
const db=createClient(Deno.env.get("SUPABASE_URL")!,Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,{auth:{persistSession:false,autoRefreshToken:false}});
const headers={"Access-Control-Allow-Origin":"https://nestobln.github.io","Access-Control-Allow-Headers":"authorization, apikey, content-type, x-client-info","Access-Control-Allow-Methods":"POST, OPTIONS","Content-Type":"application/json","Cache-Control":"no-store"};
const reply=(data:unknown,status=200)=>new Response(JSON.stringify(data),{status,headers});
function classify(subject,text,received){const clean=(subject+"\n"+text.slice(0,12000)).replace(/\s+/g," ");const subj=subject.replace(/\s+/g," ");let code="unknown",status="Sendungsnummer per E-Mail erkannt";const rules=[["pickup","Abholbereit",/zur abholung bereit|abholbereit|liegt.{0,100}(?:filiale|packstation).{0,80}(?:abhol|bereit)|ready for (?:collection|pickup)/i],["delivered","Zugestellt",/(?:wurde|ist|erfolgreich) (?:bereits )?zugestellt|zustellung (?:war )?erfolgreich|has been delivered|successfully delivered|(?:wurde|ist) abgeholt|erfolgreich abgeholt/i],["out","In Zustellung",/in zustellung|heute (?:zugestellt|geliefert)|kommt heute|out for delivery|zustellung erfolgt heute/i],["announced","Lieferung angekündigt",/voraussichtlich.{0,60}(?:zugestellt|geliefert|ankommen)|zustellankündigung|paketankündigung|expected delivery|zustellung.{0,30}geplant/i],["transit","Unterwegs",/unterwegs|versandbestätigung|wurde (?:versandt|verschickt)|auf dem weg|in transit|shipped|an dhl übergeben/i],["registered","Elektronisch angekündigt",/elektronisch angekündigt|sendungsdaten.{0,40}übermittelt/i]];for(const value of [subj,clean]){const match=rules.find(r=>r[2].test(value));if(match){code=match[0];status=match[1];break}}let eta=null;const dt=clean.match(/(?:voraussichtlich|zustellung (?:am|für)|lieferung (?:am|für)|liefertermin|lieferdatum)[^.!?]{0,80}?(\d{1,2})\.(\d{1,2})\.(\d{4})\b/i);if(dt){const iso=dt[3]+"-"+dt[2].padStart(2,"0")+"-"+dt[1].padStart(2,"0");if(!isNaN(Date.parse(iso)))eta=iso}return {code,status,eta,received}}
function extract(subject:string,text:string,html:string,received:number){const all=subject+"\n"+text+"\n"+html.replace(/&amp;/gi,"&");if(!/\bdhl\b|dhl\.de|dhl\.com|deutsche post/i.test(all))return [];const found=new Set<string>();const add=(v:string)=>{v=v.replace(/\s/g,"").toUpperCase();if(/^(?:\d{10,22}|[A-Z]{2}\d{9}[A-Z]{2}|JJD\d{10,30}|JVGL\d{10,30})$/.test(v))found.add(v)};for(const m of all.matchAll(/(?:piececode|trackingNumber|shipmentNumber|sendungsnummer|sendungsnr\.?|tracking\s*(?:number|id))\s*(?:=|:|%3D|<\/[^>]+>|\s)*\s*([A-Z]{2}\d{9}[A-Z]{2}|(?:JJD|JVGL)\d{10,30}|\d{10,22})(?![A-Z0-9])/gi))add(m[1]);for(const m of (subject+"\n"+text).matchAll(/\b(?:0034\d{16}|JJD\d{10,30}|JVGL\d{10,30})\b/gi))add(m[0]);const status=found.size===1?classify(subject,text,received):{code:"unknown",status:"Sendungsnummer per E-Mail erkannt",eta:null,received};return [...found].slice(0,10).map(number=>({number,title:"DHL-Sendung",...status}))}
// Derive plain classification text for HTML-only messages without rendering HTML or
// adding another parser dependency. Bound input, scan each tag once and skip script/style.
function classificationText(html:string){
  const source=html.slice(0,512*1024),lower=source.toLowerCase(),out:string[]=[];
  let i=0;
  while(i<source.length){
    if(source[i]!=="<"){
      const next=source.indexOf("<",i);
      out.push(source.slice(i,next<0?source.length:next));i=next<0?source.length:next;continue;
    }
    if(source.startsWith("<!--",i)){const end=source.indexOf("-->",i+4);if(end<0)break;i=end+3;out.push(" ");continue;}
    const tag=lower.slice(i+1,i+40).match(/^\s*(script|style)\b/)?.[1];
    let j=i+1,quote="";
    for(;j<source.length;j++){const c=source[j];if(quote){if(c===quote)quote="";}else if(c==='"'||c==="'")quote=c;else if(c===">")break;else if(c==="<")break;}
    if(j>=source.length)break;
    i=source[j]===">"?j+1:j;
    if(tag){const end=lower.indexOf("</"+tag,i);if(end<0)break;i=end;}
    out.push(" ");
  }
  const names:Record<string,string>={nbsp:" ",amp:"&",lt:"<",gt:">",quot:'"',apos:"'",auml:"ä",ouml:"ö",uuml:"ü",Auml:"Ä",Ouml:"Ö",Uuml:"Ü",szlig:"ß"};
  return out.join("").replace(/&(#x[0-9a-f]{1,6}|#\d{1,7}|[a-zA-Z]{2,8});/gi,(_all,value:string)=>{
    if(value[0]==="#"){const hex=value[1]?.toLowerCase()==="x",code=parseInt(value.slice(hex?2:1),hex?16:10);return code>0&&code<=0x10ffff?String.fromCodePoint(code):" ";}
    return names[value]||" ";
  }).replace(/\s+/g," ").trim();
}
export async function parseParcelEmail(source:Uint8Array,received:number){
  if(source.byteLength>3*1024*1024)throw Error("Parcel email too large");
  const parsed=await PostalMime.parse(source,{attachmentEncoding:"arraybuffer",maxNestingDepth:32,maxHeadersSize:256*1024,maxPartCount:512,maxRfc822NestingDepth:5,maxForwardedAddresses:2048});
  const html=parsed.html||"",text=parsed.text?.trim()?parsed.text:classificationText(html);
  return extract(parsed.subject||"",text,html,received);
}
const parts=(p:any):any[]=>[p,...(p.parts||[]).flatMap(parts)];
function decode(s:string){try{return new TextDecoder().decode(Uint8Array.from(atob(s.replace(/-/g,"+").replace(/_/g,"/")),c=>c.charCodeAt(0)))}catch{return ""}}
async function vault(name:string,user:string){const {data,error}=await db.rpc(name,{p_user:user});if(error)throw Error("Tresorzugriff fehlgeschlagen");return data?JSON.parse(data):null}
async function gmail(access:string,path:string){const r=await fetch("https://gmail.googleapis.com/gmail/v1/users/me/"+path,{headers:{Authorization:"Bearer "+access},signal:AbortSignal.timeout(12000)});if(!r.ok)throw Error("Gmail API "+r.status);return r.json()}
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
Deno.serve(async req=>{if(req.method==="OPTIONS")return new Response(null,{status:204,headers});if(req.method!=="POST")return reply({error:"Method not allowed"},405);try{const {data:{user},error}=await db.auth.getUser(req.headers.get("Authorization")?.replace(/^Bearer /i,"")||"");if(error||!user)return reply({error:"Bitte anmelden."},401);if(user.is_anonymous||!await mfaSatisfied(db,req.headers.get("Authorization")?.replace(/^Bearer /i,"")||"",user.id))return reply({error:"Zweiter Faktor erforderlich"},403);const quota=await db.rpc("dayflow_rate_limit",{p_subject:user.id,p_endpoint:"parcel"});if(quota.error)return reply({error:"Kontingentprüfung nicht verfügbar"},503);if(quota.data!==true)return reply({error:"Zu viele Anfragen"},429);const b=await req.json();const provider=b.provider;const now=Date.now();const since=Math.max(now-30*86400000,Math.min(now,Number(b.since)||now-14*86400000));const until=Math.min(now,Math.max(since,Number(b.until)||now));if(provider==="gmail"){const c=await vault("dayflow_gmail_get",user.id);if(!c)return reply({connected:false,items:[]});const r=await fetch("https://oauth2.googleapis.com/token",{method:"POST",body:new URLSearchParams({client_id:Deno.env.get("GMAIL_CLIENT_ID")||"",client_secret:Deno.env.get("GMAIL_CLIENT_SECRET")||"",refresh_token:c.refresh,grant_type:"refresh_token"}),signal:AbortSignal.timeout(12000)});if(!r.ok)return reply({error:"Gmail bitte erneut verbinden."},502);const t=await r.json();const page=await gmail(t.access_token,"messages?"+new URLSearchParams({q:"{DHL \"Deutsche Post\"} after:"+Math.floor(since/1000)+" before:"+Math.ceil(until/1000),maxResults:"15",...(b.cursor?{pageToken:String(b.cursor)}:{})}));const out=[];for(const m of page.messages||[]){const d=await gmail(t.access_token,"messages/"+encodeURIComponent(m.id)+"?format=full");if(Number(d.internalDate)<since||Number(d.internalDate)>=until)continue;const subject=d.payload?.headers?.find((h:any)=>h.name.toLowerCase()==="subject")?.value||"";let text="",html="";for(const p of parts(d.payload||{})){if(p.filename||!p.body?.data)continue;if(p.mimeType==="text/plain")text+=decode(p.body.data);if(p.mimeType==="text/html")html+=decode(p.body.data)}out.push(...extract(subject,text,html,Number(d.internalDate)))}return reply({connected:true,items:out,cursor:page.nextPageToken||null,until})}
if(provider==="gmx"){const c=await vault("dayflow_mail_secret_get",user.id);if(!c)return reply({connected:false,items:[]});const client=new ImapFlow({host:"imap.gmx.net",port:993,secure:true,auth:{user:c.email,pass:c.password},logger:false,connectionTimeout:8000,greetingTimeout:8000,socketTimeout:20000,disableAutoIdle:true});try{await client.connect();const lock=await client.getMailboxLock("INBOX",{readOnly:true});try{const ids=await client.search({since:new Date(since),or:[{subject:"DHL"},{from:"DHL"},{subject:"Sendung"},{subject:"Versand"},{subject:"Paket"},{subject:"Deutsche Post"}]},{uid:true});if(!Array.isArray(ids))throw Error("IMAP search");const remaining=ids.filter((id:number)=>id>(Number(b.cursor)||0)).sort((a:number,b:number)=>a-b);const batch=remaining.slice(0,15);const out=[];for(const id of batch){const m=await client.fetchOne(id,{envelope:true,internalDate:true,size:true},{uid:true});if(!m||+new Date(m.internalDate)<since||+new Date(m.internalDate)>=until||m.size>3*1024*1024)continue;const full=await client.fetchOne(id,{source:true},{uid:true});if(!full?.source)continue;out.push(...await parseParcelEmail(full.source,+new Date(m.internalDate)))}return reply({connected:true,items:out,cursor:remaining.length>batch.length?batch.at(-1):null,until})}finally{lock.release()}}finally{client.close()}}
return reply({error:"Unbekanntes Postfach."},400)}catch{return reply({error:"Mail-Abruf fehlgeschlagen."},502)}});
