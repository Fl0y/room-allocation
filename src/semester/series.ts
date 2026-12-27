// Seriile (specificația etapei 2, §2–§3): cum se repetă pe săptămâni perechile unei activități și ce date
// concrete primește o serie pusă într-o zi a săptămânii.

import type { CalendarDay, Parity, SemesterAssignment, Series } from './types.ts';

/**
 * Împarte `pairs` perechi din `weeks` săptămâni: întâi seriile săptămânale complete; restul, la două săptămâni
 * dacă încape în cele impare, altfel încă o serie săptămânală care se termină mai devreme.
 */
export function splitPairs(pairs: number, weeks: number): Pick<Series, 'pairs' | 'parities'>[] {
  const odd = Math.ceil(weeks / 2);
  const even = Math.floor(weeks / 2);
  const out: Pick<Series, 'pairs' | 'parities'>[] = Array.from({ length: Math.floor(pairs / weeks) }, () => ({ pairs: weeks, parities: ['all'] }));
  const rest = pairs % weeks;
  if (rest) out.push({ pairs: rest, parities: rest > odd ? ['all'] : rest > even ? ['odd'] : ['odd', 'even'] });
  return out;
}

export const buildSeries = (assignments: readonly SemesterAssignment[]): Series[] =>
  assignments.flatMap((a) => splitPairs(a.pairs, a.weeks).map((s, i) => ({ id: `${a.id}-${i + 1}`, assignment: a.id, ...s })));

/** Primele `pairs` zile de studii potrivite din primele `weeks` săptămâni; ce nu mai încape este de recuperat. */
export function seriesDates(
  calendar: readonly CalendarDay[], weeks: number, pairs: number, weekday: number, parity: Parity,
): { dates: string[]; missing: number } {
  const dates = calendar
    .filter((d) => d.study && d.week <= weeks && d.weekday === weekday && (parity === 'all' || d.parity === parity))
    .slice(0, pairs)
    .map((d) => d.date);
  return { dates, missing: pairs - dates.length };
}

/** Câte perechi pierde o serie în fiecare zi (luni–vineri), cu cea mai bună paritate permisă. */
export const lossByWeekday = (calendar: readonly CalendarDay[], weeks: number, s: Pick<Series, 'pairs' | 'parities'>): number[] =>
  [1, 2, 3, 4, 5].map((wd) => Math.min(...s.parities.map((p) => seriesDates(calendar, weeks, s.pairs, wd, p).missing)));

export interface WeekLoad { all: number; odd: number; either: number }
/** Perechile pe săptămână, după cum se repetă: în fiecare săptămână, doar în cele impare, la alegere impare sau pare. */
export function weekLoad(list: readonly Series[]): WeekLoad {
  const n: WeekLoad = { all: 0, odd: 0, either: 0 };
  for (const s of list) n[s.parities.length > 1 ? 'either' : s.parities[0] === 'odd' ? 'odd' : 'all']++;
  return n;
}
/** Cea mai mică valoare posibilă a săptămânii celei mai pline, cu paritățile alese cel mai echilibrat. */
export const busiestWeek = (n: WeekLoad): number => n.all + Math.max(n.odd, Math.ceil((n.odd + n.either) / 2));
