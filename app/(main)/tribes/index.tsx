import React, { useState } from 'react';
import { useRouter } from 'expo-router';
import { Screen } from '@/components/Screen';
import { StateView } from '@/components/StateView';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { IconButton } from '@/components/ui/IconButton';
import { ListItem } from '@/components/ui/ListItem';
import { SearchField } from '@/components/ui/SearchField';
import { Text } from '@/components/ui/Text';
import { act } from '@/features/social/RelationActions';
import { refresh, useRpc } from '@/lib/rpc';
import { t } from '@/i18n';

export type TribeSummary = { id: string; name: string; privacy: string; category: string | null; members: number; role: string | null; invitation_id?: string; invited_by?: string };
type Home = { mine: TribeSummary[]; invitations: TribeSummary[]; discover: TribeSummary[] };

export default function Tribes() {
  const router = useRouter();
  const [search, setSearch] = useState('');
  const home = useRpc<Home>('tribes_home', { p_search: search });
  const open = (id: string) => router.push({ pathname: '/(main)/tribes/[id]', params: { id } } as never);
  const respond = async (id: string, accept: boolean) => {
    await act('respond_tribe_invitation', { p_id: id, p_accept: accept });
    await refresh('tribes_home');
  };
  const create = () => router.push('/(main)/tribes/form' as never);
  const row = (x: TribeSummary) => (
    <ListItem key={x.id} icon="users" title={x.name} subtitle={`${t('tribes.membersCount', { n: x.members })} · ${t(`options.privacy.${x.privacy}`)}`} chevron onPress={() => open(x.id)} />
  );

  return (
    <Screen title={t('tribes.title')} testID="screen-tribes" right={<IconButton icon="plus" label={t('tribes.create')} onPress={create} testID="btn-new-tribe" />}>
      <Button title={t('communities.title')} leadingIcon="globe" variant="secondary" size="md" onPress={() => router.push('/(main)/communities' as never)} />
      <SearchField onSearch={setSearch} />
      <StateView loading={home.isPending} error={home.error} onRetry={() => void home.refetch()}>
        {home.data ? (
          <>
            {home.data.invitations.map((i) => (
              <ListItem key={i.invitation_id} icon="inbox" title={i.name} subtitle={t('tribes.invitedBy', { name: i.invited_by ?? '' })} onPress={() => open(i.id)}
                trailing={
                  <>
                    <IconButton icon="check" label={t('social.accept')} onPress={() => void respond(i.invitation_id as string, true)} />
                    <IconButton icon="close" label={t('social.decline')} onPress={() => void respond(i.invitation_id as string, false)} />
                  </>
                } />
            ))}
            <Text variant="h3">{t('tribes.mine')}</Text>
            {home.data.mine.length ? home.data.mine.map(row) : <EmptyState icon="users" title={t('tribes.none')} actionLabel={t('tribes.create')} onAction={create} />}
            {home.data.discover.length ? <Text variant="h3">{t('tribes.discover')}</Text> : null}
            {home.data.discover.map(row)}
          </>
        ) : null}
      </StateView>
    </Screen>
  );
}
