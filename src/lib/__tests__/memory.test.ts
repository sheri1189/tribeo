import { memoryBookHtml } from '@/features/memory/export';

jest.mock('expo-print', () => ({ printToFileAsync: jest.fn() }));
jest.mock('expo-sharing', () => ({ shareAsync: jest.fn() }));

it('escapes member content in the exported book', () => {
  const html = memoryBookHtml(
    { name: 'Circle', day: 90, status: 'permanent', my_consent: true, meetups: [], answers: [],
      items: [{ id: '1', kind: 'joke', body: '<script>x</script>', media_path: null, name: 'A', mine: false }] },
    { answers: 'Best', jokes: 'Jokes', meetups: 'Meetups' },
  );
  expect(html).toContain('&lt;script&gt;');
  expect(html).not.toContain('<script>');
  expect(html).not.toContain('<h2>Best</h2>');
});
