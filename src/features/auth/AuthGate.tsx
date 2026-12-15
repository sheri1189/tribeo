import React, { useEffect } from 'react';
import { View } from 'react-native';
import { useRouter, useSegments } from 'expo-router';
import { colors } from '@/theme/colors';
import { useAuth, useNextRoute } from './useAuth';
import { guardRedirect } from './routing';
import { useTimeSync } from '@/lib/useTime';
import { useIsRootNavigationReady } from './useRootReady';

/** Keeps the user on the right side of the auth/onboarding wall. Renders children always; navigates when needed. */
export function AuthGate({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const segments = useSegments();
  const target = useNextRoute();
  const recovering = useAuth((s) => s.recovering);
  const signedIn = useAuth((s) => !!s.session);
  const ready = useAuth((s) => s.ready);
  const navReady = useIsRootNavigationReady();
  useTimeSync(signedIn);

  useEffect(() => {
    if (!ready || !navReady) return;
    const to = guardRedirect(target, segments as string[], recovering, signedIn);
    if (to) router.replace(to as never);
  }, [ready, navReady, target, segments, recovering, signedIn, router]);

  if (!ready) return <View style={{ flex: 1, backgroundColor: colors.bg }} />;
  return <>{children}</>;
}
