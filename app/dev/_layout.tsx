import React from 'react';
import { Redirect, Stack } from 'expo-router';
import { devToolsEnabled } from '@/lib/env';

export default function DevLayout() {
  if (!devToolsEnabled()) return <Redirect href="/" />;
  return <Stack screenOptions={{ headerShown: false }} />;
}
