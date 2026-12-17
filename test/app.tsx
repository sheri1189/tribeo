import React from 'react';
import { render } from '@testing-library/react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { supabase } from '@/lib/supabase';

/** Renders a screen with the providers it needs. */
export const show = (node: React.ReactElement) =>
  render(
    <GestureHandlerRootView>
    <SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 390, height: 800 }, insets: { top: 0, bottom: 0, left: 0, right: 0 } }}>
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } })}>{node}</QueryClientProvider>
    </SafeAreaProvider>
    </GestureHandlerRootView>,
  );

/** Answers server calls by function name and records them. */
export function mockRpc(answers: Record<string, unknown> = {}) {
  const calls: { fn: string; args: Record<string, unknown> }[] = [];
  jest.spyOn(supabase, 'rpc').mockImplementation(((fn: string, args: Record<string, unknown>) => {
    calls.push({ fn, args });
    return Promise.resolve({ data: answers[fn] ?? null, error: null });
  }) as never);
  return { calls, names: () => calls.map((c) => c.fn) };
}
