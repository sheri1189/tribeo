import React, { useState } from 'react';
import { View } from 'react-native';
import { useRouter } from 'expo-router';
import { Screen } from '@/components/Screen';
import { StateView } from '@/components/StateView';
import { Avatar } from '@/components/ui/Avatar';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { IconButton } from '@/components/ui/IconButton';
import { ListItem } from '@/components/ui/ListItem';
import { SearchField } from '@/components/ui/SearchField';
import { SkeletonList } from '@/components/ui/Skeleton';
import { Text } from '@/components/ui/Text';
import { useSignedUrl } from '@/features/onboarding/photos';
import { act } from '@/features/social/RelationActions';
import { refresh, useRpc } from '@/lib/rpc';
import { useLive } from '@/lib/useLive';
import { t } from '@/i18n';

export type TribeSummary = { id: string; name: string; privacy: string; picture: string | null; category: string | null; members: number; role: string | null; invitation_id?: string; invited_by?: string };
type Home = { mine: TribeSummary[]; invitations: TribeSummary[]; discover: TribeSummary[] };

function TribeRow({ item, onPress }: { item: TribeSummary; onPress: () => void }) {
  const uri = useSignedUrl('media', item.picture ?? undefined);
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
      <Avatar uri={uri} name={item.name} size={44} />
      <View style={{ flex: 1 }}>
        <ListItem
          title={item.name}
          subtitle={[t('tribes.membersCount', { n: item.members }), t(`options.privacy.${item.privacy}`), item.category].filter(Boolean).join(' · ')}
          chevron
          onPress={onPress}
        />
      </View>
    </View>
  );
}

export default function Tribes() {
  const router = useRouter();
  const [search, setSearch] = useState('');
  const home = useRpc<Home>('tribes_home', { p_search: search });
  useLive('tribes', ['tribes_home']);
  useLive('tribe_members', ['tribes_home']);
  useLive('tribe_invitations', ['tribes_home']);
  const open = (id: string) => router.push({ pathname: '/(main)/tribes/[id]', params: { id } } as never);
  const respond = async (id: string, accept: boolean) => {
    await act('respond_tribe_invitation', { p_id: id, p_accept: accept });
    await refresh('tribes_home');
  };
  const create = () => router.push('/(main)/tribes/form' as never);

  return (
    <Screen title={t('tribes.title')} testID="screen-tribes" right={<IconButton icon="plus" label={t('tribes.create')} onPress={create} testID="btn-new-tribe" />}>
      <Button title={t('communities.title')} leadingIcon="globe" variant="secondary" size="md" onPress={() => router.push('/(main)/communities' as never)} />
      <SearchField onSearch={setSearch} />
      <StateView loading={home.isPending} error={home.error} onRetry={() => void home.refetch()} skeleton={<SkeletonList />}>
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
            {home.data.mine.length ? home.data.mine.map((x) => <TribeRow key={x.id} item={x} onPress={() => open(x.id)} />) : <EmptyState icon="users" title={t('tribes.none')} actionLabel={t('tribes.create')} onAction={create} />}
            {home.data.discover.length ? <Text variant="h3">{t('tribes.discover')}</Text> : null}
            {home.data.discover.map((x) => <TribeRow key={x.id} item={x} onPress={() => open(x.id)} />)}
          </>
        ) : null}
      </StateView>
    </Screen>
  );
}
