import React from 'react';
import { Linking } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Screen } from '@/components/Screen';
import { StateView } from '@/components/StateView';
import { PersonRow } from '@/components/PersonRow';
import { Banner } from '@/components/ui/Banner';
import { Button } from '@/components/ui/Button';
import { IconButton } from '@/components/ui/IconButton';
import { Text } from '@/components/ui/Text';
import { talkLine, type TableTalkDetail } from '@/features/tabletalk/model';
import { act } from '@/features/social/RelationActions';
import { call, errorText, refresh, useRpc } from '@/lib/rpc';
import { toast } from '@/components/ui/Toast';
import { t } from '@/i18n';

export default function TableTalkScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const query = useRpc<TableTalkDetail>('table_talk_detail', { p_id: id }, { refetchInterval: 20_000 });
  const x = query.data;
  const run = async (fn: string, args: Record<string, unknown>) => {
    await act(fn, args);
    await refresh('table_talk_detail', 'table_talks_feed', 'table_talk_dashboard');
  };
  const action = (a: string) => run('table_talk_action', { p_id: id, p_action: a });
  const directions = () => {
    if (!x) return;
    if (!x.mine) void call('table_talk_action', { p_id: id, p_action: 'directions' });
    void Linking.openURL(`https://www.google.com/maps/search/?api=1&query=${x.latitude},${x.longitude}`);
  };
  const contact = async () => {
    if (!x) return;
    void call('table_talk_action', { p_id: id, p_action: 'contacted' });
    const r = await call<string>('open_direct', { p_user: x.host.user_id });
    if (r.ok) router.push({ pathname: '/(main)/chat/[id]', params: { id: r.data } } as never);
    else toast.error(errorText(r));
  };
  return (
    <Screen title={t('tabs.tableTalk')} testID="screen-talk">
      <StateView loading={query.isPending} error={query.error} onRetry={() => void query.refetch()}>
        {x ? (
          <>
            <Text variant="h2">{x.message}</Text>
            <Text variant="bodySmall" color="textSecondary">{talkLine(x)}</Text>
            <Text variant="caption" color="textMuted">{x.capacity ? t('events.seats', { n: x.joined_count, total: x.capacity }) : t('talk.joinedCount', { n: x.joined_count })}</Text>
            <PersonRow person={x.host} subtitle={t('events.host')} />
            <Button title={t('discover.directions')} leadingIcon="directions" variant="secondary" size="md" onPress={directions} />
            {x.my_status === 'joined' ? <Banner tone="success" message={t('events.youreGoing')} /> : null}
            {x.my_status === 'requested' ? <Banner message={t('talk.requested')} /> : null}
            {!x.mine && x.status === 'active' ? (
              <>
                {x.my_status === 'joined' || x.my_status === 'requested' ? (
                  <Button title={t('talk.leave')} leadingIcon="leave" variant="ghost" size="md" onPress={() => void action('leave')} />
                ) : (
                  <>
                    <Button title={t('talk.join')} leadingIcon="check" onPress={() => void action('join')} testID="btn-join-talk" />
                    <Button title={x.my_status === 'interested' ? t('talk.interestedDone') : t('talk.interested')} leadingIcon="star" variant="secondary" size="md" disabled={x.my_status === 'interested'} onPress={() => void action('interest')} />
                  </>
                )}
                <Button title={t('talk.contact')} leadingIcon="send" variant="secondary" size="md" onPress={() => void contact()} />
                <Button title={t('talk.hide')} leadingIcon="close" variant="ghost" size="sm" onPress={() => void action('hidden').then(() => router.back())} />
                <Button title={t('report.title')} leadingIcon="report" variant="ghost" size="sm" onPress={() => router.push({ pathname: '/(main)/report', params: { type: 'table_talk', id, user: x.host.user_id } } as never)} />
              </>
            ) : null}
            {x.people.map((p) => (
              <PersonRow key={p.user_id} person={p} subtitle={t(`talk.state.${p.state}`)} trailing={p.state === 'requested' && x.status === 'active' ? (
                <>
                  <IconButton icon="check" label={t('social.accept')} onPress={() => void run('decide_table_talk', { p_id: id, p_user: p.user_id, p_accept: true })} />
                  <IconButton icon="close" label={t('social.decline')} onPress={() => void run('decide_table_talk', { p_id: id, p_user: p.user_id, p_accept: false })} />
                </>
              ) : undefined} />
            ))}
            {x.mine && x.status === 'active' ? <Button title={t('talk.endNow')} leadingIcon="stop" variant="danger" onPress={() => void run('end_table_talk', { p_id: id })} /> : null}
          </>
        ) : null}
      </StateView>
    </Screen>
  );
}
