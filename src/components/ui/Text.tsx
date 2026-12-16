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
  const arabic = lang === 'ar';
  const heavy = spec.font === 'headingBold' || spec.font === 'heading' || spec.font === 'bodySemi';
  // The Latin fonts have no Arabic glyphs, so Arabic uses the system font with a weight.
  const family = arabic ? undefined : fontFamily[spec.font];
  return (
    <RNText
      maxFontSizeMultiplier={MAX_FONT_SCALE}
      {...rest}
      style={[
        {
          fontFamily: family,
          fontWeight: arabic && heavy ? '700' : undefined,
          fontSize: spec.size,
          lineHeight: arabic ? Math.round(spec.line * 1.2) : spec.line,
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
