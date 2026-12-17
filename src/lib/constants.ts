import Constants from 'expo-constants';
import brand from '@/config/brand.json';

/** The only place the app name is read from. Every screen and string uses this. */
export const APP_NAME: string = (Constants.expoConfig?.extra?.appName as string | undefined) ?? brand.APP_NAME;
export const SCHEME = brand.SCHEME;

export const MIN_AGE = 18;
export const PHOTO_MAX_PX = 1600;
export const THUMB_MAX_PX = 400;
export const PHOTO_MAX_BYTES = 8 * 1024 * 1024;
export const MIN_PHOTOS = 2;
export const MAX_PHOTOS = 6;
export const MIN_INTERESTS = 3;
export const MAX_INTERESTS = 20;
export const BIO_MAX = 280;
export const VOICE_MAX_SEC = 120;
export const MESSAGE_MAX = 2000;

export const LANGUAGES = [
  { code: 'en', label: 'English', native: 'English' },
  { code: 'ur', label: 'Urdu', native: 'اردو' },
] as const;
export type LanguageCode = (typeof LANGUAGES)[number]['code'];
export const TERMS_VERSION = '2026-12';
