import { useCallback, useEffect, useRef, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useAuth } from '@/features/auth/useAuth';

export const draftKey = (userId: string, step: string) => `tb.draft.${userId}.${step}`;

/**
 * Keeps unsaved answers on the device so closing the app doesn't lose them. `restore` runs once if a draft
 * exists; call `clear` after the server has saved the step.
 */
export function useDraft<T>(step: string, value: T, restore: (draft: T) => void) {
  const userId = useAuth((s) => s.session?.user.id ?? 'anon');
  const key = draftKey(userId, step);
  const json = JSON.stringify(value);
  const [first] = useState(json);
  const [loaded, setLoaded] = useState(false);
  const restoreRef = useRef(restore);
  const stopped = useRef(false);

  useEffect(() => {
    restoreRef.current = restore;
  });

  useEffect(() => {
    let alive = true;
    void AsyncStorage.getItem(key).then((saved) => {
      if (!alive) return;
      if (saved) restoreRef.current(JSON.parse(saved) as T);
      setLoaded(true);
    });
    return () => {
      alive = false;
    };
  }, [key]);

  useEffect(() => {
    if (!loaded || stopped.current || json === first) return undefined;
    const id = setTimeout(() => void AsyncStorage.setItem(key, json), 400);
    return () => clearTimeout(id);
  }, [json, first, loaded, key]);

  return useCallback(async () => {
    stopped.current = true;
    await AsyncStorage.removeItem(key);
  }, [key]);
}
