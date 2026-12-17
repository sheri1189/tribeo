import React, { useState } from 'react';
import { useLocalSearchParams } from 'expo-router';
import { Screen } from '@/components/Screen';
import { List } from '@/components/List';
import { PersonRow, type PersonSummary } from '@/components/PersonRow';
import { IconButton } from '@/components/ui/IconButton';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { useAuth } from '@/features/auth/useAuth';
import { act } from '@/features/social/RelationActions';
import { useRpc } from '@/lib/rpc';
import { t } from '@/i18n';

type Kind = 'followers' | 'following' | 'requests';

export default function Follows() {
  const { id, kind: initial } = useLocalSearchParams<{ id: string; kind?: Kind }>();
  const own = useAuth((s) => s.session?.user.id) === id;
  const [kind, setKind] = useState<Kind>(initial ?? 'followers');
  const people = useRpc<PersonSummary[]>('follow_list', { p_user: id, p_kind: kind });
  const kinds: Kind[] = own ? ['followers', 'following', 'requests'] : ['followers', 'following'];

  const trailing = (p: PersonSummary) => {
    if (!own) return null;
    if (kind === 'following') return <IconButton icon="close" label={t('social.unfollow')} onPress={() => void act('unfollow_user', { p_user: p.user_id })} />;
    return (
      <>
        {kind === 'requests' ? <IconButton icon="check" label={t('social.accept')} testID={`approve-${p.user_id}`} onPress={() => void act('respond_follow', { p_follower: p.user_id, p_accept: true })} /> : null}
        <IconButton icon="close" label={t('common.remove')} onPress={() => void act('respond_follow', { p_follower: p.user_id, p_accept: false })} />
      </>
    );
  };

  return (
    <Screen title={t('social.followsTitle')} scroll={false} testID="screen-follows">
      <SegmentedControl<Kind> value={kind} onChange={setKind} segments={kinds.map((k) => ({ value: k, label: t(`social.kind.${k}`) }))} />
      <List query={people} keyOf={(p) => p.user_id} empty={{ icon: 'users', title: t('social.noFollows') }} render={(p) => <PersonRow person={p} trailing={trailing(p)} />} />
    </Screen>
  );
}
