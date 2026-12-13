import { useCallback, useEffect, useRef } from 'react';
export interface RemoteTimerState { id:string; is_running:boolean; started_at:string|null; source:string|null; device_id:string|null; }
const SUPABASE_URL='https://ciwbhbetzagmobiwluiw.supabase.co';
const SUPABASE_ANON_KEY='sb_publishable_7EVr1yg9JkBKmDZ9rTMi9A_lNRDzb-_';
export async function fetchRemoteTimerState():Promise<RemoteTimerState|null>{
 const response=await fetch(`${SUPABASE_URL}/rest/v1/timer_state?id=eq.main&select=id,is_running,started_at,source,device_id`,{headers:{apikey:SUPABASE_ANON_KEY,Authorization:`Bearer ${SUPABASE_ANON_KEY}`}});
 if(!response.ok) throw new Error(`Timer state request failed: ${response.status}`);
 const rows=(await response.json()) as RemoteTimerState[]; return rows[0]??null;
}
export function useTimerRealtime(onState:(state:RemoteTimerState)=>void){
 const callbackRef=useRef(onState); callbackRef.current=onState;
 const connect=useCallback(()=>{
  const endpoint=SUPABASE_URL.replace(/^https:/,'wss:');
  const socket=new WebSocket(`${endpoint}/realtime/v1/websocket?apikey=${encodeURIComponent(SUPABASE_ANON_KEY)}&vsn=1.0.0`);
  let heartbeat:number|undefined; let refCounter=1; const joinRef='1';
  socket.onopen=()=>{
   socket.send(JSON.stringify([joinRef,joinRef,'realtime:public:timer_state','phx_join',{config:{broadcast:{ack:false,self:false},presence:{key:''},postgres_changes:[{event:'UPDATE',schema:'public',table:'timer_state',filter:'id=eq.main'}]},access_token:SUPABASE_ANON_KEY,version:'1.0.0'}]));
   heartbeat=window.setInterval(()=>{if(socket.readyState===WebSocket.OPEN)socket.send(JSON.stringify([null,String(++refCounter),'phoenix','heartbeat',{}]));},25000);
  };
  socket.onmessage=(event)=>{
   try{const message=JSON.parse(String(event.data));if(!Array.isArray(message))return;const [,,topic,eventName,payload]=message;if(topic!=='realtime:public:timer_state'||eventName!=='postgres_changes')return;const state=payload?.data?.record??payload?.record??payload?.data?.new;if(state?.id==='main')callbackRef.current(state as RemoteTimerState);}catch(error){console.error('Unable to parse Supabase Realtime event',error);}
  };
  socket.onerror=()=>socket.close();
  return()=>{if(heartbeat!==undefined)window.clearInterval(heartbeat);if(socket.readyState===WebSocket.OPEN)socket.send(JSON.stringify([joinRef,String(++refCounter),'realtime:public:timer_state','phx_leave',{}]));socket.close();};
 },[]);
 useEffect(()=>connect(),[connect]);
}