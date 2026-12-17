import { z } from 'zod';
import { evaluatePassword } from '@/lib/password';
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

export const signUpSchema = z
  .object({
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
