import { planStartsAt, splitStartsAt, REMINDER_OPTIONS } from '../model';

describe('planner plan time helpers', () => {
  it('combines date and time into an ISO timestamp', () => {
    const iso = planStartsAt('2026-12-20', '18:30');
    expect(iso).not.toBeNull();
    expect(splitStartsAt(iso as string)).toEqual({ date: '2026-12-20', time: '18:30' });
  });

  it('rejects invalid date or time', () => {
    expect(planStartsAt('', '18:30')).toBeNull();
    expect(planStartsAt('2026-12-20', '6pm')).toBeNull();
  });

  it('offers the form 6.25 reminder choices', () => {
    expect([...REMINDER_OPTIONS]).toEqual([0, 15, 60, 1440]);
  });
});
