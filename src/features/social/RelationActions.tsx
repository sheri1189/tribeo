import React, { useState } from 'react';
import { View } from 'react-native';
import { useRouter } from 'expo-router';
import { SchemaForm } from '@/components/form/SchemaForm';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { Button } from '@/components/ui/Button';
import { confirm } from '@/components/ui/Dialog';
import { toast } from '@/components/ui/Toast';
import { call, refresh, type CallResult } from '@/lib/rpc';
import { t } from '@/i18n';
import type { Card } from '@/features/discover/model';

const changed = () => refresh('get_profile', 'my_friends', 'my_friend_requests', 'follow_list', 'blocked_list', 'saved_people');

/** Runs a social action, reloads the affected lists and shows a failure. */
export async function act(fn: string, args: Record<string, unknown>, done?: string): Promise<boolean> {
  const r = await call(fn, args);
  if (!r.ok) {
    toast.error(r.message);
    return false;
  }
  if (done) toast.success(done);
  await changed();
  return true;
}

export function FriendRequestSheet({ userId, name, visible, onClose, onSent }: { userId: string; name: string; visible: boolean; onClose: () => void; onSent?: () => void }) {
  return (
    <BottomSheet visible={visible} onClose={onClose} title={t('social.requestTitle', { name })}>
      <View style={{ gap: 12 }}>
        <SchemaForm
          fields={[{ name: 'message', type: 'area', label: t('forms.requestMessage.label'), placeholder: t('forms.requestMessage.placeholder'), max: 200 }]}
          submitLabel={t('social.sendRequest')}
          submitIcon="send"
          onSubmit={async (v): Promise<CallResult> => {
            const r = await call('send_friend_request', { p_user: userId, p_message: v.message });
            if (r.ok) {
              onClose();
              toast.success(t('social.requestSent'));
              onSent?.();
              await changed();
            }
            return r;
          }}
          secondary={[{ title: t('common.cancel'), icon: 'close', testID: 'btn-cancel-request-sheet', onPress: onClose }]}
        />
      </View>
    </BottomSheet>
  );
}

/** Friend, follow, block and report buttons for someone else's profile. */
export function RelationActions({ person }: { person: Pick<Card, 'user_id' | 'first_name' | 'relation'> }) {
  const router = useRouter();
  const [sheet, setSheet] = useState(false);
  const { user_id: id, first_name: name, relation } = person;

  const remove = async () => {
    if (await confirm({ title: t('social.removeTitle', { name }), destructive: true, confirmLabel: t('social.removeFriend'), icon: 'userX' })) await act('remove_friend', { p_user: id });
  };
  const block = async () => {
    if (await confirm({ title: t('social.blockTitle', { name }), message: t('social.blockMessage'), destructive: true, confirmLabel: t('social.block'), icon: 'block' })) {
      if (await act('block_user', { p_user: id }, t('social.blocked', { name }))) router.back();
    }
  };

  return (
    <View style={{ gap: 8 }}>
      {relation.friend ? (
        <Button title={t('social.removeFriend')} leadingIcon="userX" variant="secondary" size="md" onPress={() => void remove()} testID="btn-remove-friend" />
      ) : relation.request === 'received' ? (
        <>
          <Button title={t('social.accept')} leadingIcon="userCheck" size="md" onPress={() => void act('respond_friend_request', { p_id: relation.request_id, p_accept: true })} testID="btn-accept" />
          <Button title={t('social.decline')} leadingIcon="close" variant="secondary" size="md" onPress={() => void act('respond_friend_request', { p_id: relation.request_id, p_accept: false })} />
        </>
      ) : relation.request === 'sent' ? (
        <Button title={t('social.cancelRequest')} leadingIcon="close" variant="secondary" size="md" onPress={() => void act('cancel_friend_request', { p_id: relation.request_id })} testID="btn-cancel-request" />
      ) : (
        <Button title={t('social.addFriend')} leadingIcon="userAdd" size="md" onPress={() => setSheet(true)} testID="btn-add-friend" />
      )}
      {relation.following ? (
        <Button title={relation.following === 'pending' ? t('social.followPending') : t('social.unfollow')} leadingIcon="check" variant="secondary" size="md" onPress={() => void act('unfollow_user', { p_user: id })} testID="btn-unfollow" />
      ) : (
        <Button title={t('social.follow')} leadingIcon="plus" variant="secondary" size="md" onPress={() => void act('follow_user', { p_user: id })} testID="btn-follow" />
      )}
      <Button title={t('report.title')} leadingIcon="report" variant="ghost" size="sm" testID="btn-report"
        onPress={() => router.push({ pathname: '/(main)/report', params: { type: 'user', user: id } } as never)} />
      <Button title={t('social.block')} leadingIcon="block" variant="ghost" size="sm" onPress={() => void block()} testID="btn-block" />
      <FriendRequestSheet userId={id} name={name} visible={sheet} onClose={() => setSheet(false)} />
    </View>
  );
}
