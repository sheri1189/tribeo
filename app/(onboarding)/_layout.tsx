import React from 'react';
import { Stack } from 'expo-router';
import { colors } from '@/theme/colors';

export default function OnboardingStack() {
  return <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg }, animation: 'fade' }} />;
}
