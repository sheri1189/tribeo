import { COUNTRIES, flagEmoji } from '../countries';
import { formatNational, isValidPhone, toE164 } from '../phone';
import { getCountryCallingCode } from 'libphonenumber-js/max';

describe('phone', () => {
  it('validates and normalises a Pakistani mobile to E.164', () => {
    expect(toE164({ country: 'PK', national: '300 1234567' })).toBe('+923001234567');
    expect(isValidPhone({ country: 'PK', national: '12' })).toBe(false);
  });
  it('rejects wrong-country numbers', () => {
    expect(isValidPhone({ country: 'PK', national: '202 555 0173' })).toBe(false);
  });
  it('formats while typing', () => {
    expect(formatNational({ country: 'PK', national: '3001234567' })).toMatch(/300/);
  });
  it('country dial codes match libphonenumber', () => {
    for (const c of COUNTRIES) expect({ iso: c.iso, dial: getCountryCallingCode(c.iso) }).toEqual({ iso: c.iso, dial: c.dial });
  });
  it('builds flag emoji', () => expect(flagEmoji('PK')).toBe('🇵🇰'));
});
