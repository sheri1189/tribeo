import { useForm, type FieldValues, type UseFormProps } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import type { ZodType } from 'zod';

/**
 * react-hook-form + zod. `onTouched`: validate on blur first, then on every change (Section 8.5).
 * Typed values are preserved across errors; the form is never reset on failure.
 */
export function useAppForm<T extends FieldValues>(schema: ZodType<T, T>, options?: UseFormProps<T>) {
  return useForm<T>({
    // @hookform/resolvers' zod typing is stricter than the schema generics here; the schema is the source of truth.
    resolver: zodResolver(schema as never) as never,
    mode: 'onTouched',
    reValidateMode: 'onChange',
    ...options,
  });
}
