import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";
const DEVICE_TOKEN = "slusbquvj7dlrlwj1q9ra0dl6c959mwi0smef8gso2s4t8jeczrluelen61wkn57opz75hhhi30fa0bp2ijj";
const corsHeaders = {"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"content-type, x-device-token","Access-Control-Allow-Methods":"POST, OPTIONS"};
Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", {headers:corsHeaders});
  if (req.method !== "POST") return Response.json({error:"Method not allowed"},{status:405,headers:corsHeaders});
  const supplied=req.headers.get("x-device-token")??"";
  if (supplied.length!==DEVICE_TOKEN.length || supplied!==DEVICE_TOKEN) return Response.json({error:"Unauthorized device"},{status:401,headers:corsHeaders});
  let body: {device_id?:string;event?:string};
  try { body=await req.json(); } catch { return Response.json({error:"Invalid JSON"},{status:400,headers:corsHeaders}); }
  if(body.event!=="START") return Response.json({error:"Only START events are accepted"},{status:400,headers:corsHeaders});
  const secretKeys=JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS")??"{}");
  const secretKey=secretKeys.default??Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if(!secretKey) return Response.json({error:"Server database key is not configured"},{status:500,headers:corsHeaders});
  const supabase=createClient(Deno.env.get("SUPABASE_URL")!,secretKey);
  const now=new Date().toISOString();
  const {data,error}=await supabase.from("timer_state").update({is_running:true,started_at:now,source:"esp32",device_id:String(body.device_id??"esp32").slice(0,80),updated_at:now}).eq("id","main").eq("is_running",false).select("id,is_running,started_at,source,device_id").maybeSingle();
  if(error) return Response.json({error:error.message},{status:500,headers:corsHeaders});
  if(data) return Response.json({ok:true,started:true,state:data},{status:200,headers:corsHeaders});
  const {data:current,error:readError}=await supabase.from("timer_state").select("id,is_running,started_at,source,device_id").eq("id","main").single();
  if(readError) return Response.json({error:readError.message},{status:500,headers:corsHeaders});
  return Response.json({ok:true,started:false,message:"Timer has already been started",state:current},{status:200,headers:corsHeaders});
});