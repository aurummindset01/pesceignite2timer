import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "content-type, apikey, authorization",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") {
    return Response.json({ error: "Method not allowed" }, { status: 405, headers: corsHeaders });
  }

  // The timer page has a public reset control, so this endpoint is intentionally
  // callable by the public frontend. The service-role key remains server-side.
  if (!req.headers.get("apikey")) {
    return Response.json({ error: "Missing API key" }, { status: 401, headers: corsHeaders });
  }

  const secretKeys = JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") ?? "{}");
  const serviceKey = secretKeys.default ?? Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!serviceKey) {
    return Response.json({ error: "Server database key is not configured" }, { status: 500, headers: corsHeaders });
  }

  const supabase = createClient(Deno.env.get("SUPABASE_URL")!, serviceKey);
  const now = new Date().toISOString();
  const { data, error } = await supabase
    .from("timer_state")
    .update({
      is_running: false,
      started_at: null,
      source: "frontend-reset",
      device_id: null,
      updated_at: now,
    })
    .eq("id", "main")
    .select("id,is_running,started_at,source,device_id")
    .single();

  if (error) return Response.json({ error: error.message }, { status: 500, headers: corsHeaders });
  return Response.json({ ok: true, reset: true, state: data }, { status: 200, headers: corsHeaders });
});
