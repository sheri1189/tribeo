import { useEffect, useRef } from 'react';
import { usePathname, useRouter } from 'expo-router';
import { useAuth } from '@/features/auth/useAuth';
import { useRpc } from '@/lib/rpc';
import { useLive } from '@/lib/useLive';
import type { CallSession } from './model';
import { displayNativeIncomingCall } from './nativeCall';

export function IncomingCallWatcher() {
  const router = useRouter();
  const pathname = usePathname();
  const userId = useAuth((s) => s.session?.user.id);
  const shownRef = useRef<string | null>(null);
  const incoming = useRpc<CallSession[]>('incoming_calls', undefined, {
    enabled: Boolean(userId),
    refetchInterval: 10_000,
  });

  useLive('call_sessions', ['incoming_calls']);
  useLive('call_participants', ['incoming_calls']);

  useEffect(() => {
    const ring = incoming.data?.[0];
    if (!ring) {
      shownRef.current = null;
      return;
    }
    if (pathname === '/call') return;
    if (shownRef.current === ring.id) return;
    shownRef.current = ring.id;
    const caller = ring.participants.find((p) => p.user_id === ring.started_by);
    const callerName = ring.title ?? caller?.first_name ?? 'Tribeo';
    void displayNativeIncomingCall(ring, callerName).then((shown) => {
      if (shown) return;
      router.push({
        pathname: '/(main)/call',
        params: {
          call: ring.id,
          conversation: ring.conversation_id,
          kind: ring.kind,
          incoming: '1',
        },
      } as never);
    });
  }, [incoming.data, pathname, router]);

  return null;
}
