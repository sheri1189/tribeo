import React, { useState } from 'react';
import { View } from 'react-native';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Card } from '@/components/ui/Card';
import { Text } from '@/components/ui/Text';
import { Button } from '@/components/ui/Button';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { ListItem } from '@/components/ui/ListItem';
import { TextArea } from '@/components/ui/TextArea';
import { Badge } from '@/components/ui/Badge';
import { toast } from '@/components/ui/Toast';
import { supabase } from '@/lib/supabase';
import { useHostDuty } from './api';
import { useNow } from '@/lib/useTime';
import { formatCountdown, msUntil } from '@/lib/time';
import { t } from '@/i18n';
import { spacing } from '@/theme/spacing';

/** Rotating Host: you see tomorrow's question before it drops and can keep it, swap it for another, or write your own. */
export function HostCard({ circleId }: { circleId: string }) {
  const qc = useQueryClient();
  const duty = useHostDuty(circleId);
  const now = useNow(1000);
  const [open, setOpen] = useState(false);
  const [custom, setCustom] = useState('');
  const d = duty.data;
  const options = useQuery({
    queryKey: ['host-options', circleId, d?.day_number],
    enabled: open && !!d,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('host_prompt_options', { p_circle: circleId, p_day: d!.day_number });
      if (error) throw error;
      return data as unknown as { options: { text: string; theme: string }[] };
    },
  });
  const set = useMutation({
    mutationFn: async (text: string) => {
      const { error } = await supabase.rpc('host_set_prompt', { p_circle: circleId, p_day: d!.day_number, p_text: text });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success(t('today.host.saved'));
      setOpen(false);
      setCustom('');
      void qc.invalidateQueries({ queryKey: ['host-duty', circleId] });
    },
    onError: (e: Error) => toast.error(e.message.includes('content_not_allowed') ? t('today.err.contact_info_blocked') : e.message.includes('invalid_text') ? t('today.host.invalid') : t('common.genericError')),
  });
  if (!d) return null;
  return (
    <>
      <Card glow testID="host-card">
        <View style={{ gap: spacing.sm }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <Badge label={t('today.host.badge', { n: d.day_number })} tone="gold" icon="crown" />
            <Text variant="caption" color="textMuted">{t('today.host.drops', { time: formatCountdown(msUntil(d.drops_at, now)) })}</Text>
          </View>
          <Text variant="body">{d.text}</Text>
          <Text variant="caption" color="textMuted">{d.source === 'host' ? t('today.host.yours') : t('today.host.suggested')}</Text>
          <Button leadingIcon="edit" title={t('today.host.change')} variant="secondary" size="md" onPress={() => setOpen(true)} testID="btn-host-change" />
        </View>
      </Card>
      <BottomSheet visible={open} onClose={() => setOpen(false)} title={t('today.host.change')}>
        <View style={{ gap: spacing.md, paddingBottom: spacing.xl }}>
          {(options.data?.options ?? []).map((o) => (
            <ListItem key={o.text} title={o.text} subtitle={o.theme} icon="repeat" onPress={() => set.mutate(o.text)} disabled={set.isPending} />
          ))}
          <TextArea label={t('today.host.writeOwn')} placeholder={t('today.host.placeholder')} value={custom} onChangeValue={setCustom} maxLength={200} minLines={3} testID="host-custom" />
          <Button leadingIcon="check" title={t('today.host.use')} onPress={() => set.mutate(custom.trim())} loading={set.isPending} disabled={custom.trim().length < 8} testID="btn-host-use" />
        </View>
      </BottomSheet>
    </>
  );
}
