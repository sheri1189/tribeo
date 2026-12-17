import React from 'react';
import { Screen } from '@/components/Screen';
import { List } from '@/components/List';
import { PersonRow, type PersonSummary } from '@/components/PersonRow';
import { Button } from '@/components/ui/Button';
import { act } from '@/features/social/RelationActions';
import { useRpc } from '@/lib/rpc';
import { t } from '@/i18n';

export default function Blocked() {
  const people = useRpc<PersonSummary[]>('blocked_list');
  return (
    <Screen title={t('social.blockedTitle')} scroll={false} testID="screen-blocked">
      <List
        query={people}
        keyOf={(p) => p.user_id}
        empty={{ icon: 'block', title: t('social.noBlocked') }}
        render={(p) => (
          <PersonRow person={p} onPress={() => undefined}
            trailing={<Button title={t('social.unblock')} size="sm" variant="secondary" fullWidth={false} onPress={() => void act('unblock_user', { p_user: p.user_id })} testID={`unblock-${p.user_id}`} />} />
        )}
      />
    </Screen>
  );
}
