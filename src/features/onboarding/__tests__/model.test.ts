import { basicsSchema, missingSteps, nearestCity, photoProblem, toggleSlot } from '../model';
import { moved } from '../photos';
import '@/i18n';

const valid = {
  first_name: 'عائشہ', last_name: "O'Neil", username: 'emily.c', date_of_birth: '1998-04-02', gender: 'woman', pronouns: '', bio: '',
  occupation: '', education: '', relationship_status: '', show_relationship: false, hometown: '',
};

describe('basic information rules', () => {
  it('accepts non-Latin names and apostrophes', () => {
    expect(basicsSchema.safeParse(valid).success).toBe(true);
  });
  it.each([
    ['first_name', 'A'],
    ['first_name', 'Ali3'],
    ['username', 'ab'],
    ['username', 'Has Space'],
    ['gender', ''],
    ['date_of_birth', `${new Date().getFullYear() - 10}-01-01`],
    ['bio', 'x'.repeat(281)],
  ])('rejects %s = %s', (field, value) => {
    const r = basicsSchema.safeParse({ ...valid, [field]: value });
    expect(r.success).toBe(false);
    expect(r.error?.issues[0]?.path[0]).toBe(field);
  });
});

describe('photos', () => {
  it('rejects other file types and files over 8 MB', () => {
    expect(photoProblem({ uri: 'a.jpg', mimeType: 'image/heic' })).toBe('badType');
    expect(photoProblem({ uri: 'a.gif' })).toBe('badType');
    expect(photoProblem({ uri: 'a.png', fileSize: 9 * 1024 * 1024 })).toBe('tooLarge');
    expect(photoProblem({ uri: 'a.webp', mimeType: 'image/webp', fileSize: 1000 })).toBeNull();
  });
  it('reorders without losing any', () => {
    expect(moved(['a', 'b', 'c'], 2, 0)).toEqual(['c', 'a', 'b']);
    expect(moved(['a', 'b', 'c'], 0, 1)).toEqual(['b', 'a', 'c']);
  });
});

it('adds and removes availability slots', () => {
  const one = toggleSlot({}, 'mon', 'evening');
  expect(one).toEqual({ mon: ['evening'] });
  expect(toggleSlot(one, 'mon', 'evening')).toEqual({});
});

it('preselects the closest city', () => {
  const cities = [
    { id: '1', country_code: 'US', name: 'Austin', latitude: 30.267, longitude: -97.743 },
    { id: '2', country_code: 'US', name: 'Seattle', latitude: 47.606, longitude: -122.332 },
  ];
  expect(nearestCity(cities, 30.5, -97.8)?.name).toBe('Austin');
  expect(nearestCity([], 0, 0)).toBeNull();
});

it('lists what still blocks finishing', () => {
  const empty = { profile: { first_name: null, last_name: null, username: null, gender: null }, date_of_birth: null, photos: [], location: null, interest_ids: [], custom_interests: [], languages: [] };
  expect(missingSteps(empty)).toEqual(['basics', 'photos', 'location', 'interests', 'lifestyle']);
  expect(missingSteps({
    profile: { first_name: 'A', last_name: 'K', username: 'ak1', gender: 'man' }, date_of_birth: '1990-01-01', photos: [1, 2], location: {},
    interest_ids: ['x', 'y'], custom_interests: ['z'], languages: ['en'],
  })).toEqual([]);
});
