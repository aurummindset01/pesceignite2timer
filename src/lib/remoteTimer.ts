import { useEffect, useRef } from 'react';

export interface RemoteTimerState {
  id: string;
  is_running: boolean;
  started_at: string | null;
  source: string | null;
  device_id: string | null;
}

const SUPABASE_URL = 'https://ciwbhbetzagmobiwluiw.supabase.co';
const SUPABASE_ANON_KEY = 'sb_publishable_7EVr1yg9JkBKmDZ9rTMi9A_lNRDzb-_';

export async function fetchRemoteTimerState(): Promise<RemoteTimerState | null> {
  const response = await fetch(`${SUPABASE_URL}/rest/v1/timer_state?id=eq.main&select=id,is_running,started_at,source,device_id`, {
    headers: { apikey: SUPABASE_ANON_KEY, Authorization: `Bearer ${SUPABASE_ANON_KEY}` },
  });
  if (!response.ok) throw new Error(`Timer state request failed: ${response.status}`);
  const rows = (await response.json()) as RemoteTimerState[];
  return rows[0] ?? null;
}

export async function resetRemoteTimerState(): Promise<void> {
  const response = await fetch(`${SUPABASE_URL}/functions/v1/timer-reset`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      apikey: SUPABASE_ANON_KEY,
      Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
    },
    body: JSON.stringify({ source: 'frontend' }),
  });
  if (!response.ok) throw new Error(`Remote timer reset failed (${response.status}): ${await response.text()}`);
}

export function useTimerRealtime(onState: (state: RemoteTimerState) => void) {
  const callbackRef = useRef(onState);
  callbackRef.current = onState;

  // REST safety-net: if a browser/proxy drops a Realtime event, the
  // physical-button start still appears without a manual page refresh.
  useEffect(() => {
    let cancelled = false;
    let timeoutId: number | undefined;
    let lastSeenSignature = '';

    const poll = async () => {
      try {
        const state = await fetchRemoteTimerState();
        if (!cancelled && state) {
          const signature = [state.is_running, state.started_at ?? '', state.source ?? '', state.device_id ?? ''].join('|');
          if (signature !== lastSeenSignature) {
            lastSeenSignature = signature;
            callbackRef.current(state);
          }
        }
      } catch (error) {
        console.error('Could not sync timer state:', error);
      } finally {
        if (!cancelled) timeoutId = window.setTimeout(poll, 750);
      }
    };

    void poll();
    return () => {
      cancelled = true;
      if (timeoutId !== undefined) window.clearTimeout(timeoutId);
    };
  }, []);

  useEffect(() => {
    let socket: WebSocket | null = null;
    let heartbeatId: number | undefined;
    let reconnectId: number | undefined;
    let stopped = false;
    let refCounter = 1;
    const topic = 'realtime:public:timer_state';

    const connect = () => {
      if (stopped) return;
      const endpoint = SUPABASE_URL.replace(/^https:/, 'wss:');
      socket = new WebSocket(`${endpoint}/realtime/v1/websocket?apikey=${encodeURIComponent(SUPABASE_ANON_KEY)}&vsn=2.0.0`);

      socket.onopen = () => {
        if (!socket || socket.readyState !== WebSocket.OPEN) return;
        const joinRef = String(refCounter++);
        socket.send(JSON.stringify({
          topic,
          event: 'phx_join',
          payload: {
            config: {
              broadcast: { ack: false, self: false },
              presence: { key: '' },
              postgres_changes: [{ event: 'UPDATE', schema: 'public', table: 'timer_state', filter: 'id=eq.main' }],
            },
            access_token: SUPABASE_ANON_KEY,
          },
          ref: joinRef,
          join_ref: joinRef,
        }));
        heartbeatId = window.setInterval(() => {
          if (socket?.readyState === WebSocket.OPEN) {
            socket.send(JSON.stringify({ topic: 'phoenix', event: 'heartbeat', payload: {}, ref: String(refCounter++) }));
          }
        }, 25000);
      };

      socket.onmessage = (event) => {
        try {
          const message = JSON.parse(String(event.data));
          const eventName = Array.isArray(message) ? message[3] : message.event;
          const payload = Array.isArray(message) ? message[4] : message.payload;
          const messageTopic = Array.isArray(message) ? message[2] : message.topic;
          if (messageTopic !== topic || eventName !== 'postgres_changes') return;
          const record = payload?.data?.record ?? payload?.data?.new ?? payload?.record ?? payload?.new;
          if (record?.id === 'main') callbackRef.current(record as RemoteTimerState);
        } catch (error) {
          console.error('Unable to parse Supabase Realtime event:', error);
        }
      };

      socket.onerror = () => socket?.close();
      socket.onclose = () => {
        if (heartbeatId !== undefined) window.clearInterval(heartbeatId);
        heartbeatId = undefined;
        if (!stopped) reconnectId = window.setTimeout(connect, 2000);
      };
    };

    connect();
    return () => {
      stopped = true;
      if (heartbeatId !== undefined) window.clearInterval(heartbeatId);
      if (reconnectId !== undefined) window.clearTimeout(reconnectId);
      if (socket?.readyState === WebSocket.OPEN) socket.close();
    };
  }, []);
}
