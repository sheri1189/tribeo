import React, { useState } from 'react';
import { View } from 'react-native';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { TextArea } from '@/components/ui/TextArea';
import { Button } from '@/components/ui/Button';
import { Banner } from '@/components/ui/Banner';
import { toast } from '@/components/ui/Toast';
import { haptics } from '@/lib/haptics';
import { noteErrorKey, useSendAppreciation } from './api';
import { t } from '@/i18n';
import { spacing } from '@/theme/spacing';

type Props = { visible: boolean; onClose: () => void; responseId: string | null; name: string };

/** Private appreciation note (≤140 chars) attached to one answer; only the author of that answer ever sees it. */
export function AppreciateSheet({ visible, onClose, responseId, name }: Props) {
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | undefined>();
  const send = useSendAppreciation();
  const submit = async () => {
    if (!responseId) return;
    setError(undefined);
    try {
      await send.mutateAsync({ responseId, note: note.trim() });
      haptics.success();
      toast.success(t('appreciation.sent', { name }));
      setNote('');
      onClose();
    } catch (e) {
      setError(t(noteErrorKey((e as Error).message)));
    }
  };
  return (
    <BottomSheet visible={visible} onClose={onClose} title={t('appreciation.title', { name })}>
      <View style={{ gap: spacing.lg, paddingBottom: spacing.xl }}>
        {error ? <Banner tone="error" message={error} /> : null}
        <TextArea label={t('appreciation.label')} placeholder={t('forms.appreciation.placeholder', { name })} helper={t('forms.appreciation.helper', { name })} value={note} onChangeValue={setNote} maxLength={140} minLines={3} testID="appreciation-text" />
        <Button title={t('appreciation.send')} leadingIcon="appreciation" onPress={submit} loading={send.isPending} disabled={note.trim().length < 1} testID="btn-send-note" />
      </View>
    </BottomSheet>
  );
}
