// The ONLY place colour literals may live (master prompt 4.1). Light and dark palettes.
import { themeMode } from './mode';

const light = {
  primary: '#5B3DF5',
  primaryPressed: '#4A2FD4',
  secondary: '#5AA9FF',
  accent: '#14B8A6',
  bg: '#FFFFFF',
  bgSoft: '#F5F6FA',
  surface: '#FFFFFF',
  surfaceRaised: '#F0F1F7',
  surfaceHigh: '#E6E8F2',
  border: '#E3E5EF',
  borderStrong: '#BFC3D9',
  textPrimary: '#12131A',
  textSecondary: '#4B4F63',
  // Darker than the #7A7F96 in the table: that value fails the 4.5:1 rule written beside it (DECISIONS.md).
  textMuted: '#666B85',
  placeholder: '#9A9FB5',
  success: '#16A34A',
  warning: '#F59E0B',
  danger: '#E5484D',
  textOnPrimary: '#FFFFFF',
  overlay: '#12131A66',
  buttonFrom: '#5B3DF5',
  buttonTo: '#4A2FD4',
  primaryGlow: '#5B3DF530',
  primarySoft: '#5B3DF51A',
  primaryFaint: '#5B3DF50F',
  secondarySoft: '#5AA9FF26',
  accentSoft: '#14B8A61F',
  successSoft: '#16A34A1F',
  warningSoft: '#F59E0B26',
  dangerSoft: '#E5484D1A',
  sheen: '#5B3DF508',
  transparent: '#00000000',
  shadow: '#1F2240',
};

export type Palette = { [K in keyof typeof light]: string };

const dark: Palette = {
  primary: '#8B7BFF',
  primaryPressed: '#7566F0',
  secondary: '#7DBBFF',
  accent: '#2DD4BF',
  bg: '#0E0F14',
  bgSoft: '#151722',
  surface: '#1B1E2B',
  surfaceRaised: '#242838',
  surfaceHigh: '#2D3246',
  border: '#2E3347',
  borderStrong: '#4A5170',
  textPrimary: '#F4F5FA',
  textSecondary: '#B9BDD0',
  textMuted: '#8B90A8',
  placeholder: '#6F748C',
  success: '#34D399',
  warning: '#FBBF24',
  danger: '#F87178',
  textOnPrimary: '#FFFFFF',
  overlay: '#0E0F14CC',
  // Buttons stay one step deeper than `primary` in the dark theme so white text remains readable.
  buttonFrom: '#6650F0',
  buttonTo: '#5B3DF5',
  primaryGlow: '#8B7BFF40',
  primarySoft: '#8B7BFF26',
  primaryFaint: '#8B7BFF14',
  secondarySoft: '#7DBBFF26',
  accentSoft: '#2DD4BF26',
  successSoft: '#34D39926',
  warningSoft: '#FBBF2426',
  dangerSoft: '#F8717826',
  sheen: '#FFFFFF0D',
  transparent: '#00000000',
  shadow: '#000000',
};

export const palettes = { light: light as Palette, dark };
export const isDark = themeMode() === 'dark';
export const colors: Palette = isDark ? dark : light;

export const gradients = {
  /** The one brand gradient, for the primary call to action. */
  brand: [colors.buttonFrom, colors.buttonTo] as const,
  glow: [colors.primaryGlow, colors.transparent] as const,
  sheen: [colors.sheen, colors.transparent] as const,
  hero: [colors.bgSoft, colors.bg] as const,
  dim: [colors.borderStrong, colors.border] as const,
};

/** Accent pairs used to tell icons and stats apart at a glance. */
export const accents = {
  primary: { color: 'primary', soft: colors.primarySoft },
  secondary: { color: 'secondary', soft: colors.secondarySoft },
  warning: { color: 'warning', soft: colors.warningSoft },
  success: { color: 'success', soft: colors.successSoft },
  accent: { color: 'accent', soft: colors.accentSoft },
} as const;
export type Accent = keyof typeof accents;

export type ColorToken = keyof Palette;
