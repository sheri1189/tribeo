import React, { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';
import { Badge } from '@/components/ui/Badge';
import { Chip } from '@/components/ui/Chip';
import { Text } from '@/components/ui/Text';
import { useSignedUrl } from '@/features/onboarding/photos';
import { formatDistance, useUnits, type Units } from '@/lib/units';
import { colors } from '@/theme/colors';
import { fill, radius } from '@/theme/spacing';
import { t } from '@/i18n';
import type { Card } from './model';

/** One photo from storage, filling its parent. */
export function ProfilePhoto({ path, label }: { path?: string; label: string }) {
  const uri = useSignedUrl('photos', path);
  return <Image source={uri ? { uri } : null} style={fill} contentFit="cover" transition={150} accessibilityLabel={label} />;
}

export function placeLine(card: Card, units: Units): string {
  return [card.city, card.distance_km ? t('discover.away', { distance: formatDistance(card.distance_km, units) }) : null].filter(Boolean).join(' · ');
}

export function ProfileCard({ card, onOpen }: { card: Card; onOpen: () => void }) {
  const [index, setIndex] = useState(0);
  const units = useUnits((s) => s.units);
  const count = card.photos.length;
  const step = (d: number) => setIndex((i) => Math.min(count - 1, Math.max(0, i + d)));
  const shared = [...card.shared_interests, ...card.shared_activities.map((a) => t(`options.activity.${a}`))];
  const chips = (shared.length ? shared : card.interests).slice(0, 4);

  return (
    <View style={styles.card} testID={`card-${card.user_id}`}>
      <View style={styles.photo}>
        <ProfilePhoto path={card.photos[index]} label={t('discover.photoOf', { name: card.first_name })} />
        <View style={[fill, styles.zones]}>
          <Pressable style={styles.zone} accessibilityRole="button" accessibilityLabel={t('discover.prevPhoto')} onPress={() => step(-1)} />
          <Pressable style={styles.zone} accessibilityRole="button" accessibilityLabel={t('discover.nextPhoto')} onPress={() => step(1)} />
        </View>
        {count > 1 ? (
          <View style={styles.dots} pointerEvents="none">
            {card.photos.map((p, i) => (
              <View key={p} style={[styles.dot, i === index && styles.dotOn]} />
            ))}
          </View>
        ) : null}
      </View>
      <Pressable style={styles.info} accessibilityRole="button" accessibilityLabel={t('discover.openProfile', { name: card.first_name })} onPress={onOpen} testID={`open-${card.user_id}`}>
        <View style={styles.nameRow}>
          <Text variant="h2" numberOfLines={1} style={styles.name}>
            {card.first_name}, {card.age}
          </Text>
          {card.verified ? <Badge label={t('discover.verified')} icon="verified" tone="accent" /> : null}
        </View>
        <Text variant="caption" color="textMuted">
          {[placeLine(card, units), card.mutual_friends ? t('discover.mutual', { n: card.mutual_friends }) : null].filter(Boolean).join(' · ')}
        </Text>
        {card.bio ? (
          <Text variant="bodySmall" color="textSecondary" numberOfLines={2}>
            {card.bio}
          </Text>
        ) : null}
        <View style={styles.chips}>
          {chips.map((x) => (
            <Chip key={x} label={x} tone="soft" />
          ))}
        </View>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { flex: 1, borderRadius: radius.card, overflow: 'hidden', backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  photo: { flex: 1, minHeight: 180, backgroundColor: colors.surfaceHigh },
  zones: { flexDirection: 'row' },
  zone: { flex: 1 },
  dots: { position: 'absolute', top: 10, left: 12, right: 12, flexDirection: 'row', gap: 4 },
  dot: { flex: 1, height: 3, borderRadius: 2, backgroundColor: colors.overlay },
  dotOn: { backgroundColor: colors.textOnPrimary },
  info: { padding: 16, gap: 6 },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  name: { flexShrink: 1 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
});
