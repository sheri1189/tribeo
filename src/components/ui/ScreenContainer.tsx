import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef } from 'react';
import {
  Keyboard, KeyboardAvoidingView, Platform, RefreshControl, ScrollView, StyleSheet, View, type StyleProp, type ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { colors, isDark } from '@/theme/colors';
import type { ScrollViewRef, ViewRef } from '@/lib/refs';
import { layout } from '@/theme/spacing';

type ScrollCtx = {
  ensureVisible: (node: ViewRef | null) => void;
  /** Fields that currently show an error; returns the un-register function. */
  registerError: (node: ViewRef) => () => void;
};
const ScrollContext = createContext<ScrollCtx>({ ensureVisible: () => undefined, registerError: () => () => undefined });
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
  /** Increment after a failed submit to scroll to the first field showing an error. */
  errorSignal?: number;
};

export function ScreenContainer({
  children, scroll = true, padded = true, refreshing, onRefresh, footer, contentStyle, edges, testID, errorSignal,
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
  const errors = useRef(new Set<ViewRef>());
  const registerError = useCallback((node: ViewRef) => {
    const set = errors.current;
    set.add(node);
    return () => void set.delete(node);
  }, []);
  useEffect(() => {
    if (!errorSignal) return undefined;
    // Wait a moment so the error texts from this submit are on screen.
    const id = setTimeout(() => {
      const sv = scrollRef.current;
      const inner = sv?.getInnerViewRef?.();
      if (!sv || !inner) return;
      let top = Infinity;
      for (const node of errors.current) {
        try {
          node.measureLayout(inner as never, (_x: number, y: number) => {
            if (y < top) {
              top = y;
              sv.scrollTo({ y: Math.max(0, y - 24), animated: true });
            }
          }, () => undefined);
        } catch {
          /* measuring is best-effort */
        }
      }
    }, 120);
    return () => clearTimeout(id);
  }, [errorSignal]);
  const ctx = useMemo(() => ({ ensureVisible, registerError }), [ensureVisible, registerError]);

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
  footer: { paddingHorizontal: layout.screenPadding, paddingTop: 12, backgroundColor: colors.bgSoft, borderTopWidth: 1, borderTopColor: colors.border, gap: 8 },
});
