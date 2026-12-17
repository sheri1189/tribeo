import React from 'react';
import { StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { ScreenContainer, type ScreenContainerProps } from '@/components/ui/ScreenContainer';
import { IconButton } from '@/components/ui/IconButton';
import { Text } from '@/components/ui/Text';
import { Icon, type IconName } from '@/components/ui/Icon';
import { OfflineBanner } from '@/components/ui/Banner';
import { t } from '@/i18n';
import { spacing } from '@/theme/spacing';
import { colors } from '@/theme/colors';

export type AuthLayoutProps = Pick<ScreenContainerProps, 'footer' | 'scroll' | 'errorSignal'> & {
  title: string;
  subtitle?: string;
  icon?: IconName;
  back?: boolean;
  onBack?: () => void;
  right?: React.ReactNode;
  children: React.ReactNode;
  testID?: string;
};

/** Shared frame for auth/onboarding screens: back button, optional icon, title + subtitle, sticky footer. */
export function AuthLayout({ title, subtitle, icon, back = true, onBack, right, children, footer, scroll = true, testID, errorSignal }: AuthLayoutProps) {
  const router = useRouter();
  return (
    <ScreenContainer footer={footer} scroll={scroll} testID={testID} errorSignal={errorSignal}>
      <OfflineBanner />
      <View style={styles.top}>
        {back ? (
          <IconButton icon="chevronLeft" label={t('a11y.back')} onPress={onBack ?? (() => (router.canGoBack() ? router.back() : router.replace('/')))} testID="back-button" />
        ) : (
          <View style={styles.spacer} />
        )}
        {right}
      </View>
      {icon ? (
        <View style={styles.iconWrap}>
          <Icon name={icon} size={28} color="primary" decorative />
        </View>
      ) : null}
      <Text variant="h1" accessibilityRole="header" style={styles.title}>
        {title}
      </Text>
      {subtitle ? (
        <Text variant="body" color="textSecondary" style={styles.sub}>
          {subtitle}
        </Text>
      ) : null}
      <View style={styles.body}>{children}</View>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 44, marginBottom: spacing.lg },
  spacer: { width: 44 },
  iconWrap: { width: 56, height: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center', marginBottom: spacing.lg, backgroundColor: colors.primarySoft },
  title: { marginBottom: spacing.sm },
  sub: { marginBottom: spacing.xxl },
  body: { gap: spacing.lg, paddingBottom: spacing.xxl },
});
