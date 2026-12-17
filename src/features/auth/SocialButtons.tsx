import React, { useState } from 'react';
import { Button } from '@/components/ui/Button';
import { toast } from '@/components/ui/Toast';
import { t } from '@/i18n';
import { signInWithGoogle } from './api';

/** Google sign-in through Supabase OAuth; says it is not set up until the provider is configured in the dashboard. */
export function SocialButtons({ onDone }: { onDone?: () => void }) {
  const [busy, setBusy] = useState(false);
  const run = async () => {
    setBusy(true);
    const r = await signInWithGoogle();
    setBusy(false);
    if (r.ok) onDone?.();
    else if (r.message) toast.info(r.message);
  };
  return <Button title={t('auth.continueGoogle')} variant="secondary" leadingIcon="globe" loading={busy} onPress={() => void run()} testID="btn-google" />;
}
