import React from 'react';
import Svg, { Circle, Ellipse, G, Path, Rect } from 'react-native-svg';
import { colors } from '@/theme/colors';

/** 12 illustrated, pink-themed avatars: 6 hair styles x 2 skin tones. Keys: a1..a12. */
export const AVATAR_KEYS = Array.from({ length: 12 }, (_, i) => `a${i + 1}`);
export const DEFAULT_AVATAR = 'a1';

type Style = 'short' | 'long' | 'bun' | 'curly' | 'scarf' | 'cap';
const STYLES: Style[] = ['short', 'long', 'bun', 'curly', 'scarf', 'cap'];

export function avatarSpec(key: string) {
  const n = Math.max(0, AVATAR_KEYS.indexOf(key));
  const style = STYLES[n % 6] as Style;
  const skin = colors.avatarSkin[(Math.floor(n / 6) * 2 + (n % 2)) % 4] as string;
  const hair = colors.avatarHair[n % colors.avatarHair.length] as string;
  return { style, skin, hair };
}

export function AvatarArt({ avatarKey, size, bg }: { avatarKey: string; size: number; bg: string }) {
  const { style, skin, hair } = avatarSpec(avatarKey);
  const backHair =
    style === 'long' ? <Path d="M22 48 C20 22 80 22 78 48 L82 86 L18 86 Z" fill={hair} /> :
    style === 'scarf' ? <Path d="M18 56 C14 14 86 14 82 56 L86 90 L14 90 Z" fill={bg === hair ? skin : colors.raspberry} /> : null;
  const topHair =
    style === 'short' ? <Path d="M30 40 C30 20 70 20 70 40 C62 32 38 32 30 40 Z" fill={hair} /> :
    style === 'long' ? <Path d="M29 42 C29 20 71 20 71 42 C60 30 40 30 29 42 Z" fill={hair} /> :
    style === 'bun' ? (
      <G>
        <Circle cx="50" cy="16" r="9" fill={hair} />
        <Path d="M30 40 C30 22 70 22 70 40 C60 32 40 32 30 40 Z" fill={hair} />
      </G>
    ) :
    style === 'curly' ? (
      <G fill={hair}>
        {[32, 41, 50, 59, 68].map((x, i) => (
          <Circle key={x} cx={x} cy={i % 2 ? 27 : 31} r="9" />
        ))}
      </G>
    ) :
    style === 'scarf' ? <Path d="M28 46 C26 22 74 22 72 46 C72 30 28 30 28 46 Z" fill={colors.raspberry} /> :
    <G>
      <Path d="M30 38 C30 22 70 22 70 38 Z" fill={hair} />
      <Rect x="26" y="36" width="48" height="5" rx="2.5" fill={colors.primary} />
    </G>;
  return (
    <Svg width={size} height={size} viewBox="0 0 100 100">
      <Rect width="100" height="100" fill={bg} />
      {backHair}
      <Path d="M20 100 C20 74 80 74 80 100 Z" fill={colors.primary} opacity={0.9} />
      <Rect x="43" y="62" width="14" height="14" rx="5" fill={skin} />
      <Ellipse cx="50" cy="50" rx="19" ry="21" fill={skin} />
      {topHair}
      <Circle cx="43" cy="50" r="2" fill={colors.avatarHair[0]} />
      <Circle cx="57" cy="50" r="2" fill={colors.avatarHair[0]} />
      <Path d="M44 59 Q50 64 56 59" stroke={colors.avatarMouth} strokeWidth="2" fill="none" strokeLinecap="round" />
    </Svg>
  );
}
