export const APP_NAME = 'CircleSync';
export const CIRCLE_SIZE = 6;
export const MIN_ACTIVE_MEMBERS = 4;
export const VIDEO_UNLOCK_DAY = 30;
export const SEASON_WEEKS = 8;
export const EMBEDDING_DIM = 1024;
export const MIN_AGE = 18;
export const ANSWER_MAX = 1000;
export const APPRECIATION_MAX = 140;
export const MESSAGE_MAX = 2000;
export const VOICE_MAX_SEC = 60;
export const PHOTO_MAX_PX = 1600;
export const REVEAL_DAYS = { audioCalls: 25, voice: 4, photo: 10, video: 30, videoAnswers: 20 } as const;
export const LANGUAGES = [
  { code: 'en', label: 'English', native: 'English' },
  { code: 'es', label: 'Spanish', native: 'Español' },
  { code: 'fr', label: 'French', native: 'Français' },
  { code: 'de', label: 'German', native: 'Deutsch' },
  { code: 'ar', label: 'Arabic', native: 'العربية' },
] as const;
export type LanguageCode = (typeof LANGUAGES)[number]['code'];
export const TERMS_VERSION = '2026-01';
