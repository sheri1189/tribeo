import React from 'react';
import { StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { ScreenContainer, type ScreenContainerProps } from '@/components/ui/ScreenContainer';
import { IconButton } from '@/components/ui/IconButton';
import { OfflineBanner } from '@/components/ui/Banner';
import { Text } from '@/components/ui/Text';
import { spacing } from '@/theme/spacing';
import { t } from '@/i18n';

export type ScreenProps = ScreenContainerProps & { title: string; back?: boolean; right?: React.ReactNode };

/** Standard in-app screen: header with title and actions above the content. */
export function Screen({ title, back = true, right, children, scroll, ...rest }: ScreenProps) {
  const router = useRouter();
  return (
    <ScreenContainer {...rest} scroll={scroll} contentStyle={[styles.content, rest.contentStyle]}>
      <OfflineBanner />
      <View style={styles.header}>
        {back ? <IconButton icon="chevronLeft" label={t('a11y.back')} onPress={() => (router.canGoBack() ? router.back() : router.replace('/(main)' as never))} testID="back-button" /> : null}
        <Text variant="h1" accessibilityRole="header" style={styles.title} numberOfLines={1}>
          {title}
        </Text>
        {right}
      </View>
      {children}
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  content: { gap: spacing.lg },
  header: { flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 44 },
  title: { flex: 1 },
});
