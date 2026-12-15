import type { CountryCode } from 'libphonenumber-js/max';

export type Country = { iso: CountryCode; name: string; dial: string };

// Compact launch-relevant list (Section 8.6-C). Dial codes verified against libphonenumber in tests.
export const COUNTRIES: Country[] = [
  { iso: 'PK', name: 'Pakistan', dial: '92' }, { iso: 'IN', name: 'India', dial: '91' },
  { iso: 'BD', name: 'Bangladesh', dial: '880' }, { iso: 'AE', name: 'United Arab Emirates', dial: '971' },
  { iso: 'SA', name: 'Saudi Arabia', dial: '966' }, { iso: 'QA', name: 'Qatar', dial: '974' },
  { iso: 'GB', name: 'United Kingdom', dial: '44' }, { iso: 'US', name: 'United States', dial: '1' },
  { iso: 'CA', name: 'Canada', dial: '1' }, { iso: 'AU', name: 'Australia', dial: '61' },
  { iso: 'DE', name: 'Germany', dial: '49' }, { iso: 'FR', name: 'France', dial: '33' },
  { iso: 'NL', name: 'Netherlands', dial: '31' }, { iso: 'IE', name: 'Ireland', dial: '353' },
  { iso: 'ES', name: 'Spain', dial: '34' }, { iso: 'IT', name: 'Italy', dial: '39' },
  { iso: 'SE', name: 'Sweden', dial: '46' }, { iso: 'NO', name: 'Norway', dial: '47' },
  { iso: 'TR', name: 'Türkiye', dial: '90' }, { iso: 'EG', name: 'Egypt', dial: '20' },
  { iso: 'NG', name: 'Nigeria', dial: '234' }, { iso: 'KE', name: 'Kenya', dial: '254' },
  { iso: 'ZA', name: 'South Africa', dial: '27' }, { iso: 'MY', name: 'Malaysia', dial: '60' },
  { iso: 'SG', name: 'Singapore', dial: '65' }, { iso: 'ID', name: 'Indonesia', dial: '62' },
  { iso: 'PH', name: 'Philippines', dial: '63' }, { iso: 'LK', name: 'Sri Lanka', dial: '94' },
  { iso: 'NP', name: 'Nepal', dial: '977' }, { iso: 'AF', name: 'Afghanistan', dial: '93' },
  { iso: 'OM', name: 'Oman', dial: '968' }, { iso: 'KW', name: 'Kuwait', dial: '965' },
  { iso: 'BH', name: 'Bahrain', dial: '973' }, { iso: 'JO', name: 'Jordan', dial: '962' },
  { iso: 'BR', name: 'Brazil', dial: '55' }, { iso: 'MX', name: 'Mexico', dial: '52' },
  { iso: 'JP', name: 'Japan', dial: '81' }, { iso: 'KR', name: 'South Korea', dial: '82' },
  { iso: 'CN', name: 'China', dial: '86' }, { iso: 'NZ', name: 'New Zealand', dial: '64' },
];

export const DEFAULT_COUNTRY: CountryCode = 'PK';

export function flagEmoji(iso: string): string {
  return iso
    .toUpperCase()
    .split('')
    .map((c) => String.fromCodePoint(0x1f1e6 + c.charCodeAt(0) - 65))
    .join('');
}

export function findCountry(iso: string): Country {
  return COUNTRIES.find((c) => c.iso === iso) ?? (COUNTRIES[0] as Country);
}
