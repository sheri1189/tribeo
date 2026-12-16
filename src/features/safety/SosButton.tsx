import React, { useState } from 'react';
import { useRouter } from 'expo-router';
import { Button } from '@/components/ui/Button';
import { confirm } from '@/components/ui/Dialog';
import { toast } from '@/components/ui/Toast';
import { sendSos } from './sos';
import { t } from '@/i18n';

export function SosButton({ meetupId }: { meetupId?: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const press = async () => {
    if (!(await confirm({ title: t('sos.confirm'), message: t('sos.body'), confirmLabel: t('sos.button'), destructive: true, icon: 'sos' }))) return;
    setBusy(true);
    try {
      if (!(await sendSos(t('sos.message'), meetupId))) {
        toast.info(t('sos.noContacts'));
        router.push('/safety');
      }
    } catch {
      toast.error(t('sos.failed'));
    } finally {
      setBusy(false);
    }
  };
  return <Button title={t('sos.button')} leadingIcon="sos" variant="danger" loading={busy} onPress={() => void press()} testID="btn-sos" />;
}
