import 'react-native-url-polyfill/auto';
import { createClient } from '@supabase/supabase-js';
import type { Database } from '@/types/database';
import { env } from './env';
import { trackedFetch } from './analytics';
import { secureStorage } from './secureStorage';

// The app uses ONLY the publishable key. The secret key never enters the bundle.
export const supabase = createClient<Database>(
  env.supabaseUrl || 'https://placeholder.supabase.co',
  env.supabaseKey || 'placeholder-publishable-key',
  {
    auth: {
      storage: secureStorage,
      autoRefreshToken: true,
      persistSession: true,
      detectSessionInUrl: false,
    },
    global: { fetch: trackedFetch },
    realtime: { params: { eventsPerSecond: 10 } },
  },
);
