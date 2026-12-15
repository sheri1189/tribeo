import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';
import { colors } from '@/theme/colors';
import { AvatarArt, DEFAULT_AVATAR } from './avatars';
import { Icon } from './Icon';

export type AvatarProps = {
  avatarKey?: string | null;
  size?: number;
  /** Index 0-5 into the six member colours; draws the ring. */
  memberIndex?: number;
  /** Revealed real photo (only passed once the reveal day has passed). */
  photoUri?: string | null;
  /** Real photo exists but is locked until the reveal day: shows a small lock badge. */
  photoLocked?: boolean;
  testID?: string;
  label?: string;
};

export function Avatar({ avatarKey, size = 48, memberIndex, photoUri, photoLocked, testID, label }: AvatarProps) {
  const ring = memberIndex === undefined ? colors.border : (colors.members[memberIndex % 6] as string);
  const inner = size - 6;
  return (
    <View
      testID={testID}
      accessible
      accessibilityRole="image"
      accessibilityLabel={label}
      style={[styles.ring, { width: size, height: size, borderRadius: size / 2, borderColor: ring }]}
    >
      <View style={[styles.clip, { width: inner, height: inner, borderRadius: inner / 2 }]}>
        {photoUri ? (
          <Image source={{ uri: photoUri }} style={{ width: inner, height: inner }} contentFit="cover" transition={300} />
        ) : (
          <AvatarArt avatarKey={avatarKey ?? DEFAULT_AVATAR} size={inner} bg={colors.surfaceHigh} />
        )}
      </View>
      {photoLocked && !photoUri ? (
        <View style={[styles.badge, { width: Math.max(18, size * 0.3), height: Math.max(18, size * 0.3) }]}>
          <Icon name="locked" size={Math.max(10, size * 0.18)} color="gold" />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  ring: { borderWidth: 2, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface },
  clip: { overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  badge: { position: 'absolute', right: -2, bottom: -2, borderRadius: 999, backgroundColor: colors.bgElevated, borderWidth: 1, borderColor: colors.border, alignItems: 'center', justifyContent: 'center' },
});
