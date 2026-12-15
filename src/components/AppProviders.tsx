import React, { useEffect, useState } from 'react';
import { View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { QueryClientProvider } from '@tanstack/react-query';
import { colors } from '@/theme/colors';
import { useLanguage } from '@/i18n';
import { queryClient } from '@/lib/query/client';
import { DialogHost } from './ui/Dialog';
import { ToastHost } from './ui/Toast';

export function AppProviders({ children }: { children: React.ReactNode }) {
  const isRTL = useLanguage((s) => s.isRTL);
  const hydrate = useLanguage((s) => s.hydrate);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    void hydrate().finally(() => setReady(true));
  }, [hydrate]);
  if (!ready) return <View style={{ flex: 1, backgroundColor: colors.bg }} />;
  return (
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: colors.bg }}>
      <SafeAreaProvider>
        <QueryClientProvider client={queryClient}>
          <View style={{ flex: 1, backgroundColor: colors.bg, direction: isRTL ? 'rtl' : 'ltr' }}>
            {children}
            <ToastHost />
            <DialogHost />
          </View>
        </QueryClientProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
