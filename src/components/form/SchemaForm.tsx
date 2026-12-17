import React, { useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Switch } from '@/components/ui/Switch';
import { TextArea } from '@/components/ui/TextArea';
import { TextField } from '@/components/ui/TextField';
import { SelectField } from '@/components/ui/SelectField';
import { toast } from '@/components/ui/Toast';
import type { IconName } from '@/components/ui/Icon';
import { ChipSelect } from '@/features/onboarding/ChipSelect';
import { haptics } from '@/lib/haptics';
import type { CallResult } from '@/lib/rpc';
import { t } from '@/i18n';
import { WhenField } from './WhenField';
import { PlaceField, type Place } from './PlaceField';
import { ImageField } from './ImageField';
import type { Bucket } from '@/lib/storage';

export type Option = { value: string; label: string };

export type Field = {
  name: string;
  label: string;
  type?: 'text' | 'area' | 'number' | 'select' | 'chips' | 'switch' | 'date' | 'time' | 'place' | 'image';
  /** Where an image field uploads to. */
  bucket?: Bucket;
  aspect?: [number, number];
  placeholder?: string;
  helper?: string;
  icon?: IconName;
  required?: boolean;
  /** Text: minimum/maximum length. Number: minimum/maximum value. Chips: maximum picks is `max`. */
  min?: number;
  max?: number;
  options?: Option[] | ((values: Values) => Option[]);
  visible?: (values: Values) => boolean;
};

export type Values = Record<string, unknown>;
export type Errors = Record<string, string | undefined>;

const blank = (f: Field): unknown => (f.type === 'switch' ? false : f.type === 'chips' ? [] : f.type === 'place' ? null : '');

export function initialValues(fields: Field[], given: Values = {}): Values {
  return Object.fromEntries(fields.map((f) => [f.name, given[f.name] ?? blank(f)]));
}

/** The rules every form shares: required, length and number range. Hidden fields are not checked. */
export function validate(fields: Field[], values: Values): Errors {
  const errors: Errors = {};
  for (const f of fields) {
    if (f.visible && !f.visible(values)) continue;
    const v = values[f.name];
    const empty = v === null || v === undefined || (typeof v === 'string' && !v.trim()) || (Array.isArray(v) && !v.length);
    if (empty) {
      if (f.required) errors[f.name] = t('forms.required');
    } else if (f.type === 'number') {
      const n = Number(v);
      if (!Number.isFinite(n) || n < (f.min ?? 0) || (f.max !== undefined && n > f.max)) errors[f.name] = t('forms.range', { min: f.min ?? 0, max: f.max ?? '' });
    } else if (typeof v === 'string' && (!f.type || f.type === 'text' || f.type === 'area')) {
      if (f.min && v.trim().length < f.min) errors[f.name] = t('forms.tooShort', { n: f.min });
      else if (f.max && v.length > f.max) errors[f.name] = t('forms.tooLong', { n: f.max });
    }
  }
  return errors;
}

export type SchemaFormProps = {
  fields: Field[];
  initial?: Values;
  submitLabel: string;
  submitIcon?: IconName;
  /** Extra cross-field rules. */
  check?: (values: Values) => Errors;
  onSubmit: (values: Values) => Promise<CallResult | void>;
  /** Called when a submit fails validation so the screen can scroll to the error. */
  onInvalid?: () => void;
  testID?: string;
  /** Other buttons under the form; they get the current values without validation. */
  secondary?: { title: string; icon: IconName; testID: string; onPress: (values: Values, reset: () => void) => void | Promise<void> }[];
};

export function SchemaForm({ fields, initial, submitLabel, submitIcon = 'check', check, onSubmit, onInvalid, testID = 'btn-submit', secondary }: SchemaFormProps) {
  const [values, setValues] = useState(() => initialValues(fields, initial));
  const [errors, setErrors] = useState<Errors>({});
  const [busy, setBusy] = useState(false);
  const set = (name: string, v: unknown) => {
    setValues((all) => ({ ...all, [name]: v }));
    setErrors((all) => ({ ...all, [name]: undefined }));
  };

  const invalid = (next: Errors) => {
    setErrors(next);
    haptics.warning();
    onInvalid?.();
  };
  const submit = async () => {
    const found = { ...validate(fields, values), ...check?.(values) };
    if (Object.values(found).some(Boolean)) return invalid(found);
    setBusy(true);
    const r = await onSubmit(values);
    setBusy(false);
    if (r && !r.ok) {
      if (r.field && fields.some((f) => f.name === r.field)) invalid({ [r.field]: r.message });
      else toast.error(r.message);
    }
  };

  const render = (f: Field) => {
    if (f.visible && !f.visible(values)) return null;
    const label = f.type === 'switch' ? f.label : f.required ? t('common.required', { label: f.label }) : t('common.optional', { label: f.label });
    const options = typeof f.options === 'function' ? f.options(values) : (f.options ?? []);
    const shared = { key: f.name, testID: `field-${f.name}`, label, error: errors[f.name] };
    const text = String(values[f.name] ?? '');
    switch (f.type) {
      case 'area':
        return <TextArea {...shared} icon={f.icon ?? 'edit'} maxLength={f.max ?? 500} placeholder={f.placeholder} helper={f.helper} value={text} onChangeValue={(v) => set(f.name, v)} />;
      case 'select':
        return <SelectField {...shared} icon={f.icon ?? 'layers'} searchable={options.length > 8} placeholder={f.placeholder ?? t('forms.relationship.placeholder')} helper={f.helper} options={options} value={text} onChangeValue={(v) => set(f.name, v)} />;
      case 'chips':
        return <ChipSelect {...shared} options={options} value={values[f.name] as string[]} onChange={(v) => set(f.name, f.max ? v.slice(0, f.max) : v)} />;
      case 'switch':
        return <Switch key={f.name} testID={`field-${f.name}`} label={label} description={f.helper} value={!!values[f.name]} onChange={(v) => set(f.name, v)} />;
      case 'date':
      case 'time':
        return <WhenField {...shared} mode={f.type} placeholder={f.placeholder} value={text} onChangeValue={(v) => set(f.name, v)} />;
      case 'place':
        return <PlaceField {...shared} value={values[f.name] as Place} onChangeValue={(v) => set(f.name, v)} />;
      case 'image':
        return <ImageField {...shared} bucket={f.bucket ?? 'photos'} aspect={f.aspect} value={text} onChangeValue={(v) => set(f.name, v)} />;
      default:
        return (
          <TextField {...shared} icon={f.icon ?? 'edit'} placeholder={f.placeholder} helper={f.helper} keyboardType={f.type === 'number' ? 'decimal-pad' : 'default'}
            maxLength={f.type === 'number' ? 9 : f.max} value={text} onChangeValue={(v) => set(f.name, v)} />
        );
    }
  };

  return (
    <>
      {fields.map(render)}
      <Button title={submitLabel} leadingIcon={submitIcon} loading={busy} onPress={() => void submit()} testID={testID} />
      {secondary?.map((a) => (
        <Button key={a.testID} title={a.title} leadingIcon={a.icon} variant="secondary" testID={a.testID}
          onPress={() => void a.onPress(values, () => { setValues(initialValues(fields)); setErrors({}); })} />
      ))}
    </>
  );
}
