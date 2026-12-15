import type { TextStyle } from 'react-native';

export const fontFamily = {
  heading: 'Sora_600SemiBold',
  headingBold: 'Sora_700Bold',
  body: 'Inter_400Regular',
  bodyMedium: 'Inter_500Medium',
  bodySemi: 'Inter_600SemiBold',
  urdu: 'NotoNastaliqUrdu_400Regular',
  urduBold: 'NotoNastaliqUrdu_700Bold',
} as const;

export const MAX_FONT_SCALE = 1.3;

export type TextVariant =
  | 'display'
  | 'h1'
  | 'h2'
  | 'h3'
  | 'body'
  | 'bodyStrong'
  | 'bodySmall'
  | 'caption'
  | 'label'
  | 'button';

export const typeScale: Record<TextVariant, { size: number; line: number; font: keyof typeof fontFamily }> = {
  display: { size: 32, line: 40, font: 'headingBold' },
  h1: { size: 26, line: 34, font: 'headingBold' },
  h2: { size: 20, line: 28, font: 'heading' },
  h3: { size: 17, line: 24, font: 'heading' },
  body: { size: 16, line: 24, font: 'body' },
  bodyStrong: { size: 16, line: 24, font: 'bodySemi' },
  bodySmall: { size: 14, line: 20, font: 'body' },
  caption: { size: 12, line: 16, font: 'body' },
  label: { size: 14, line: 20, font: 'bodySemi' },
  button: { size: 16, line: 22, font: 'bodySemi' },
};

export const tabular: TextStyle = { fontVariant: ['tabular-nums'] };
