import React, { useState } from 'react';
import { useRouter } from 'expo-router';
import { SchemaForm } from '@/components/form/SchemaForm';
import { Screen } from '@/components/Screen';
import { StateView } from '@/components/StateView';
import { Banner } from '@/components/ui/Banner';
import { SkeletonList } from '@/components/ui/Skeleton';
import type { PersonSummary } from '@/components/PersonRow';
import { useRpc, call, refresh } from '@/lib/rpc';
import { t } from '@/i18n';

export default function NewGroup() {
  const router = useRouter();
  const friendsQuery = useRpc<PersonSummary[]>('my_friends', { p_search: null });
  const options = (friendsQuery.data ?? []).map((f) => ({ value: f.user_id, label: f.first_name ?? f.username ?? '' }));
  const [errorSignal, setErrorSignal] = useState(0);
  return (
    <Screen title={t('chat.newGroup')} errorSignal={errorSignal}>
      <StateView loading={friendsQuery.isPending} error={friendsQuery.error} onRetry={() => void friendsQuery.refetch()} skeleton={<SkeletonList />}>
        {options.length < 2 ? <Banner tone="info" message={t('chat.needTwoFriends')} /> : null}
        <SchemaForm
          fields={[
            { name: 'title', label: t('chat.groupName'), placeholder: t('chat.groupNamePlaceholder'), required: true, min: 1, max: 60, icon: 'users' },
            { name: 'picture_path', type: 'image', label: t('chat.groupPicture'), bucket: 'media', aspect: [1, 1] },
            { name: 'member_ids', type: 'chips', label: t('chat.members_label'), options, required: true },
            { name: 'description', type: 'area', label: t('chat.groupDescription'), max: 300 },
          ]}
          check={(v) => {
            const ids = Array.isArray(v.member_ids) ? v.member_ids : [];
            return ids.length < 2 ? { member_ids: t('chat.minMembersError') } : {};
          }}
          submitLabel={t('chat.create')}
          onInvalid={() => setErrorSignal((n) => n + 1)}
          onSubmit={async (v) => {
            const r = await call<string>('create_group', { p: v });
            if (r.ok) {
              await refresh('my_conversations');
              router.replace({ pathname: '/(main)/chat/[id]', params: { id: r.data } } as never);
            }
            return r;
          }}
        />
      </StateView>
    </Screen>
  );
}
