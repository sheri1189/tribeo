import { useRootNavigationState } from 'expo-router';

export function useIsRootNavigationReady(): boolean {
  const s = useRootNavigationState();
  return !!s?.key;
}
