// Runtime checks of the actual Edge Function candidates. All requests are fixtures.
// Never load credentials, contact production or send mail, calendar, health or Gemini data.
import {assert,assertEquals} from "jsr:@std/assert@1.0.19";
type Handler=(req:Request)=>Promise<Response>|Response;
const userId="00000000-0000-4000-8000-000000000043";
const anotherId="00000000-0000-4000-8000-000000000044";
const project="https://dayflow-fixture.invalid";
const base64url=(v:string)=>btoa(v).replace(/=/g,"").replace(/\+/g,"-").replace(/\//g,"_");
const token=(aal:string,sub=userId)=>base64url(JSON.stringify({alg:"HS256",typ:"JWT"}))+"."+base64url(JSON.stringify({sub,aal,exp:Math.floor(Date.now()/1000)+3600,role:"authenticated"}))+".fixture";
for(const [k,v] of Object.entries({SUPABASE_URL:project,SUPABASE_ANON_KEY:"fixture-anon",SUPABASE_SERVICE_ROLE_KEY:"fixture-service-role",GMAIL_CLIENT_ID:"fixture-google-id",GMAIL_CLIENT_SECRET:"fixture-google-secret",GEMINI_API_KEY:"fixture-gemini",DHL_API_KEY:"fixture-dhl"}))Deno.env.set(k,v);
const originalFetch=globalThis.fetch,originalServe=Deno.serve;
let captured:Handler|undefined,verified=true,quota=true,quotaError=false,rejectAuth=false,anonymous=false;
let factorCalls=0,quotaCalls=0,externalCalls=0;
const json=(data:unknown,status=200)=>Response.json(data,{status});
const fixtureUser=()=>({id:userId,aud:"authenticated",role:"authenticated",email:"fixture@example.invalid",app_metadata:{},user_metadata:{},created_at:"2026-01-01T00:00:00Z",is_anonymous:anonymous});
Object.defineProperty(Deno,"serve",{configurable:true,value:(handler:Handler)=>{captured=handler;return {finished:Promise.resolve(),shutdown:async()=>{}}}});
globalThis.fetch=async (input,init)=>{
 const req=new Request(input,init),u=new URL(req.url);
 if(u.origin!==project){externalCalls++;throw Error("External network disabled for fixture");}
 if(u.pathname==="/auth/v1/user")return rejectAuth||!req.headers.get("authorization")?json({message:"Invalid token",code:"bad_jwt"},401):json(fixtureUser());
 if(u.pathname.includes("/auth/v1/admin/users/")&&u.pathname.endsWith("/factors")){factorCalls++;return json(verified?[{id:"fixture-factor",factor_type:"totp",status:"verified"}]:[])}
 if(u.pathname==="/rest/v1/rpc/dayflow_rate_limit"){quotaCalls++;return quotaError?json({message:"fixture failure",code:"XX000"},500):json(quota)}
 if(u.pathname==="/rest/v1/rpc/dayflow_steps_ingest")return json(true);
 if(u.pathname==="/rest/v1/dayflow_steps_devices")return new Response(null,{status:201});
 if(u.pathname.startsWith("/rest/v1/rpc/"))return json(null);
 throw Error("Unexpected fixture request "+u.pathname);
};
async function handler(name:string){captured=undefined;await import("./edge-candidates/"+name+"/index.ts");assert(captured,"Missing handler "+name);return captured!}
function post(t?:string,body:unknown={action:"status"}){return new Request(project+"/functions/v1/fixture",{method:"POST",headers:{"Content-Type":"application/json",...(t?{Authorization:"Bearer "+t}:{})},body:JSON.stringify(body)})}
function reset(){verified=true;quota=true;quotaError=false;rejectAuth=false;anonymous=false;factorCalls=0;quotaCalls=0;externalCalls=0}
Deno.test({name:"V43 actual private Edge handlers reject unauthenticated, anonymous, wrong-account, missing MFA and quota requests",sanitizeOps:false,sanitizeResources:false,fn:async()=>{
 for(const n of ["dayflow-assistant","gmx-tickets","parcel-mail","dhl-tracking","gmail-callback","dayflow-steps"]){
   const h=await handler(n),body=n==="dayflow-steps"?{action:"pair"}:{action:"status"};
   reset();rejectAuth=true;assertEquals((await h(post(token("aal2"),body))).status,401,n+" invalid JWT");assertEquals(quotaCalls,0);
   reset();anonymous=true;assert([401,403].includes((await h(post(token("aal2"),body))).status),n+" anonymous");
   reset();assertEquals((await h(post(token("aal2",anotherId),body))).status,403,n+" wrong account");assertEquals(quotaCalls,0);
   reset();assertEquals((await h(post(token("aal1"),body))).status,403,n+" enrolled without MFA");assertEquals(factorCalls,1);assertEquals(quotaCalls,0);
   reset();quota=false;assertEquals((await h(post(token("aal2"),body))).status,429,n+" quota");assertEquals(quotaCalls,1);
   reset();quotaError=true;assertEquals((await h(post(token("aal2"),body))).status,503,n+" quota unavailable");
   reset();verified=false;quota=false;assertEquals((await h(post(token("aal1"),body))).status,429,n+" unenrolled allowed through MFA");assertEquals(factorCalls,1);assertEquals(quotaCalls,1);
   reset();if(n==="dayflow-assistant"){assertEquals((await h(post(token("aal2"),{text:"synthetic no consent"}))).status,403);assertEquals(externalCalls,0);}
   if(n==="dhl-tracking"){assertEquals((await h(post(token("aal2"),body))).status,200);}
   if(n==="dayflow-steps"){const r=await h(post(token("aal2"),body));assertEquals(r.status,200);const j=await r.json();assertEquals(j.ok,true);assert(/^[a-f0-9]{64}$/.test(j.token));}
   assertEquals(externalCalls,0,n+" must not contact external systems");
 }
}});
Deno.test({name:"V43 public handlers load and reject unexpected HTTP methods without upstream requests",sanitizeOps:false,sanitizeResources:false,fn:async()=>{
 for(const n of ["daily-news","gmx-connectivity"]){reset();const h=await handler(n);assertEquals((await h(post())).status,405);assertEquals(externalCalls,0)}
}});
// V49: dependency-free mail parser preserves binary tickets and DHL extraction.
// These fixtures are synthetic and never access any inbox.
Deno.test({name:"V49 PostalMime parses binary PDF tickets, rejects corrupt attachments and bounds email resources",sanitizeOps:false,sanitizeResources:false,fn:async()=>{
 const {parseTicketAttachments}=await import("./edge-candidates/gmx-tickets/index.ts");
 const bytes=new TextEncoder(),pdf="%PDF-1.7\nsynthetic-ticket\n%%EOF",encoded=btoa(pdf);
 const mail=["MIME-Version: 1.0","Subject: Test Bahnticket","Content-Type: multipart/mixed; boundary=TEST-MIXED","","--TEST-MIXED","Content-Type: multipart/alternative; boundary=TEST-ALT","","--TEST-ALT","Content-Type: text/plain; charset=UTF-8","","Ein synthetisches Bahnticket","--TEST-ALT","Content-Type: text/html; charset=UTF-8","","<p>Bahnticket</p>","--TEST-ALT--","--TEST-MIXED","Content-Type: application/pdf; name=Ticket.pdf","Content-Disposition: attachment; filename=Ticket.pdf","Content-Transfer-Encoding: base64","",encoded,"--TEST-MIXED","Content-Type: application/pdf; name=invalid.pdf","Content-Disposition: attachment; filename=invalid.pdf","Content-Transfer-Encoding: base64","",btoa("not a PDF"),"--TEST-MIXED--",""].join("\r\n");
 const {found,size}=await parseTicketAttachments(bytes.encode(mail),"Test Bahnticket");
 assertEquals(found.length,1);assertEquals(found[0].filename,"Ticket.pdf");assertEquals(found[0].category,"Bahn");assertEquals(found[0].data,encoded);assertEquals(size,pdf.length);
 let blocked=false;try{await parseTicketAttachments(new Uint8Array(12*1024*1024+1),"Test Ticket")}catch{blocked=true}assert(blocked,"oversize source rejected");
 blocked=false;try{await parseTicketAttachments(bytes.encode("Subject: "+"X".repeat(256*1024)+"\r\n\r\nBody"),"Test Ticket")}catch{blocked=true}assert(blocked,"oversize headers rejected");
}});
Deno.test({name:"V49 PostalMime recognizes DHL parcel numbers in plain text and HTML-only messages",sanitizeOps:false,sanitizeResources:false,fn:async()=>{
 const {parseParcelEmail}=await import("./edge-candidates/parcel-mail/index.ts");
 const encoder=new TextEncoder(),received=Date.parse("2026-12-29T12:00:00Z");
 const plain=["MIME-Version: 1.0","Subject: DHL Sendung unterwegs","Content-Type: text/plain; charset=UTF-8","","Sendungsnummer: 00341234567890123456","Ihre Sendung wurde versandt."].join("\r\n");
 const a=await parseParcelEmail(encoder.encode(plain),received);assertEquals(a.length,1);assertEquals(a[0].number,"00341234567890123456");assertEquals(a[0].code,"transit");
 const html=["MIME-Version: 1.0","Subject: DHL Paket","Content-Type: text/html; charset=UTF-8","","<p>Ihre Sendung wurde zugestellt.</p><p>Sendungsnummer: 00341234567890123456</p>"].join("\r\n");
 const b=await parseParcelEmail(encoder.encode(html),received);assertEquals(b.length,1);assertEquals(b[0].number,"00341234567890123456");assertEquals(b[0].code,"delivered");
 const c=await parseParcelEmail(encoder.encode("Subject: Not a package\r\n\r\nNo tracking information."),received);assertEquals(c.length,0);
 let blocked=false;try{await parseParcelEmail(new Uint8Array(3*1024*1024+1),received)}catch{blocked=true}assert(blocked,"oversize source rejected");
}});
Deno.test({name:"V49 actual Food Scan endpoint requires authentication, MFA, quota and consent; never returns photo bytes",sanitizeOps:false,sanitizeResources:false,fn:async()=>{
 captured=undefined;await import("../supabase/functions/dayflow-food-scan/index.ts");
 assert(captured,"Food Scan handler missing");const h=captured!;
 reset();assertEquals((await h(post(undefined,{action:"photo",image:"/9j/AAAAAA==",allowCloud:true}))).status,401);
 reset();assertEquals((await h(post(token("aal1"),{action:"photo",image:"/9j/AAAAAA==",allowCloud:true}))).status,403);assertEquals(quotaCalls,0);
 reset();quota=false;assertEquals((await h(post(token("aal2"),{action:"photo",image:"/9j/AAAAAA==",allowCloud:true}))).status,429);
 reset();assertEquals((await h(post(token("aal2"),{action:"photo",image:"/9j/AAAAAA==",allowCloud:false}))).status,403);assertEquals(externalCalls,0);
 const fixtureFetch=globalThis.fetch;
 globalThis.fetch=async(input,init)=>{
   const req=new Request(input,init);
   if(new URL(req.url).hostname==="generativelanguage.googleapis.com"){
     const body=await req.json();assertEquals(body.contents[0].parts[1].inlineData.data,"/9j/AAAAAA==");
     return json({candidates:[{content:{parts:[{text:JSON.stringify({name:"Fixture Bowl",grams:300,kcal:620,protein:42,carbs:65,fat:21})}]}}]});
   }
   return fixtureFetch(input,init);
 };
 try{
   reset();const result=await h(post(token("aal2"),{action:"photo",image:"/9j/AAAAAA==",allowCloud:true}));assertEquals(result.status,200);assertEquals(result.headers.get("Cache-Control"),"no-store");
   const value=await result.json();assertEquals(value.kcal,620);assertEquals(value.image,undefined);assertEquals(value.photo,undefined);
 } finally{globalThis.fetch=fixtureFetch;}
 // V51: missing Free confirmation fails closed; only text reaches Cloudflare.
 const imageBody={action:"generate-image",allowCloud:true,allowImage:true,dish:"Penne al pomodoro",description:"Penne, Tomaten, Basilikum"};
 const cfEnv={DAYFLOW_CF_ACCOUNT_ID:"0123456789abcdef0123456789abcdef",DAYFLOW_CF_AI_TOKEN:"fixture-workers-ai-token-only",DAYFLOW_CF_FREE_CONFIRMED:"true"};
 for(const k of Object.keys(cfEnv))Deno.env.delete(k);
 reset();assertEquals((await h(post(token("aal2"),imageBody))).status,503);assertEquals(externalCalls,0);assertEquals(quotaCalls,0);
 for(const [k,v] of Object.entries(cfEnv))Deno.env.set(k,v);
 let imageQuota=true,imageQuotaError=false,cfError=false,cfCalls=0,imageQuotaCalls=0;
 const jpeg="/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/2wBDAQkJCQwLDBgNDRgyIRwhMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjL/wAARCAAMAAwDASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAX/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/8QAFQEBAQAAAAAAAAAAAAAAAAAABQb/xAAUEQEAAAAAAAAAAAAAAAAAAAAA/9oADAMBAAIRAxEAPwC6AnTz/9k=";
 globalThis.fetch=async(input,init)=>{
   const req=new Request(input,init),u=new URL(req.url);
   if(u.pathname==="/rest/v1/rpc/dayflow_food_image_limit"){imageQuotaCalls++;return imageQuotaError?json({message:"fixture failure"},500):json(imageQuota)}
   if(u.hostname==="api.cloudflare.com"){
     cfCalls++;
     assertEquals(u.pathname,"/client/v4/accounts/"+cfEnv.DAYFLOW_CF_ACCOUNT_ID+"/ai/run/@cf/black-forest-labs/flux-1-schnell");
     assertEquals(req.headers.get("authorization"),"Bearer "+cfEnv.DAYFLOW_CF_AI_TOKEN);
     const body=await req.json();assertEquals(Object.keys(body).sort(),["prompt","seed","steps"]);assertEquals(body.steps,4);
     assert(body.prompt.includes("Penne al pomodoro")&&body.prompt.includes("Tomaten, Basilikum"));assert(!body.prompt.includes("/9j/AAAAAA=="));assert(typeof body.seed==="number");
     return cfError?json({success:false,errors:[{code:3036}]},429):json({success:true,result:{image:jpeg}});
   }
   return fixtureFetch(input,init);
 };
 try{
   reset();assertEquals((await h(post(undefined,imageBody))).status,401);assertEquals(cfCalls,0);
   reset();assertEquals((await h(post(token("aal1"),imageBody))).status,403);assertEquals(cfCalls,0);
   reset();assertEquals((await h(post(token("aal2"),{...imageBody,allowImage:false}))).status,403);assertEquals(cfCalls,0);
   reset();assertEquals((await h(post(token("aal2"),{...imageBody,image:"/9j/AAAAAA=="}))).status,400);assertEquals(cfCalls,0);assertEquals(imageQuotaCalls,0);
   reset();quota=false;assertEquals((await h(post(token("aal2"),imageBody))).status,429);assertEquals(imageQuotaCalls,0);
   reset();imageQuota=false;assertEquals((await h(post(token("aal2"),imageBody))).status,429);assertEquals(cfCalls,0);
   imageQuota=true;imageQuotaError=true;assertEquals((await h(post(token("aal2"),imageBody))).status,503);assertEquals(cfCalls,0);imageQuotaError=false;
   cfError=true;assertEquals((await h(post(token("aal2"),imageBody))).status,429);assertEquals(cfCalls,1);cfError=false;
   const pic=await h(post(token("aal2"),imageBody));assertEquals(pic.status,200);assertEquals(pic.headers.get("Content-Type"),"image/jpeg");assertEquals(pic.headers.get("Cache-Control"),"no-store");assertEquals(new Uint8Array(await pic.arrayBuffer()),Uint8Array.from(atob(jpeg),c=>c.charCodeAt(0)));assertEquals(cfCalls,2);
 }finally{globalThis.fetch=fixtureFetch;for(const k of Object.keys(cfEnv))Deno.env.delete(k)}
}});
globalThis.addEventListener("unload",()=>{globalThis.fetch=originalFetch;Object.defineProperty(Deno,"serve",{configurable:true,value:originalServe})});
