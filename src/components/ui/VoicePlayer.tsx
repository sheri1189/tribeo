import React from 'react';
import { StyleSheet, View } from 'react-native';
import { useAudioPlayer, useAudioPlayerStatus } from 'expo-audio';
import { colors } from '@/theme/colors';
import { radius } from '@/theme/spacing';
import { t } from '@/i18n';
import { IconButton } from './IconButton';
import { ProgressBar } from './ProgressBar';
import { Text } from './Text';

export const formatSeconds = (s: number): string => {
  const sec = Math.max(0, Math.round(s));
  return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
};

export type VoicePlayerProps = { uri: string; durationSec?: number; testID?: string };

export function VoicePlayer({ uri, durationSec, testID = 'voice-player' }: VoicePlayerProps) {
  const player = useAudioPlayer({ uri });
  const status = useAudioPlayerStatus(player);
  const total = status.duration || durationSec || 0;
  const progress = total ? status.currentTime / total : 0;
  const toggle = () => {
    if (status.playing) player.pause();
    else {
      if (status.didJustFinish || (total && status.currentTime >= total - 0.1)) void player.seekTo(0);
      player.play();
    }
  };
  return (
    <View style={styles.row} testID={testID}>
      <IconButton icon={status.playing ? 'pause' : 'play'} label={status.playing ? t('a11y.pause') : t('a11y.play')} onPress={toggle} filled color="primary" testID={`${testID}-toggle`} />
      <View style={styles.mid}>
        <ProgressBar progress={progress} height={6} />
      </View>
      <Text variant="caption" color="textMuted" tabular>
        {formatSeconds(status.playing || status.currentTime ? status.currentTime : total)}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: colors.surfaceRaised, borderRadius: radius.input, padding: 8, paddingEnd: 14 },
  mid: { flex: 1 },
});
