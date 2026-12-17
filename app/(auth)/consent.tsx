import React, { useState } from 'react';
import { AuthLayout } from '@/features/auth/AuthLayout';
import { ConsentCheckbox, type LegalDoc } from '@/features/auth/ConsentCheckbox';
import { Button } from '@/components/ui/Button';
import { toast } from '@/components/ui/Toast';
import { acceptConsents, signOut } from '@/features/auth/api';
import { useAuth } from '@/features/auth/useAuth';
import { t } from '@/i18n';

const DOCS: LegalDoc[] = ['terms', 'privacy', 'guidelines'];

/** Shown to accounts that were created without the sign-up checkboxes (Google sign-in). */
export default function Consent() {
  const refresh = useAuth((s) => s.refresh);
  const [accepted, setAccepted] = useState<Record<LegalDoc, boolean>>({ terms: false, privacy: false, guidelines: false });
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const all = DOCS.every((d) => accepted[d]);

  const submit = async () => {
    setTried(true);
    if (!all) return;
    setBusy(true);
    const r = await acceptConsents();
    if (r.ok) await refresh();
    else toast.error(r.message);
    setBusy(false);
  };

  return (
    <AuthLayout
      title={t('auth.consentTitle')}
      subtitle={t('auth.consentSub')}
      back={false}
      testID="screen-consent"
      footer={
        <>
          <Button title={t('common.next')} leadingIcon="check" loading={busy} onPress={() => void submit()} testID="btn-submit" />
          <Button title={t('buttons.logOut')} variant="ghost" leadingIcon="leave" onPress={() => void signOut()} />
        </>
      }
    >
      {DOCS.map((d) => (
        <ConsentCheckbox key={d} doc={d} checked={accepted[d]} onChange={(v) => setAccepted((a) => ({ ...a, [d]: v }))} error={tried && !accepted[d] ? t('auth.mustAccept') : undefined} />
      ))}
    </AuthLayout>
  );
}
