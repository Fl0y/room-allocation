import { describe, expect, it } from 'vitest';
import { buildCalendar, firstStudyDay, mondayOf, weekdayOf } from '../../src/semester/calendar.ts';

const none = new Map<string, string>();
const hram = new Map([['2026-10-14', 'Hramul orașului']]);

describe('calendarul semestrului (D55, D56)', () => {
  it('toamna 2026: începe marți, în săptămâna 1 (impară); luni 31 august este zi pierdută', () => {
    const c = buildCalendar('2026-09-01', 15, hram);
    expect(c[0]).toEqual({ date: '2026-08-31', week: 1, parity: 'odd', weekday: 1, study: false, reason: 'înainte de începutul studiilor' });
    expect(c[1]).toMatchObject({ date: '2026-09-01', week: 1, weekday: 2, study: true });
    expect(c[5]).toMatchObject({ date: '2026-09-07', week: 2, parity: 'even', weekday: 1 });
    expect(c).toHaveLength(75);
    expect(c.filter((d) => !d.study).map((d) => d.date)).toEqual(['2026-08-31', '2026-10-14']);
    expect(c.at(-1)!.date).toBe('2026-12-11');
  });

  it('10 săptămâni: 48 de zile, până la 6 noiembrie', () => {
    const study = buildCalendar('2026-09-01', 10, hram).filter((d) => d.study);
    expect(study).toHaveLength(48);
    expect(study.at(-1)!.date).toBe('2026-11-06');
  });

  it('1 septembrie sâmbăta (2029) sau duminica (2030): studiile încep luni, iar aceea e săptămâna 1', () => {
    expect([weekdayOf('2029-09-01'), weekdayOf('2030-09-01')]).toEqual([6, 7]);
    expect(firstStudyDay('2029-09-01', none)).toBe('2029-09-03');
    expect(firstStudyDay('2030-09-01', none)).toBe('2030-09-02');
    for (const [start, monday] of [['2029-09-01', '2029-09-03'], ['2030-09-01', '2030-09-02']] as const) {
      const c = buildCalendar(start, 1, none);
      expect(c[0]).toMatchObject({ date: monday, week: 1, parity: 'odd', study: true });
      expect(c.every((d) => d.study)).toBe(true);
    }
  });

  it('o sărbătoare în prima zi mută începutul, inclusiv peste weekend', () => {
    expect(firstStudyDay('2028-09-01', new Map([['2028-09-01', 'x']]))).toBe('2028-09-04');
    expect(mondayOf('2026-09-06')).toBe('2026-08-31');
  });
});
