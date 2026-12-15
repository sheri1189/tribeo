import React from 'react';
import { useRouter } from 'expo-router';
import { AuthLayout } from '@/features/auth/AuthLayout';
import { Card } from '@/components/ui/Card';
import { ListItem } from '@/components/ui/ListItem';
import { toast } from '@/components/ui/Toast';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/features/auth/useAuth';

/** Development-only tools (route is gated in app/dev/_layout.tsx). Strings are intentionally English-only. */
export default function DevHome() {
  const router = useRouter();
  const { profile, refresh } = useAuth();
  const staff = profile?.role === 'admin' || profile?.role === 'moderator';
  const promote = async () => {
    const { error } = await supabase.rpc('dev_promote_self');
    if (error) toast.error(error.message);
    else {
      toast.success('You are now an admin');
      await refresh();
    }
  };
  return (
    <AuthLayout title="Developer tools" subtitle={`Signed in as ${profile?.first_name ?? '?'} (${profile?.role ?? 'user'})`} onBack={() => router.back()} testID="screen-dev">
      <Card>
        <ListItem icon="settings" title="UI kit" chevron onPress={() => router.push('/dev/ui-kit')} />
        <ListItem icon="time" title="Time Machine" chevron onPress={() => router.push('/dev/time-machine')} testID="li-time" />
        <ListItem icon="shield" title="Promote me to admin" subtitle="Needs app_config.dev_mode = true" onPress={() => void promote()} testID="li-promote" />
        {staff ? <ListItem icon="sparkles" title="Admin" chevron onPress={() => router.push('/admin')} testID="li-admin" /> : null}
      </Card>
    </AuthLayout>
  );
}
