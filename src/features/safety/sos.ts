import { Linking, Platform } from 'react-native';
import * as Location from 'expo-location';
import { supabase } from '@/lib/supabase';

export const smsUrl = (phones: string[], body: string, os: string = Platform.OS) =>
  `sms:${phones.join(',')}${os === 'ios' ? '&' : '?'}body=${encodeURIComponent(body)}`;

/**
 * Flags staff and opens the SMS composer to every trusted contact. The location goes only into the message on this
 * device; it is never sent to our servers. Returns false when there are no trusted contacts.
 */
export async function sendSos(message: string, meetupId?: string): Promise<boolean> {
  // Location is best-effort: a denied permission or slow fix must never delay the alert.
  const where = (async () => {
    const { granted } = await Location.requestForegroundPermissionsAsync();
    if (!granted) return '';
    const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
    return ` https://maps.google.com/?q=${pos.coords.latitude},${pos.coords.longitude}`;
  })().catch(() => '');
  const [{ data, error }, link] = await Promise.all([
    supabase.rpc('sos', { p_meetup: meetupId }),
    Promise.race([where, new Promise<string>((r) => setTimeout(() => r(''), 5000))]),
  ]);
  if (error) throw new Error(error.message);
  const phones = ((data ?? []) as { phone: string }[]).map((c) => c.phone);
  if (!phones.length) return false;
  await Linking.openURL(smsUrl(phones, message + link));
  return true;
}
