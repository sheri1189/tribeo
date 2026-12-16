import React, { useState } from 'react';
import { View } from 'react-native';
import { Button } from '@/components/ui/Button';
import { toast } from '@/components/ui/Toast';
import { t } from '@/i18n';
import { spacing } from '@/theme/spacing';
import { signInWithProvider, type SocialProvider } from './api';

/** Apple + Google sign-in via Supabase OAuth. Friendly "not set up yet" message until the providers are configured. */
export function SocialButtons({ onDone }: { onDone?: () => void }) {
  const [busy, setBusy] = useState<SocialProvider | null>(null);
  const run = async (p: SocialProvider) => {
    setBusy(p);
    const r = await signInWithProvider(p);
    setBusy(null);
    if (r.ok) onDone?.();
    else if (r.message) toast.info(r.message);
  };
  return (
    <View style={{ gap: spacing.md }}>
      <Button title={t('auth.continueApple')} variant="secondary" leadingIcon="device" loading={busy === 'apple'} disabled={!!busy} onPress={() => run('apple')} testID="btn-apple" />
      <Button title={t('auth.continueGoogle')} variant="secondary" leadingIcon="globe" loading={busy === 'google'} disabled={!!busy} onPress={() => run('google')} testID="btn-google" />
    </View>
  );
}
