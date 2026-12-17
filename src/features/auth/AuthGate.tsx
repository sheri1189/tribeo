import React, { useEffect } from 'react';
import { useRouter, useSegments } from 'expo-router';
import { Loader } from '@/components/ui/Loader';
import { StateView } from '@/components/StateView';
import { Button } from '@/components/ui/Button';
import { ScreenContainer } from '@/components/ui/ScreenContainer';
import { t } from '@/i18n';
import { useAuth, useNextRoute } from './useAuth';
import { guardRedirect } from './routing';
import { signOut } from './api';
import { useIsRootNavigationReady } from './useRootReady';

/** Keeps the user on the right side of the auth/onboarding wall. */
export function AuthGate({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const segments = useSegments();
  const target = useNextRoute();
  const recovering = useAuth((s) => s.recovering);
  const signedIn = useAuth((s) => !!s.session);
  const ready = useAuth((s) => s.ready);
  const loadFailed = useAuth((s) => s.loadFailed);
  const refresh = useAuth((s) => s.refresh);
  const navReady = useIsRootNavigationReady();

  useEffect(() => {
    if (!ready || !navReady) return;
    const to = guardRedirect(target, segments as string[], recovering, signedIn);
    if (to) router.replace(to as never);
  }, [ready, navReady, target, segments, recovering, signedIn, router]);

  if (!ready) return <Loader full size={88} />;
  if (signedIn && loadFailed) {
    return (
      <ScreenContainer>
        <StateView error={t('common.genericError')} onRetry={() => void refresh()}>{null}</StateView>
        <Button title={t('buttons.logOut')} variant="ghost" leadingIcon="leave" onPress={() => void signOut()} />
      </ScreenContainer>
    );
  }
  return <>{children}</>;
}
