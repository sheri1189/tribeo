import { formatDate, formatDateTime, formatMoney, formatTime } from '../format';
import { formatDistance, sliderMax, toDisplay, toKm } from '../units';
import '@/i18n';

it('shows US dates, 12-hour times and dollars', () => {
  const d = new Date(2026, 6, 4, 18, 5);
  expect(formatDate(d)).toBe('07/04/2026');
  expect(formatTime(d)).toBe('6:05 PM');
  expect(formatDateTime(d)).toBe('Sat, 07/04 · 6:05 PM');
  expect(formatDate('nonsense')).toBe('');
  expect(formatMoney(15)).toBe('$15');
  expect(formatMoney(7.5)).toBe('$7.50');
});

it('converts between stored kilometres and miles', () => {
  expect(toDisplay(40, 'mi')).toBe(25);
  expect(toKm(25, 'mi')).toBe(40);
  expect(toKm(999, 'km')).toBe(100);
  expect(sliderMax('mi')).toBe(62);
  expect(formatDistance(8, 'mi')).toBe('5 mi');
  expect(formatDistance(8, 'km')).toBe('8 km');
});
