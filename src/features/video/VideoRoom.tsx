import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { ScreenContainer } from '@/components/ui/ScreenContainer';
import { Avatar } from '@/components/ui/Avatar';
import { Banner } from '@/components/ui/Banner';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { IconButton } from '@/components/ui/IconButton';
import { Text } from '@/components/ui/Text';
import { StateView } from '@/components/StateView';
import { useCircleHome } from '@/features/circle/useCircle';
import { joinCall, type CallMode } from './provider';
import { t } from '@/i18n';
import { colors } from '@/theme/colors';
import { radius, spacing } from '@/theme/spacing';

const ICEBREAKERS = ['one', 'two', 'three'] as const;

/** Six-tile room. In mock mode only your own camera preview is live; other seats show avatars. */
export function VideoRoom({ circleId, mode }: { circleId: string; mode: CallMode }) {
  const router = useRouter();
  const home = useCircleHome(circleId);
  const session = useQuery({ queryKey: ['call', circleId, mode], gcTime: 0, retry: false, queryFn: () => joinCall(circleId, mode) });
  const [permission, requestPermission] = useCameraPermissions();
  const [muted, setMuted] = useState(false);
  const [cameraOn, setCameraOn] = useState(mode === 'video');
  const [facing, setFacing] = useState<'front' | 'back'>('front');
  const [drawer, setDrawer] = useState(false);
  const members = home.data?.members.filter((m) => m.status === 'active') ?? [];

  if (session.error?.message === 'locked') {
    return (
      <ScreenContainer testID="screen-room-locked">
        <EmptyState icon="locked" title={t('video.lockedTitle')} message={t(mode === 'video' ? 'video.lockedVideo' : 'video.lockedAudio')} />
        <Button leadingIcon="chevronLeft" title={t('common.back')} variant="secondary" onPress={() => router.back()} />
      </ScreenContainer>
    );
  }

  return (
    <ScreenContainer testID="screen-room">
      <StateView loading={session.isLoading || home.isLoading} error={session.error ?? home.error} onRetry={() => { void session.refetch(); void home.refetch(); }}>
        {session.data?.kind === 'mock' ? <Banner tone="info" message={t('video.mock')} /> : null}
        <View style={styles.grid}>
          {members.map((m) => (
            <View key={m.user_id} style={styles.tile} accessibilityLabel={m.first_name}>
              {m.is_me && cameraOn && permission?.granted ? (
                <CameraView style={StyleSheet.absoluteFill} facing={facing} />
              ) : (
                <Avatar avatarKey={m.avatar_key} size={64} />
              )}
              <Text variant="caption" style={styles.name}>{m.is_me ? t('common.you') : m.first_name}</Text>
            </View>
          ))}
        </View>
        {cameraOn && !permission?.granted ? <Button title={t('video.allowCamera')} leadingIcon="camera" variant="secondary" onPress={() => void requestPermission()} /> : null}
        <View style={styles.controls}>
          <IconButton icon={muted ? 'micOff' : 'mic'} label={t(muted ? 'video.unmute' : 'video.mute')} onPress={() => setMuted(!muted)} filled={!muted} testID="btn-mute" />
          {mode === 'video' ? (
            <>
              <IconButton icon={cameraOn ? 'video' : 'videoOff'} label={t(cameraOn ? 'video.cameraOff' : 'video.cameraOn')} onPress={() => setCameraOn(!cameraOn)} filled={cameraOn} testID="btn-camera" />
              <IconButton icon="switchCamera" label={t('video.switch')} onPress={() => setFacing(facing === 'front' ? 'back' : 'front')} testID="btn-switch" />
            </>
          ) : null}
          <IconButton icon="lightbulb" label={t('video.icebreakers')} onPress={() => setDrawer(true)} testID="btn-icebreakers" />
          <IconButton icon="hangup" label={t('video.leave')} onPress={() => router.back()} testID="btn-leave-call" />
        </View>
      </StateView>
      <BottomSheet visible={drawer} onClose={() => setDrawer(false)} title={t('video.icebreakers')}>
        <View style={{ gap: spacing.md, paddingBottom: spacing.xl }}>
          {ICEBREAKERS.map((k) => (
            <Card key={k}><Text variant="body">{t(`video.cards.${k}`)}</Text></Card>
          ))}
        </View>
      </BottomSheet>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, justifyContent: 'center', marginVertical: spacing.md },
  tile: { width: '47%', aspectRatio: 1, borderRadius: radius.card, overflow: 'hidden', backgroundColor: colors.surfaceRaised, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: colors.border },
  name: { position: 'absolute', bottom: spacing.xs, start: spacing.sm },
  controls: { flexDirection: 'row', justifyContent: 'center', gap: spacing.md },
});
