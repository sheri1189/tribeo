import React, { useEffect } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, { FadeInUp, FadeOutUp } from 'react-native-reanimated';
import { create } from 'zustand';
import { colors, type ColorToken } from '@/theme/colors';
import { radius } from '@/theme/spacing';
import { haptics } from '@/lib/haptics';
import { t } from '@/i18n';
import { Icon, type IconName } from './Icon';
import { Text } from './Text';

export type ToastType = 'success' | 'info' | 'error' | 'warning';
type ToastItem = { id: number; type: ToastType; message: string };
type ToastState = { items: ToastItem[]; push: (type: ToastType, message: string) => void; dismiss: (id: number) => void };

let counter = 0;
export const useToastStore = create<ToastState>((set) => ({
  items: [],
  push: (type, message) => set((s) => ({ items: [...s.items.slice(-2), { id: ++counter, type, message }] })),
  dismiss: (id) => set((s) => ({ items: s.items.filter((i) => i.id !== id) })),
}));

/** Imperative API usable outside React (query error handlers, etc.). */
export const toast = {
  success: (m: string) => {
    haptics.success();
    useToastStore.getState().push('success', m);
  },
  info: (m: string) => useToastStore.getState().push('info', m),
  warning: (m: string) => {
    haptics.warning();
    useToastStore.getState().push('warning', m);
  },
  error: (m: string) => {
    haptics.error();
    useToastStore.getState().push('error', m);
  },
};

const META: Record<ToastType, { icon: IconName; color: ColorToken }> = {
  success: { icon: 'success', color: 'success' },
  info: { icon: 'info', color: 'secondary' },
  warning: { icon: 'warning', color: 'warning' },
  error: { icon: 'error', color: 'danger' },
};

function ToastView({ item }: { item: ToastItem }) {
  const dismiss = useToastStore((s) => s.dismiss);
  useEffect(() => {
    const timer = setTimeout(() => dismiss(item.id), 3000);
    return () => clearTimeout(timer);
  }, [item.id, dismiss]);
  const meta = META[item.type];
  return (
    <Animated.View entering={FadeInUp.duration(200)} exiting={FadeOutUp.duration(150)}>
      <Pressable
        accessibilityRole="alert"
        accessibilityLabel={item.message}
        accessibilityHint={t('a11y.dismissToast')}
        onPress={() => dismiss(item.id)}
        style={[styles.toast, { borderColor: colors[meta.color] }]}
      >
        <Icon name={meta.icon} color={meta.color} size={20} />
        <Text variant="bodySmall" style={styles.msg}>
          {item.message}
        </Text>
      </Pressable>
    </Animated.View>
  );
}

export function ToastHost() {
  const items = useToastStore((s) => s.items);
  const insets = useSafeAreaInsets();
  return (
    <View pointerEvents="box-none" style={[styles.host, { top: insets.top + 8 }]}>
      {items.map((i) => (
        <ToastView key={i.id} item={i} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  host: { position: 'absolute', left: 16, right: 16, gap: 8, zIndex: 1000 },
  toast: {
    flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: colors.surfaceRaised,
    borderWidth: 1, borderRadius: radius.button, paddingVertical: 12, paddingHorizontal: 14, minHeight: 48,
  },
  msg: { flex: 1 },
});
