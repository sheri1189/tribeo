import { checkInErrorKey, parseCheckInCode } from '@/features/season/api';
import { smsUrl } from '@/features/safety/sos';
import { directionsUrl } from '@/lib/maps';

describe('meetup helpers', () => {
  it('reads café codes from QR payloads and typed input', () => {
    expect(parseCheckInCode('circlesync:checkin:4f9a21bc')).toBe('4F9A21BC');
    expect(parseCheckInCode(' 4f9a21bc ')).toBe('4F9A21BC');
  });
  it('maps server errors to copy', () => {
    expect(checkInErrorKey('P0001: too_far')).toBe('season.checkInError.too_far');
    expect(checkInErrorKey('boom')).toBe('season.checkInError.generic');
  });
  it('builds an SMS link per platform', () => {
    expect(smsUrl(['+1', '+2'], 'help me', 'android')).toBe('sms:+1,+2?body=help%20me');
    expect(smsUrl(['+1'], 'x', 'ios')).toBe('sms:+1&body=x');
  });
  it('prefers coordinates for directions', () => {
    expect(directionsUrl({ name: 'A', lat: 1, lng: 2 })).toContain('query=1%2C2');
    expect(directionsUrl({ name: 'A B', address: 'C' })).toContain('query=A%20B%20C');
  });
});
