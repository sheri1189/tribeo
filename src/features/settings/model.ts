export type PrivacySettings = {
  who_can_request: 'everyone' | 'friends_of_friends' | 'nobody';
  discoverable: boolean;
  distance_visibility: 'everyone' | 'friends' | 'hidden';
  profile_visibility: 'everyone' | 'friends' | 'tribes';
  who_can_message: 'everyone' | 'friends' | 'nobody';
  who_can_follow: 'everyone' | 'approval' | 'nobody';
  show_online: boolean;
  show_last_seen: boolean;
  show_read_receipts: boolean;
  show_typing: boolean;
  contact_discovery: boolean;
  availability_visibility: 'private' | 'friends' | 'everyone';
};

export type Plan = {
  id: string;
  title: string;
  starts_at: string;
  place: string | null;
  notes: string | null;
  visibility: 'private' | 'friends';
};

export type PlannerActivity = {
  kind: 'event' | 'table_talk';
  id: string;
  title: string;
  starts_at: string;
  venue: string | null;
  friends_attending?: number;
  score?: number;
};

export type FriendPlan = {
  id: string;
  title: string;
  starts_at: string;
  place: string | null;
  owner: { first_name?: string } | null;
};

export type PlannerReminder = {
  id: string;
  plan_id: string | null;
  event_id: string | null;
  remind_at: string;
  title: string | null;
};

export type PlannerHome = {
  upcoming_plans: Plan[];
  history: Plan[];
  saved: PlannerActivity[];
  confirmed: PlannerActivity[];
  friends_plans: FriendPlan[];
  suggestions: PlannerActivity[];
  reminders: PlannerReminder[];
  availability: Record<string, string[]>;
  availability_visibility: 'private' | 'friends' | 'everyone';
};

export type SafetyHome = {
  reports: { id: string; target_type: string; reason: string; status: string; resolution: string | null; created_at: string }[];
  appeals: { id: string; message: string; status: string; resolution: string | null; created_at: string }[];
  support: { id: string; category: string; message: string; status: string; created_at: string }[];
  restrictions: { id: string; action: string; reason: string; expires_at: string | null; created_at: string }[];
  verification: { status: string; reason?: string | null };
  blocked_count: number;
};

export const REMINDER_OPTIONS = [0, 15, 60, 1440] as const;

export function planStartsAt(date: string, time: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^\d{2}:\d{2}$/.test(time)) return null;
  const parsed = new Date(`${date}T${time}:00`);
  return Number.isNaN(parsed.getTime()) ? null : parsed.toISOString();
}

export function splitStartsAt(iso: string): { date: string; time: string } {
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, '0');
  return {
    date: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`,
    time: `${pad(d.getHours())}:${pad(d.getMinutes())}`,
  };
}
