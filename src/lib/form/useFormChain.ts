import { useCallback, useRef } from 'react';
import type { TextInputRef } from '@/lib/refs';
import type { FieldErrors, FieldValues } from 'react-hook-form';
import { haptics } from '@/lib/haptics';

/**
 * Return-key chain (Section 8.5): `next` focuses the next field via refs, the last field is `done`.
 * Spread `chain.props('email')` onto a FormField.
 */
export function useFormChain<K extends string>(order: readonly K[], onDone?: () => void) {
  const refs = useRef<Partial<Record<K, TextInputRef | null>>>({});

  // One ref callback per field for the life of the form (a new one each render would blur the focused input).
  const setters = useRef<Partial<Record<K, (r: TextInputRef | null) => void>>>({});
  const setterFor = useCallback((k: K) => (setters.current[k] ??= (r) => {
    refs.current[k] = r;
  }), []);

  const focus = useCallback((k: K) => refs.current[k]?.focus(), []);

  const props = useCallback(
    (k: K) => {
      const idx = order.indexOf(k);
      const last = idx === order.length - 1;
      return {
        inputRef: setterFor(k),
        returnKeyType: (last ? 'done' : 'next') as 'done' | 'next',
        onSubmitEditing: () => {
          if (last) onDone?.();
          else focus(order[idx + 1] as K);
        },
      };
    },
    [order, onDone, focus, setterFor],
  );

  /** Focus first invalid field + warning haptic (Section 8.5). Pass as handleSubmit's 2nd arg. */
  const onInvalid = useCallback(
    (errors: FieldErrors<FieldValues>) => {
      haptics.warning();
      const first = order.find((k) => (errors as Record<string, unknown>)[k]);
      if (first) focus(first);
    },
    [order, focus],
  );

  return { props, focus, onInvalid };
}
