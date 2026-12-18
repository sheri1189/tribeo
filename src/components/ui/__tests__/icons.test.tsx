import { iconMap } from '../Icon';

describe('Icon map', () => {
  it('maps every semantic name to a real lucide component', () => {
    for (const [name, cmp] of Object.entries(iconMap)) {
      expect({ name, ok: cmp != null }).toEqual({ name, ok: true });
    }
  });
  it('contains the tab and password icons', () => {
    for (const n of ['compass', 'users', 'food', 'calendar', 'chat', 'eye', 'eyeOff', 'password', 'locked', 'unlocked']) {
      expect(iconMap).toHaveProperty(n);
    }
  });
});
