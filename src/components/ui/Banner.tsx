import React from 'react';
import { StyleSheet, View } from 'react-native';
import { useNetInfo } from '@react-native-community/netinfo';
import { colors, type ColorToken } from '@/theme/colors';
import { radius } from '@/theme/spacing';
import { t } from '@/i18n';
import { Icon, type IconName } from './Icon';
import { Text } from './Text';

export type BannerProps = { tone?: 'info' | 'success' | 'warning' | 'error' | 'offline'; message: string; testID?: string };

const TONES: Record<NonNullable<BannerProps['tone']>, { icon: IconName; color: ColorToken; bg: string }> = {
  info: { icon: 'info', color: 'secondary', bg: colors.primaryFaint },
  success: { icon: 'success', color: 'success', bg: colors.successSoft },
  warning: { icon: 'warning', color: 'warning', bg: colors.warningSoft },
  error: { icon: 'error', color: 'danger', bg: colors.dangerSoft },
  offline: { icon: 'offline', color: 'warning', bg: colors.warningSoft },
};

export function Banner({ tone = 'info', message, testID }: BannerProps) {
  const m = TONES[tone];
  return (
    <View accessibilityRole="alert" testID={testID} style={[styles.banner, { backgroundColor: m.bg, borderColor: colors[m.color] }]}>
      <Icon name={m.icon} color={m.color} size={18} />
      <Text variant="bodySmall" style={styles.msg}>
        {message}
      </Text>
    </View>
  );
}

export function useIsOffline(): boolean {
  const net = useNetInfo();
  return net.isConnected === false || net.isInternetReachable === false;
}

export function OfflineBanner() {
  const offline = useIsOffline();
  if (!offline) return null;
  return <Banner tone="offline" message={t('common.offline')} testID="offline-banner" />;
}

const styles = StyleSheet.create({
  banner: { flexDirection: 'row', alignItems: 'center', gap: 10, borderWidth: 1, borderRadius: radius.input, paddingVertical: 10, paddingHorizontal: 12 },
  msg: { flex: 1 },
});
