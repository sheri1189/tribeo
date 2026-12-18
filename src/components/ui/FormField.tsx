import React from 'react';
import { Controller, type Control, type FieldValues, type Path } from 'react-hook-form';
import type { TextInputRef } from '@/lib/refs';
import { TextField, type FieldComponentProps, type TextFieldProps } from './TextField';

export type TextFieldExtra = Omit<TextFieldProps, keyof FieldComponentProps<string>>;

type Injected = 'value' | 'onChangeValue' | 'error' | 'onBlur' | 'success';

/**
 * Wraps react-hook-form `Controller` and renders any FieldComponent (TextField by default).
 * Server/zod errors from `fieldState.error` become the field's error text; success shows a check once valid.
 */
export function FormField<T extends FieldValues, V = string, E extends object = TextFieldExtra>({
  control, name, component, showSuccess, success, ...rest
}: {
  control: Control<T>;
  name: Path<T>;
  component?: React.ComponentType<FieldComponentProps<V> & E>;
  showSuccess?: boolean;
  success?: boolean;
} & Omit<FieldComponentProps<V> & E, Injected>) {
  const Cmp = (component ?? TextField) as React.ComponentType<FieldComponentProps<V> & E>;
  return (
    <Controller
      control={control}
      name={name}
      render={({ field: { value, onChange, onBlur, ref }, fieldState: { error, isTouched, isDirty } }) => (
        <Cmp
          {...(rest as unknown as FieldComponentProps<V> & E)}
          testID={(rest as { testID?: string }).testID ?? `field-${name}`}
          value={value as V}
          onChangeValue={onChange as (v: V) => void}
          onBlur={onBlur}
          // Lets a failed submit focus the first invalid text field. TextField keeps its own ref stable.
          inputRef={(el: TextInputRef | null) => {
            ref(el);
            (rest as { inputRef?: (r: TextInputRef | null) => void }).inputRef?.(el);
          }}
          error={error?.message}
          success={success !== undefined ? success : showSuccess ? !error && (isTouched || isDirty) && !!value : undefined}
        />
      )}
    />
  );
}
