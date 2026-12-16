import React, { useEffect } from 'react';
import { View } from 'react-native';
import { useRouter } from 'expo-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { AuthLayout } from '@/features/auth/AuthLayout';
import { Card } from '@/components/ui/Card';
import { Text } from '@/components/ui/Text';
import { Badge } from '@/components/ui/Badge';
import { StateView } from '@/components/StateView';
import { supabase } from '@/lib/supabase';
import { routeForNotification } from '@/lib/push';
import { t } from '@/i18n';
import { spacing } from '@/theme/spacing';

type N = { id: string; type: string; title: string; body: string; data: Record<string, unknown>; send_at: string; read_at: string | null };

export default function Notifications() {
  const router = useRouter();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['inbox'], queryFn: async () => {
    const { data, error } = await supabase.from('notifications').select('id,type,title,body,data,send_at,read_at').order('send_at', { ascending: false }).limit(50);
    if (error) throw error;
    return (data ?? []) as unknown as N[];
  } });
  const unread = (q.data ?? []).some((n) => !n.read_at);
  useEffect(() => {
    if (!unread) return;
    const id = setTimeout(() => void supabase.rpc('mark_notifications_read').then(() => qc.invalidateQueries({ queryKey: ['unread'] })), 1500);
    return () => clearTimeout(id);
  }, [unread, qc]);
  return (
    <AuthLayout title={t('push.inbox')} onBack={() => router.back()} testID="screen-notifications-inbox">
      <StateView loading={q.isLoading} error={q.error} onRetry={() => void q.refetch()} empty={(q.data ?? []).length === 0} emptyProps={{ icon: 'bell', title: t('push.emptyTitle'), message: t('push.emptyBody') }}>
        {(q.data ?? []).map((n) => (
          <Card key={n.id} glow={!n.read_at} onPress={() => router.navigate(routeForNotification({ ...n.data, type: n.type }) as never)}>
            <View style={{ gap: spacing.xs }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                <Text variant="bodyStrong" style={{ flex: 1 }}>{n.title}</Text>
                {!n.read_at ? <Badge label={t('appreciation.new')} tone="primary" /> : null}
              </View>
              <Text variant="bodySmall" color="textSecondary">{n.body}</Text>
            </View>
          </Card>
        ))}
      </StateView>
    </AuthLayout>
  );
}
