import React, { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { OnboardingLayout, useStepNav } from '@/features/onboarding/OnboardingLayout';
import { call, refreshOnboarding, useInterestCategories, useInterests, type MyOnboarding } from '@/features/onboarding/api';
import { toggle } from '@/features/onboarding/model';
import { useDraft } from '@/features/onboarding/useDraft';
import { useRegisterSubmit, useStepSubmit, type StepApi } from '@/features/onboarding/useStepSubmit';
import { Button } from '@/components/ui/Button';
import { Chip } from '@/components/ui/Chip';
import { FieldShell } from '@/components/ui/FieldShell';
import { IconButton } from '@/components/ui/IconButton';
import { SearchField } from '@/components/ui/SearchField';
import { StateView } from '@/components/StateView';
import { Text } from '@/components/ui/Text';
import { TextField } from '@/components/ui/TextField';
import { toast } from '@/components/ui/Toast';
import { haptics } from '@/lib/haptics';
import { MAX_INTERESTS, MIN_INTERESTS } from '@/lib/constants';
import { t } from '@/i18n';

const ALL = 'all';

function Step({ data, api }: { data: MyOnboarding; api: StepApi }) {
  const nav = useStepNav('interests');
  const interests = useInterests();
  const categories = useInterestCategories();
  const [ids, setIds] = useState(data.interest_ids);
  const [custom, setCustom] = useState(data.custom_interests);
  const [draft, setDraft] = useState('');
  const [category, setCategory] = useState(ALL);
  const [query, setQuery] = useState('');
  const [error, setError] = useState<string>();
  const clearDraft = useDraft('interests', { ids, custom }, (d) => {
    setIds(d.ids);
    setCustom(d.custom);
  });

  const count = ids.length + custom.length;
  const full = count >= MAX_INTERESTS;
  const visible = useMemo(() => {
    const q = query.toLowerCase();
    return (interests.data ?? []).filter((i) => (q ? i.name.toLowerCase().includes(q) : category === ALL || i.category === category));
  }, [interests.data, query, category]);

  const addCustom = () => {
    const label = draft.trim().slice(0, 40);
    if (label && !full && !custom.some((c) => c.toLowerCase() === label.toLowerCase())) setCustom([...custom, label]);
    setDraft('');
  };

  useRegisterSubmit(api, async () => {
    if (count < MIN_INTERESTS) {
      setError(t('errors.min_interests'));
      haptics.warning();
      return api.invalid();
    }
    api.setBusy(true);
    const r = await call('save_interests', { p_ids: ids, p_custom: custom });
    if (r.ok) {
      await clearDraft();
      await refreshOnboarding();
      nav.next();
    } else toast.error(r.message);
    api.setBusy(false);
  });

  return (
    <StateView loading={interests.isPending || categories.isPending} error={interests.error ?? categories.error} onRetry={() => void Promise.all([interests.refetch(), categories.refetch()])}>
      <SearchField placeholder={t('forms.interestSearch.placeholder')} onSearch={setQuery} />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.tabs} keyboardShouldPersistTaps="handled">
        {[{ slug: ALL, name: t('onboarding.interests.all') }, ...(categories.data ?? [])].map((c) => (
          <Chip key={c.slug} testID={`tab-${c.slug}`} label={c.name} tone={category === c.slug ? 'soft' : 'default'} selected={category === c.slug} onPress={() => setCategory(c.slug)} />
        ))}
      </ScrollView>
      <FieldShell error={count < MIN_INTERESTS ? error : undefined}>
        <Text variant="caption" color={full ? 'warning' : 'textMuted'} testID="interest-count">
          {t('common.selected', { count, max: MAX_INTERESTS })}
        </Text>
        <View style={styles.wrap}>
          {visible.map((i) => (
            <Chip key={i.id} label={i.name} selected={ids.includes(i.id)} disabled={full && !ids.includes(i.id)} onPress={() => setIds(toggle(ids, i.id))} />
          ))}
        </View>
        {visible.length === 0 ? (
          <Text variant="bodySmall" color="textMuted">
            {t('common.noMatches')}
          </Text>
        ) : null}
      </FieldShell>
      {custom.length ? (
        <View style={styles.wrap}>
          {custom.map((c) => (
            <Chip key={c} label={c} selected onPress={() => setCustom(custom.filter((x) => x !== c))} />
          ))}
        </View>
      ) : null}
      <View style={styles.row}>
        <View style={styles.grow}>
          <TextField testID="field-custom-interest" icon="plus" label={t('forms.interestFree.label')} placeholder={t('forms.interestFree.placeholder')} maxLength={40} value={draft} onChangeValue={setDraft} onSubmitEditing={addCustom} />
        </View>
        <IconButton icon="check" label={t('common.add')} onPress={addCustom} testID="btn-add-interest" />
      </View>
    </StateView>
  );
}

export default function Interests() {
  const { busy, errorSignal, api, submit } = useStepSubmit();
  return (
    <OnboardingLayout
      step="interests"
      title={t('onboarding.interests.title')}
      subtitle={t('onboarding.interests.sub', { min: MIN_INTERESTS, max: MAX_INTERESTS })}
      errorSignal={errorSignal}
      footer={() => <Button title={t('common.next')} trailingIcon="chevronRight" loading={busy} onPress={submit} testID="btn-submit" />}
    >
      {(data) => <Step data={data} api={api} />}
    </OnboardingLayout>
  );
}

const styles = StyleSheet.create({
  tabs: { gap: 8 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  row: { flexDirection: 'row', alignItems: 'flex-end', gap: 8 },
  grow: { flex: 1 },
});
