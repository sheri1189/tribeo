import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { accents, colors, type Accent, type ColorToken } from '@/theme/colors';
import { haptics } from '@/lib/haptics';
import { Icon, type IconName } from './Icon';
import { Text } from './Text';

export type ListItemProps = {
  title: string;
  subtitle?: string;
  icon?: IconName;
  iconColor?: ColorToken;
  accent?: Accent;
  trailing?: React.ReactNode;
  onPress?: () => void;
  chevron?: boolean;
  destructive?: boolean;
  disabled?: boolean;
  testID?: string;
};

export function ListItem({ title, subtitle, icon, iconColor = 'primary', accent = 'pink', trailing, onPress, chevron, destructive, disabled, testID }: ListItemProps) {
  const content = (
    <View style={styles.row}>
      {icon ? (
        <View style={[styles.iconWrap, { backgroundColor: accents[accent].soft }, destructive && styles.iconDanger]}>
          <Icon name={icon} size={20} color={destructive ? 'danger' : accent === 'pink' ? iconColor : accents[accent].color} />
        </View>
      ) : null}
      <View style={styles.text}>
        <Text variant="body" color={destructive ? 'danger' : 'textPrimary'}>
          {title}
        </Text>
        {subtitle ? (
          <Text variant="caption" color="textMuted">
            {subtitle}
          </Text>
        ) : null}
      </View>
      {trailing}
      {chevron ? <Icon name="chevronRight" size={20} color="textMuted" /> : null}
    </View>
  );
  if (!onPress) return <View testID={testID}>{content}</View>;
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={title}
      disabled={disabled}
      onPress={() => {
        haptics.light();
        onPress();
      }}
      style={({ pressed }) => [pressed && styles.pressed, disabled && styles.disabled]}
    >
      {content}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 56, paddingVertical: 8 },
  iconWrap: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  iconDanger: { backgroundColor: colors.dangerSoft },
  text: { flex: 1, gap: 2 },
  pressed: { backgroundColor: colors.surfaceHigh, borderRadius: 12 },
  disabled: { opacity: 0.5 },
});
