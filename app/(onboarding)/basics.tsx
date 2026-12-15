import React, { useMemo } from 'react';
import { Controller } from 'react-hook-form';
import { Pressable, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { OnboardingLayout } from '@/features/onboarding/OnboardingLayout';
import { FormField } from '@/components/ui/FormField';
import { SelectField } from '@/components/ui/SelectField';
import { ChipGroup } from '@/components/ui/ChipGroup';
import { Avatar } from '@/components/ui/Avatar';
import { AVATAR_KEYS, DEFAULT_AVATAR } from '@/components/ui/avatars';
import { Text } from '@/components/ui/Text';
import { Banner } from '@/components/ui/Banner';
import { StateView } from '@/components/StateView';
import { useAppForm } from '@/lib/form/useAppForm';
import { basicsSchema, type BasicsValues } from '@/features/onboarding/schemas';
import { useOnboarding } from '@/features/onboarding/useOnboarding';
import { useCities } from '@/features/onboarding/queries';
import { LANGUAGES } from '@/features/onboarding/questions';
import { t } from '@/i18n';
import { spacing } from '@/theme/spacing';
import { colors } from '@/theme/colors';

export default function Basics() {
  const router = useRouter();
  const data = useOnboarding((s) => s.data);
  const hydrated = useOnboarding((s) => s.hydrated);
  const save = useOnboarding((s) => s.save);
  const cities = useCities();
  const form = useAppForm<BasicsValues>(basicsSchema, {
    values: {
      firstName: data.firstName ?? '', cityId: data.cityId ?? '', languages: data.languages ?? ['en'], pronouns: data.pronouns ?? '',
      gender: (data.gender ?? undefined) as never, avatarKey: data.avatarKey ?? DEFAULT_AVATAR,
    },
    resetOptions: { keepDirtyValues: true },
  });
  const cityId = form.watch('cityId');
  const city = cities.data?.find((c) => c.id === cityId);
  const options = useMemo(() => (cities.data ?? []).map((c) => ({ value: c.id, label: c.name, hint: c.country })), [cities.data]);

  const next = form.handleSubmit(async (v) => {
    void save({ firstName: v.firstName, cityId: v.cityId, languages: v.languages, pronouns: v.pronouns, gender: v.gender, avatarKey: v.avatarKey }, 1);
    router.push('/(onboarding)/circle-type');
  });

  return (
    <OnboardingLayout step={0} title={t('onb.basicsTitle')} subtitle={t('onb.basicsSub')} onNext={next} testID="screen-onb-basics">
      <StateView loading={cities.isLoading || !hydrated} error={cities.error} onRetry={() => void cities.refetch()}>
        <FormField control={form.control} name="firstName" label={t('forms.firstName.label')} placeholder={t('forms.firstName.placeholder')} helper={t('forms.firstName.helper')} icon="name" autoCapitalize="words" returnKeyType="next" />
        <FormField control={form.control} name="cityId" component={SelectField} options={options} label={t('forms.city.label')} placeholder={t('forms.city.placeholder')} helper={t('forms.city.helper')} sheetTitle={t('forms.city.label')} searchPlaceholder={t('forms.city.placeholder')} />
        {city && !city.is_open ? <Banner tone="info" message={t('onb.closedCity', { city: city.name })} /> : null}
        <Controller control={form.control} name="languages" render={({ field, fieldState }) => (
          <ChipGroup label={t('onb.languages')} options={LANGUAGES} value={field.value} onChangeValue={field.onChange} max={LANGUAGES.length} error={fieldState.error?.message} testID="chips-languages" />
        )} />
        <Controller control={form.control} name="gender" render={({ field, fieldState }) => (
          <ChipGroup
            label={t('onb.gender')}
            options={[{ value: 'woman', label: t('onb.woman') }, { value: 'man', label: t('onb.man') }, { value: 'non_binary', label: t('onb.nonBinary') }, { value: 'prefer_not', label: t('onb.preferNot') }]}
            value={field.value ? [field.value] : []}
            onChangeValue={(v) => field.onChange(v[v.length - 1] as never)}
            max={4}
            error={fieldState.error?.message}
            testID="chips-gender"
          />
        )} />
        <FormField control={form.control} name="pronouns" label={`${t('onb.pronouns')} (${t('common.optional')})`} placeholder={t('onb.pronounsPlaceholder')} icon="name" />
        <Text variant="label" color="textSecondary">{t('onb.avatarTitle')}</Text>
        <Text variant="caption" color="textMuted" style={{ marginTop: -spacing.sm }}>{t('onb.avatarSub')}</Text>
        <Controller control={form.control} name="avatarKey" render={({ field }) => (
          <View style={styles.grid}>
            {AVATAR_KEYS.map((k) => (
              <Pressable key={k} accessibilityRole="radio" accessibilityState={{ selected: field.value === k }} accessibilityLabel={`${t('profile.avatar')} ${k.slice(1)}`} onPress={() => field.onChange(k)} style={[styles.cell, field.value === k && styles.cellOn]} testID={`avatar-${k}`}>
                <Avatar avatarKey={k} size={56} />
              </Pressable>
            ))}
          </View>
        )} />
      </StateView>
    </OnboardingLayout>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md },
  cell: { padding: 4, borderRadius: 40, borderWidth: 2, borderColor: 'transparent' },
  cellOn: { borderColor: colors.primary },
});
