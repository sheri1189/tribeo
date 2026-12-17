import * as Linking from 'expo-linking';
import * as SecureStore from 'expo-secure-store';

/** The link a friend receives. A web domain is used when one is configured, otherwise the app's own scheme. */
export function inviteLink(token: string): string {
  const base = process.env.EXPO_PUBLIC_INVITE_BASE_URL;
  return base ? `${base.replace(/\/?$/, '/')}${token}` : Linking.createURL(`invite/${token}`);
}

export type Channel = 'whatsapp' | 'sms' | 'email' | 'link' | 'share';

/** The address that opens the chosen app with the message filled in. `link` and `share` have none. */
export function channelUrl(channel: Channel, hint: string, text: string, subject: string): string | null {
  const body = encodeURIComponent(text);
  if (channel === 'whatsapp') {
    const digits = hint.replace(/\D/g, '');
    return `https://wa.me/${digits}?text=${body}`;
  }
  if (channel === 'sms') return `sms:${hint.replace(/[^\d+]/g, '')}?body=${body}`;
  if (channel === 'email') return `mailto:${encodeURIComponent(hint)}?subject=${encodeURIComponent(subject)}&body=${body}`;
  return null;
}

/** An invitation opened before signing in is kept until the person has an account. */
const KEY = 'tb.invite';
export const keepInvite = (token: string) => SecureStore.setItemAsync(KEY, token);
export async function takeInvite(): Promise<string | null> {
  const token = await SecureStore.getItemAsync(KEY);
  if (token) await SecureStore.deleteItemAsync(KEY);
  return token;
}
