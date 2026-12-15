import React from 'react';
import { StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import { ScreenContainer } from '@/components/ui/ScreenContainer';
import { Text } from '@/components/ui/Text';
import { Button } from '@/components/ui/Button';
import { CircleRing } from '@/components/ui/CircleRing';
import { Divider } from '@/components/ui/Divider';
import { AVATAR_KEYS } from '@/components/ui/avatars';
import { SocialButtons } from '@/features/auth/SocialButtons';
import { t } from '@/i18n';
import { colors } from '@/theme/colors';
import { spacing } from '@/theme/spacing';

const HERO = ['Ayesha', 'Hamza', 'Sana', 'Bilal', 'Mariam', 'Zain'].map((name, i) => ({ id: name, name, avatarKey: AVATAR_KEYS[(i * 2) % 12], answered: i < 4 }));

export default function Welcome() {
  const router = useRouter();
  return (
    <ScreenContainer testID="screen-welcome">
      <LinearGradient colors={[colors.bg, colors.surface]} style={styles.gradient} pointerEvents="none" />
      <View style={styles.hero}>
        <CircleRing members={HERO} size={260} />
      </View>
      <Text variant="display" align="center" accessibilityRole="header">
        {t('auth.welcomeTitle')}
      </Text>
      <Text variant="body" color="textSecondary" align="center" style={styles.sub}>
        {t('auth.welcomeSub')}
      </Text>
      <View style={styles.actions}>
        <Button title={t('auth.continuePhone')} leadingIcon="phone" onPress={() => router.push('/(auth)/phone')} testID="btn-phone" />
        <Button title={t('auth.continueEmail')} variant="secondary" leadingIcon="email" onPress={() => router.push('/(auth)/sign-up')} testID="btn-email" />
        <Divider label={t('common.or')} />
        <SocialButtons />
        <Button title={t('auth.logInTitle')} variant="ghost" onPress={() => router.push('/(auth)/sign-in')} testID="btn-login" />
      </View>
      <Text variant="caption" color="textMuted" align="center" style={styles.legal}>
        {t('auth.legal')}
      </Text>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  gradient: { position: 'absolute', top: 0, left: 0, right: 0, height: 360 },
  hero: { alignItems: 'center', marginTop: spacing.xl, marginBottom: spacing.xl },
  sub: { marginTop: spacing.md, marginBottom: spacing.xxl },
  actions: { gap: spacing.md },
  legal: { marginTop: spacing.xl, marginBottom: spacing.lg },
});
