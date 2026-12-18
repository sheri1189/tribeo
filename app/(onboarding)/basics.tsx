import React, { useEffect, useState } from 'react';
import { Controller, useWatch } from 'react-hook-form';
import { OnboardingLayout, useStepNav } from '@/features/onboarding/OnboardingLayout';
import { call, refreshOnboarding, type MyOnboarding } from '@/features/onboarding/api';
import { basicsSchema, GENDERS, RELATIONSHIPS, USERNAME_RE, optionsFor, type BasicsValues } from '@/features/onboarding/model';
import { useDraft } from '@/features/onboarding/useDraft';
import { useRegisterSubmit, useStepSubmit, type StepApi } from '@/features/onboarding/useStepSubmit';
import { Button } from '@/components/ui/Button';
import { DatePickerField } from '@/components/ui/DatePickerField';
import { FormField } from '@/components/ui/FormField';
import { SelectField } from '@/components/ui/SelectField';
import { Switch } from '@/components/ui/Switch';
import { TextArea } from '@/components/ui/TextArea';
import { toast } from '@/components/ui/Toast';
import { useAppForm } from '@/lib/form/useAppForm';
import { useFormChain } from '@/lib/form/useFormChain';
import { supabase } from '@/lib/supabase';
import { t } from '@/i18n';

const FIELDS = ['first_name', 'last_name', 'username', 'date_of_birth', 'gender', 'pronouns', 'bio', 'occupation', 'education', 'relationship_status', 'hometown'] as const;

const initial = ({ profile: p, date_of_birth }: MyOnboarding): BasicsValues => ({
  first_name: p.first_name ?? '', last_name: p.last_name ?? '', username: p.username ?? '', date_of_birth: date_of_birth ?? '',
  gender: p.gender ?? '', pronouns: p.pronouns ?? '', bio: p.bio ?? '', occupation: p.occupation ?? '', education: p.education ?? '',
  relationship_status: p.relationship_status ?? '', show_relationship: p.show_relationship, hometown: p.hometown ?? '',
});

type Availability = { name: string; free: boolean } | null;

function BasicsForm({ data, api }: { data: MyOnboarding; api: StepApi }) {
  const nav = useStepNav('basics');
  const form = useAppForm<BasicsValues>(basicsSchema, { defaultValues: initial(data) });
  const values = useWatch({ control: form.control }) as BasicsValues;
  const clearDraft = useDraft('basics', values, (d) => form.reset(d, { keepDefaultValues: true }));
  const chain = useFormChain(FIELDS);

  const username = (values.username ?? '').trim().toLowerCase();
  const [checked, setChecked] = useState<Availability>(null);
  const checkable = USERNAME_RE.test(username) && username !== data.profile.username;
  useEffect(() => {
    if (!checkable) return undefined;
    let alive = true;
    const id = setTimeout(async () => {
      const { data: free, error } = await supabase.rpc('check_username', { p_username: username });
      if (alive && !error) setChecked({ name: username, free: !!free });
    }, 400);
    return () => {
      alive = false;
      clearTimeout(id);
    };
  }, [username, checkable]);
  const result = checkable && checked?.name === username ? checked : null;
  const checking = checkable && !result;

  const submit = form.handleSubmit(async (v) => {
    api.setBusy(true);
    const r = await call('save_basics', { p: v });
    if (r.ok) {
      await clearDraft();
      await refreshOnboarding();
      nav.next();
    } else if (r.field && (FIELDS as readonly string[]).includes(r.field)) {
      form.setError(r.field as (typeof FIELDS)[number], { message: r.message }, { shouldFocus: true });
      api.invalid();
    } else toast.error(r.message);
    api.setBusy(false);
  }, () => {
    chain.onInvalid();
    api.invalid();
  });

  useRegisterSubmit(api, () => void submit());

  const text = (name: 'first_name' | 'last_name' | 'pronouns' | 'occupation' | 'education' | 'hometown', key: string, optional = false) => ({
    name,
    label: optional ? t('common.optional', { label: t(`forms.${key}.label`) }) : t('common.required', { label: t(`forms.${key}.label`) }),
    placeholder: t(`forms.${key}.placeholder`),
  });

  return (
    <>
      <FormField control={form.control} {...text('first_name', 'firstName')} helper={t('forms.firstName.helper')} icon="name" autoCapitalize="words" autoComplete="given-name" textContentType="givenName" {...chain.props('first_name')} />
      <FormField control={form.control} {...text('last_name', 'lastName')} icon="name" autoCapitalize="words" autoComplete="family-name" textContentType="familyName" {...chain.props('last_name')} />
      <FormField
        control={form.control}
        name="username"
        label={t('common.required', { label: t('forms.username.label') })}
        placeholder={t('forms.username.placeholder')}
        helper={result?.free ? t('forms.username.free') : result ? t('forms.username.taken') : t('forms.username.helper')}
        icon={result && !result.free ? 'error' : 'userCheck'}
        loading={checking}
        success={!!result?.free}
        autoCapitalize="none"
        autoCorrect={false}
        normalize={(v) => v.trim().toLowerCase()}
        {...chain.props('username')}
      />
      <Controller
        control={form.control}
        name="date_of_birth"
        render={({ field, fieldState }) => (
          <DatePickerField label={t('common.required', { label: t('forms.dob.label') })} value={field.value} onChangeValue={field.onChange} onBlur={field.onBlur} error={fieldState.error?.message} />
        )}
      />
      <Controller
        control={form.control}
        name="gender"
        render={({ field, fieldState }) => (
          <SelectField testID="field-gender" searchable={false} icon="users" label={t('common.required', { label: t('forms.gender.label') })} placeholder={t('forms.gender.placeholder')} helper={t('forms.gender.helper')} options={optionsFor('gender', GENDERS)} value={field.value} onChangeValue={field.onChange} onBlur={field.onBlur} error={fieldState.error?.message} />
        )}
      />
      <FormField control={form.control} {...text('pronouns', 'pronouns', true)} icon="quote" autoCapitalize="none" {...chain.props('pronouns')} />
      <Controller
        control={form.control}
        name="bio"
        render={({ field, fieldState }) => (
          <TextArea testID="field-bio" maxLength={280} icon="edit" label={t('common.optional', { label: t('forms.bio.label') })} placeholder={t('forms.bio.placeholder')} helper={t('forms.bio.helper')} value={field.value} onChangeValue={field.onChange} onBlur={field.onBlur} error={fieldState.error?.message} />
        )}
      />
      <FormField control={form.control} {...text('occupation', 'occupation', true)} icon="card" {...chain.props('occupation')} />
      <FormField control={form.control} {...text('education', 'education', true)} icon="memoryBook" {...chain.props('education')} />
      <Controller
        control={form.control}
        name="relationship_status"
        render={({ field }) => (
          <SelectField testID="field-relationship" searchable={false} icon="heart" label={t('common.optional', { label: t('forms.relationship.label') })} placeholder={t('forms.relationship.placeholder')} options={optionsFor('relationship', RELATIONSHIPS)} value={field.value} onChangeValue={field.onChange} />
        )}
      />
      <Controller
        control={form.control}
        name="show_relationship"
        render={({ field }) => <Switch testID="switch-relationship" label={t('forms.relationship.visible')} value={field.value} onChange={field.onChange} />}
      />
      <FormField control={form.control} {...text('hometown', 'hometown', true)} icon="home" {...chain.props('hometown')} />
    </>
  );
}

export default function Basics() {
  const { busy, errorSignal, api, submit } = useStepSubmit();
  return (
    <OnboardingLayout
      step="basics"
      title={t('onboarding.basics.title')}
      subtitle={t('onboarding.basics.sub')}
      errorSignal={errorSignal}
      footer={() => <Button title={t('common.next')} trailingIcon="chevronRight" loading={busy} onPress={submit} testID="btn-submit" />}
    >
      {(data) => <BasicsForm data={data} api={api} />}
    </OnboardingLayout>
  );
}
