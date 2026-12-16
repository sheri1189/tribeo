import React, { createContext, useCallback, useContext, useMemo, useRef } from 'react';
import {
  Keyboard, KeyboardAvoidingView, Platform, RefreshControl, ScrollView, StyleSheet, View, type StyleProp, type ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { colors, isDark } from '@/theme/colors';
import type { ScrollViewRef, ViewRef } from '@/lib/refs';
import { layout } from '@/theme/spacing';

type ScrollCtx = { ensureVisible: (node: ViewRef | null) => void };
const ScrollContext = createContext<ScrollCtx>({ ensureVisible: () => undefined });
export const useScrollIntoView = () => useContext(ScrollContext);

export type ScreenContainerProps = {
  children: React.ReactNode;
  scroll?: boolean;
  padded?: boolean;
  refreshing?: boolean;
  onRefresh?: () => void;
  /** Sticky footer rendered above the keyboard (e.g. primary CTA). */
  footer?: React.ReactNode;
  contentStyle?: StyleProp<ViewStyle>;
  edges?: { top?: boolean; bottom?: boolean };
  testID?: string;
};

export function ScreenContainer({
  children, scroll = true, padded = true, refreshing, onRefresh, footer, contentStyle, edges, testID,
}: ScreenContainerProps) {
  const insets = useSafeAreaInsets();
  const scrollRef = useRef<ScrollViewRef>(null);
  const top = edges?.top === false ? 0 : insets.top;
  const bottom = edges?.bottom === false ? 0 : insets.bottom;

  const ensureVisible = useCallback((node: ViewRef | null) => {
    // Android scrolls the focused input into view itself; scrolling again made the form jump.
    if (Platform.OS !== 'ios') return;
    const sv = scrollRef.current;
    const inner = sv?.getInnerViewRef?.();
    if (!node || !sv || !inner) return;
    try {
      node.measureLayout(inner as never, (_x: number, y: number) => sv.scrollTo({ y: Math.max(0, y - 120), animated: true }), () => undefined);
    } catch {
      /* measuring is best-effort */
    }
  }, []);
  const ctx = useMemo(() => ({ ensureVisible }), [ensureVisible]);

  const body = scroll ? (
    <ScrollView
      ref={scrollRef}
      testID="screen-scroll"
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'none'}
      showsVerticalScrollIndicator={false}
      contentContainerStyle={[padded && styles.padded, { paddingBottom: footer ? 16 : bottom + 24 }, contentStyle]}
      refreshControl={onRefresh ? <RefreshControl refreshing={!!refreshing} onRefresh={onRefresh} tintColor={colors.primary} colors={[colors.primary]} progressBackgroundColor={colors.surfaceRaised} /> : undefined}
    >
      {children}
    </ScrollView>
  ) : (
    <View style={[styles.flex, padded && styles.padded, contentStyle]}>{children}</View>
  );

  return (
    <ScrollContext.Provider value={ctx}>
      <KeyboardAvoidingView style={[styles.root, { paddingTop: top }]} behavior="padding" testID={testID}>
        <StatusBar style={isDark ? 'light' : 'dark'} />
        <View style={styles.flex} onTouchStart={undefined}>
          {body}
        </View>
        {footer ? <View style={[styles.footer, { paddingBottom: bottom + 12 }]}>{footer}</View> : null}
      </KeyboardAvoidingView>
    </ScrollContext.Provider>
  );
}

export const dismissKeyboard = () => Keyboard.dismiss();

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  flex: { flex: 1 },
  padded: { paddingHorizontal: layout.screenPadding, paddingTop: 12, gap: layout.sectionGap },
  footer: { paddingHorizontal: layout.screenPadding, paddingTop: 12, backgroundColor: colors.bgElevated, borderTopWidth: 1, borderTopColor: colors.border, gap: 8 },
});
