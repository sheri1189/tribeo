import React from 'react';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { FormScreen } from '@/components/form/FormScreen';
import { Banner } from '@/components/ui/Banner';
import { toast } from '@/components/ui/Toast';
import { optionsFor } from '@/features/onboarding/model';
import { call, refresh } from '@/lib/rpc';
import { t } from '@/i18n';

export const REPORT_REASONS = ['fake_profile', 'harassment', 'inappropriate', 'spam', 'unsafe_event', 'underage', 'other'] as const;

/** Report form used for people, messages, events, Table Talks, Tribes and posts. */
export default function Report() {
  const { type = 'user', id, user } = useLocalSearchParams<{ type?: string; id?: string; user?: string }>();
  const router = useRouter();
  return (
    <FormScreen
      title={t('report.title')}
      intro={<Banner tone="info" message={t('report.helper')} />}
      fields={[
        { name: 'reason', type: 'select', label: t('report.reason'), options: optionsFor('reportReason', REPORT_REASONS), required: true, icon: 'report' },
        { name: 'details', type: 'area', label: t('report.details'), placeholder: t('report.detailsPlaceholder'), max: 1000 },
        { name: 'screenshot_path', type: 'image', label: t('report.screenshot'), bucket: 'reports', aspect: [3, 4] },
        { name: 'also_block', type: 'switch', label: t('report.alsoBlock'), visible: () => !!user },
      ]}
      submitLabel={t('report.submit')}
      submitIcon="report"
      onSubmit={async (v) => {
        const r = await call('submit_report', { p: { ...v, target_type: type, target_id: id ?? user, target_user_id: user } });
        if (r.ok) {
          toast.success(t('report.sent'));
          await refresh('get_profile', 'my_friends', 'blocked_list');
          if (v.also_block) router.replace('/(main)' as never);
          else router.back();
        }
        return r;
      }}
    />
  );
}
