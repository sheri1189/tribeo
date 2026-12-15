import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { fill } from '@/theme/spacing';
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
function arcPath(cx: number, cy: number, r: number, a0: number, a1: number): string {
  const x0 = cx + r * Math.cos(a0);
  const y0 = cy + r * Math.sin(a0);
  const x1 = cx + r * Math.cos(a1);
  const y1 = cy + r * Math.sin(a1);
  return `M ${x0.toFixed(2)} ${y0.toFixed(2)} A ${r} ${r} 0 0 1 ${x1.toFixed(2)} ${y1.toFixed(2)}`;
}

/** Six seats around a ring; a filled ring segment = answered today (Section 7.2 #3). Never shows counts. */
export function CircleRing({ members, size = 280, onPressMember, children, testID = 'circle-ring' }: CircleRingProps) {
  const n = Math.max(members.length, 1);
  const cx = size / 2;
  const r = size / 2 - 30;
  const avatar = Math.round(size * 0.2);
  const gap = 0.14;
  return (
    <View style={{ width: size, height: size }} testID={testID}>
      <Svg width={size} height={size} style={StyleSheet.absoluteFill}>
        {members.map((m, i) => {
          const start = (i / n) * TAU - Math.PI / 2 - (TAU / n) / 2;
          return (
            <Path
              key={m.id}
              d={arcPath(cx, cx, r, start + gap, start + TAU / n - gap)}
              stroke={m.answered ? (colors.members[i % 6] as string) : colors.border}
              strokeWidth={m.answered ? 5 : 3}
              strokeLinecap="round"
              fill="none"
            />
          );
        })}
      </Svg>
      {members.map((m, i) => {
        const a = (i / n) * TAU - Math.PI / 2;
        const x = cx + r * Math.cos(a) - avatar / 2;
        const y = cx + r * Math.sin(a) - avatar / 2;
        return (
          <Pressable
            key={m.id}
            testID={`seat-${m.id}`}
            accessibilityRole="button"
            accessibilityLabel={`${m.name}${m.isYou ? ' (you)' : ''}${m.answered ? ', answered today' : ''}`}
            onPress={() => onPressMember?.(m)}
            style={[styles.seat, { left: x, top: y, width: avatar + 8, marginLeft: -4 }]}
          >
            <Avatar avatarKey={m.avatarKey} size={avatar} memberIndex={i} />
            <Text variant="caption" color={m.isYou ? 'primary' : 'textSecondary'} numberOfLines={1} style={styles.name}>
              {m.name}
            </Text>
          </Pressable>
        );
      })}
      <View style={styles.center} pointerEvents="box-none">
        {children}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  seat: { position: 'absolute', alignItems: 'center', minHeight: 44 },
  name: { marginTop: 2, maxWidth: 76 },
  center: { ...fill, alignItems: 'center', justifyContent: 'center' },
});
