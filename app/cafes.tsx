import React from 'react';
import { Linking } from 'react-native';
import { useRouter } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { AuthLayout } from '@/features/auth/AuthLayout';
import { Card } from '@/components/ui/Card';
import { ListItem } from '@/components/ui/ListItem';
import { StateView } from '@/components/StateView';
import { useAuth } from '@/features/auth/useAuth';
import { supabase } from '@/lib/supabase';
import { directionsUrl } from '@/lib/maps';
import { t } from '@/i18n';

export default function Cafes() {
  const router = useRouter();
  const cityId = useAuth((s) => s.profile?.city_id);
  const q = useQuery({
    queryKey: ['cafes', cityId], enabled: !!cityId,
    queryFn: async () => {
      const { data, error } = await supabase.from('cafes').select('id,name,address,lat,lng,price_band,offer').eq('city_id', cityId!).order('name');
      if (error) throw error;
      return data;
    },
  });
  return (
    <AuthLayout title={t('season.cafes')} onBack={() => router.back()} testID="screen-cafes">
      <StateView loading={q.isLoading} error={q.error} onRetry={() => void q.refetch()} empty={(q.data ?? []).length === 0} emptyProps={{ icon: 'cafe', title: t('season.noCafes') }}>
        <Card>
          {(q.data ?? []).map((c) => (
            <ListItem key={c.id} icon="cafe" title={`${c.name} ${c.price_band ?? ''}`.trim()} subtitle={[c.address, c.offer].filter(Boolean).join(' · ')} chevron onPress={() => void Linking.openURL(directionsUrl(c))} />
          ))}
        </Card>
      </StateView>
    </AuthLayout>
  );
}
