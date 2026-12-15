import React, { useState } from 'react';
import { View } from 'react-native';
import { useRouter } from 'expo-router';
import { useQueryClient } from '@tanstack/react-query';
import { AuthLayout } from '@/features/auth/AuthLayout';
import { Card } from '@/components/ui/Card';
import { Text } from '@/components/ui/Text';
import { Button } from '@/components/ui/Button';
import { Banner } from '@/components/ui/Banner';
import { SectionHeader } from '@/components/ui/SectionHeader';
import { toast } from '@/components/ui/Toast';
import { supabase } from '@/lib/supabase';
import { syncTime, useNow } from '@/lib/useTime';
import { describeMultiplier, getTimeState, multiplierForDayMinutes } from '@/lib/time';
import { useAuth } from '@/features/auth/useAuth';
import { spacing } from '@/theme/spacing';

const SPEEDS = [
  { label: 'Real time (1×)', m: 1 },
  { label: '1 day = 1 hour', m: 24 },
  { label: '1 day = 10 min', m: multiplierForDayMinutes(10) },
  { label: '1 day = 2 min', m: multiplierForDayMinutes(2) },
];
const JUMPS = [1, 3, 7, 30];

/** Dev Time Machine (admin only). Changes the server's `effective_now()` for everyone in this project. */
export default function TimeMachine() {
  const router = useRouter();
  const qc = useQueryClient();
  const isAdmin = useAuth((s) => s.profile?.role === 'admin');
  const now = useNow(500);
  const [busy, setBusy] = useState(false);
  const st = getTimeState();

  const run = async (fn: () => PromiseLike<{ error: { message: string } | null }>) => {
    setBusy(true);
    const { error } = await fn();
    if (error) toast.error(error.message);
    else {
      await syncTime();
      void qc.invalidateQueries();
    }
    setBusy(false);
  };
  const setSpeed = (m: number, jump = 0) => run(() => supabase.rpc('admin_set_time_multiplier', { p_multiplier: m, p_jump_days: jump }));

  return (
    <AuthLayout title="Time Machine" subtitle="Development only. Affects the whole project." onBack={() => router.back()} testID="screen-time-machine">
      {!isAdmin ? <Banner tone="warning" message="Admin only. Open Developer tools → Promote me to admin first." /> : null}
      <Card glow>
        <Text variant="caption" color="textMuted">Effective time</Text>
        <Text variant="h2" tabular>{now.toLocaleString()}</Text>
        <Text variant="caption" color="textMuted">{describeMultiplier(st.multiplier)}</Text>
      </Card>
      <SectionHeader title="Speed" />
      <View style={{ gap: spacing.sm }}>
        {SPEEDS.map((s) => <Button key={s.label} title={s.label} variant={Math.abs(st.multiplier - s.m) < 0.01 ? 'primary' : 'secondary'} size="md" disabled={!isAdmin || busy} onPress={() => void setSpeed(s.m)} />)}
      </View>
      <SectionHeader title="Jump forward" />
      <View style={{ flexDirection: 'row', gap: spacing.sm, flexWrap: 'wrap' }}>
        {JUMPS.map((d) => <Button key={d} title={`+${d} day${d > 1 ? 's' : ''}`} variant="secondary" size="md" fullWidth={false} disabled={!isAdmin || busy} onPress={() => void setSpeed(Math.max(st.multiplier, 1), d)} testID={`jump-${d}`} />)}
      </View>
      <Button title="Reset to real time" variant="danger" size="md" disabled={!isAdmin || busy} onPress={() => void run(() => supabase.rpc('admin_reset_time'))} testID="btn-reset-time" />
    </AuthLayout>
  );
}
