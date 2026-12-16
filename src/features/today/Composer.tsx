import React, { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import { TextArea } from '@/components/ui/TextArea';
import { Button } from '@/components/ui/Button';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { VoiceRecorder } from '@/components/ui/VoiceRecorder';
import { PhotoPicker } from '@/components/ui/PhotoPicker';
import { Banner } from '@/components/ui/Banner';
import { haptics } from '@/lib/haptics';
import type { PickedImage } from '@/lib/media';
import { loadDraft, saveDraft } from './draft';
import type { SubmitInput } from './api';
import { t } from '@/i18n';
import { toast } from '@/components/ui/Toast';
import { contactBlocked } from '@/lib/contactInfo';
import { spacing } from '@/theme/spacing';

type Kind = 'text' | 'voice' | 'photo';
type Props = { promptId: string; day: number; kinds: string[]; submitting: boolean; error?: string; onSubmit: (i: SubmitInput) => void; late?: boolean };

/** Text / voice (≤60s) / photo composer. Text drafts autosave per prompt and survive app restarts. */
export function Composer({ promptId, day, kinds, submitting, error, onSubmit, late }: Props) {
  const available = (['text', 'voice', 'photo'] as Kind[]).filter((k) => kinds.includes(k));
  const [kind, setKind] = useState<Kind>('text');
  const [text, setText] = useState('');
  const [photo, setPhoto] = useState<PickedImage | null>(null);
  const [caption, setCaption] = useState('');
  const loaded = useRef<string | null>(null);

  useEffect(() => {
    if (loaded.current === promptId) return;
    loaded.current = promptId;
    void loadDraft(promptId).then((d) => d && setText((cur) => cur || d));
  }, [promptId]);

  useEffect(() => {
    if (loaded.current !== promptId) return;
    const id = setTimeout(() => void saveDraft(promptId, text), 400);
    return () => clearTimeout(id);
  }, [text, promptId]);

  const trimmed = text.trim();
  const send = () => {
    if (contactBlocked(kind === 'text' ? trimmed : caption, day)) return toast.error(t('today.err.contact_info_blocked'));
    haptics.medium();
    if (kind === 'text') onSubmit({ kind: 'text', body: trimmed });
    else if (kind === 'photo' && photo) onSubmit({ kind: 'photo', uri: photo.uri, body: caption.trim() || undefined });
  };

  return (
    <View style={{ gap: spacing.lg }} testID="composer">
      {late ? <Banner tone="info" message={t('today.lateInfo')} /> : null}
      {available.length > 1 ? (
        <SegmentedControl segments={available.map((k) => ({ value: k, label: t(`today.kind.${k}`) }))} value={kind} onChange={(v) => setKind(v as Kind)} testID="seg-kind" />
      ) : null}
      {error ? <Banner tone="error" message={error} testID="composer-error" /> : null}
      {kind === 'text' ? (
        <>
          <TextArea label={t('forms.answer.label')} placeholder={t('forms.answer.placeholder')} value={text} onChangeValue={setText} maxLength={1000} minLines={5} testID="answer-text" />
          <Button leadingIcon="send" title={t('today.submit')} onPress={send} loading={submitting} disabled={trimmed.length < 1} testID="btn-submit-answer" />
        </>
      ) : null}
      {kind === 'voice' ? <VoiceRecorder submitting={submitting} onSubmit={(r) => onSubmit({ kind: 'voice', uri: r.uri, durationSec: r.durationSec })} /> : null}
      {kind === 'photo' ? (
        <>
          <PhotoPicker value={photo} onChange={setPhoto} uploading={submitting} />
          <TextArea label={`${t('today.caption')} (${t('common.optional')})`} placeholder={t('today.captionPlaceholder')} value={caption} onChangeValue={setCaption} maxLength={300} minLines={2} testID="answer-caption" />
          <Button leadingIcon="send" title={t('today.submit')} onPress={send} loading={submitting} disabled={!photo} testID="btn-submit-photo" />
        </>
      ) : null}
    </View>
  );
}
