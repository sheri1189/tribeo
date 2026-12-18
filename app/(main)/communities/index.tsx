import React, { useState } from 'react';
import { useRouter } from 'expo-router';
import { SchemaForm } from '@/components/form/SchemaForm';
import { Screen } from '@/components/Screen';
import { StateView } from '@/components/StateView';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { EmptyState } from '@/components/ui/EmptyState';
import { IconButton } from '@/components/ui/IconButton';
import { ListItem } from '@/components/ui/ListItem';
import { SearchField } from '@/components/ui/SearchField';
import { SkeletonList } from '@/components/ui/Skeleton';
import { call, refresh, useRpc } from '@/lib/rpc';
import { useLive } from '@/lib/useLive';
import { t } from '@/i18n';

type Community = { id: string; name: string; city: string | null; members: number; joined: boolean };

export default function Communities() {
  const router = useRouter();
  const [search, setSearch] = useState('');
  const [open, setOpen] = useState(false);
  const list = useRpc<Community[]>('communities_list', { p_search: search });
  useLive('communities', ['communities_list']);
  useLive('community_members', ['communities_list']);
  const go = (id: string) => router.push({ pathname: '/(main)/communities/[id]', params: { id } } as never);
  return (
    <Screen title={t('communities.title')} right={<IconButton icon="plus" label={t('communities.create')} onPress={() => setOpen(true)} />}>
      <SearchField onSearch={setSearch} />
      <StateView loading={list.isPending} error={list.error} onRetry={() => void list.refetch()} skeleton={<SkeletonList />}>
        {list.data?.length ? list.data.map((c) => (
          <ListItem key={c.id} icon="globe" title={c.name} subtitle={[c.city, t('tribes.membersCount', { n: c.members }), c.joined ? t('communities.joined') : null].filter(Boolean).join(' · ')} chevron onPress={() => go(c.id)} />
        )) : <EmptyState icon="globe" title={t('communities.none')} />}
      </StateView>
      <BottomSheet visible={open} onClose={() => setOpen(false)} title={t('communities.create')}>
        <SchemaForm
          fields={[
            { name: 'name', label: t('tribes.name'), placeholder: t('communities.namePlaceholder'), required: true, min: 3, max: 60 },
            { name: 'description', type: 'area', label: t('tribes.description'), max: 500 },
          ]}
          submitLabel={t('communities.create')}
          onSubmit={async (v) => {
            const r = await call<string>('create_community', { p: v });
            if (r.ok) {
              setOpen(false);
              await refresh('communities_list');
              go(r.data);
            }
            return r;
          }}
        />
      </BottomSheet>
    </Screen>
  );
}
