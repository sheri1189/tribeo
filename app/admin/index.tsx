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
        <ListItem icon="report" title={t('admin.reports')} subtitle={t('admin.reportsSub')} chevron onPress={() => router.push('/admin/reports')} testID="li-reports" />
        <ListItem icon="qr" title={t('admin.cafes')} chevron onPress={() => router.push('/admin/cafes')} testID="li-cafes" />
        <ListItem icon="time" title={t('admin.timeMachine')} chevron onPress={() => router.push('/dev/time-machine')} testID="li-time-machine" />
      </Card>
    </AuthLayout>
  );
}
