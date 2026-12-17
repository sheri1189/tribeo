import React, { useState } from 'react';
import { useRouter } from 'expo-router';
import { SchemaForm } from '@/components/form/SchemaForm';
import { Screen } from '@/components/Screen';
import { useFriendOptions } from '@/features/social/FriendPicker';
import { call, refresh } from '@/lib/rpc';
import { t } from '@/i18n';

export default function NewGroup() {
  const router = useRouter();
  const friends = useFriendOptions();
  const [errorSignal, setErrorSignal] = useState(0);
  return (
    <Screen title={t('chat.newGroup')} errorSignal={errorSignal}>
      <SchemaForm
        fields={[
          { name: 'title', label: t('chat.groupName'), placeholder: t('chat.groupNamePlaceholder'), required: true, max: 60, icon: 'users' },
          { name: 'picture_path', type: 'image', label: t('chat.groupPicture'), bucket: 'media' },
          { name: 'member_ids', type: 'chips', label: t('chat.members_label'), options: friends, required: true },
          { name: 'description', type: 'area', label: t('chat.groupDescription'), max: 300 },
        ]}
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
    </Screen>
  );
}
