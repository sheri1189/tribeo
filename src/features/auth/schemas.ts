import { z } from 'zod';
import { evaluatePassword } from '@/lib/password';
import { isValidPhone, type PhoneValue } from '@/lib/phone';
import { ageFromDob } from '@/components/ui/DatePickerField';
import { t } from '@/i18n';

export const emailSchema = z
  .string()
  .trim()
  .min(1, { error: () => t('forms.required') })
  .max(254)
  .pipe(z.email({ error: () => t('forms.email.invalid') }));

export const passwordNewSchema = z
  .string()
  .min(8, { error: () => t('password.reqLength') })
  .max(72, { error: () => t('forms.tooLong', { n: 72 }) })
  .refine((v) => evaluatePassword(v).valid, { error: () => t('password.reqLetter') + ' · ' + t('password.reqNumber') });

export const firstNameSchema = z
  .string()
  .trim()
  .min(2, { error: () => t('forms.tooShort', { n: 2 }) })
  .max(30, { error: () => t('forms.tooLong', { n: 30 }) })
  .regex(/^[\p{L}][\p{L}\p{M}' .-]*$/u, { error: () => t('forms.nameInvalid') });

export const signUpSchema = z
  .object({
    firstName: firstNameSchema,
    email: emailSchema,
    password: passwordNewSchema,
    confirmPassword: z.string().min(1, { error: () => t('forms.required') }),
    terms: z.literal(true, { error: () => t('auth.mustAccept') }),
    privacy: z.literal(true, { error: () => t('auth.mustAccept') }),
    guidelines: z.literal(true, { error: () => t('auth.mustAccept') }),
  })
  .refine((v) => v.password === v.confirmPassword, { path: ['confirmPassword'], error: () => t('forms.confirmPassword.mismatch'), when: () => true });
export type SignUpValues = z.infer<typeof signUpSchema>;

export const signInSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, { error: () => t('forms.required') }),
});
export type SignInValues = z.infer<typeof signInSchema>;

export const forgotSchema = z.object({ email: emailSchema });
export type ForgotValues = z.infer<typeof forgotSchema>;

export const resetSchema = z
  .object({ password: passwordNewSchema, confirmPassword: z.string().min(1, { error: () => t('forms.required') }) })
  .refine((v) => v.password === v.confirmPassword, { path: ['confirmPassword'], error: () => t('forms.confirmPassword.mismatch'), when: () => true });
export type ResetValues = z.infer<typeof resetSchema>;

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, { error: () => t('forms.required') }),
    password: passwordNewSchema,
    confirmPassword: z.string().min(1, { error: () => t('forms.required') }),
  })
  .refine((v) => v.password === v.confirmPassword, { path: ['confirmPassword'], error: () => t('forms.confirmPassword.mismatch'), when: () => true })
  .refine((v) => v.password !== v.currentPassword, { path: ['password'], error: () => t('auth.samePassword'), when: () => true });
export type ChangePasswordValues = z.infer<typeof changePasswordSchema>;

export const phoneSchema = z.object({
  phone: z.custom<PhoneValue>((v) => !!v && typeof v === 'object' && isValidPhone(v as PhoneValue), { error: () => t('forms.phone.invalid') }),
});
export type PhoneFormValues = z.infer<typeof phoneSchema>;

export const dobSchema = z.object({
  dob: z
    .string()
    .min(1, { error: () => t('forms.required') })
    .refine((v) => ageFromDob(v) !== null, { error: () => t('forms.dob.invalid') })
    .refine((v) => (ageFromDob(v) ?? 0) >= 18, { error: () => t('forms.dob.underage') })
    .refine((v) => (ageFromDob(v) ?? 0) <= 110, { error: () => t('forms.dob.invalid') }),
});
export type DobValues = z.infer<typeof dobSchema>;
