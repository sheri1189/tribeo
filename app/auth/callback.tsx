import React, { useEffect } from 'react';
import { View } from 'react-native';
import * as Linking from 'expo-linking';
import { useRouter } from 'expo-router';
import { colors } from '@/theme/colors';
import { consumeRecoveryUrl } from '@/features/auth/api';

/** Landing route for email-confirmation / OAuth deep links: establishes the session, then the AuthGate takes over. */
export default function AuthCallback() {
  const url = Linking.useURL();
  const router = useRouter();
  useEffect(() => {
    if (!url) return;
    void consumeRecoveryUrl(url).finally(() => router.replace('/'));
  }, [url, router]);
  return <View style={{ flex: 1, backgroundColor: colors.bg }} />;
}
