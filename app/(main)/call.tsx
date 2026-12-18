import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Vibration, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { PersonAvatar } from '@/components/PersonRow';
import { Avatar } from '@/components/ui/Avatar';
import { Badge } from '@/components/ui/Badge';
import { Banner, OfflineBanner } from '@/components/ui/Banner';
import { Button } from '@/components/ui/Button';
import { Icon } from '@/components/ui/Icon';
import { IconButton } from '@/components/ui/IconButton';
import { Loader } from '@/components/ui/Loader';
import { Text } from '@/components/ui/Text';
import { toast } from '@/components/ui/Toast';
import { formatSeconds } from '@/components/ui/VoicePlayer';
import { useAuth } from '@/features/auth/useAuth';
import { requestCallPermissions, type CallKind, type CallSession } from '@/features/calls/model';
import { useCallEngine } from '@/features/calls/useCallEngine';
import { loadWebRTC } from '@/features/calls/webrtc';
import {
  endNativeCall,
  onNativeCallMuted,
  reportNativeCallConnected,
  reportNativeOutgoingCall,
  setNativeCallMuted,
} from '@/features/calls/nativeCall';
import { openAppSettings } from '@/lib/permissions';
import { triggerNotificationDelivery } from '@/features/notifications/push';
import { call, refresh, useRpc } from '@/lib/rpc';
import { useLive } from '@/lib/useLive';
import { colors } from '@/theme/colors';
import { radius } from '@/theme/spacing';
import { t } from '@/i18n';

export default function CallScreen() {
  const params = useLocalSearchParams<{
    call?: string;
    conversation?: string;
    kind?: string;
    incoming?: string;
    nativeAnswer?: string;
  }>();
  const router = useRouter();
  const userId = useAuth((s) => s.session?.user.id) ?? '';
  const callKind: CallKind = params.kind === 'video' ? 'video' : 'voice';

  const [callId, setCallId] = useState<string | null>(params.call ?? null);
  const [accepted, setAccepted] = useState(false);
  const [localEnded, setLocalEnded] = useState(false);
  const [permError, setPermError] = useState<'mic' | 'camera' | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [elapsedSec, setElapsedSec] = useState(0);

  const startedRef = useRef(false);
  const intentionalCloseRef = useRef(false);
  const liveRef = useRef<{ callId: string | null; phase: string }>({ callId: null, phase: 'init' });
  const detail = useRpc<CallSession>(
    'get_call',
    { p_call_id: callId },
    { enabled: Boolean(callId), refetchInterval: 4_000 },
  );
  useLive(
    'call_sessions',
    ['get_call', 'call_history', 'incoming_calls'],
    callId ? `id=eq.${callId}` : undefined,
  );
  useLive(
    'call_participants',
    ['get_call', 'incoming_calls'],
    callId ? `call_id=eq.${callId}` : undefined,
  );

  const session = detail.data;
  const self = session?.participants.find((p) => p.user_id === userId);
  const terminal = Boolean(
    session && ['ended', 'missed', 'rejected', 'cancelled'].includes(session.status),
  );
  const phase: 'init' | 'incoming' | 'outgoing' | 'active' | 'ended' =
    localEnded || terminal
      ? 'ended'
      : params.incoming === '1' && !accepted && !self?.joined_at
        ? 'incoming'
        : accepted ||
            self?.joined_at ||
            (session?.status === 'active' && session.started_by === userId)
          ? 'active'
          : callId
            ? 'outgoing'
            : 'init';
  const joinedPeerIds = useMemo(
    () =>
      (session?.participants ?? [])
        .filter((p) => p.user_id !== userId && p.joined_at && !p.left_at)
        .map((p) => p.user_id),
    [session?.participants, userId],
  );

  const engine = useCallEngine({
    callId,
    userId,
    kind: detail.data?.kind ?? callKind,
    active: phase === 'active' || phase === 'outgoing',
    peerIds: session ? joinedPeerIds : undefined,
  });

  const closeScreen = useCallback(() => {
    intentionalCloseRef.current = true;
    engine.cleanup();
    if (router.canGoBack()) router.back();
    else router.replace('/(main)/(tabs)/messages' as never);
  }, [engine, router]);

  useEffect(() => {
    if (params.call || startedRef.current || !params.conversation) return;
    startedRef.current = true;
    let alive = true;

    const launch = async () => {
      const rtc = await loadWebRTC();
      if (!alive) return;
      if (!rtc) {
        setErrorMsg(t('calls.devBuildNotice'));
        return;
      }
      const perm = await requestCallPermissions(callKind);
      if (!alive) return;
      if (!perm.ok) {
        setPermError(perm.denied);
        return;
      }
      const r = await call<CallSession>('start_call', {
        p_conversation_id: params.conversation,
        p_kind: callKind,
      });
      if (!alive) return;
      if (!r.ok) {
        setErrorMsg(r.message);
        return;
      }
      setCallId(r.data.id);
      const callee = r.data.participants.find((participant) => participant.user_id !== userId);
      void reportNativeOutgoingCall(r.data, r.data.title ?? callee?.first_name ?? 'Tribeo');
      triggerNotificationDelivery();
      await refresh('call_history');
    };

    void launch();
    return () => {
      alive = false;
    };
  }, [callKind, params.call, params.conversation, userId]);

  useEffect(() => {
    liveRef.current = { callId, phase };
  }, [callId, phase]);

  useEffect(() => {
    return () => {
      const live = liveRef.current;
      if (
        !intentionalCloseRef.current &&
        live.callId &&
        (live.phase === 'active' || live.phase === 'outgoing')
      ) {
        void call('end_call', {
          p_call_id: live.callId,
          p_reason: live.phase === 'outgoing' ? 'missed' : 'ended',
        });
      }
    };
  }, []);

  useEffect(() => {
    if (phase === 'active' && callId) void reportNativeCallConnected(callId);
  }, [callId, phase]);

  useEffect(() => {
    if (!callId) return;
    return onNativeCallMuted((id, muted) => {
      if (id === callId) engine.applyMuted(muted);
    });
  }, [callId, engine]);

  useEffect(() => {
    if (!terminal) return;
    if (callId && session)
      void endNativeCall(
        callId,
        session.status === 'active' || session.status === 'ringing' ? 'ended' : session.status,
      );
    engine.cleanup();
    const timer = setTimeout(() => closeScreen(), 1200);
    return () => clearTimeout(timer);
  }, [callId, closeScreen, engine, session, terminal]);

  useEffect(() => {
    if (phase !== 'incoming') return;
    Vibration.vibrate([0, 600, 400, 600], true);
    return () => Vibration.cancel();
  }, [phase]);

  useEffect(() => {
    if (!callId || (phase !== 'active' && phase !== 'outgoing')) return;
    void call('heartbeat_call', { p_call_id: callId });
    const id = setInterval(() => void call('heartbeat_call', { p_call_id: callId }), 20_000);
    return () => clearInterval(id);
  }, [callId, phase]);

  useEffect(() => {
    if (phase !== 'outgoing' || !callId) return;
    const timeout = setTimeout(() => {
      void call('end_call', { p_call_id: callId, p_reason: 'missed' }).then(() => {
        triggerNotificationDelivery();
        closeScreen();
      });
    }, 45_000);
    return () => clearTimeout(timeout);
  }, [callId, closeScreen, phase]);

  useEffect(() => {
    if (phase !== 'active') return;
    const base = detail.data?.answered_at
      ? new Date(detail.data.answered_at).getTime()
      : Date.now();
    const tick = () => setElapsedSec(Math.max(0, Math.floor((Date.now() - base) / 1000)));
    tick();
    const id = setInterval(tick, 1_000);
    return () => clearInterval(id);
  }, [detail.data?.answered_at, phase]);

  const accept = async () => {
    if (!callId) return;
    const rtc = await loadWebRTC();
    if (!rtc) {
      setErrorMsg(t('calls.devBuildNotice'));
      return;
    }
    const perm = await requestCallPermissions(detail.data?.kind ?? callKind);
    if (!perm.ok) {
      setPermError(perm.denied);
      return;
    }
    const r = await call<CallSession>('answer_call', { p_call_id: callId });
    if (!r.ok) {
      toast.error(r.message);
      closeScreen();
      return;
    }
    setAccepted(true);
    await refresh('get_call', 'incoming_calls', 'call_history');
  };

  const reject = async () => {
    if (!callId) return closeScreen();
    void endNativeCall(callId, 'rejected');
    await call('reject_call', { p_call_id: callId });
    await refresh('incoming_calls', 'call_history');
    closeScreen();
  };

  const hangup = async () => {
    setLocalEnded(true);
    if (callId) void endNativeCall(callId, phase === 'outgoing' ? 'cancelled' : 'ended');
    if (callId) {
      const reason = phase === 'outgoing' ? 'missed' : 'ended';
      await call('end_call', { p_call_id: callId, p_reason: reason });
      if (reason === 'missed') triggerNotificationDelivery();
      await refresh('call_history');
    }
    closeScreen();
  };

  const nativeAnswerRef = useRef(false);
  useEffect(() => {
    if (params.nativeAnswer !== '1' || nativeAnswerRef.current || !callId || !session) return;
    nativeAnswerRef.current = true;
    void accept();
  });

  const effectiveKind = session?.kind ?? callKind;
  const others = useMemo(
    () => (session?.participants ?? []).filter((p) => p.user_id !== userId),
    [session?.participants, userId],
  );
  const title = session?.title ?? others[0]?.first_name ?? t(`calls.${effectiveKind}`);
  const RtcVideo = engine.WebRTC?.RTCView;

  const statusText = useMemo(() => {
    if (engine.engineState === 'reconnecting' && phase === 'active')
      return `${formatSeconds(elapsedSec)} · ${t('calls.reconnecting')}`;
    if (engine.engineState === 'reconnecting') return t('calls.reconnecting');
    if (engine.engineState === 'starting') return t('calls.ringing');
    if (phase === 'incoming')
      return effectiveKind === 'video' ? t('calls.incomingVideo') : t('calls.incomingVoice');
    if (phase === 'outgoing' || phase === 'init') return t('calls.ringing');
    if (phase === 'ended') return t(`calls.status.${session?.status ?? 'ended'}`);
    return formatSeconds(elapsedSec);
  }, [effectiveKind, elapsedSec, engine.engineState, phase, session?.status]);

  if (permError || errorMsg || (callId && detail.error && !session)) {
    return (
      <SafeAreaView style={styles.root}>
        <OfflineBanner />
        <View style={styles.center}>
          <Icon name={permError === 'camera' ? 'videoOff' : 'micOff'} size={48} color="danger" />
          <Text variant="h2" align="center">
            {permError ? t(`calls.denied.${permError}`) : (errorMsg ?? t('calls.failed'))}
          </Text>
          {permError ? (
            <Button
              title={t('voice.openSettings')}
              leadingIcon="settings"
              onPress={() => void openAppSettings()}
            />
          ) : null}
          {detail.error && !session ? (
            <Button
              title={t('calls.retry')}
              leadingIcon="retry"
              onPress={() => void detail.refetch()}
            />
          ) : null}
          {phase === 'incoming' ? (
            <Button
              title={t('calls.reject')}
              variant="danger"
              leadingIcon="hangup"
              onPress={() => void reject()}
            />
          ) : null}
          <Button
            title={t('common.back')}
            leadingIcon="chevronLeft"
            variant="ghost"
            onPress={closeScreen}
          />
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.root} testID="screen-call">
      <View style={styles.header}>
        <IconButton icon="chevronLeft" label={t('a11y.back')} onPress={() => void hangup()} />
        <View style={styles.headerInfo}>
          <Text variant="h3" numberOfLines={1}>
            {title}
          </Text>
          <Text variant="caption" color="textMuted">
            {statusText}
          </Text>
        </View>
        <Badge
          label={t(`calls.${effectiveKind}`)}
          tone="primary"
          icon={effectiveKind === 'video' ? 'video' : 'phone'}
        />
      </View>

      <OfflineBanner />
      {engine.engineState === 'failed' ? (
        <View style={styles.bannerWrap}>
          <Banner tone="error" message={t('calls.failed')} />
        </View>
      ) : null}
      {engine.engineState === 'unsupported' ? (
        <View style={styles.bannerWrap}>
          <Banner tone="warning" message={t('calls.devBuildNotice')} />
        </View>
      ) : null}

      <View style={styles.stage}>
        {phase === 'init' && !session ? (
          <Loader />
        ) : effectiveKind === 'video' && RtcVideo && engine.remoteStreams.length > 0 ? (
          <ScrollView contentContainerStyle={styles.videoGrid}>
            {engine.remoteStreams.map((rs) => {
              const peer = others.find((o) => o.user_id === rs.userId);
              return (
                <View key={rs.userId} style={styles.remoteTile}>
                  <RtcVideo
                    streamURL={rs.stream.toURL()}
                    style={styles.videoFill}
                    objectFit="cover"
                  />
                  {peer ? (
                    <View style={styles.namePill}>
                      <Text variant="caption" color="textOnPrimary">
                        {peer.first_name ?? peer.username ?? ''}
                      </Text>
                    </View>
                  ) : null}
                </View>
              );
            })}
          </ScrollView>
        ) : (
          <View style={styles.avatarStage}>
            <View style={styles.peerGrid}>
              {(others.length
                ? others
                : [
                    {
                      user_id: 'peer',
                      first_name: title,
                      username: null,
                      photo: null,
                      verified: false,
                    },
                  ]
              ).map((p) => (
                <View key={p.user_id} style={styles.peerTile}>
                  {p.user_id === 'peer' ? (
                    <Avatar name={title} size={88} />
                  ) : (
                    <PersonAvatar person={p} size={88} />
                  )}
                  <Text variant="bodyStrong" numberOfLines={1}>
                    {p.first_name ?? p.username ?? title}
                  </Text>
                  {'joined_at' in p ? (
                    <Text variant="caption" color="textMuted">
                      {p.joined_at && !p.left_at ? t('calls.joined') : t('calls.notJoined')}
                    </Text>
                  ) : null}
                </View>
              ))}
            </View>
          </View>
        )}

        {effectiveKind === 'video' && RtcVideo && engine.localStream && engine.cameraOn ? (
          <View style={styles.localPip}>
            <RtcVideo
              streamURL={engine.localStream.toURL()}
              style={styles.videoFill}
              objectFit="cover"
              mirror={engine.frontCamera}
              zOrder={1}
            />
          </View>
        ) : null}
      </View>

      {phase === 'incoming' ? (
        <View style={styles.incomingBar}>
          <Pressable
            style={[styles.circleBtn, styles.declineBtn]}
            onPress={() => void reject()}
            accessibilityRole="button"
            accessibilityLabel={t('calls.reject')}
            testID="btn-reject-call"
          >
            <Icon name="hangup" size={28} color="textOnPrimary" />
          </Pressable>
          <Pressable
            style={[styles.circleBtn, styles.acceptBtn]}
            onPress={() => void accept()}
            accessibilityRole="button"
            accessibilityLabel={t('calls.accept')}
            testID="btn-accept-call"
          >
            <Icon
              name={effectiveKind === 'video' ? 'video' : 'phone'}
              size={28}
              color="textOnPrimary"
            />
          </Pressable>
        </View>
      ) : (
        <View style={styles.controlsBar}>
          <IconButton
            icon={engine.muted ? 'micOff' : 'mic'}
            label={engine.muted ? t('calls.unmute') : t('calls.mute')}
            filled
            color={engine.muted ? 'danger' : 'textPrimary'}
            onPress={() => {
              engine.toggleMute();
              if (callId) void setNativeCallMuted(callId, !engine.muted);
            }}
            testID="btn-call-mute"
          />
          {effectiveKind === 'video' ? (
            <>
              <IconButton
                icon={engine.cameraOn ? 'video' : 'videoOff'}
                label={engine.cameraOn ? t('calls.cameraOff') : t('calls.cameraOn')}
                filled
                color={engine.cameraOn ? 'textPrimary' : 'danger'}
                onPress={engine.toggleCamera}
                testID="btn-call-camera"
              />
              <IconButton
                icon="switchCamera"
                label={t('calls.switchCamera')}
                filled
                onPress={engine.switchCamera}
                testID="btn-call-flip"
              />
            </>
          ) : null}
          <IconButton
            icon={engine.speakerOn ? 'bellRing' : 'bell'}
            label={engine.speakerOn ? t('calls.earpiece') : t('calls.speaker')}
            filled
            color={engine.speakerOn ? 'primary' : 'textPrimary'}
            onPress={engine.toggleSpeaker}
            testID="btn-call-speaker"
          />
          <Pressable
            style={[styles.circleBtn, styles.declineBtn]}
            onPress={() => void hangup()}
            accessibilityRole="button"
            accessibilityLabel={t('calls.end')}
            testID="btn-end-call"
          >
            <Icon name="hangup" size={24} color="textOnPrimary" />
          </Pressable>
        </View>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: colors.bg,
    justifyContent: 'space-between',
    padding: 16,
    gap: 12,
  },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 16, padding: 24 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  headerInfo: { flex: 1, gap: 2 },
  bannerWrap: { paddingHorizontal: 4 },
  stage: {
    flex: 1,
    borderRadius: radius.card,
    overflow: 'hidden',
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    position: 'relative',
  },
  avatarStage: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  peerGrid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 24 },
  peerTile: { alignItems: 'center', gap: 8, maxWidth: 120 },
  videoGrid: { flex: 1, flexDirection: 'row', flexWrap: 'wrap' },
  remoteTile: { flexGrow: 1, flexBasis: '45%', minHeight: 180, position: 'relative' },
  videoFill: { flex: 1, width: '100%', height: '100%' },
  namePill: {
    position: 'absolute',
    start: 10,
    bottom: 10,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    backgroundColor: colors.overlay,
  },
  localPip: {
    position: 'absolute',
    end: 12,
    bottom: 12,
    width: 108,
    height: 152,
    borderRadius: radius.input,
    overflow: 'hidden',
    borderWidth: 2,
    borderColor: colors.primary,
  },
  incomingBar: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    alignItems: 'center',
    paddingVertical: 16,
  },
  controlsBar: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    alignItems: 'center',
    paddingVertical: 12,
    backgroundColor: colors.surface,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.border,
  },
  circleBtn: {
    width: 60,
    height: 60,
    borderRadius: 30,
    alignItems: 'center',
    justifyContent: 'center',
  },
  acceptBtn: { backgroundColor: colors.success },
  declineBtn: { backgroundColor: colors.danger },
});
