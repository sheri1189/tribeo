import { z } from 'zod';
import { t } from '@/i18n';
import { firstNameSchema } from '@/features/auth/schemas';

export const basicsSchema = z.object({
  firstName: firstNameSchema,
  cityId: z.string().min(1, { error: () => t('forms.required') }),
  languages: z.array(z.string()).min(1, { error: () => t('forms.required') }),
  pronouns: z.string().trim().max(30),
  gender: z.enum(['woman', 'man', 'non_binary', 'prefer_not'], { error: () => t('forms.required') }),
  avatarKey: z.string().min(1),
});
export type BasicsValues = z.infer<typeof basicsSchema>;

export const circleTypeSchema = z.object({
  circlePref: z.enum(['mixed', 'women_only', 'men_only']),
  agePrefRange: z.union([z.literal(5), z.literal(8), z.literal(60)]),
});
export type CircleTypeValues = z.infer<typeof circleTypeSchema>;

export const interestsSchema = z.object({
  interests: z.array(z.string()).min(5, { error: () => t('onb.interestsError') }).max(12, { error: () => t('onb.interestsError') }),
  interestText: z.string().trim().max(120),
});
export type InterestsValues = z.infer<typeof interestsSchema>;

export const goalsSchema = z.object({ goals: z.array(z.string()).min(1, { error: () => t('forms.required') }) });
export type GoalsValues = z.infer<typeof goalsSchema>;

export const availabilitySchema = z.object({
  slots: z.array(z.string()).min(1, { error: () => t('forms.required') }),
  budget: z.enum(['low', 'mid', 'high']),
  notifyTime: z.string().min(1),
});
export type AvailabilityValues = z.infer<typeof availabilitySchema>;
