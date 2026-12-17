import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';
import { colors } from '@/theme/colors';
import { Icon } from './Icon';
import { Text } from './Text';

export type AvatarProps = {
  uri?: string | null;
  name?: string | null;
  size?: number;
  verified?: boolean;
  testID?: string;
};

/** Round photo, or the person's initial while there is no photo. */
export function Avatar({ uri, name, size = 48, verified, testID }: AvatarProps) {
  const radius = size / 2;
  return (
    <View testID={testID} accessible accessibilityRole="image" accessibilityLabel={name ?? undefined} style={{ width: size, height: size }}>
      <View style={[styles.clip, { width: size, height: size, borderRadius: radius }]}>
        {uri ? (
          <Image source={{ uri }} style={{ width: size, height: size }} contentFit="cover" transition={200} />
        ) : name ? (
          <Text variant="h3" color="primary">{name.trim().charAt(0).toUpperCase()}</Text>
        ) : (
          <Icon name="name" size={size * 0.5} color="primary" />
        )}
      </View>
      {verified ? (
        <View style={styles.badge}>
          <Icon name="verified" size={16} color="accent" />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  clip: { overflow: 'hidden', alignItems: 'center', justifyContent: 'center', backgroundColor: colors.primarySoft, borderWidth: 1, borderColor: colors.border },
  badge: { position: 'absolute', right: -2, bottom: -2, borderRadius: 999, backgroundColor: colors.bg, padding: 1 },
});
