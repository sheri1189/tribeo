import React from 'react';
import { View } from 'react-native';
import { colors } from '@/theme/colors';

/** The AuthGate in the root layout redirects from here to the right place. */
export default function Index() {
  return <View style={{ flex: 1, backgroundColor: colors.bg }} />;
}
