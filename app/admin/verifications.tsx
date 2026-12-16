import React from 'react';
import { View } from 'react-native';
import { useRouter } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Image } from 'expo-image';
import { AuthLayout } from '@/features/auth/AuthLayout';
import { Card } from '@/components/ui/Card';
import { Text } from '@/components/ui/Text';
import { Button } from '@/components/ui/Button';
import { StateView } from '@/components/StateView';
import { toast } from '@/components/ui/Toast';
import { supabase } from '@/lib/supabase';
import { signedUrl } from '@/lib/storage';
import { t } from '@/i18n';
import { spacing } from '@/theme/spacing';

type Item = { id: string; user_id: string; first_name: string; selfie_path: string; created_at: string };

function Selfie({ path }: { path: string }) {
  const q = useQuery({ queryKey: ['selfie', path], queryFn: () => signedUrl('selfies', path, 300) });
  return q.data ? <Image source={{ uri: q.data }} style={{ width: 120, height: 120, borderRadius: 16 }} contentFit="cover" accessibilityLabel={t('admin.selfie')} /> : <View style={{ width: 120, height: 120 }} />;
}

export default function Verifications() {
  const router = useRouter();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['admin-verifications'], queryFn: async () => {
    const { data, error } = await supabase.rpc('admin_list_verifications', { p_status: 'pending' });
    if (error) throw error;
    return (data ?? []) as unknown as Item[];
  } });
  const review = useMutation({
    mutationFn: async ({ id, approve }: { id: string; approve: boolean }) => {
      const { error } = await supabase.rpc('admin_review_verification', { p_id: id, p_approve: approve });
      if (error) throw error;
    },
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['admin-verifications'] }),
    onError: () => toast.error(t('common.genericError')),
  });
  return (
    <AuthLayout title={t('admin.verifications')} onBack={() => router.back()} testID="screen-admin-verifications">
      <StateView loading={q.isLoading} error={q.error} onRetry={() => void q.refetch()} empty={(q.data ?? []).length === 0} emptyProps={{ icon: 'verified', title: t('admin.noPending') }}>
        {(q.data ?? []).map((v) => (
          <Card key={v.id}>
            <View style={{ flexDirection: 'row', gap: spacing.lg }}>
              <Selfie path={v.selfie_path} />
              <View style={{ flex: 1, gap: spacing.sm }}>
                <Text variant="bodyStrong">{v.first_name}</Text>
                <Button leadingIcon="userCheck" title={t('admin.approve')} size="sm" onPress={() => review.mutate({ id: v.id, approve: true })} />
                <Button leadingIcon="userX" title={t('admin.reject')} size="sm" variant="danger" onPress={() => review.mutate({ id: v.id, approve: false })} />
              </View>
            </View>
          </Card>
        ))}
      </StateView>
    </AuthLayout>
  );
}
