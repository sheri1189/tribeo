/* eslint-disable react-hooks/refs -- `latest` ref is read only inside gesture callbacks (events), never during render. */
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { PanResponder, StyleSheet, View } from 'react-native';
import { colors } from '@/theme/colors';
import { haptics } from '@/lib/haptics';
import { Text } from './Text';

export type SliderProps = {
  min: number;
  max: number;
  step?: number;
  value: number[];
  onChange: (v: number[]) => void;
  label?: string;
  helper?: string;
  minLabel?: string;
  maxLabel?: string;
  format?: (v: number[]) => string;
  testID?: string;
};

const THUMB = 28;

export function Slider({ min, max, step = 1, value, onChange, label, helper, minLabel, maxLabel, format, testID = 'slider' }: SliderProps) {
  const [width, setWidth] = useState(0);
  const range = value.length === 2;
  const latest = useRef({ value, onChange });
  useEffect(() => {
    latest.current = { value, onChange };
  });
  const usable = Math.max(1, width - THUMB);
  const toPx = (v: number) => ((v - min) / (max - min)) * usable;

  // Responders are rebuilt only when geometry changes; live values are read from `latest` inside gesture callbacks.
  const responders = useMemo(() => {
    const fromPx = (px: number) => {
      const raw = min + (px / usable) * (max - min);
      return Math.min(max, Math.max(min, Math.round(raw / step) * step));
    };
    return [0, 1].map((idx) => {
      let startPx = 0;
      return PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onPanResponderGrant: () => {
          startPx = (((latest.current.value[idx] as number) - min) / (max - min)) * usable;
        },
        onPanResponderMove: (_e, g) => {
          const cur = [...latest.current.value];
          const next = fromPx(startPx + g.dx);
          const lo = idx === 1 ? (cur[0] as number) : min;
          const hi = idx === 0 && cur.length === 2 ? (cur[1] as number) : max;
          const clamped = Math.min(hi, Math.max(lo, next));
          if (clamped !== cur[idx]) {
            cur[idx] = clamped;
            haptics.select();
            latest.current.onChange(cur);
          }
        },
      });
    });
  }, [min, max, step, usable]);

  const a = toPx(range ? (value[0] as number) : min);
  const b = toPx(range ? (value[1] as number) : (value[0] as number));

  return (
    <View style={styles.wrap} testID={testID}>
      {label ? (
        <View style={styles.head}>
          <Text variant="label" color="textSecondary">
            {label}
          </Text>
          <Text variant="label" color="primary" tabular>
            {format ? format(value) : value.join(' – ')}
          </Text>
        </View>
      ) : null}
      <View style={styles.area} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
        <View style={styles.track} />
        <View style={[styles.fill, { left: a + THUMB / 2, width: Math.max(0, b - a) }]} />
        {(range ? [0, 1] : [0]).map((i) => (
          <View
            key={i}
            {...(responders[i] as ReturnType<typeof PanResponder.create>).panHandlers}
            testID={`${testID}-thumb-${i}`}
            accessibilityRole="adjustable"
            accessibilityLabel={label}
            accessibilityValue={{ min, max, now: value[i] }}
            accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
            onAccessibilityAction={(e) => {
              const cur = [...value];
              cur[i] = Math.min(max, Math.max(min, (cur[i] as number) + (e.nativeEvent.actionName === 'increment' ? step : -step)));
              onChange(cur);
            }}
            style={[styles.thumb, { left: range ? toPx(value[i] as number) : b }]}
          />
        ))}
      </View>
      {(minLabel || maxLabel) ? (
        <View style={styles.head}>
          <Text variant="caption" color="textMuted">{minLabel ?? ''}</Text>
          <Text variant="caption" color="textMuted">{maxLabel ?? ''}</Text>
        </View>
      ) : null}
      {helper ? <Text variant="caption" color="textMuted">{helper}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 8 },
  head: { flexDirection: 'row', justifyContent: 'space-between' },
  area: { height: 44, justifyContent: 'center', direction: 'ltr' },
  track: { height: 6, borderRadius: 3, backgroundColor: colors.surfaceHigh },
  fill: { position: 'absolute', height: 6, borderRadius: 3, backgroundColor: colors.primary },
  thumb: {
    position: 'absolute', width: THUMB, height: THUMB, borderRadius: THUMB / 2, backgroundColor: colors.textPrimary,
    borderWidth: 3, borderColor: colors.primary, shadowColor: colors.primary, shadowOpacity: 0.5, shadowRadius: 8, shadowOffset: { width: 0, height: 0 },
  },
});
