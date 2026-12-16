import { allowedAnswerKinds, canShowPhotos, canUseGroupVideo, contactInfoAllowed, revealStage } from '../reveal';

describe('slow reveal ladder', () => {
  it('maps day to stage', () => {
    expect(revealStage(1)).toBe('avatar');
    expect(revealStage(3)).toBe('avatar');
    expect(revealStage(4)).toBe('voice');
    expect(revealStage(10)).toBe('photo');
    expect(revealStage(30)).toBe('video');
  });
  it('gates photos, contact info and group video', () => {
    expect(canShowPhotos(9)).toBe(false);
    expect(canShowPhotos(10)).toBe(true);
    expect(contactInfoAllowed(9)).toBe(false);
    expect(canUseGroupVideo('2026-01-31T00:00:00Z', new Date('2026-01-30T23:59:59Z'))).toBe(false);
    expect(canUseGroupVideo('2026-01-31T00:00:00Z', new Date('2026-01-31T00:00:00Z'))).toBe(true);
  });
  it('limits answer kinds by day', () => {
    expect(allowedAnswerKinds(1)).toEqual(['text']);
    expect(allowedAnswerKinds(4)).toEqual(['text', 'voice']);
    expect(allowedAnswerKinds(10)).toEqual(['text', 'voice', 'photo']);
    expect(allowedAnswerKinds(20)).toEqual(['text', 'voice', 'photo', 'video']);
  });
});
