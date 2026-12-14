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
 if(u.pathname.includes("/auth/v1/admin/users/")&&u.pathname.endsWith("/factors")){factorCalls++;return json({factors:verified?[{id:"fixture-factor",factor_type:"totp",status:"verified"}]:[]})}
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
globalThis.addEventListener("unload",()=>{globalThis.fetch=originalFetch;Object.defineProperty(Deno,"serve",{configurable:true,value:originalServe})});
