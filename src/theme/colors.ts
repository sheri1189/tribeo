// Midnight Rose — the ONLY place colour literals may live (Section 8.1). No blue, no light backgrounds.
export const colors = {
  bg: '#0B0309',
  bgElevated: '#170818',
  surface: '#220E24',
  surfaceRaised: '#2F1532',
  surfaceHigh: '#3E1D42',
  border: '#572A58',
  borderStrong: '#81407C',
  overlay: '#0B0309CC',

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
} as const;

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
