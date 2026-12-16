import React, { useEffect, useState } from 'react';
import { AppState, View } from 'react-native';
import { useRouter } from 'expo-router';
import * as Notifications from 'expo-notifications';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { EmptyState } from '@/components/ui/EmptyState';
import { Button } from '@/components/ui/Button';
import { enablePush, pushStatus, registerToken, routeForNotification } from '@/lib/push';
import { useAuth } from '@/features/auth/useAuth';
import { t } from '@/i18n';
import { track } from '@/lib/analytics';
import { spacing } from '@/theme/spacing';

const SEEN = 'push-primer-seen';

/** Contextual permission primer (shown once the user has a profile, not at first launch) + tap-to-route handling. */
export function PushPrimer() {
  const router = useRouter();
  const ready = useAuth((s) => !!s.profile?.onboarding_done);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!ready) return;
    let alive = true;
    void (async () => {
      const st = await pushStatus();
      if (st === 'granted') void registerToken();
      else if (st === 'undetermined' && !(await AsyncStorage.getItem(SEEN)) && alive) setOpen(true);
    })();
    const sub = AppState.addEventListener('change', (s) => s === 'active' && void pushStatus().then((st) => { if (st === 'granted') void registerToken(); }));
    return () => {
      alive = false;
      sub.remove();
    };
  }, [ready]);

  useEffect(() => {
    const sub = Notifications.addNotificationResponseReceivedListener((r) => {
      const data = r.notification.request.content.data as Record<string, unknown>;
      if (data?.type === 'nudge') track('nudge_received');
      router.navigate(routeForNotification(data) as never);
    });
    return () => sub.remove();
  }, [router]);

  const close = () => {
    void AsyncStorage.setItem(SEEN, '1');
    setOpen(false);
  };
  return (
    <BottomSheet visible={open} onClose={close} title={t('push.title')}>
      <View style={{ gap: spacing.md, paddingBottom: spacing.xl }}>
        <EmptyState icon="bell" title={t('push.heading')} message={t('push.body')} />
        <Button leadingIcon="bellRing" title={t('push.allow')} onPress={async () => { await enablePush(); close(); }} testID="btn-push-allow" />
        <Button leadingIcon="time" title={t('common.later')} variant="ghost" onPress={close} testID="btn-push-later" />
      </View>
    </BottomSheet>
  );
}
