import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { colors } from '@/theme/colors';
import { t } from '@/i18n';
import { Text } from './Text';

export type ProgressStepperProps = {
  /** Step names in order. */
  steps: string[];
  current: number;
  /** Furthest step the user may jump to. */
  reached: number;
  onSelect?: (index: number) => void;
  testID?: string;
};

export function ProgressStepper({ steps, current, reached, onSelect, testID = 'stepper' }: ProgressStepperProps) {
  return (
    <View style={styles.wrap} testID={testID}>
      <View style={styles.row}>
        {steps.map((name, i) => {
          const open = i <= reached && i !== current;
          return (
            <Pressable
              key={name}
              testID={`${testID}-${i}`}
              accessibilityRole="button"
              accessibilityLabel={t('onboarding.stepNamed', { n: i + 1, name })}
              accessibilityState={{ selected: i === current, disabled: !open }}
              disabled={!open}
              onPress={() => onSelect?.(i)}
              style={styles.hit}
            >
              <View style={[styles.bar, i <= reached && styles.done, i === current && styles.current]} />
            </Pressable>
          );
        })}
      </View>
      <Text variant="caption" color="textMuted">
        {`${t('onboarding.step', { n: current + 1, total: steps.length })} · ${steps[current] ?? ''}`}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 2 },
  row: { flexDirection: 'row', gap: 4 },
  hit: { flex: 1, height: 28, justifyContent: 'center' },
  bar: { height: 6, borderRadius: 3, backgroundColor: colors.surfaceHigh },
  done: { backgroundColor: colors.primarySoft },
  current: { backgroundColor: colors.primary },
});
