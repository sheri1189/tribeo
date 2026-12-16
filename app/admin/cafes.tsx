import React from 'react';
import { useRouter } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { AuthLayout } from '@/features/auth/AuthLayout';
import { Card } from '@/components/ui/Card';
import { ListItem } from '@/components/ui/ListItem';
import { StateView } from '@/components/StateView';
import { supabase } from '@/lib/supabase';
import { t } from '@/i18n';

type Row = { id: string; name: string; city: string; code: string };

/** Staff view of each café's check-in code, to print as a QR (`circlesync:checkin:<code>`). */
export default function AdminCafes() {
  const router = useRouter();
  const q = useQuery({ queryKey: ['admin-cafes'], queryFn: async () => {
    const { data, error } = await supabase.rpc('admin_list_cafes');
    if (error) throw error;
    return (data ?? []) as unknown as Row[];
  } });
  return (
    <AuthLayout title={t('admin.cafes')} onBack={() => router.back()} testID="screen-admin-cafes">
      <StateView loading={q.isLoading} error={q.error} onRetry={() => void q.refetch()} empty={(q.data ?? []).length === 0} emptyProps={{ icon: 'cafe', title: t('season.noCafes') }}>
        <Card>
          {(q.data ?? []).map((c) => (
            <ListItem key={c.id} icon="qr" title={`${c.name} · ${c.city}`} subtitle={c.code} />
          ))}
        </Card>
      </StateView>
    </AuthLayout>
  );
}
