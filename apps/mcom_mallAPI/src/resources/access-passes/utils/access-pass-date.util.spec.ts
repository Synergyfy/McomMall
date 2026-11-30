import {
  addDaysUtc,
  daysRemaining,
  maxDate,
} from './access-pass-date.util';

describe('access-pass date helpers', () => {
  it('adds UTC calendar days without DST drift', () => {
    const start = new Date('2026-03-28T12:00:00.000Z');
    expect(addDaysUtc(start, 3).toISOString()).toBe(
      '2026-03-31T12:00:00.000Z',
    );
  });

  it('takes the later of two dates', () => {
    const a = new Date('2026-01-01T00:00:00.000Z');
    const b = new Date('2026-02-01T00:00:00.000Z');
    expect(maxDate(a, b)).toBe(b);
    expect(maxDate(b, a)).toBe(b);
  });

  it('rounds remaining days up and never returns a negative value', () => {
    const now = new Date('2026-01-01T00:00:00.000Z');
    expect(
      daysRemaining(new Date('2026-01-02T12:00:00.000Z'), now),
    ).toBe(2);
    expect(daysRemaining(new Date('2025-12-31T00:00:00.000Z'), now)).toBe(0);
  });
});
