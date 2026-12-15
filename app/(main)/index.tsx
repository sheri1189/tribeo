import React from 'react';
import { PoolScreen } from '@/features/pool/PoolScreen';
import { CircleReveal } from '@/features/circle/CircleReveal';
import { CircleHome } from '@/features/circle/CircleHome';
import { useMyCircles } from '@/features/pool/usePool';
import { StateView } from '@/components/StateView';
import { ScreenContainer } from '@/components/ui/ScreenContainer';

/** Circle tab: invitation reveal → waiting → Circle Home → (no circle) pool status. */
export default function CircleTab() {
  const q = useMyCircles();
  const list = q.data ?? [];
  const invited = list.find((c) => c.my_status === 'invited' && ['forming', 'accepting', 'online_phase'].includes(c.status));
  const waiting = list.find((c) => c.my_status === 'active' && ['forming', 'accepting'].includes(c.status));
  const running = list.find((c) => ['active', 'paused'].includes(c.my_status) && ['online_phase', 'season', 'permanent', 'paused'].includes(c.status));
  if (q.isLoading || q.error) {
    return <ScreenContainer><StateView loading={q.isLoading} error={q.error} onRetry={() => void q.refetch()}>{null}</StateView></ScreenContainer>;
  }
  if (invited) return <CircleReveal circleId={invited.id} />;
  if (waiting) return <CircleReveal circleId={waiting.id} />;
  if (running) return <CircleHome circleId={running.id} />;
  return <PoolScreen />;
}
