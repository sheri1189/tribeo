import React, { useEffect, useState } from 'react';
import { Linking, StyleSheet, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { PersonRow } from '@/components/PersonRow';
import { Screen } from '@/components/Screen';
import { StateView } from '@/components/StateView';
import { Badge } from '@/components/ui/Badge';
import { Banner } from '@/components/ui/Banner';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { confirm } from '@/components/ui/Dialog';
import { Icon } from '@/components/ui/Icon';
import { IconButton } from '@/components/ui/IconButton';
import { SkeletonList } from '@/components/ui/Skeleton';
import { Text } from '@/components/ui/Text';
import { toast } from '@/components/ui/Toast';
import { act } from '@/features/social/RelationActions';
import {
  categoryIcon,
  stateTone,
  statusTone,
  talkRemaining,
  type TableTalkDetail,
} from '@/features/tabletalk/model';
import { formatTime } from '@/lib/format';
import { call, errorText, refresh, useRpc } from '@/lib/rpc';
import { formatDistance, useUnits } from '@/lib/units';
import { useLive } from '@/lib/useLive';
import { t } from '@/i18n';

export default function TableTalkScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const units = useUnits((s) => s.units);
  const query = useRpc<TableTalkDetail>('table_talk_detail', { p_id: id }, { refetchInterval: 20_000 });
  const x = query.data;
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [contacting, setContacting] = useState(false);

  useLive('table_talks', ['table_talk_detail', 'table_talks_feed', 'table_talk_dashboard'], id ? `id=eq.${id}` : undefined);
  useLive('table_talk_participants', ['table_talk_detail', 'table_talk_dashboard'], id ? `table_talk_id=eq.${id}` : undefined);

  useEffect(() => {
    if (x?.status !== 'active') return;
    const timer = setInterval(() => setNowMs(Date.now()), 30_000);
    return () => clearInterval(timer);
  }, [x?.status]);

  const run = async (fn: string, args: Record<string, unknown>, done?: string) => {
    const ok = await act(fn, args, done);
    await refresh('table_talk_detail', 'table_talks_feed', 'table_talk_dashboard');
    return ok;
  };

  const action = (a: string, done?: string) => run('table_talk_action', { p_id: id, p_action: a }, done);

  const directions = () => {
    if (!x) return;
    if (!x.mine) void call('table_talk_action', { p_id: id, p_action: 'directions' });
    void Linking.openURL(`https://www.google.com/maps/search/?api=1&query=${x.latitude},${x.longitude}`);
  };

  const contact = async () => {
    if (!x || !x.can_contact || contacting) return;
    setContacting(true);
    const r = await call<string>('open_direct', { p_user: x.host.user_id });
    setContacting(false);
    if (r.ok) {
      void call('table_talk_action', { p_id: id, p_action: 'contacted' });
      router.push({ pathname: '/(main)/chat/[id]', params: { id: r.data } } as never);
    } else {
      toast.error(errorText(r.code, r.field));
    }
  };

  const leaveTalk = async () => {
    const ok = await confirm({
      title: t('talk.leaveConfirmTitle'),
      message: t('talk.leaveConfirmBody'),
      confirmLabel: t('talk.leave'),
      destructive: true,
      icon: 'leave',
    });
    if (ok) await action('leave');
  };

  const endNow = async () => {
    const ok = await confirm({
      title: t('talk.endConfirmTitle'),
      message: t('talk.endConfirmBody'),
      confirmLabel: t('talk.endNow'),
      destructive: true,
      icon: 'stop',
    });
    if (ok) await run('end_table_talk', { p_id: id }, t('talk.endedNotice'));
  };

  const cancelNow = async () => {
    const ok = await confirm({
      title: t('talk.cancelConfirmTitle'),
      message: t('talk.cancelConfirmBody'),
      confirmLabel: t('talk.cancelNow'),
      destructive: true,
      icon: 'close',
    });
    if (ok) await run('cancel_table_talk', { p_id: id }, t('talk.cancelledNotice'));
  };

  const isFull = x ? x.capacity !== null && x.joined_count >= x.capacity : false;
  const seats = x
    ? x.capacity
      ? t('events.seats', { n: x.joined_count, total: x.capacity })
      : t('talk.joinedCount', { n: x.joined_count })
    : '';

  return (
    <Screen title={t('tabs.tableTalk')} testID="screen-talk">
      <StateView
        loading={query.isPending}
        error={query.error}
        empty={!query.isPending && !x}
        emptyProps={{ icon: 'food', title: t('errors.not_found') }}
        onRetry={() => void query.refetch()}
        skeleton={<SkeletonList count={3} />}
      >
        {x ? (
          <>
            <Card>
              <View style={styles.topRow}>
                <View style={styles.categoryWrap}>
                  <Icon name={categoryIcon(x.category_slug)} size={18} color="primary" />
                  <Text variant="label" color="primary">
                    {x.category}
                  </Text>
                </View>
                <Badge
                  label={x.status === 'active' ? talkRemaining(x, nowMs) : t(`talk.status.${x.status}`)}
                  tone={statusTone(x.status)}
                  icon={x.status === 'active' ? 'countdown' : undefined}
                />
              </View>

              <Text variant="h2">{x.message}</Text>

              <View style={styles.metaRow}>
                <Icon name="city" size={16} color="textMuted" />
                <Text variant="bodySmall" color="textSecondary" style={styles.flex}>
                  {x.venue_name}
                  {x.distance_km != null ? ` · ${formatDistance(x.distance_km, units)}` : ''}
                </Text>
              </View>

              <View style={styles.metaRow}>
                <Icon name="map" size={16} color="textMuted" />
                <Text variant="caption" color="textMuted">
                  {t('map.pinnedApprox', { lat: x.latitude.toFixed(2), lng: x.longitude.toFixed(2) })}
                </Text>
              </View>

              <View style={styles.metaRow}>
                <Icon name="time" size={16} color="textMuted" />
                <Text variant="bodySmall" color="textSecondary">
                  {`${formatTime(x.starts_at)} – ${formatTime(x.ends_at)}`}
                </Text>
              </View>

              <View style={styles.metaRow}>
                <Icon name="users" size={16} color="textMuted" />
                <Text variant="caption" color="textMuted">
                  {seats}
                </Text>
              </View>
            </Card>

            {x.status !== 'active' ? (
              <Banner tone={x.status === 'cancelled' ? 'error' : 'warning'} message={t(`talk.closed.${x.status}`)} />
            ) : null}

            {!x.mine && x.approval_required && x.status === 'active' && !x.my_status ? (
              <Banner tone="info" message={t('talk.approvalRequiredHint')} />
            ) : null}

            <PersonRow person={x.host} subtitle={t('events.host')} />

            <Button title={t('discover.directions')} leadingIcon="directions" variant="secondary" size="md" onPress={directions} />
            <Button title={t('planner.save')} leadingIcon="heart" variant="secondary" size="md" testID="btn-save-talk"
              onPress={() => void call('save_activity', { p_kind: 'table_talk', p_id: id }).then((r) => (r.ok ? toast.success(t('planner.savedActivity')) : toast.error(r.message)))} />

            {x.my_status === 'joined' ? <Banner tone="success" message={t('events.youreGoing')} /> : null}
            {x.my_status === 'requested' ? <Banner tone="info" message={t('talk.requested')} /> : null}
            {x.my_status === 'removed' ? <Banner tone="warning" message={t('talk.declinedByHost')} /> : null}

            {!x.mine && x.status === 'active' ? (
              <>
                {x.my_status === 'joined' || x.my_status === 'requested' ? (
                  <Button title={t('talk.leave')} leadingIcon="leave" variant="ghost" size="md" onPress={() => void leaveTalk()} />
                ) : x.my_status !== 'removed' ? (
                  <>
                    <Button
                      title={isFull ? t('talk.full') : x.approval_required ? t('talk.requestJoin') : t('talk.join')}
                      leadingIcon="check"
                      disabled={isFull}
                      onPress={() => void action('join')}
                      testID="btn-join-talk"
                    />
                    <Button
                      title={x.my_status === 'interested' ? t('talk.interestedDone') : t('talk.interested')}
                      leadingIcon="star"
                      variant="secondary"
                      size="md"
                      disabled={x.my_status === 'interested'}
                      onPress={() => void action('interest')}
                    />
                    {x.my_status !== 'declined' ? (
                      <Button
                        title={t('talk.decline')}
                        leadingIcon="close"
                        variant="ghost"
                        size="sm"
                        onPress={() => void action('leave')}
                      />
                    ) : null}
                  </>
                ) : null}

                {x.can_contact ? (
                  <Button
                    title={t('talk.contact')}
                    leadingIcon="send"
                    variant="secondary"
                    size="md"
                    loading={contacting}
                    onPress={() => void contact()}
                  />
                ) : null}

                <Button
                  title={t('talk.hide')}
                  leadingIcon="close"
                  variant="ghost"
                  size="sm"
                  onPress={() => void action('hidden').then((ok) => ok && router.back())}
                />
                <Button
                  title={t('report.title')}
                  leadingIcon="report"
                  variant="ghost"
                  size="sm"
                  onPress={() => router.push({ pathname: '/(main)/report', params: { type: 'table_talk', id, user: x.host.user_id } } as never)}
                />
              </>
            ) : null}

            {x.people.length ? (
              <View style={styles.section}>
                <Text variant="h3">{t('talk.participants')}</Text>
                {x.people.map((p) => (
                  <PersonRow
                    key={p.user_id}
                    person={p}
                    subtitle={t(`talk.state.${p.state}`)}
                    trailing={
                      p.state === 'requested' && x.status === 'active' ? (
                        <View style={styles.rowActions}>
                          <Badge label={t(`talk.state.${p.state}`)} tone={stateTone(p.state)} />
                          <IconButton
                            icon="check"
                            label={t('social.accept')}
                            onPress={() => void run('decide_table_talk', { p_id: id, p_user: p.user_id, p_accept: true })}
                          />
                          <IconButton
                            icon="close"
                            label={t('social.decline')}
                            onPress={() => void run('decide_table_talk', { p_id: id, p_user: p.user_id, p_accept: false })}
                          />
                        </View>
                      ) : (
                        <Badge label={t(`talk.state.${p.state}`)} tone={stateTone(p.state)} />
                      )
                    }
                  />
                ))}
              </View>
            ) : null}

            {x.mine && x.status === 'active' ? (
              <View style={styles.ownerActions}>
                <Button title={t('talk.endNow')} leadingIcon="stop" variant="danger" onPress={() => void endNow()} testID="btn-end-talk" />
                <Button title={t('talk.cancelNow')} leadingIcon="close" variant="ghost" size="md" onPress={() => void cancelNow()} testID="btn-cancel-talk" />
              </View>
            ) : null}
          </>
        ) : null}
      </StateView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  topRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  categoryWrap: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  flex: { flex: 1 },
  section: { gap: 8 },
  rowActions: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  ownerActions: { gap: 8 },
});
