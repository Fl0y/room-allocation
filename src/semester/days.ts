// Orarul pe zile concrete (specificația etapei 4, §5): fiecare pereche a semestrului, cu locul ei de acum =
// orarul de bază + schimbările. Orarul de bază nu se modifică niciodată.

import { seriesDates } from './series.ts';
import type { Change, Pair, Placement, SemesterData, Spot } from './types.ts';

/** Perechile orarului de bază, inclusiv cele pierdute din cauza calendarului. */
export function basePairs(d: SemesterData, placements: readonly Placement[]): Pair[] {
  const series = new Map(d.series.map((s) => [s.id, s]));
  const weeks = new Map(d.assignments.map((a) => [a.id, a.weeks]));
  return placements.flatMap((p) => {
    const s = series.get(p.series)!;
    const w = weeks.get(s.assignment)!;
    const pair = (date: string) => ({ id: `${s.id}@${date}`, series: s.id, assignment: s.assignment, date });
    const { dates, missing } = seriesDates(d.calendar, w, s.pairs, p.weekday, p.parity);
    // o serie cu rezervă de săptămâni absoarbe primele zile libere; cele care o scurtează sunt ultimele
    const off = d.calendar.filter((c) => !c.study && c.week <= w && c.weekday === p.weekday && (p.parity === 'all' || c.parity === p.parity));
    return [
      ...dates.map((date): Pair => ({ ...pair(date), spot: { date, period: p.period, room: p.room } })),
      ...off.slice(off.length - missing).map((c): Pair => ({ ...pair(c.date), lost: c.reason, spot: null })),
    ];
  });
}

export const sameSpot = (a: Spot | null, b: Spot | null): boolean => a?.date === b?.date && a?.period === b?.period && a?.room === b?.room;

/** Aplică schimbările în ordine; fiecare trebuie să pornească din locul în care se află perechea în acel moment. */
export function applyChanges(pairs: readonly Pair[], changes: readonly Change[]): Pair[] {
  const now = new Map(pairs.map((p) => [p.id, p]));
  for (const c of changes) {
    const p = now.get(c.pair);
    if (!p) throw new Error(`schimbarea ${c.decision} (linia ${c.line}): perechea ${c.pair} nu există în orar`);
    if (!sameSpot(p.spot, c.from)) throw new Error(`schimbarea ${c.decision} (linia ${c.line}): perechea ${c.pair} nu mai este în locul de la care pornește schimbarea`);
    now.set(c.pair, { ...p, spot: c.to });
  }
  return [...now.values()];
}

/** Codul deciziei următoare: C-001, C-002… */
export const nextDecision = (changes: readonly Change[]): string =>
  `C-${String(1 + Math.max(0, ...changes.map((c) => Number(c.decision.slice(2))))).padStart(3, '0')}`;

/** Scoate o decizie întreagă; se oprește dacă una mai nouă pornește din rezultatul ei. */
export function undo(pairs: readonly Pair[], changes: readonly Change[], decision: string): Change[] {
  const left = changes.filter((c) => c.decision !== decision);
  if (left.length === changes.length) throw new Error(`decizia ${decision} nu există`);
  const touched = new Set(changes.filter((c) => c.decision === decision).map((c) => c.pair));
  const later = changes.slice(changes.findLastIndex((c) => c.decision === decision) + 1).find((c) => touched.has(c.pair));
  if (later) throw new Error(`decizia ${decision} nu se poate anula înaintea deciziei ${later.decision}, care pornește din ea`);
  applyChanges(pairs, left);
  return left;
}
