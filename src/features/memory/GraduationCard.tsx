import React from 'react';
import { View } from 'react-native';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { ListItem } from '@/components/ui/ListItem';
import { Text } from '@/components/ui/Text';
import { toast } from '@/components/ui/Toast';
import { useAuth } from '@/features/auth/useAuth';
import { useGraduation, useMemoryActions } from './api';
import { t } from '@/i18n';
import { spacing } from '@/theme/spacing';

/** After a finished Season: vote to stay a permanent Circle, then see this month's Ritual Pack. */
export function GraduationCard({ circleId }: { circleId: string }) {
  const uid = useAuth((s) => s.session?.user.id) ?? '';
  const g = useGraduation(circleId).data;
  const { votePermanent } = useMemoryActions(circleId, uid);
  const vote = (yes: boolean) => votePermanent.mutate(yes, { onError: () => toast.error(t('common.genericError')) });
  if (!g || (!g.eligible && !g.permanent)) return null;
  return (
    <Card glow>
      <View style={{ gap: spacing.md }}>
        {g.permanent ? (
          <>
            <Badge label={t('memory.graduated')} tone="success" icon="crown" />
            <Text variant="h3">{t('memory.ritual')}</Text>
            {(g.ritual ?? []).map((idea) => <ListItem key={idea} icon="sparkles" title={idea} />)}
          </>
        ) : (
          <>
            <Text variant="h3">{t('memory.voteTitle')}</Text>
            <Text variant="body" color="textSecondary">{t('memory.voteBody')}</Text>
            <Text variant="bodyStrong">{t('season.votes', { yes: g.yes, needed: g.needed })}</Text>
            <Button title={t('memory.voteYes')} leadingIcon="heart" disabled={g.my_vote === true} loading={votePermanent.isPending} onPress={() => vote(true)} testID="btn-permanent-yes" />
            <Button leadingIcon="close" title={t('memory.voteNo')} variant="ghost" disabled={g.my_vote === false} onPress={() => vote(false)} testID="btn-permanent-no" />
          </>
        )}
      </View>
    </Card>
  );
}
