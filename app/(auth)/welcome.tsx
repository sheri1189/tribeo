import { LanguageSheet } from '@/components/LanguagePicker';
import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import { ScreenContainer } from '@/components/ui/ScreenContainer';
import { Text } from '@/components/ui/Text';
import { Button } from '@/components/ui/Button';
import { Divider } from '@/components/ui/Divider';
import { IconButton } from '@/components/ui/IconButton';
import { WelcomeHero } from '@/features/auth/WelcomeHero';
import { setThemeChoice } from '@/theme/mode';
import { SocialButtons } from '@/features/auth/SocialButtons';
import { t } from '@/i18n';
import { accents, gradients, isDark } from '@/theme/colors';
import { Icon } from '@/components/ui/Icon';
import { spacing } from '@/theme/spacing';

const FEATURES = [
  { key: 'auth.featureMatch', icon: 'users', accent: 'orchid' },
  { key: 'auth.featureDaily', icon: 'sparkles', accent: 'gold' },
  { key: 'auth.featureSafe', icon: 'safety', accent: 'mint' },
] as const;

export default function Welcome() {
  const router = useRouter();
  const [langOpen, setLangOpen] = useState(false);
  return (
    <ScreenContainer testID="screen-welcome">
      <LinearGradient colors={gradients.hero} style={styles.gradient} pointerEvents="none" />
      <View style={styles.themeToggle}>
        <IconButton icon="globe" label={t('common.language')} onPress={() => setLangOpen(true)} testID="btn-language" />
        <IconButton icon={isDark ? 'sun' : 'moon'} label={t(isDark ? 'theme.light' : 'theme.dark')} onPress={() => void setThemeChoice(isDark ? 'light' : 'dark')} testID="btn-theme" />
      </View>
      <View style={styles.hero}>
        <WelcomeHero />
      </View>
      <Text variant="display" align="center" accessibilityRole="header">
        {t('auth.welcomeTitle')}
      </Text>
      <Text variant="body" color="textSecondary" align="center" style={styles.sub}>
        {t('auth.welcomeSub')}
      </Text>
      <View style={styles.features}>
        {FEATURES.map((f) => (
          <View key={f.key} style={styles.feature}>
            <View style={[styles.featureIcon, { backgroundColor: accents[f.accent].soft }]}>
              <Icon name={f.icon} size={24} color={accents[f.accent].color} />
            </View>
            <Text variant="caption" color="textSecondary" align="center">{t(f.key)}</Text>
          </View>
        ))}
      </View>
      <View style={styles.actions}>
        <Button title={t('auth.continuePhone')} leadingIcon="phone" onPress={() => router.push('/(auth)/phone')} testID="btn-phone" />
        <Button title={t('auth.continueEmail')} variant="secondary" leadingIcon="email" onPress={() => router.push('/(auth)/sign-up')} testID="btn-email" />
        <Divider label={t('common.or')} />
        <SocialButtons />
        <Button title={t('auth.haveAccount')} variant="ghost" leadingIcon="key" onPress={() => router.push('/(auth)/sign-in')} testID="btn-login" />
      </View>
      <Text variant="caption" color="textMuted" align="center" style={styles.legal}>
        {t('auth.legal')}
      </Text>
      <LanguageSheet visible={langOpen} onClose={() => setLangOpen(false)} />
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  gradient: { position: 'absolute', top: 0, left: 0, right: 0, height: 420 },
  themeToggle: { flexDirection: 'row', justifyContent: 'space-between' },
  hero: { alignItems: 'center', marginBottom: spacing.xl },
  sub: { marginTop: spacing.md, marginBottom: spacing.xl },
  features: { flexDirection: 'row', gap: spacing.md, marginBottom: spacing.xxl },
  feature: { flex: 1, alignItems: 'center', gap: spacing.sm },
  featureIcon: { width: 52, height: 52, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  actions: { gap: spacing.md },
  legal: { marginTop: spacing.xl, marginBottom: spacing.lg },
});
