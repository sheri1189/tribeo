import React, { useMemo, useState } from 'react';
import { View } from 'react-native';
import { useRouter } from 'expo-router';
import { useQueryClient } from '@tanstack/react-query';
import { AuthLayout } from '@/features/auth/AuthLayout';
import { SelectField } from '@/components/ui/SelectField';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Text } from '@/components/ui/Text';
import { Badge } from '@/components/ui/Badge';
import { Banner } from '@/components/ui/Banner';
import { SectionHeader } from '@/components/ui/SectionHeader';
import { toast } from '@/components/ui/Toast';
import { supabase } from '@/lib/supabase';
import { useCities, useInterestsCatalog } from '@/features/onboarding/queries';
import { formGroups, pickBackfill, whyFit, type Candidate, type MatchingResult } from '@/features/matching';
import { groupsPayload, toCandidate } from '@/features/matching/adapter';
import { t } from '@/i18n';
import { spacing } from '@/theme/spacing';

type Open = { id: string; name: string; active: number; members: string[] };

export default function AdminMatching() {
  const router = useRouter();
  const qc = useQueryClient();
  const cities = useCities();
  const catalog = useInterestsCatalog();
  const [city, setCity] = useState('');
  const [busy, setBusy] = useState(false);
  const [pool, setPool] = useState<Candidate[] | null>(null);
  const [result, setResult] = useState<MatchingResult | null>(null);
  const [open, setOpen] = useState<Open[]>([]);
  const label = (s: string) => catalog.data?.find((i) => i.slug === s)?.label ?? s;
  const options = useMemo(() => (cities.data ?? []).map((c) => ({ value: c.id, label: c.name, hint: c.country })), [cities.data]);
  const name = (id: string) => pool?.find((p) => p.id === id)?.firstName ?? id.slice(0, 4);

  const run = async () => {
    if (!city) return;
    setBusy(true);
    const [p, o] = await Promise.all([supabase.rpc('admin_get_match_pool', { p_city: city }), supabase.rpc('admin_open_circles', { p_city: city })]);
    setBusy(false);
    if (p.error) return toast.error(p.error.message.includes('forbidden') ? t('admin.forbidden') : t('common.genericError'));
    const c = ((p.data ?? []) as Record<string, unknown>[]).map(toCandidate);
    setPool(c);
    setResult(formGroups(c, { seed: Date.now() % 100000 }));
    setOpen(((o.data ?? []) as { id: string; name: string; active: number; members: string[] | null }[]).map((x) => ({ ...x, members: x.members ?? [] })));
  };

  const apply = async () => {
    if (!pool || !result || !result.groups.length) return;
    setBusy(true);
    const { error } = await supabase.rpc('admin_apply_matching', { p_city: city, p_groups: groupsPayload(result, pool, label) as never });
    setBusy(false);
    if (error) return toast.error(t('common.genericError'));
    toast.success(t('admin.created', { n: result.groups.length }));
    void qc.invalidateQueries();
    setResult(null);
    setPool(null);
  };

  const backfill = async (c: Open) => {
    if (!pool) return;
    const { data } = await supabase.rpc('admin_get_candidates', { p_ids: c.members });
    const members = ((data ?? []) as Record<string, unknown>[]).map(toCandidate);
    const pick = pickBackfill(members, pool);
    if (!pick) return toast.info(t('admin.noBackfill'));
    const w = whyFit(pick, members, label);
    const { error } = await supabase.rpc('admin_backfill', { p_circle: c.id, p_user: pick.id, p_why: w.why, p_shared: w.shared });
    if (error) toast.error(t('common.genericError'));
    else toast.success(t('admin.invited', { name: pick.firstName }));
  };

  return (
    <AuthLayout title={t('admin.matching')} subtitle={t('admin.matchingSub')} onBack={() => router.back()} testID="screen-admin-matching"
      footer={result && result.groups.length ? <Button leadingIcon="check" title={t('admin.createCircles', { n: result.groups.length })} onPress={apply} loading={busy} testID="btn-apply" /> : <Button leadingIcon="zap" title={t('admin.run')} onPress={run} loading={busy} disabled={!city} testID="btn-run" />}>
      <SelectField value={city} onChangeValue={setCity} options={options} label={t('forms.city.label')} placeholder={t('forms.city.placeholder')} sheetTitle={t('forms.city.label')} testID="select-city" />
      {pool ? <Banner tone="info" message={t('admin.poolSize', { n: pool.length })} /> : null}
      {result ? (
        <>
          <SectionHeader title={t('admin.proposed')} />
          {result.groups.length === 0 ? <Banner tone="warning" message={t('admin.noGroups')} /> : null}
          {result.groups.map((g, i) => (
            <Card key={i}>
              <View style={{ flexDirection: 'row', gap: spacing.sm, marginBottom: spacing.sm, flexWrap: 'wrap' }}>
                <Badge label={`#${i + 1}`} tone="primary" />
                <Badge label={`${t('admin.score')} ${g.score}`} tone="gold" />
                <Badge label={`${t('admin.weakest')} ${g.minPair}`} tone="muted" />
                <Badge label={g.type} tone="muted" />
              </View>
              <Text variant="body">{g.memberIds.map(name).join(', ')}</Text>
            </Card>
          ))}
          {result.unmatched.length ? <Text variant="caption" color="textMuted">{t('admin.unmatched', { n: result.unmatched.length })}: {result.unmatched.map(name).join(', ')}</Text> : null}
        </>
      ) : null}
      {open.length ? (
        <>
          <SectionHeader title={t('admin.openSeats')} />
          {open.map((c) => (
            <Card key={c.id}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                <View><Text variant="bodyStrong">{c.name}</Text><Text variant="caption" color="textMuted">{t('admin.members', { n: c.active })}</Text></View>
                <Button leadingIcon="userAdd" title={t('admin.fill')} size="sm" fullWidth={false} variant="secondary" onPress={() => void backfill(c)} testID={`btn-fill-${c.id}`} />
              </View>
            </Card>
          ))}
        </>
      ) : null}
    </AuthLayout>
  );
}
