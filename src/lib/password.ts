export type PasswordCheck = {
  length: boolean;
  letter: boolean;
  number: boolean;
  valid: boolean;
  /** 0..4 strength segments */
  score: 0 | 1 | 2 | 3 | 4;
  label: 'weak' | 'fair' | 'good' | 'strong';
};

/** Rules from Section 8.8: min 8, max 72, >=1 letter, >=1 number. Special chars and spaces allowed. */
export function evaluatePassword(pw: string): PasswordCheck {
  const length = pw.length >= 8;
  const letter = /\p{L}/u.test(pw);
  const number = /\d/.test(pw);
  let score = 0;
  if (pw.length > 0) score = 1;
  if (length && letter && number) score = 2;
  if (score >= 2 && pw.length >= 12) score = 3;
  if (score >= 3 && /[^\p{L}\d]/u.test(pw) && /\p{Lu}/u.test(pw) && /\p{Ll}/u.test(pw)) score = 4;
  const label = score <= 1 ? 'weak' : score === 2 ? 'fair' : score === 3 ? 'good' : 'strong';
  return { length, letter, number, valid: length && letter && number && pw.length <= 72, score: score as PasswordCheck['score'], label };
}
