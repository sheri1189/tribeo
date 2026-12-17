import React from 'react';
import { Screen } from '@/components/Screen';
import { List } from '@/components/List';
import { PersonRow, type PersonSummary } from '@/components/PersonRow';
import { IconButton } from '@/components/ui/IconButton';
import { toast } from '@/components/ui/Toast';
import { call, refresh, useRpc } from '@/lib/rpc';
import { t } from '@/i18n';

export default function Saved() {
  const people = useRpc<PersonSummary[]>('saved_people');
  const remove = async (id: string) => {
    const r = await call('remove_saved', { p_target: id });
    if (!r.ok) return toast.error(r.message);
    await refresh('saved_people');
  };
  return (
    <Screen title={t('saved.title')} scroll={false} testID="screen-saved">
      <List
        query={people}
        keyOf={(p) => p.user_id}
        empty={{ icon: 'heart', title: t('saved.empty.title'), message: t('saved.empty.message') }}
        render={(p) => <PersonRow person={p} trailing={<IconButton icon="trash" label={t('common.remove')} onPress={() => void remove(p.user_id)} testID={`remove-${p.user_id}`} />} />}
      />
    </Screen>
  );
}
