import React, { useEffect, useState } from 'react';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Screen } from '@/components/Screen';
import { StateView } from '@/components/StateView';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { Text } from '@/components/ui/Text';
import { useAuth } from '@/features/auth/useAuth';
import { keepInvite } from '@/features/social/invite';
import { act } from '@/features/social/RelationActions';
import { useRpc } from '@/lib/rpc';
import { APP_NAME } from '@/lib/constants';
import { t } from '@/i18n';

type Preview = { inviter_name: string | null; message: string | null; state: 'open' | 'used' | 'expired' | 'revoked'; own: boolean };

/** Where an invitation link lands, both before and after signing up. */
export default function Invitation() {
  const { token } = useLocalSearchParams<{ token: string }>();
  const router = useRouter();
  const account = useAuth((s) => s.account);
  const ready = !!account?.onboarding_done;
  const preview = useRpc<Preview>('invitation_preview', { p_token: token });
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!ready) void keepInvite(token);
  }, [ready, token]);

  const answer = async (accept: boolean) => {
    setBusy(true);
    const ok = await act('respond_invitation', { p_token: token, p_accept: accept }, accept ? t('invite.accepted') : undefined);
    setBusy(false);
    if (ok) router.replace('/(main)' as never);
  };
  const p = preview.data;

  return (
    <Screen title={t('invite.invitation')} back={false} testID="screen-invitation">
      <StateView loading={preview.isPending} error={preview.error} onRetry={() => void preview.refetch()}>
        {p && p.state === 'open' && !p.own ? (
          <>
            <Card>
              <Text variant="h2">{t('invite.from', { name: p.inviter_name ?? '', app: APP_NAME })}</Text>
              {p.message ? <Text variant="body" color="textSecondary">{p.message}</Text> : null}
            </Card>
            {ready ? (
              <>
                <Button title={t('social.accept')} leadingIcon="userCheck" loading={busy} onPress={() => void answer(true)} testID="btn-accept-invite" />
                <Button title={t('social.decline')} leadingIcon="close" variant="secondary" disabled={busy} onPress={() => void answer(false)} />
              </>
            ) : (
              <Button title={t('invite.join')} leadingIcon="chevronRight" onPress={() => router.replace((account ? '/(main)' : '/(auth)/sign-up') as never)} testID="btn-join" />
            )}
          </>
        ) : p ? (
          <EmptyState icon="hourglass" title={t(p.own ? 'invite.own' : `invite.state.${p.state}`)} actionLabel={t('common.done')} onAction={() => router.replace('/' as never)} />
        ) : null}
      </StateView>
    </Screen>
  );
}
