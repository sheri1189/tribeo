import { eventForRequest } from '@/lib/analytics';

const rpc = (n: string) => `https://x.supabase.co/rest/v1/rpc/${n}`;

describe('analytics mapping', () => {
  it('maps actions to events without forwarding content', () => {
    expect(eventForRequest(rpc('submit_response'), { p_kind: 'text', p_body: 'secret' })).toEqual([['response_submitted', { kind: 'text' }]]);
    expect(eventForRequest(rpc('submit_onboarding'), {}).map((e) => e[0])).toEqual(['onboarding_completed', 'pool_joined']);
    expect(JSON.stringify(eventForRequest(rpc('post_message'), { p_kind: 'text', p_body: 'secret' }))).not.toContain('secret');
  });
  it('ignores reads and declined invites', () => {
    expect(eventForRequest(rpc('get_circle_home'), {})).toEqual([]);
    expect(eventForRequest(rpc('respond_to_circle_invite'), { p_accept: false })).toEqual([]);
  });
  it('covers auth endpoints', () => {
    expect(eventForRequest('https://x.supabase.co/auth/v1/signup', {})).toEqual([['signup_started']]);
    expect(eventForRequest('https://x.supabase.co/auth/v1/verify', { type: 'sms' })).toEqual([['otp_verified']]);
  });
});
