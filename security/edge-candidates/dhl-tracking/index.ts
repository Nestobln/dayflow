import {createClient} from "npm:@supabase/supabase-js@2.120.0";
const db=createClient(Deno.env.get("SUPABASE_URL")!,Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,{auth:{persistSession:false}});
const headers={"Access-Control-Allow-Origin":"https://nestobln.github.io","Access-Control-Allow-Headers":"authorization, apikey, content-type, x-client-info","Access-Control-Allow-Methods":"POST, OPTIONS","Content-Type":"application/json","Cache-Control":"no-store"};
const reply=(x:unknown,status=200)=>new Response(JSON.stringify(x),{status,headers});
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
Deno.serve(async req=>{if(req.method==="OPTIONS")return new Response(null,{status:204,headers});if(req.method!=="POST")return reply({error:"Method not allowed"},405);try{const {data:{user},error}=await db.auth.getUser(req.headers.get("Authorization")?.replace(/^Bearer /i,"")||"");if(error||!user)return reply({error:"Bitte anmelden."},401);if(user.is_anonymous||!await mfaSatisfied(db,req.headers.get("Authorization")?.replace(/^Bearer /i,"")||"",user.id))return reply({error:"Zweiter Faktor erforderlich"},403);const quota=await db.rpc("dayflow_rate_limit",{p_subject:user.id,p_endpoint:"dhl"});if(quota.error)return reply({error:"Kontingentprüfung nicht verfügbar"},503);if(quota.data!==true)return reply({error:"Zu viele Anfragen"},429);const key=Deno.env.get("DHL_API_KEY")?.trim();if(!key)return reply({error:"DHL-Schlüssel fehlt."},503);const b=await req.json();if(b.action==="status")return reply({configured:true});const number=String(b.number||"").trim().toUpperCase();if(!/^[A-Z0-9]{10,40}$/.test(number))return reply({error:"Ungültige Sendungsnummer."},400);const r=await fetch("https://api-eu.dhl.com/track/shipments?"+new URLSearchParams({trackingNumber:number,language:"de"}),{headers:{"DHL-API-Key":key},signal:AbortSignal.timeout(12000)});if(r.status===404)return reply({found:false});if(!r.ok)return reply({error:"DHL-Abruf fehlgeschlagen (HTTP "+r.status+")."},r.status===429?429:502);const j=await r.json();const s=j.shipments?.find((x:any)=>String(x.id).toUpperCase()===number)||j.shipments?.[0];if(!s)return reply({found:false});return reply({found:true,status:String(s.status?.description||s.status?.status||""),code:String(s.status?.statusCode||""),eta:s.estimatedTimeOfDelivery||null,events:(s.events||[]).slice(0,20).map((e:any)=>({date:e.timestamp,text:e.description||e.status||""}))})}catch{return reply({error:"DHL momentan nicht erreichbar."},502)}});
