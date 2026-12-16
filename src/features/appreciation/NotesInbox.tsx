import React, { useEffect } from 'react';
import { View } from 'react-native';
import { useQueryClient } from '@tanstack/react-query';
import { ScreenContainer } from '@/components/ui/ScreenContainer';
import { Card } from '@/components/ui/Card';
import { Text } from '@/components/ui/Text';
import { Avatar } from '@/components/ui/Avatar';
import { Badge } from '@/components/ui/Badge';
import { StateView } from '@/components/StateView';
import { supabase } from '@/lib/supabase';
import { useNotes } from './api';
import { t } from '@/i18n';
import { spacing } from '@/theme/spacing';

/** "Notes for you": private appreciation notes people left on your answers. Opening the tab marks them read. */
export function NotesInbox() {
  const q = useNotes();
  const qc = useQueryClient();
  const hasUnread = (q.data ?? []).some((n) => !n.read);
  useEffect(() => {
    if (!hasUnread) return;
    const id = setTimeout(() => void supabase.rpc('mark_notes_read').then(() => qc.invalidateQueries({ queryKey: ['notes'] })), 1500);
    return () => clearTimeout(id);
  }, [hasUnread, qc]);
  return (
    <ScreenContainer refreshing={q.isRefetching} onRefresh={() => void q.refetch()} edges={{ top: false }} testID="notes-inbox">
      <StateView loading={q.isLoading} error={q.error} onRetry={() => void q.refetch()} empty={(q.data ?? []).length === 0} emptyProps={{ icon: 'appreciation', title: t('appreciation.emptyTitle'), message: t('appreciation.emptyBody') }}>
        {(q.data ?? []).map((n) => (
          <Card key={n.id} glow={!n.read} testID={`note-${n.id}`}>
            <View style={{ flexDirection: 'row', gap: spacing.md }}>
              <Avatar avatarKey={n.from_avatar_key} size={40} />
              <View style={{ flex: 1, gap: spacing.xs }}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                  <Text variant="bodyStrong">{n.from_first_name}</Text>
                  {!n.read ? <Badge label={t('appreciation.new')} tone="primary" /> : null}
                </View>
                <Text variant="body">{n.note}</Text>
              </View>
            </View>
          </Card>
        ))}
      </StateView>
    </ScreenContainer>
  );
}
