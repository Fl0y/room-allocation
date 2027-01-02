// Calendarul semestrului (D55, D56): zilele de studii, săptămânile și paritatea lor. Funcții pure:
// anul vine din fișier, nu din data calculatorului, ca același fișier să dea același rezultat.

import type { CalendarDay, Weekday } from './types.ts';

const DAY = 86_400_000;
const ms = (iso: string) => Date.parse(`${iso}T00:00:00Z`);
export const addDays = (iso: string, n: number): string => new Date(ms(iso) + n * DAY).toISOString().slice(0, 10);
/** 1 = luni … 7 = duminică. */
export const weekdayOf = (iso: string): number => new Date(ms(iso)).getUTCDay() || 7;
export const mondayOf = (iso: string): string => addDays(iso, 1 - weekdayOf(iso));

/** Prima zi de studii: data de început sau prima zi lucrătoare de după (nici weekend, nici sărbătoare). */
export function firstStudyDay(start: string, holidays: ReadonlyMap<string, string>): string {
  let d = start;
  while (weekdayOf(d) > 5 || holidays.has(d)) d = addDays(d, 1);
  return d;
}

/** Sâmbetele semestrului care nu sunt sărbători și nu cad înaintea începutului studiilor. */
export function buildSaturdays(start: string, weeks: number, holidays: ReadonlyMap<string, string>): { date: string; week: number }[] {
  const first = firstStudyDay(start, holidays);
  return Array.from({ length: weeks }, (_, i) => ({ date: addDays(mondayOf(first), 7 * i + 5), week: i + 1 })).filter((d) => d.date > first && !holidays.has(d.date));
}

/** Zilele de luni până vineri ale primelor `weeks` săptămâni; săptămâna 1 este impară, chiar incompletă. */
export function buildCalendar(start: string, weeks: number, holidays: ReadonlyMap<string, string>): CalendarDay[] {
  const first = firstStudyDay(start, holidays);
  const monday = mondayOf(first);
  const days: CalendarDay[] = [];
  for (let w = 1; w <= weeks; w++)
    for (let wd = 1; wd <= 5; wd++) {
      const date = addDays(monday, 7 * (w - 1) + wd - 1);
      const holiday = holidays.get(date);
      const reason = holiday ?? (date < first ? 'înainte de începutul studiilor' : '');
      days.push({ date, week: w, parity: w % 2 ? 'odd' : 'even', weekday: wd as Weekday, study: reason === '', reason });
    }
  return days;
}
