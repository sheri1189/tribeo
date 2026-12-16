import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';
import { uploadImage } from '@/lib/storage';

export type MemoryBook = {
  name: string; day: number; status: string; my_consent: boolean;
  answers: { id: string; day: number; prompt: string; name: string; body: string }[];
  items: { id: string; kind: 'joke' | 'photo'; body: string | null; media_path: string | null; name: string; mine: boolean }[];
  meetups: { week: number; theme: string; cafe: string | null }[];
};
export type Graduation = { eligible: boolean; permanent: boolean; graduated_at: string | null; needed: number; yes: number; my_vote: boolean | null; ritual: string[] | null };

const check = <T>({ data, error }: { data: T; error: { message: string } | null }) => {
  if (error) throw new Error(error.message);
  return data;
};

export const useMemoryBook = (circleId: string | undefined) =>
  useQuery({ queryKey: ['memory', circleId], enabled: !!circleId, queryFn: async () => check(await supabase.rpc('get_memory_book', { p_circle: circleId! })) as unknown as MemoryBook });

export const useGraduation = (circleId: string | undefined) =>
  useQuery({ queryKey: ['graduation', circleId], enabled: !!circleId, queryFn: async () => check(await supabase.rpc('get_graduation', { p_circle: circleId! })) as unknown as Graduation });

export function useMemoryActions(circleId: string, userId: string) {
  const qc = useQueryClient();
  const onSuccess = () => {
    void qc.invalidateQueries({ queryKey: ['memory'] });
    void qc.invalidateQueries({ queryKey: ['graduation'] });
  };
  return {
    consent: useMutation({ mutationFn: async (include: boolean) => check(await supabase.rpc('set_memory_consent', { p_circle: circleId, p_include: include })), onSuccess }),
    addJoke: useMutation({ mutationFn: async (text: string) => check(await supabase.rpc('add_memory_item', { p_circle: circleId, p_kind: 'joke', p_body: text })), onSuccess }),
    addPhoto: useMutation({
      mutationFn: async (uri: string) => {
        const path = await uploadImage('responses', `${circleId}/${userId}`, uri);
        return check(await supabase.rpc('add_memory_item', { p_circle: circleId, p_kind: 'photo', p_media_path: path }));
      },
      onSuccess,
    }),
    remove: useMutation({
      mutationFn: async (item: { id: string; media_path: string | null }) => {
        check(await supabase.rpc('remove_memory_item', { p_id: item.id }));
        if (item.media_path) await supabase.storage.from('responses').remove([item.media_path]);
      },
      onSuccess,
    }),
    votePermanent: useMutation({ mutationFn: async (yes: boolean) => check(await supabase.rpc('vote_permanent', { p_circle: circleId, p_yes: yes })), onSuccess }),
  };
}
