import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { RecordingPresets, requestRecordingPermissionsAsync, setAudioModeAsync, useAudioRecorder, useAudioRecorderState } from 'expo-audio';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';
import { colors } from '@/theme/colors';
import { radius } from '@/theme/spacing';
import { t } from '@/i18n';
import { VOICE_MAX_SEC } from '@/lib/constants';
import { haptics } from '@/lib/haptics';
import { openAppSettings } from '@/lib/permissions';
import { Button } from './Button';
import { Icon } from './Icon';
import { IconButton } from './IconButton';
import { ProgressArc } from './ProgressArc';
import { Text } from './Text';
import { VoicePlayer, formatSeconds } from './VoicePlayer';

export type VoiceResult = { uri: string; durationSec: number };
export type VoiceRecorderProps = { maxSec?: number; onSubmit: (r: VoiceResult) => void; submitting?: boolean; testID?: string };

/** Stateless waveform: loudness from live metering, shaped per bar so it animates with the clock. */
export function barLevel(i: number, metering: number | undefined, durationMs: number): number {
  const loud = Math.max(0.08, Math.min(1, ((metering ?? -60) + 60) / 60));
  return Math.max(0.06, loud * (0.35 + 0.65 * Math.abs(Math.sin(i * 0.9 + durationMs / 140))));
}

type Phase = 'idle' | 'recording' | 'preview' | 'denied';
const BARS = 28;

/** Big pulsing mic -> live timer + waveform + progress ring -> preview (play/discard/send). Max 60s. */
export function VoiceRecorder({ maxSec = VOICE_MAX_SEC, onSubmit, submitting, testID = 'voice-recorder' }: VoiceRecorderProps) {
  const recorder = useAudioRecorder({ ...RecordingPresets.HIGH_QUALITY, isMeteringEnabled: true });
  const state = useAudioRecorderState(recorder, 100);
  const [phase, setPhase] = useState<Phase>('idle');
  const [result, setResult] = useState<VoiceResult | null>(null);
  const pulse = useSharedValue(1);
  const reduce = useReducedMotion();
  const stopping = useRef(false);

  useEffect(() => {
    if (phase === 'recording' && !reduce) pulse.value = withRepeat(withTiming(1.25, { duration: 800, easing: Easing.inOut(Easing.quad) }), -1, true);
    else pulse.value = withTiming(1, { duration: 150 });
  }, [phase, reduce, pulse]);
  const pulseStyle = useAnimatedStyle(() => ({ transform: [{ scale: pulse.value }], opacity: 0.35 + (1.25 - pulse.value) * 0.4 }));

  const seconds = Math.min(maxSec, (state.durationMillis ?? 0) / 1000);

  const stop = useCallback(async () => {
    if (stopping.current) return;
    stopping.current = true;
    try {
      const sec = Math.min(maxSec, Math.round((recorder.currentTime ?? seconds) || seconds));
      await recorder.stop();
      haptics.medium();
      if (recorder.uri) {
        setResult({ uri: recorder.uri, durationSec: Math.max(1, sec) });
        setPhase('preview');
      } else setPhase('idle');
    } finally {
      stopping.current = false;
    }
  }, [recorder, maxSec, seconds]);

  useEffect(() => {
    if (phase === 'recording' && seconds >= maxSec) void stop();
  }, [seconds, maxSec, phase, stop]);

  const start = async () => {
    const perm = await requestRecordingPermissionsAsync();
    if (!perm.granted) {
      haptics.warning();
      setPhase('denied');
      return;
    }
    await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
    await recorder.prepareToRecordAsync();
    recorder.record();
    haptics.light();
    setPhase('recording');
  };

  const discard = () => {
    haptics.light();
    setResult(null);
    setPhase('idle');
  };

  if (phase === 'denied') {
    return (
      <View style={styles.card} testID={`${testID}-denied`}>
        <Icon name="micOff" size={32} color="danger" />
        <Text variant="h3" align="center">
          {t('voice.deniedTitle')}
        </Text>
        <Text variant="bodySmall" color="textSecondary" align="center">
          {t('voice.deniedBody')}
        </Text>
        <Button title={t('voice.openSettings')} variant="secondary" size="md" leadingIcon="settings" onPress={() => void openAppSettings()} />
        <Button leadingIcon="retry" title={t('common.retry')} variant="ghost" size="md" onPress={() => setPhase('idle')} />
      </View>
    );
  }

  if (phase === 'preview' && result) {
    return (
      <View style={styles.card} testID={`${testID}-preview`}>
        <VoicePlayer uri={result.uri} durationSec={result.durationSec} />
        <View style={styles.actions}>
          <IconButton icon="trash" label={t('a11y.discard')} onPress={discard} color="danger" filled testID={`${testID}-discard`} />
          <View style={styles.grow}>
            <Button title={t('common.send')} leadingIcon="send" loading={submitting} onPress={() => onSubmit(result)} haptic="medium" testID={`${testID}-send`} />
          </View>
        </View>
      </View>
    );
  }

  const recording = phase === 'recording';
  return (
    <View style={styles.card} testID={testID}>
      {recording ? (
        <View style={styles.wave} accessibilityLabel={t('voice.recording')}>
          {Array.from({ length: BARS }, (_, i) => (
            <View key={i} style={[styles.bar, { height: 6 + barLevel(i, state.metering, state.durationMillis) * 38 }]} />
          ))}
        </View>
      ) : null}
      <View style={styles.micWrap}>
        <Animated.View style={[styles.glow, pulseStyle]} />
        <ProgressArc progress={recording ? seconds / maxSec : 0} size={112} stroke={5}>
          <Pressable
            testID={`${testID}-button`}
            accessibilityRole="button"
            accessibilityLabel={recording ? t('a11y.stopRecording') : t('a11y.record')}
            onPress={() => void (recording ? stop() : start())}
            style={styles.mic}
          >
            <Icon name={recording ? 'stop' : 'mic'} size={recording ? 28 : 32} color="textOnPrimary" />
          </Pressable>
        </ProgressArc>
      </View>
      <Text variant="bodyStrong" tabular color={recording ? 'primary' : 'textMuted'}>
        {recording ? `${formatSeconds(seconds)} / ${formatSeconds(maxSec)}` : t('voice.tapToRecord', { max: maxSec })}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.surface, borderRadius: radius.card, borderWidth: 1, borderColor: colors.border, padding: 18, alignItems: 'center', gap: 14 },
  micWrap: { width: 112, height: 112, alignItems: 'center', justifyContent: 'center' },
  glow: { position: 'absolute', width: 96, height: 96, borderRadius: 48, backgroundColor: colors.primaryGlow },
  mic: { width: 76, height: 76, borderRadius: 38, backgroundColor: colors.buttonFrom, alignItems: 'center', justifyContent: 'center' },
  wave: { flexDirection: 'row', alignItems: 'center', gap: 3, height: 48, direction: 'ltr' },
  bar: { width: 4, borderRadius: 2, backgroundColor: colors.primary },
  actions: { flexDirection: 'row', alignItems: 'center', gap: 12, alignSelf: 'stretch' },
  grow: { flex: 1 },
});
