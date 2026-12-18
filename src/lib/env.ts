// Only EXPO_PUBLIC_* values may ever be read from client code. Secrets live in Edge Function env.
export const env = {
  supabaseUrl: process.env.EXPO_PUBLIC_SUPABASE_URL ?? '',
  supabaseKey: process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? '',
  sentryDsn: process.env.EXPO_PUBLIC_SENTRY_DSN ?? '',
  stunUrls: (process.env.EXPO_PUBLIC_STUN_URLS || 'stun:stun.l.google.com:19302,stun:stun1.l.google.com:19302')
    .split(',')
    .map((s: string) => s.trim())
    .filter(Boolean),
  isDev: __DEV__,
};

export const isSupabaseConfigured = (): boolean => Boolean(env.supabaseUrl && env.supabaseKey);

/** Dev-only screens (UI kit). Enabled in __DEV__ or when EXPO_PUBLIC_DEV_TOOLS=1 (demo builds). */
export const devToolsEnabled = (): boolean => __DEV__ || process.env.EXPO_PUBLIC_DEV_TOOLS === '1';
