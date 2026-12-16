import { useCallback, useRef } from 'react';
import type { TextInputRef } from '@/lib/refs';
import { haptics } from '@/lib/haptics';

/**
 * Field wiring for forms. Focus is never moved for the user: the keyboard shows `done` on every field
 * and closes it (DECISIONS.md overrides the Section 8.5 return-key chain).
 */
export function useFormChain<K extends string>(order: readonly K[], onDone?: () => void) {
  const refs = useRef<Partial<Record<K, TextInputRef | null>>>({});

  // One ref callback per field for the life of the form (a new one each render would blur the focused input).
  const setters = useRef<Partial<Record<K, (r: TextInputRef | null) => void>>>({});
  const setterFor = useCallback((k: K) => (setters.current[k] ??= (r) => {
    refs.current[k] = r;
  }), []);

  const props = useCallback(
    (k: K) => ({
      inputRef: setterFor(k),
      returnKeyType: 'done' as const,
      onSubmitEditing: k === order[order.length - 1] ? onDone : undefined,
    }),
    [order, onDone, setterFor],
  );

  /** Warning haptic when submit fails validation. Pass as handleSubmit's 2nd arg. */
  const onInvalid = useCallback(() => haptics.warning(), []);

  return { props, onInvalid };
}
