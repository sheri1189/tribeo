import React, { useState } from 'react';
import { Linking, Share, View } from 'react-native';
import { useRouter } from 'expo-router';
import * as Clipboard from 'expo-clipboard';
import { SchemaForm } from '@/components/form/SchemaForm';
import { Screen } from '@/components/Screen';
import { StateView } from '@/components/StateView';
import { Banner } from '@/components/ui/Banner';
import { Button } from '@/components/ui/Button';
import { IconButton } from '@/components/ui/IconButton';
import { ListItem } from '@/components/ui/ListItem';
import { SkeletonList } from '@/components/ui/Skeleton';
import { Text } from '@/components/ui/Text';
import { toast } from '@/components/ui/Toast';
import { useAuth } from '@/features/auth/useAuth';
import { channelUrl, inviteLink, type Channel } from '@/features/social/invite';
import { optionsFor } from '@/features/onboarding/model';
import { formatDate } from '@/lib/format';
import { call, refresh, useRpc } from '@/lib/rpc';
import { APP_NAME } from '@/lib/constants';
import { t } from '@/i18n';

type Invite = { id: string; channel: Channel; recipient_name: string | null; recipient_hint: string | null; status: string; created_at: string; expires_at: string };
const CHANNELS: Channel[] = ['whatsapp', 'sms', 'email', 'link', 'share'];

export default function InviteFriends() {
  const router = useRouter();
  const name = useAuth((s) => s.account?.first_name ?? '');
  const invites = useRpc<Invite[]>('my_invitations');
  const [errorSignal, setErrorSignal] = useState(0);
  const [formKey, setFormKey] = useState(0);
  const direct = (v: Record<string, unknown>) => ['whatsapp', 'sms', 'email'].includes(String(v.channel));

  return (
    <Screen title={t('invite.title')} errorSignal={errorSignal} testID="screen-invite">
      <Button title={t('contacts.title')} leadingIcon="contacts" variant="secondary" size="md" onPress={() => router.push('/(main)/contacts' as never)} testID="btn-contacts" />
      <SchemaForm
        key={formKey}
        fields={[
          { name: 'channel', type: 'select', label: t('invite.channel'), options: optionsFor('channel', CHANNELS), required: true, icon: 'share' },
          { name: 'recipient_name', label: t('invite.recipientName'), placeholder: t('invite.recipientNamePlaceholder'), max: 60, icon: 'name' },
          { name: 'recipient_hint', label: t('invite.recipientHint'), placeholder: t('invite.recipientHintPlaceholder'), max: 120, icon: 'phone', visible: direct },
          { name: 'message', type: 'area', label: t('invite.message'), max: 200 },
        ]}
        initial={{ channel: 'share', message: t('invite.prefill', { app: APP_NAME, name }) }}
        check={(v): Record<string, string | undefined> => {
          const ch = String(v.channel);
          const hint = String(v.recipient_hint ?? '').trim();
          if (ch === 'email' && !/^\S+@\S+\.\S+$/.test(hint)) return { recipient_hint: t('invite.needEmail') };
          if ((ch === 'whatsapp' || ch === 'sms') && hint.replace(/\D/g, '').length < 7) return { recipient_hint: t('invite.needPhone') };
          return {};
        }}
        submitLabel={t('invite.send')}
        submitIcon="send"
        onInvalid={() => setErrorSignal((n) => n + 1)}
        onSubmit={async (v) => {
          const channel = v.channel as Channel;
          const r = await call<{ token: string }>('create_invitation', { p: v });
          if (!r.ok) return r;
          const link = inviteLink(r.data.token);
          const text = `${String(v.message ?? '')} ${link}`.trim();
          const url = channelUrl(channel, String(v.recipient_hint ?? ''), text, t('invite.subject', { app: APP_NAME }));
          try {
            if (url) await Linking.openURL(url);
            else if (channel === 'share') await Share.share({ message: text });
            else {
              await Clipboard.setStringAsync(link);
              toast.success(t('invite.copied'));
            }
          } catch {
            await Clipboard.setStringAsync(link);
            toast.error(t('invite.cannotOpen'));
          }
          setFormKey((k) => k + 1);
          await refresh('my_invitations');
        }}
      />
      <Banner tone="info" message={t('invite.socialNote')} />
      <View>
        <Text variant="h3">{t('invite.history')}</Text>
        <StateView loading={invites.isPending} error={invites.error} onRetry={() => void invites.refetch()} skeleton={<SkeletonList />}>
          {invites.data?.length ? (
            invites.data.map((i) => (
              <ListItem
                key={i.id}
                icon="send"
                title={i.recipient_name ?? i.recipient_hint ?? t(`options.channel.${i.channel}`)}
                subtitle={`${t(`invite.status.${i.status}`)} · ${formatDate(i.created_at)}`}
                trailing={['created', 'opened', 'registered'].includes(i.status) ? (
                  <IconButton icon="trash" label={t('invite.revoke')} testID={`revoke-${i.id}`} onPress={async () => {
                    const r = await call('revoke_invitation', { p_id: i.id });
                    if (!r.ok) toast.error(r.message);
                    await refresh('my_invitations');
                  }} />
                ) : undefined}
              />
            ))
          ) : (
            <Text variant="bodySmall" color="textMuted">{t('invite.none')}</Text>
          )}
        </StateView>
      </View>
    </Screen>
  );
}
