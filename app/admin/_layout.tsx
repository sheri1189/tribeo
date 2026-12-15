import React from 'react';
import { Redirect, Stack } from 'expo-router';
import { colors } from '@/theme/colors';
import { useAuth } from '@/features/auth/useAuth';

/** Staff-only area. Server RPCs re-check `is_staff()`; this only hides the UI from everyone else. */
export default function AdminLayout() {
  const role = useAuth((s) => s.profile?.role);
  if (role !== 'admin' && role !== 'moderator') return <Redirect href="/" />;
  return <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg } }} />;
}
