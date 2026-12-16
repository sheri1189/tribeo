import { useEffect } from 'react';
import { PostHog } from 'posthog-react-native';
import { env } from './env';

/** The event list from blueprint Section 18; see docs/analytics.md. */
export type AnalyticsEvent =
  | 'signup_started' | 'otp_verified' | 'selfie_submitted' | 'onboarding_step_completed' | 'onboarding_completed' | 'pool_joined'
  | 'circle_invite_viewed' | 'circle_accepted' | 'prompt_viewed' | 'response_submitted' | 'reveal_viewed' | 'appreciation_sent'
  | 'thread_message_sent' | 'nudge_received' | 'circle_paused' | 'report_submitted' | 'video_unlocked' | 'video_joined'
  | 'season_vote_cast' | 'season_paywall_viewed' | 'season_purchased' | 'meetup_voted' | 'meetup_checkin'
  | 'meetup_reflection_submitted' | 'permanent_vote_cast';

type Props = Record<string, string | number | boolean>;

/** No key, no client, no network: analytics is off until EXPO_PUBLIC_POSTHOG_KEY is set. */
const client = env.posthogKey ? new PostHog(env.posthogKey, { host: process.env.EXPO_PUBLIC_POSTHOG_HOST ?? 'https://us.i.posthog.com' }) : null;

export function track(event: AnalyticsEvent, props?: Props): void {
  client?.capture(event, props);
}
export const identify = (userId: string | null) => (userId ? client?.identify(userId) : client?.reset());
export const isFeatureEnabled = (flag: string) => client?.isFeatureEnabled(flag) === true;

export function useTrackOnce(event: AnalyticsEvent, when: boolean, key = '') {
  useEffect(() => {
    if (when) track(event);
  }, [event, when, key]);
}

/**
 * Server actions map to events in one place. Only enum-like values are forwarded: never message text, names, phone
 * numbers or ids.
 */
export function eventForRequest(url: string, body: Record<string, unknown>): [AnalyticsEvent, Props?][] {
  const rpc = /\/rest\/v1\/rpc\/(\w+)/.exec(url)?.[1];
  if (!rpc) {
    if (url.includes('/auth/v1/signup')) return [['signup_started']];
    if (url.includes('/auth/v1/verify') && body.type === 'sms') return [['otp_verified']];
    return [];
  }
  switch (rpc) {
    case 'submit_verification': return [['selfie_submitted']];
    case 'save_onboarding_draft': return [['onboarding_step_completed', { step: Number(body.p_step) }]];
    case 'submit_onboarding': return [['onboarding_completed'], ['pool_joined']];
    case 'respond_to_circle_invite': return body.p_accept ? [['circle_accepted']] : [];
    case 'submit_response': return [['response_submitted', { kind: String(body.p_kind) }]];
    case 'send_appreciation': return [['appreciation_sent']];
    case 'post_message': return [['thread_message_sent', { kind: String(body.p_kind) }]];
    case 'pause_membership': return [['circle_paused']];
    case 'report_content': return [['report_submitted']];
    case 'vote_season': return [['season_vote_cast', { yes: !!body.p_yes }]];
    case 'mock_purchase': return body.p_product === 'season_pass' ? [['season_purchased']] : [];
    case 'vote_meetup': return [['meetup_voted']];
    case 'check_in': return [['meetup_checkin']];
    case 'submit_reflection': return [['meetup_reflection_submitted']];
    case 'vote_permanent': return [['permanent_vote_cast', { yes: !!body.p_yes }]];
    default: return [];
  }
}

export const trackedFetch: typeof fetch = async (input, init) => {
  const res = await fetch(input, init);
  if (client && res.ok) {
    try {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
      const body = typeof init?.body === 'string' ? (JSON.parse(init.body) as Record<string, unknown>) : {};
      for (const [event, props] of eventForRequest(url, body)) track(event, props);
    } catch {
      // Analytics must never affect the request.
    }
  }
  return res;
};
