import { useEffect, useState } from 'react';
import { supabase } from './supabase';
import { getEffectiveNow, setTimeState, subscribeTime } from './time';

/** Keeps the client's effective-time mirror in sync with the server's `effective_now()` (Time Machine aware). */
export async function syncTime(): Promise<void> {
  const { data } = await supabase.rpc('get_time_state');
  const s = data as { multiplier?: number; real_start?: string | null; base?: string | null } | null;
  if (s) setTimeState({ multiplier: s.multiplier ?? 1, realStart: s.real_start ?? null, base: s.base ?? null });
}

export function useTimeSync(enabled: boolean) {
  useEffect(() => {
    if (!enabled) return;
    void syncTime();
    const id = setInterval(() => void syncTime(), 60_000);
    return () => clearInterval(id);
  }, [enabled]);
}

/** Re-renders every `intervalMs` with the current effective time. */
export function useNow(intervalMs = 1000): Date {
  const [now, setNow] = useState(getEffectiveNow);
  useEffect(() => {
    const tick = () => setNow(getEffectiveNow());
    const id = setInterval(tick, intervalMs);
    const un = subscribeTime(tick);
    return () => {
      clearInterval(id);
      un();
    };
  }, [intervalMs]);
  return now;
}
