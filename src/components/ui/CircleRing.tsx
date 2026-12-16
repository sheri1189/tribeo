import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { t } from '@/i18n';
import { Icon } from './Icon';
import { colors } from '@/theme/colors';
import { Avatar } from './Avatar';
import { Text } from './Text';

export type RingMember = { id: string; name: string; avatarKey?: string | null; answered?: boolean; isYou?: boolean };
export type CircleRingProps = {
  members: RingMember[];
  size?: number;
  onPressMember?: (m: RingMember) => void;
  children?: React.ReactNode;
  testID?: string;
};

const TAU = Math.PI * 2;

/**
 * One seat per person around a dashed circle. A coloured ring and tick = answered today (Section 7.2 #3).
 * `CircleLegend` explains the marks.
 */
export function CircleRing({ members, size = 280, onPressMember, children, testID = 'circle-ring' }: CircleRingProps) {
  const n = Math.max(members.length, 1);
  const cx = size / 2;
  const r = size / 2 - 38;
  const avatar = Math.round(size * 0.18);
  const seat = avatar + 10;
  return (
    <View style={{ width: size, height: size + 18, direction: 'ltr' }} testID={testID}>
      <Svg width={size} height={size} style={styles.track}>
        <Circle cx={cx} cy={cx} r={r} stroke={colors.borderStrong} strokeWidth={2} strokeDasharray="3 7" fill="none" />
        <Circle cx={cx} cy={cx} r={r * 0.54} fill={colors.primaryFaint} />
      </Svg>
      {members.map((m, i) => {
        const a = (i / n) * TAU - Math.PI / 2;
        const x = cx + r * Math.cos(a) - 40;
        const y = cx + r * Math.sin(a) - seat / 2;
        const tint = colors.members[i % 6] as string;
        return (
          <Pressable
            key={m.id}
            testID={`seat-${m.id}`}
            accessibilityRole="button"
            accessibilityLabel={[m.name, m.isYou ? t('common.you') : null, m.answered ? t('ring.answered') : t('ring.waiting')].filter(Boolean).join(', ')}
            onPress={() => onPressMember?.(m)}
            style={[styles.seat, { left: x, top: y }]}
          >
            <View style={[styles.halo, { width: seat, height: seat, borderRadius: seat / 2, borderColor: m.answered ? tint : colors.border }]}>
              <Avatar avatarKey={m.avatarKey} size={avatar} />
              {m.answered ? (
                <View style={[styles.tick, { backgroundColor: tint }]}>
                  <Icon name="check" size={12} color="textOnPrimary" strokeWidth={3} />
                </View>
              ) : null}
            </View>
            <Text variant="caption" color={m.isYou ? 'primary' : 'textSecondary'} numberOfLines={1} style={styles.name}>
              {m.name}
            </Text>
          </Pressable>
        );
      })}
      <View style={[styles.center, { height: size }]} pointerEvents="box-none">
        {children}
      </View>
    </View>
  );
}

/** Key under the ring: what the tick, the plain ring and tapping mean. */
export function CircleLegend({ answeredLabel = t('ring.answered'), waitingLabel = t('ring.waiting') }: { answeredLabel?: string; waitingLabel?: string }) {
  return (
    <View style={styles.legend} testID="circle-legend">
      <View style={styles.keys}>
        <View style={styles.key}>
          <Icon name="success" size={16} color="success" />
          <Text variant="caption" color="textSecondary">{answeredLabel}</Text>
        </View>
        <View style={styles.key}>
          <Icon name="hourglass" size={16} color="textMuted" />
          <Text variant="caption" color="textSecondary">{waitingLabel}</Text>
        </View>
      </View>
      <View style={styles.key}>
        <Icon name="hand" size={16} color="primary" />
        <Text variant="caption" color="textMuted">{t('ring.tapHint')}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  track: { position: 'absolute', top: 0, left: 0 },
  seat: { position: 'absolute', width: 80, alignItems: 'center', minHeight: 44 },
  halo: { borderWidth: 3, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface },
  tick: { position: 'absolute', right: -3, bottom: -1, width: 20, height: 20, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  name: { marginTop: 2, maxWidth: 80 },
  center: { position: 'absolute', top: 0, left: 0, right: 0, alignItems: 'center', justifyContent: 'center' },
  legend: { alignItems: 'center', gap: 6, marginTop: 4 },
  keys: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 16 },
  key: { flexDirection: 'row', alignItems: 'center', gap: 6 },
});
