// The ONLY place colour literals may live (Section 8.1). Indigo/violet primary, soft blue secondary, teal accent. Dark and light palettes.
import { themeMode } from './mode';

const dark = {
  bg: '#0F1020',
  bgElevated: '#15172B',
  surface: '#1B1E36',
  surfaceRaised: '#232744',
  surfaceHigh: '#2E3356',
  border: '#353B61',
  borderStrong: '#545C8F',
  overlay: '#0F1020CC',

  primary: '#8B7CF6',
  buttonFrom: '#6355E8',
  buttonTo: '#5446D6',
  primaryPressed: '#4A3DC4',
  blush: '#7FB2FF',
  petal: '#C7C2FF',
  raspberry: '#4F46E5',
  orchid: '#7FB2FF',
  gold: '#F6C15B',

  success: '#3ECF8E',
  warning: '#F6B73C',
  danger: '#F87171',
  info: '#7FB2FF',

  textPrimary: '#F4F5FB',
  textSecondary: '#C3C7DE',
  textMuted: '#969BBB',
  placeholder: '#777C9C',
  textOnPrimary: '#FFFFFF',

  // Derived tints (alpha variants of the tokens above)
  primaryGlow: '#8B7CF640',
  primarySoft: '#8B7CF626',
  primaryFaint: '#8B7CF614',
  successSoft: '#3ECF8E26',
  warningSoft: '#F6B73C26',
  dangerSoft: '#F8717126',
  goldSoft: '#F6C15B26',
  coral: '#2DD4BF',
  coralSoft: '#2DD4BF26',
  orchidSoft: '#7FB2FF26',
  sheen: '#FFFFFF0D',
  transparent: '#00000000',
  shadow: '#000000',

  // Illustrated avatar palette (warm skin + hair tones)
  avatarSkin: ['#F6D3B8', '#E3A97E', '#B97A52', '#7A4A30'],
  avatarHair: ['#2A1620', '#4A2A22', '#8A4B2C', '#C98A4B', '#D9D2D6'],
  avatarMouth: '#7A2A44',

  members: ['#8B7CF6', '#7FB2FF', '#2DD4BF', '#F6C15B', '#F472B6', '#3ECF8E'],
};

type Palette = { [K in keyof typeof dark]: (typeof dark)[K] extends string[] ? string[] : string };

const light: Palette = {
  bg: '#F7F8FC',
  bgElevated: '#FFFFFF',
  surface: '#FFFFFF',
  surfaceRaised: '#F0F1F8',
  surfaceHigh: '#E6E8F4',
  border: '#DDE0EE',
  borderStrong: '#B9BEDA',
  overlay: '#14162B55',

  primary: '#4F46E5',
  buttonFrom: '#5B50E8',
  buttonTo: '#4338CA',
  primaryPressed: '#3730A3',
  blush: '#2563C9',
  petal: '#3F37B5',
  raspberry: '#4338CA',
  orchid: '#2563C9',
  gold: '#8A5A00',

  success: '#0E7A4E',
  warning: '#8A5A00',
  danger: '#C4273B',
  info: '#2563C9',

  textPrimary: '#171932',
  textSecondary: '#3F4364',
  textMuted: '#616687',
  placeholder: '#8A8FAE',
  textOnPrimary: '#FFFFFF',

  primaryGlow: '#4F46E530',
  primarySoft: '#4F46E51F',
  primaryFaint: '#4F46E510',
  successSoft: '#0E7A4E1F',
  warningSoft: '#8A5A001F',
  dangerSoft: '#C4273B1A',
  goldSoft: '#B7791F26',
  coral: '#0F766E',
  coralSoft: '#0F766E1F',
  orchidSoft: '#2563C91F',
  sheen: '#4F46E508',
  transparent: '#00000000',
  shadow: '#1F2240',

  avatarSkin: ['#F6D3B8', '#E3A97E', '#B97A52', '#7A4A30'],
  avatarHair: ['#2A1620', '#4A2A22', '#8A4B2C', '#C98A4B', '#D9D2D6'],
  avatarMouth: '#7A2A44',

  members: ['#4F46E5', '#2563C9', '#0F766E', '#A86B00', '#BE3A7C', '#0E7A4E'],
};

export const palettes = { dark: dark as Palette, light };
export const isDark = themeMode() === 'dark';
export const colors: Palette = isDark ? palettes.dark : palettes.light;

export const gradients = {
  brand: [colors.buttonFrom, colors.buttonTo] as const,
  night: [colors.bg, colors.surface] as const,
  glow: [colors.primaryGlow, colors.transparent] as const,
  sheen: [colors.sheen, colors.transparent] as const,
  hero: [colors.surfaceRaised, colors.bg] as const,
  dim: [colors.borderStrong, colors.border] as const,
};

/** Accent pairs used to tell icons and stats apart at a glance. */
export const accents = {
  pink: { color: 'primary', soft: colors.primarySoft },
  orchid: { color: 'orchid', soft: colors.orchidSoft },
  gold: { color: 'gold', soft: colors.goldSoft },
  mint: { color: 'success', soft: colors.successSoft },
  coral: { color: 'coral', soft: colors.coralSoft },
} as const;
export type Accent = keyof typeof accents;

export type ColorToken = Exclude<keyof typeof colors, 'members' | 'avatarSkin' | 'avatarHair'>;
