// The ONLY place colour literals may live (Section 8.1). No blue hues. Two palettes: Midnight Plum and Rose Light.
import { themeMode } from './mode';

const dark = {
  bg: '#170A1C',
  bgElevated: '#1F0E26',
  surface: '#281231',
  surfaceRaised: '#35193F',
  surfaceHigh: '#45214F',
  border: '#5C2F66',
  borderStrong: '#86468F',
  overlay: '#170A1CCC',

  primary: '#FF3E9D',
  buttonFrom: '#E91E86',
  buttonTo: '#B3155A',
  primaryPressed: '#D81B7E',
  blush: '#FF8FC0',
  petal: '#FFC2DD',
  raspberry: '#C2185B',
  orchid: '#E04FD6',
  gold: '#FFC166',

  success: '#3DDC97',
  warning: '#FFB84D',
  danger: '#FF5470',
  info: '#FF8FC0',

  textPrimary: '#FFF4F9',
  textSecondary: '#E2B5CC',
  textMuted: '#B58AA0',
  placeholder: '#946A83',
  textOnPrimary: '#FFFFFF',

  // Derived tints (alpha variants of the tokens above)
  primaryGlow: '#FF3E9D40',
  primarySoft: '#FF3E9D26',
  primaryFaint: '#FF3E9D14',
  successSoft: '#3DDC9726',
  warningSoft: '#FFB84D26',
  dangerSoft: '#FF547026',
  goldSoft: '#FFC16626',
  coral: '#FF7A70',
  coralSoft: '#FF7A7030',
  orchidSoft: '#E04FD630',
  sheen: '#FFFFFF10',
  transparent: '#00000000',
  shadow: '#000000',

  // Illustrated avatar palette (warm skin + hair tones; deliberately no blue)
  avatarSkin: ['#F6D3B8', '#E3A97E', '#B97A52', '#7A4A30'],
  avatarHair: ['#2A1620', '#4A2A22', '#8A4B2C', '#C98A4B', '#D9D2D6'],
  avatarMouth: '#7A2A44',

  members: ['#FF3E9D', '#FF8FC0', '#E04FD6', '#FF6B8A', '#FFC166', '#C2185B'],
};

type Palette = { [K in keyof typeof dark]: (typeof dark)[K] extends string[] ? string[] : string };

const light: Palette = {
  bg: '#FFF6FA',
  bgElevated: '#FFFFFF',
  surface: '#FFFFFF',
  surfaceRaised: '#FDEAF3',
  surfaceHigh: '#F8DBEA',
  border: '#EFC6DC',
  borderStrong: '#DB97BB',
  overlay: '#2A0E2255',

  primary: '#C9136F',
  buttonFrom: '#D91C7A',
  buttonTo: '#B3155A',
  primaryPressed: '#9E1250',
  blush: '#B82D69',
  petal: '#9A1760',
  raspberry: '#C2185B',
  orchid: '#9C2793',
  gold: '#8F5A00',

  success: '#0B7A50',
  warning: '#8F5A00',
  danger: '#BE1840',
  info: '#B82D69',

  textPrimary: '#2A0E22',
  textSecondary: '#5C2A49',
  textMuted: '#7A4766',
  placeholder: '#A27690',
  textOnPrimary: '#FFFFFF',

  primaryGlow: '#D91C7A30',
  primarySoft: '#D91C7A1F',
  primaryFaint: '#D91C7A10',
  successSoft: '#0B7A501F',
  warningSoft: '#8F5A001F',
  dangerSoft: '#BE18401F',
  goldSoft: '#C78A0026',
  coral: '#B4382E',
  coralSoft: '#FF7A7030',
  orchidSoft: '#9C27931F',
  sheen: '#D91C7A08',
  transparent: '#00000000',
  shadow: '#5C2A49',

  avatarSkin: ['#F6D3B8', '#E3A97E', '#B97A52', '#7A4A30'],
  avatarHair: ['#2A1620', '#4A2A22', '#8A4B2C', '#C98A4B', '#D9D2D6'],
  avatarMouth: '#7A2A44',

  members: ['#D91C7A', '#C9467F', '#9C2793', '#C43A5C', '#A86B00', '#8E1247'],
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
