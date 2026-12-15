import { create } from 'zustand';
import type { Session } from '@supabase/supabase-js';
import { supabase } from '@/lib/supabase';
import { isSupabaseConfigured } from '@/lib/env';
import { queryClient } from '@/lib/query/client';
import type { Tables } from '@/types/helpers';
import { nextRoute, type VerificationState } from './routing';

export type Profile = Tables<'profiles'>;

type AuthState = {
  ready: boolean;
  session: Session | null;
  profile: Profile | null;
  verification: VerificationState | null;
  /** Set while the user is on the password-recovery screen so the router doesn't redirect them away. */
  recovering: boolean;
  init: () => () => void;
  refresh: () => Promise<void>;
  setRecovering: (v: boolean) => void;
  clear: () => void;
};

async function load(userId: string): Promise<{ profile: Profile | null; verification: VerificationState }> {
  const [p, v] = await Promise.all([
    supabase.from('profiles').select('*').eq('id', userId).maybeSingle(),
    supabase.rpc('get_verification_status'),
  ]);
  return { profile: p.data ?? null, verification: ((v.data as string | null) ?? 'none') as VerificationState };
}

export const useAuth = create<AuthState>((set, get) => ({
  ready: false,
  session: null,
  profile: null,
  verification: null,
  recovering: false,
  setRecovering: (recovering) => set({ recovering }),
  clear: () => set({ session: null, profile: null, verification: null }),
  refresh: async () => {
    const uid = get().session?.user.id;
    if (!uid) return;
    const r = await load(uid);
    set({ profile: r.profile, verification: r.verification });
  },
  init: () => {
    if (!isSupabaseConfigured()) {
      set({ ready: true });
      return () => undefined;
    }
    let alive = true;
    void supabase.auth.getSession().then(async ({ data }) => {
      if (!alive) return;
      if (data.session) {
        set({ session: data.session });
        const r = await load(data.session.user.id);
        if (alive) set({ profile: r.profile, verification: r.verification, ready: true });
      } else set({ ready: true });
    });
    const { data: sub } = supabase.auth.onAuthStateChange((event, session) => {
      // Avoid awaiting Supabase calls inside this callback (deadlock risk): defer.
      setTimeout(async () => {
        if (!alive) return;
        if (event === 'PASSWORD_RECOVERY') set({ recovering: true });
        if (!session) {
          queryClient.clear();
          set({ session: null, profile: null, verification: null, ready: true });
          return;
        }
        set({ session });
        if (event === 'SIGNED_IN' || event === 'INITIAL_SESSION' || event === 'USER_UPDATED') {
          const r = await load(session.user.id);
          if (alive) set({ profile: r.profile, verification: r.verification, ready: true });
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
  const { session, profile, verification, ready } = useAuth();
  if (!ready) return '/loading';
  return nextRoute({ signedIn: !!session, profile, verification });
}
