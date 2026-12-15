import { t } from '@/i18n';

/** Maps server exception codes from submit_response to human copy. */
export function submitErrorMessage(message: string | undefined): string {
  const m = message ?? '';
  const code = ['contact_info_blocked', 'prompt_closed', 'already_answered', 'kind_not_allowed', 'prompt_not_open', 'invalid_text', 'invalid_media', 'invalid_duration', 'account_restricted']
    .find((c) => m.includes(c));
  return code ? t(`today.err.${code}`) : t('common.genericError');
}

export type PromptStatus = 'open' | 'late' | 'closed';
