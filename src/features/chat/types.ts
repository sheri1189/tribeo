import type { PersonSummary } from '@/components/PersonRow';

export type Conversation = {
  id: string;
  kind: 'direct' | 'group' | 'tribe';
  title: string | null;
  picture: string | null;
  other: PersonSummary | null;
  muted: boolean;
  unread: number;
  last: { text: string | null; kind: string; at: string; mine: boolean; sender: string | null } | null;
};

export type ConversationDetail = Conversation & {
  description: string | null;
  tribe_id: string | null;
  can_send: boolean;
  can_remove_messages?: boolean;
  can_edit_group?: boolean;
  show_typing: boolean;
  online?: boolean;
  last_seen?: string | null;
  my_role: 'admin' | 'member';
  members: (PersonSummary & { role: 'admin' | 'member' })[];
};

export type Attachment = { path: string; mime_type: string; size_bytes: number; duration_seconds: number | null; file_name: string | null };

export type Message = {
  id: string;
  kind: 'text' | 'image' | 'video' | 'voice' | 'file' | 'system';
  created_at: string;
  mine: boolean;
  sender_id: string | null;
  sender: string | null;
  body: string | null;
  deleted: boolean;
  edited: boolean;
  automated: boolean;
  client_id: string | null;
  reply: { id: string; text: string | null; sender: string | null } | null;
  attachments: Attachment[];
  reactions: { emoji: string; count: number; mine: boolean }[];
  status: 'sent' | 'delivered' | 'read' | null;
};

export const REACTIONS = ['👍', '❤️', '😂', '😮', '😢', '🙏'];
export const EMOJI = ['😀', '😂', '😍', '😎', '🤔', '😭', '👍', '👏', '🙌', '🙏', '🔥', '🎉', '❤️', '☕', '🍕', '🥾'];
