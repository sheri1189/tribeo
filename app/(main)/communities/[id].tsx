import React, { useState } from 'react';
import { useLocalSearchParams } from 'expo-router';
import { Screen } from '@/components/Screen';
import { StateView } from '@/components/StateView';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { IconButton } from '@/components/ui/IconButton';
import { SkeletonList } from '@/components/ui/Skeleton';
import { Text } from '@/components/ui/Text';
import { TextArea } from '@/components/ui/TextArea';
import { act } from '@/features/social/RelationActions';
import { formatDateTime } from '@/lib/format';
import { refresh, useRpc } from '@/lib/rpc';
import { useLive } from '@/lib/useLive';
import { t } from '@/i18n';

type Detail = { name: string; description: string | null; joined: boolean; posts: { id: string; body: string; created_at: string; mine: boolean; author: { first_name: string } }[] };

export default function Community() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const q = useRpc<Detail>('community_detail', { p_id: id });
  useLive('community_posts', ['community_detail'], `community_id=eq.${id}`);
  useLive('community_members', ['community_detail', 'communities_list'], `community_id=eq.${id}`);
  const [body, setBody] = useState('');
  const run = async (fn: string, args: Record<string, unknown>) => {
    const ok = await act(fn, args);
    await refresh('community_detail', 'communities_list');
    return ok;
  };
  const c = q.data;
  return (
    <Screen title={c?.name ?? t('communities.title')}>
      <StateView loading={q.isPending} error={q.error} onRetry={() => void q.refetch()} skeleton={<SkeletonList />}
        empty={!q.isPending && !c} emptyProps={{ icon: 'globe', title: t('common.notFound') }}>
        {c ? (
          <>
            {c.description ? <Text variant="body">{c.description}</Text> : null}
            <Button title={c.joined ? t('communities.leave') : t('tribes.join')} leadingIcon={c.joined ? 'leave' : 'userAdd'} variant={c.joined ? 'secondary' : 'primary'} size="md" onPress={() => void run('set_community_membership', { p_id: id, p_join: !c.joined })} />
            {c.joined ? (
              <>
                <TextArea label={t('communities.post')} value={body} onChangeValue={setBody} maxLength={2000} />
                <Button title={t('communities.publish')} leadingIcon="send" size="md" disabled={!body.trim()} onPress={() => void run('create_community_post', { p_id: id, p_body: body }).then((ok) => ok && setBody(''))} />
              </>
            ) : null}
            {c.posts.length ? c.posts.map((p) => (
              <Card key={p.id}>
                <Text variant="caption" color="textMuted">{`${p.author.first_name} · ${formatDateTime(p.created_at)}`}</Text>
                <Text variant="body">{p.body}</Text>
                {p.mine ? <IconButton icon="trash" label={t('common.remove')} onPress={() => void run('delete_community_post', { p_id: p.id })} /> : null}
              </Card>
            )) : <EmptyState icon="chat" title={t('communities.noPosts')} />}
          </>
        ) : null}
      </StateView>
    </Screen>
  );
}
