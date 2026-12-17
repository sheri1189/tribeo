import React from 'react';
import { ChipSelect } from '@/features/onboarding/ChipSelect';
import type { PersonSummary } from '@/components/PersonRow';
import { useRpc } from '@/lib/rpc';

export function useFriendOptions(exclude: string[] = []) {
  const friends = useRpc<PersonSummary[]>('my_friends', { p_search: null });
  return (friends.data ?? []).filter((f) => !exclude.includes(f.user_id)).map((f) => ({ value: f.user_id, label: f.first_name ?? f.username ?? '' }));
}

export function FriendPicker({ label, value, onChange, exclude }: { label: string; value: string[]; onChange: (v: string[]) => void; exclude?: string[] }) {
  const options = useFriendOptions(exclude);
  return <ChipSelect testID="friends" label={label} options={options} value={value} onChange={onChange} />;
}
