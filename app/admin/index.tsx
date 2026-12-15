import React from 'react';
import { useRouter } from 'expo-router';
import { AuthLayout } from '@/features/auth/AuthLayout';
import { Card } from '@/components/ui/Card';
import { ListItem } from '@/components/ui/ListItem';
import { t } from '@/i18n';

export default function AdminHome() {
  const router = useRouter();
  return (
    <AuthLayout title={t('admin.title')} onBack={() => router.back()} testID="screen-admin">
      <Card>
        <ListItem icon="sparkles" title={t('admin.matching')} subtitle={t('admin.matchingSub')} chevron onPress={() => router.push('/admin/matching')} testID="li-matching" />
        <ListItem icon="verified" title={t('admin.verifications')} subtitle={t('admin.verificationsSub')} chevron onPress={() => router.push('/admin/verifications')} testID="li-verifications" />
      </Card>
    </AuthLayout>
  );
}
