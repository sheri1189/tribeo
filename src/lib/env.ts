// Only EXPO_PUBLIC_* values may ever be read from client code. Secrets live in Edge Function env.
export const env = {
  supabaseUrl: process.env.EXPO_PUBLIC_SUPABASE_URL ?? '',
  supabaseKey: process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? '',
  livekitUrl: process.env.EXPO_PUBLIC_LIVEKIT_URL ?? '',
  posthogKey: process.env.EXPO_PUBLIC_POSTHOG_KEY ?? '',
  sentryDsn: process.env.EXPO_PUBLIC_SENTRY_DSN ?? '',
  revenueCatIos: process.env.EXPO_PUBLIC_REVENUECAT_IOS_KEY ?? '',
  revenueCatAndroid: process.env.EXPO_PUBLIC_REVENUECAT_ANDROID_KEY ?? '',
  isDev: __DEV__,
};

export const isSupabaseConfigured = (): boolean => Boolean(env.supabaseUrl && env.supabaseKey);

/** Dev-only screens (UI kit, Time Machine). Enabled in __DEV__ or when EXPO_PUBLIC_DEV_TOOLS=1 (demo builds). */
export const devToolsEnabled = (): boolean => __DEV__ || process.env.EXPO_PUBLIC_DEV_TOOLS === '1';
