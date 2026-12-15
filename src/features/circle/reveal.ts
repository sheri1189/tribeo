import { REVEAL_DAYS, VIDEO_UNLOCK_DAY } from '@/lib/constants';

export type RevealStage = 'avatar' | 'voice' | 'photo' | 'video';

/** Slow Reveal Ladder (Section 3 #4): avatar -> voice (D4) -> photos (D10) -> video (D30). */
export function revealStage(day: number): RevealStage {
  if (day >= REVEAL_DAYS.video) return 'video';
  if (day >= REVEAL_DAYS.photo) return 'photo';
  if (day >= REVEAL_DAYS.voice) return 'voice';
  return 'avatar';
}

export const canShowPhotos = (day: number): boolean => day >= REVEAL_DAYS.photo;
export const canUseVoice = (day: number): boolean => day >= REVEAL_DAYS.voice;
export const canUseVideoAnswers = (day: number): boolean => day >= REVEAL_DAYS.videoAnswers;
export const canUseGroupVideo = (day: number): boolean => day >= VIDEO_UNLOCK_DAY;
export const canSharePhotoAnswer = (day: number): boolean => day >= REVEAL_DAYS.photo;
/** Contact info (phones, socials, URLs) is blocked until photos unlock (Day 10). */
export const contactInfoAllowed = (day: number): boolean => day >= REVEAL_DAYS.photo;

export function allowedAnswerKinds(day: number): ('text' | 'voice' | 'photo' | 'video')[] {
  const kinds: ('text' | 'voice' | 'photo' | 'video')[] = ['text'];
  if (canUseVoice(day)) kinds.push('voice');
  if (canSharePhotoAnswer(day)) kinds.push('photo');
  if (canUseVideoAnswers(day)) kinds.push('video');
  return kinds;
}
