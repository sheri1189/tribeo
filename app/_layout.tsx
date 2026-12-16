import React, { useEffect } from 'react';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useFonts, Sora_600SemiBold, Sora_700Bold } from '@expo-google-fonts/sora';
import { Inter_400Regular, Inter_500Medium, Inter_600SemiBold } from '@expo-google-fonts/inter';
import { NotoNastaliqUrdu_400Regular, NotoNastaliqUrdu_700Bold } from '@expo-google-fonts/noto-nastaliq-urdu';
import { colors } from '@/theme/colors';
import { AppProviders } from '@/components/AppProviders';
import { AuthGate } from '@/features/auth/AuthGate';
import { useAuth } from '@/features/auth/useAuth';
import { ReportSheet } from '@/features/safety/ReportSheet';
import '@/i18n';
import { identify } from '@/lib/analytics';
import { initMonitoring, reportError } from '@/lib/monitoring';
import { ErrorScreen } from '@/components/ErrorScreen';

initMonitoring();
void SplashScreen.preventAutoHideAsync();

/** expo-router renders this when a screen throws. */
export function ErrorBoundary({ error, retry }: { error: Error; retry: () => Promise<void> }) {
  useEffect(() => reportError(error), [error]);
  return <ErrorScreen error={error} retry={() => void retry()} />;
}

export default function RootLayout() {
  const [loaded, error] = useFonts({
    Sora_600SemiBold, Sora_700Bold, Inter_400Regular, Inter_500Medium, Inter_600SemiBold,
    NotoNastaliqUrdu_400Regular, NotoNastaliqUrdu_700Bold,
  });
  useEffect(() => {
    if (loaded || error) void SplashScreen.hideAsync();
  }, [loaded, error]);
  const init = useAuth((s) => s.init);
  useEffect(() => init(), [init]);
  const uid = useAuth((s) => s.session?.user.id);
  useEffect(() => void identify(uid ?? null), [uid]);
  if (!loaded && !error) return null;
  return (
    <AppProviders>
      <AuthGate>
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg }, animation: 'fade_from_bottom', animationDuration: 250 }} />
      <ReportSheet />
      </AuthGate>
    </AppProviders>
  );
}
