import React from 'react';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { FormScreen } from '@/components/form/FormScreen';
import { Screen } from '@/components/Screen';
import { StateView } from '@/components/StateView';
import { SkeletonList } from '@/components/ui/Skeleton';
import { optionsFor } from '@/features/onboarding/model';
import { useFriendOptions } from '@/features/social/FriendPicker';
import { useCategories } from '@/lib/categories';
import { call, refresh, useRpc } from '@/lib/rpc';
import { t } from '@/i18n';

const WHO = ['members', 'moderators', 'admins'];

export default function TribeForm() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const router = useRouter();
  const categories = useCategories('tribe');
  const friends = useFriendOptions();
  const existing = useRpc<Record<string, unknown>>('get_tribe', { p_id: id }, { enabled: !!id });
  const title = id ? t('tribes.edit') : t('tribes.create');
  if (id && !existing.data) {
    return (
      <Screen title={title}>
        <StateView loading={existing.isPending} error={existing.error} onRetry={() => void existing.refetch()} skeleton={<SkeletonList />} empty={!existing.isPending} emptyProps={{ icon: 'users', title: t('common.notFound') }}>
          {null}
        </StateView>
      </Screen>
    );
  }

  return (
    <FormScreen
      title={title}
      initial={existing.data ? { ...existing.data, picture_path: existing.data.picture } : { privacy: 'private', join_approval: true, who_can_post: 'members', who_can_invite: 'admins' }}
      fields={[
        { name: 'picture_path', type: 'image', label: t('tribes.picture'), bucket: 'media', aspect: [1, 1] },
        { name: 'name', label: t('tribes.name'), placeholder: t('tribes.namePlaceholder'), required: true, min: 3, max: 40, icon: 'users' },
        { name: 'description', type: 'area', label: t('tribes.description'), max: 500 },
        { name: 'privacy', type: 'select', label: t('tribes.privacy'), options: optionsFor('privacy', ['public', 'private']), required: true, icon: 'shield' },
        { name: 'category_id', type: 'select', label: t('tribes.category'), options: categories },
        { name: 'rules', type: 'area', label: t('tribes.rules'), max: 800 },
        ...(id ? [] : [{ name: 'friend_ids', type: 'chips' as const, label: t('tribes.addFriends'), options: friends }]),
        { name: 'join_approval', type: 'switch', label: t('tribes.joinApproval') },
        { name: 'who_can_post', type: 'select', label: t('tribes.whoPost'), options: optionsFor('role', WHO) },
        { name: 'who_can_invite', type: 'select', label: t('tribes.whoInvite'), options: optionsFor('role', WHO) },
      ]}
      submitLabel={id ? t('common.save') : t('tribes.create')}
      onSubmit={async (v) => {
        const r = await call<string>(id ? 'update_tribe' : 'create_tribe', id ? { p_id: id, p: v } : { p: v });
        if (r.ok) {
          await refresh('tribes_home', 'get_tribe');
          if (id) router.back();
          else router.replace({ pathname: '/(main)/tribes/[id]', params: { id: r.data } } as never);
        }
        return r;
      }}
    />
  );
}
