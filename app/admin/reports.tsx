import React from 'react';
import { View } from 'react-native';
import { useRouter } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AuthLayout } from '@/features/auth/AuthLayout';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { confirm } from '@/components/ui/Dialog';
import { Text } from '@/components/ui/Text';
import { toast } from '@/components/ui/Toast';
import { StateView } from '@/components/StateView';
import { supabase } from '@/lib/supabase';
import { t } from '@/i18n';
import { spacing } from '@/theme/spacing';

type Report = {
  id: string; target_type: string; target_name: string | null; target_status: string | null; strikes: number | null;
  reporter_name: string | null; reason: string; details: string | null; content: string | null; created_at: string;
};
const ACTIONS = ['dismiss', 'remove', 'warn', 'suspend', 'ban'] as const;
type Action = (typeof ACTIONS)[number];

export default function Reports() {
  const router = useRouter();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['admin-reports'], queryFn: async () => {
    const { data, error } = await supabase.rpc('admin_list_reports', { p_status: 'open' });
    if (error) throw error;
    return (data ?? []) as unknown as Report[];
  } });
  const resolve = useMutation({
    mutationFn: async ({ id, action }: { id: string; action: Action }) => {
      const { error } = await supabase.rpc('admin_resolve_report', { p_id: id, p_action: action });
      if (error) throw error;
    },
    onSuccess: () => { toast.success(t('admin.resolved')); void qc.invalidateQueries({ queryKey: ['admin-reports'] }); },
    onError: () => toast.error(t('common.genericError')),
  });
  const run = async (r: Report, action: Action) => {
    const risky = action === 'suspend' || action === 'ban';
    if (risky && !(await confirm({ title: t(`admin.action.${action}`), message: r.target_name ?? '', destructive: true, icon: 'block' }))) return;
    resolve.mutate({ id: r.id, action });
  };

  return (
    <AuthLayout title={t('admin.reports')} onBack={() => router.back()} testID="screen-admin-reports">
      <StateView loading={q.isLoading} error={q.error} onRetry={() => void q.refetch()} empty={(q.data ?? []).length === 0} emptyProps={{ icon: 'safety', title: t('admin.noPending') }}>
        {(q.data ?? []).map((r) => (
          <Card key={r.id}>
            <View style={{ gap: spacing.sm }}>
              <Badge label={r.reason.startsWith('auto_') ? t(`admin.auto.${r.reason}`) : t(`safety.reason.${r.reason}`)} tone={r.reason === 'auto_escalation' ? 'danger' : 'warning'} />
              <Text variant="bodyStrong">{r.target_name} · {t('admin.strikes', { n: r.strikes ?? 0 })}</Text>
              {r.content ? <Text variant="body">{r.content}</Text> : null}
              {r.details ? <Text variant="caption" color="textMuted">{r.details}</Text> : null}
              <Text variant="caption" color="textMuted">{t('admin.reportedBy', { name: r.reporter_name ?? t('admin.system') })}</Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
                {ACTIONS.map((a) => (
                  <Button leadingIcon="shield" key={a} title={t(`admin.action.${a}`)} size="sm" fullWidth={false} variant={a === 'ban' || a === 'suspend' ? 'danger' : 'secondary'} onPress={() => void run(r, a)} testID={`${a}-${r.id}`} />
                ))}
              </View>
            </View>
          </Card>
        ))}
      </StateView>
    </AuthLayout>
  );
}
