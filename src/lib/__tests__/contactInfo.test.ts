import { contactBlocked, containsContactInfo } from '@/lib/contactInfo';

describe('contact info detector', () => {
  it.each(['call 0300 1234567', 'mail me a@b.com', 'see www.site.io', 'i am @ayesha_k', 'add me on WhatsApp', 'mysite.com rocks'])('flags %s', (s) => {
    expect(containsContactInfo(s)).toBe(true);
  });
  it.each(['I woke at 7 and walked 10 km', 'My favourite year was 2019', 'Coffee at the corner, obviously'])('allows %s', (s) => {
    expect(containsContactInfo(s)).toBe(false);
  });
  it('only blocks before day 10', () => {
    expect(contactBlocked('text me', 9)).toBe(true);
    expect(contactBlocked('text me', 10)).toBe(false);
  });
});
