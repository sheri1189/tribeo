import React, { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { PersonAvatar } from '@/components/PersonRow';
import { Badge } from '@/components/ui/Badge';
import { Card } from '@/components/ui/Card';
import { Icon } from '@/components/ui/Icon';
import { Text } from '@/components/ui/Text';
import { formatTime } from '@/lib/format';
import { formatDistance, useUnits } from '@/lib/units';
import { t } from '@/i18n';
import { categoryIcon, stateTone, statusTone, talkRemaining, type TableTalkCardData } from './model';

export function TableTalkCard({ item, onPress }: { item: TableTalkCardData; onPress: () => void }) {
  const units = useUnits((s) => s.units);
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    if (item.status !== 'active') return;
    const id = setInterval(() => setNowMs(Date.now()), 30_000);
    return () => clearInterval(id);
  }, [item.status]);

  const seats = item.capacity
    ? t('events.seats', { n: item.joined_count, total: item.capacity })
    : t('talk.joinedCount', { n: item.joined_count });

  return (
    <Card
      onPress={onPress}
      accessibilityLabel={`${item.category}, ${item.venue_name}, ${item.message}`}
      testID={`talk-card-${item.id}`}
    >
      <View style={styles.topRow}>
        <View style={styles.categoryWrap}>
          <Icon name={categoryIcon(item.category_slug)} size={16} color="primary" />
          <Text variant="label" color="primary" numberOfLines={1}>
            {item.category}
          </Text>
        </View>
        <View style={styles.badges}>
          {item.my_status && item.my_status !== 'declined' ? (
            <Badge label={t(`talk.state.${item.my_status}`)} tone={stateTone(item.my_status)} />
          ) : null}
          <Badge
            label={item.status === 'active' ? talkRemaining(item, nowMs) : t(`talk.status.${item.status}`)}
            tone={statusTone(item.status)}
            icon={item.status === 'active' ? 'countdown' : undefined}
          />
        </View>
      </View>

      <Text variant="bodyStrong">{item.message}</Text>

      <View style={styles.metaRow}>
        <Icon name="city" size={16} color="textMuted" />
        <Text variant="bodySmall" color="textSecondary" style={styles.metaText} numberOfLines={1}>
          {item.venue_name}
          {item.distance_km != null ? ` · ${formatDistance(item.distance_km, units)}` : ''}
        </Text>
      </View>

      <View style={styles.metaRow}>
        <Icon name="time" size={16} color="textMuted" />
        <Text variant="caption" color="textMuted">
          {`${formatTime(item.starts_at)} – ${formatTime(item.ends_at)}`}
        </Text>
      </View>

      <View style={styles.footer}>
        <View style={styles.hostWrap}>
          <PersonAvatar person={item.host} size={28} />
          <Text variant="caption" color="textSecondary" numberOfLines={1}>
            {item.mine ? t('talk.byYou') : (item.host.first_name ?? item.host.username ?? '')}
          </Text>
        </View>
        <View style={styles.rightMeta}>
          {item.approval_required ? <Icon name="shield" size={14} color="textMuted" /> : null}
          <Text variant="caption" color="textMuted">
            {seats}
          </Text>
        </View>
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  topRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  categoryWrap: { flexDirection: 'row', alignItems: 'center', gap: 6, flexShrink: 1 },
  badges: { flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap', justifyContent: 'flex-end' },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  metaText: { flex: 1 },
  footer: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingTop: 4 },
  hostWrap: { flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1 },
  rightMeta: { flexDirection: 'row', alignItems: 'center', gap: 6 },
});

