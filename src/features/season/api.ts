import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';

export type MeetupStatus = 'proposed' | 'voting' | 'confirmed' | 'completed' | 'cancelled';
export type Season = {
  status: 'none' | 'voting' | 'active' | 'completed';
  eligible: boolean; starts_on: string | null; week_count: number; yes: number; needed: number; members: number; my_vote: boolean | null;
  weeks: { id: string; week: number; theme: string; status: MeetupStatus; scheduled_at: string | null; cafe_name: string | null; checked_in: boolean }[];
};
export type DeckCard = { id: string; type: 'icebreaker' | 'game' | 'reflection' | 'challenge'; title: string; body: string; duration_min: number; intensity: number };
export type Meetup = {
  id: string; circle_id: string; week: number; theme: string; status: MeetupStatus; scheduled_at: string | null;
  options: { id: string; at: string; cafe_name: string | null; cafe_address: string | null; votes: number }[];
  my_vote: string | null;
  cafe: { name: string; address: string | null; lat: number | null; lng: number | null; offer: string | null } | null;
  my_rsvp: 'going' | 'maybe' | 'no' | null; checked_in: boolean; reflected: boolean; going: number; check_in_open: boolean;
  deck: { week: number; cards: DeckCard[] } | null;
};

const check = <T>({ data, error }: { data: T; error: { message: string } | null }) => {
  if (error) throw new Error(error.message);
  return data;
};

export const useSeason = (circleId: string | undefined) =>
  useQuery({
    queryKey: ['season', circleId], enabled: !!circleId, refetchInterval: 20_000,
    queryFn: async () => {
      check(await supabase.rpc('tick_season', { p_circle: circleId! }));
      return check(await supabase.rpc('get_season', { p_circle: circleId! })) as unknown as Season;
    },
  });

export const useMeetup = (id: string | undefined) =>
  useQuery({ queryKey: ['meetup', id], enabled: !!id, refetchInterval: 20_000, queryFn: async () => check(await supabase.rpc('get_meetup', { p_id: id! })) as unknown as Meetup });

export function useSeasonActions() {
  const qc = useQueryClient();
  const onSuccess = () => {
    void qc.invalidateQueries({ queryKey: ['season'] });
    void qc.invalidateQueries({ queryKey: ['meetup'] });
  };
  return {
    voteSeason: useMutation({ mutationFn: async (i: { circleId: string; yes: boolean }) => check(await supabase.rpc('vote_season', { p_circle: i.circleId, p_yes: i.yes })), onSuccess }),
    extraSeason: useMutation({ mutationFn: async (circleId: string) => check(await supabase.rpc('start_extra_season', { p_circle: circleId })), onSuccess }),
    voteSlot: useMutation({ mutationFn: async (i: { id: string; option: string }) => check(await supabase.rpc('vote_meetup', { p_id: i.id, p_option: i.option })), onSuccess }),
    rsvp: useMutation({ mutationFn: async (i: { id: string; response: string }) => check(await supabase.rpc('rsvp_meetup', { p_id: i.id, p_response: i.response })), onSuccess }),
    checkIn: useMutation({
      mutationFn: async (i: { id: string; code: string; lat?: number; lng?: number }) => check(await supabase.rpc('check_in', { p_id: i.id, p_code: i.code, p_lat: i.lat, p_lng: i.lng })),
      onSuccess,
    }),
    reflect: useMutation({
      mutationFn: async (i: { id: string; mood: number; safety: number; note: string }) => check(await supabase.rpc('submit_reflection', { p_id: i.id, p_mood: i.mood, p_safety: i.safety, p_note: i.note || undefined })),
      onSuccess,
    }),
  };
}

/** Server error codes from check_in mapped to copy keys. */
export const checkInErrorKey = (message: string) =>
  `season.checkInError.${['wrong_code', 'too_far', 'location_required', 'check_in_closed'].find((c) => message.includes(c)) ?? 'generic'}`;

/** Payload printed in a café's QR code: `circlesync:checkin:<code>`. Plain codes are accepted too. */
export const parseCheckInCode = (scanned: string) => scanned.trim().split(':').pop()!.toUpperCase();
