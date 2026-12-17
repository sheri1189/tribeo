import { create } from 'zustand';
import type { Session } from '@supabase/supabase-js';
import { supabase } from '@/lib/supabase';
import { isSupabaseConfigured } from '@/lib/env';
import { queryClient } from '@/lib/query/client';
import { reportError } from '@/lib/monitoring';
import { nextRoute, type AccountState } from './routing';

type AuthState = {
  ready: boolean;
  session: Session | null;
  account: AccountState | null;
  /** The account state could not be loaded; the gate shows a retry instead of spinning forever. */
  loadFailed: boolean;
  /** Set while the user is on the password-recovery screen so the router doesn't redirect them away. */
  recovering: boolean;
  init: () => () => void;
  refresh: () => Promise<void>;
  setRecovering: (v: boolean) => void;
};

async function loadAccount(): Promise<AccountState | null> {
  const { data, error } = await supabase.rpc('get_my_state');
  if (error) {
    reportError(error);
    return null;
  }
  return data as AccountState;
}

export const useAuth = create<AuthState>((set, get) => ({
  ready: false,
  session: null,
  account: null,
  loadFailed: false,
  recovering: false,
  setRecovering: (recovering) => set({ recovering }),
  refresh: async () => {
    if (!get().session) return;
    const account = await loadAccount();
    set({ account: account ?? get().account, loadFailed: !account && !get().account });
  },
  init: () => {
    if (!isSupabaseConfigured()) {
      set({ ready: true });
      return () => undefined;
    }
    let alive = true;
    const { data: sub } = supabase.auth.onAuthStateChange((event, session) => {
      // Never await Supabase calls inside this callback (deadlock risk): defer.
      setTimeout(async () => {
        if (!alive) return;
        if (event === 'PASSWORD_RECOVERY') set({ recovering: true });
        if (!session) {
          queryClient.clear();
          set({ session: null, account: null, loadFailed: false, ready: true });
          return;
        }
        set({ session });
        if (event === 'SIGNED_IN' || event === 'INITIAL_SESSION' || event === 'USER_UPDATED') {
          const account = await loadAccount();
          if (alive) set({ account, loadFailed: !account, ready: true });
        }
      }, 0);
    });
    return () => {
      alive = false;
      sub.subscription.unsubscribe();
    };
  },
}));

export function useNextRoute(): string {
  const signedIn = useAuth((s) => !!s.session);
  const account = useAuth((s) => s.account);
  const ready = useAuth((s) => s.ready);
  return ready ? nextRoute({ signedIn, account }) : '/loading';
}
