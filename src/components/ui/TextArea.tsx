import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { t } from '@/i18n';
import type { ColorToken } from '@/theme/colors';
import { Text } from './Text';
import { TextField, type TextFieldProps } from './TextField';

export type TextAreaProps = Omit<TextFieldProps, 'multiline' | 'maxLength'> & { maxLength: number; minLines?: number };

export function counterColor(len: number, max: number): ColorToken {
  if (len >= max) return 'danger';
  if (len >= max * 0.9) return 'warning';
  return 'textMuted';
}

/** Auto-growing multiline with counter bottom-right ("42 / 280"), warning at 90%, danger at limit (Section 8.6-I). */
export function TextArea({ maxLength, minLines = 4, value, style, ...rest }: TextAreaProps) {
  const [h, setH] = useState(0);
  return (
    <View style={styles.wrap}>
      <TextField
        {...rest}
        value={value}
        multiline
        maxLength={maxLength}
        onContentSizeChange={(e) => setH(e.nativeEvent.contentSize.height)}
        style={[{ minHeight: Math.max(minLines * 24, h) }, style]}
        textAlignVertical="top"
      />
      <Text variant="caption" color={counterColor(value.length, maxLength)} style={styles.counter} testID="char-counter" tabular>
        {t('forms.counter', { count: value.length, max: maxLength })}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({ wrap: { gap: 4 }, counter: { alignSelf: 'flex-end' } });
