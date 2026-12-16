import React, { useState } from 'react';
import { ScrollView, View } from 'react-native';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { Banner } from '@/components/ui/Banner';
import { Button } from '@/components/ui/Button';
import { Checkbox } from '@/components/ui/Checkbox';
import { Chip } from '@/components/ui/Chip';
import { TextArea } from '@/components/ui/TextArea';
import { toast } from '@/components/ui/Toast';
import { useReportSheet, type ReportTarget } from './report';
import { REPORT_REASONS, useReport, type ReportReason } from './api';
import { t } from '@/i18n';
import { spacing } from '@/theme/spacing';

function ReportForm({ target, onDone }: { target: ReportTarget; onDone: () => void }) {
  const [reason, setReason] = useState<ReportReason | null>(null);
  const [details, setDetails] = useState('');
  const [block, setBlock] = useState(false);
  const [error, setError] = useState<string | undefined>();
  const report = useReport();

  const submit = () => {
    if (!reason) return setError(t('safety.pickReason'));
    setError(undefined);
    report.mutate(
      { userId: target.userId, type: target.type, id: target.id, reason, details: details.trim(), block },
      { onSuccess: () => { toast.success(t('safety.reported')); onDone(); }, onError: () => setError(t('common.genericError')) },
    );
  };

  return (
    <ScrollView keyboardShouldPersistTaps="handled">
      <View style={{ gap: spacing.lg, paddingBottom: spacing.xl }}>
        {error ? <Banner tone="error" message={error} /> : null}
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
          {REPORT_REASONS.map((r) => (
            <Chip key={r} label={t(`safety.reason.${r}`)} selected={reason === r} onPress={() => setReason(r)} testID={`reason-${r}`} />
          ))}
        </View>
        <TextArea label={t('forms.reportDetails.label')} placeholder={t('forms.reportDetails.placeholder')} helper={t('forms.reportDetails.helper')} value={details} onChangeValue={setDetails} maxLength={1000} minLines={3} testID="report-details" />
        <Checkbox checked={block} onChange={setBlock} label={t('safety.alsoBlock')} testID="report-block" />
        <Button title={t('safety.sendReport')} leadingIcon="report" variant="danger" onPress={submit} loading={report.isPending} testID="btn-send-report" />
      </View>
    </ScrollView>
  );
}

/** Rendered once in the root layout; opened from anywhere via `reportTarget()`. */
export function ReportSheet() {
  const { target, close } = useReportSheet();
  return (
    <BottomSheet visible={!!target} onClose={close} title={t('safety.reportTitle')}>
      {target ? <ReportForm key={target.id} target={target} onDone={close} /> : null}
    </BottomSheet>
  );
}
