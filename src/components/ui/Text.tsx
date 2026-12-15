import React from 'react';
import { Text as RNText, type TextProps as RNTextProps, type TextStyle, StyleSheet } from 'react-native';
import { colors, type ColorToken } from '@/theme/colors';
import { fontFamily, MAX_FONT_SCALE, typeScale, type TextVariant } from '@/theme/typography';
import { useLanguage } from '@/i18n';

export type TextProps = RNTextProps & {
  variant?: TextVariant;
  color?: ColorToken;
  align?: TextStyle['textAlign'];
  tabular?: boolean;
};

export function Text({ variant = 'body', color = 'textPrimary', align, tabular, style, ...rest }: TextProps) {
  const lang = useLanguage((s) => s.language);
  const spec = typeScale[variant];
  const urdu = lang === 'ur';
  const heavy = spec.font === 'headingBold' || spec.font === 'heading' || spec.font === 'bodySemi';
  const family = urdu ? (heavy ? fontFamily.urduBold : fontFamily.urdu) : fontFamily[spec.font];
  return (
    <RNText
      maxFontSizeMultiplier={MAX_FONT_SCALE}
      {...rest}
      style={[
        {
          fontFamily: family,
          fontSize: spec.size,
          lineHeight: urdu ? Math.round(spec.line * 1.55) : spec.line,
          color: colors[color],
        },
        align ? { textAlign: align } : null,
        tabular ? styles.tabular : null,
        style,
      ]}
    />
  );
}

const styles = StyleSheet.create({ tabular: { fontVariant: ['tabular-nums'] } });
