import React, { useState } from 'react';
import { ScreenContainer } from '@/components/ui/ScreenContainer';
import { EmptyState } from '@/components/ui/EmptyState';
import { Button } from '@/components/ui/Button';
import { toast } from '@/components/ui/Toast';
import { signOut } from '@/features/auth/api';
import { useAuth } from '@/features/auth/useAuth';
import { supabase } from '@/lib/supabase';
import { t } from '@/i18n';

export default function Restricted() {
  const status = useAuth((s) => s.account?.status);
  const refresh = useAuth((s) => s.refresh);
  const [busy, setBusy] = useState(false);
  const deactivated = status === 'deactivated' || status === 'pending_deletion';
  const key = status === 'pending_deletion' ? 'deletion' : deactivated ? 'deactivated' : 'suspended';

  const reactivate = async () => {
    setBusy(true);
    const { error } = await supabase.rpc('reactivate_account');
    if (error) toast.error(t('common.genericError'));
    else await refresh();
    setBusy(false);
  };

  return (
    <ScreenContainer testID="screen-restricted">
      <EmptyState
        icon="shield"
        title={t(`restricted.${key}Title`)}
        message={t(`restricted.${key}Body`)}
      />
      {deactivated ? <Button title={t('restricted.reactivate')} leadingIcon="retry" loading={busy} onPress={() => void reactivate()} /> : null}
      <Button title={t('buttons.logOut')} variant="secondary" leadingIcon="leave" onPress={() => void signOut()} />
    </ScreenContainer>
  );
}
