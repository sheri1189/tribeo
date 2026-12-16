/** Client mirror of the contact-info rules in SQL `moderation_screen`; the server remains the authority. */
const PATTERNS: RegExp[] = [
  /\+?\d[\d\s\-().]{7,}\d/,
  /[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/,
  /(https?:\/\/|www\.)\S+/,
  /\b[a-z0-9-]+\.(com|net|org|io|me|co|pk|app|ly)\b/,
  /(^|\s)@[a-z0-9_.]{3,}/,
  /\b(whatsapp|whats app|insta|instagram|snap|snapchat|telegram|facebook|tiktok|signal|dm me|text me|call me)\b/,
];

/** Day from which sharing contact details is allowed (the photo-reveal day). */
export const CONTACT_ALLOWED_DAY = 10;

export const containsContactInfo = (text: string) => {
  const t = text.toLowerCase();
  return PATTERNS.some((p) => p.test(t));
};

export const contactBlocked = (text: string, circleDay: number) => circleDay < CONTACT_ALLOWED_DAY && containsContactInfo(text);
