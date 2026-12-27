// Etapa 2: împărțirea în serii și datele concrete ale unei serii (info_pack/specs/02-saptamani-pare-impare.md, §2–§3).

import { describe, expect, it } from 'vitest';
import { buildCalendar } from '../../src/semester/calendar.ts';
import { lossByWeekday, seriesDates, splitPairs } from '../../src/semester/series.ts';

const cal = buildCalendar('2026-08-31', 15, new Map([['2026-08-31', 'început'], ['2026-10-14', 'sărbătoare']]));
const EITHER = ['odd', 'even'];

describe('împărțirea în serii', () => {
  const cases: [string, number, number, [pairs: number, parities: string[]][]][] = [
    ['30 de ore', 15, 15, [[15, ['all']]]],
    ['16 ore', 8, 15, [[8, ['odd']]]],
    ['14 ore', 7, 15, [[7, EITHER]]],
    ['44 de ore', 22, 15, [[15, ['all']], [7, EITHER]]],
    ['60 de ore', 30, 15, [[15, ['all']], [15, ['all']]]],
    ['20 de ore', 10, 15, [[10, ['all']]]],
    ['30 de ore în ultimul an', 15, 10, [[10, ['all']], [5, EITHER]]],
    ['o singură pereche', 1, 15, [[1, EITHER]]],
    ['prima valoare peste săptămânile impare', 9, 15, [[9, ['all']]]],
    ['prima valoare peste jumătate din 10', 6, 10, [[6, ['all']]]],
    ['aproape complet', 14, 15, [[14, ['all']]]],
    ['nicio pereche', 0, 15, []],
  ];
  for (const [name, pairs, weeks, want] of cases)
    it(`${name}: ${pairs} în ${weeks}`, () => expect(splitPairs(pairs, weeks).map((s) => [s.pairs, s.parities])).toEqual(want));

  it('suma seriilor este totalul, iar fiecare paritate permisă are destule săptămâni', () => {
    for (const weeks of [1, 10, 15])
      for (let pairs = 0; pairs <= 4 * weeks; pairs++) {
        const list = splitPairs(pairs, weeks);
        expect(list.reduce((n, s) => n + s.pairs, 0)).toBe(pairs);
        const room = { all: weeks, odd: Math.ceil(weeks / 2), even: Math.floor(weeks / 2) };
        for (const s of list) for (const p of s.parities) expect(s.pairs).toBeLessThanOrEqual(room[p]);
      }
  });
});

describe('datele concrete, toamna 2026', () => {
  it('o serie completă: marți 15 date, luni și miercuri 14 și o recuperare', () => {
    const count = [1, 2, 3, 4, 5].map((wd) => { const r = seriesDates(cal, 15, 15, wd, 'all'); return [r.dates.length, r.missing]; });
    expect(count).toEqual([[14, 1], [15, 0], [14, 1], [15, 0], [15, 0]]);
    expect(seriesDates(cal, 15, 15, 1, 'all').dates[0]).toBe('2026-09-07');
    expect(seriesDates(cal, 15, 15, 3, 'all').dates).not.toContain('2026-10-14');
  });

  it('la două săptămâni: datele exacte', () => {
    expect(seriesDates(cal, 15, 7, 2, 'even').dates).toEqual(['2026-09-08', '2026-09-22', '2026-10-06', '2026-10-20', '2026-11-03', '2026-11-17', '2026-12-01']);
    expect(seriesDates(cal, 15, 8, 2, 'odd').dates).toEqual(['2026-09-01', '2026-09-15', '2026-09-29', '2026-10-13', '2026-10-27', '2026-11-10', '2026-11-24', '2026-12-08']);
  });

  it('o serie mai scurtă se termină mai devreme și sare zilele libere', () => {
    expect(seriesDates(cal, 15, 10, 2, 'all').dates.at(-1)).toBe('2026-11-03');
    expect(seriesDates(cal, 15, 10, 3, 'all')).toMatchObject({ missing: 0 });
    expect(seriesDates(cal, 15, 10, 3, 'all').dates.at(-1)).toBe('2026-11-11');
  });

  it('ultimul an nu are ore după săptămâna 10', () => {
    expect(seriesDates(cal, 10, 10, 5, 'all').dates.at(-1)).toBe('2026-11-06');
  });

  it('pierderile pe zile, cu cea mai bună paritate', () => {
    expect(lossByWeekday(cal, 15, { pairs: 15, parities: ['all'] })).toEqual([1, 0, 1, 0, 0]);
    expect(lossByWeekday(cal, 15, { pairs: 8, parities: ['odd'] })).toEqual([1, 0, 1, 0, 0]);
    expect(lossByWeekday(cal, 15, { pairs: 7, parities: ['odd', 'even'] })).toEqual([0, 0, 0, 0, 0]);
    expect(lossByWeekday(cal, 10, { pairs: 5, parities: ['odd', 'even'] })).toEqual([0, 0, 0, 0, 0]);
  });
});
