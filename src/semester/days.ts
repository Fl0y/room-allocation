// Orarul pe zile concrete (specificația etapei 4, §5): fiecare pereche a semestrului și a evenimentelor, cu locul
// ei de acum = orarul de bază + deciziile luate. Orarul de bază nu se modifică niciodată.

import { seriesDates } from './series.ts';
import type { Change, EventRow, Ledger, Pair, Placement, SemesterAssignment, SemesterData, Spot } from './types.ts';

export const EMPTY: Ledger = { changes: [], disruptions: [], events: [] };
export const eventId = (e: Pick<EventRow, 'decision'>): string => `E${e.decision.slice(1)}`;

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
      ...off.slice(off.length - missing).map((c): Pair => ({ ...pair(c.date), lost: { cause: 'calendar', date: c.date, reason: c.reason }, spot: null })),
    ];
  });
}

/** Un eveniment ca activitate a semestrului, ca să i se aplice aceleași reguli. */
export const eventAssignment = (d: SemesterData, e: EventRow): SemesterAssignment => ({
  id: eventId(e), course: eventId(e), activity: 'event', teachers: e.teachers, units: e.units, roomTypes: e.roomTypes, minComputers: null,
  pairs: e.length, weeks: Math.max(...d.programs.map((p) => p.weeks)), students: e.students, fixed: e.fixed,
});

export const sameSpot = (a: Spot | null, b: Spot | null): boolean => a?.date === b?.date && a?.period === b?.period && a?.room === b?.room;

/** Aplică schimbările în ordine; fiecare trebuie să pornească din locul în care se află perechea în acel moment. */
export function applyChanges(pairs: readonly Pair[], changes: readonly Change[]): Pair[] {
  const now = new Map(pairs.map((p) => [p.id, p]));
  for (const c of changes) {
    const p = now.get(c.pair);
    const where = `schimbarea ${c.decision} (linia ${c.line}): perechea ${c.pair}`;
    if (!p) throw new Error(`${where} nu există în orar`);
    if (!sameSpot(p.spot, c.from)) throw new Error(`${where} nu mai este în locul de la care pornește schimbarea`);
    const empties = c.kind === 'absent' || c.kind === 'closed';
    if (empties === (c.to !== null) || (c.kind === 'place') !== (c.from === null)) throw new Error(`${where}: locurile nu se potrivesc cu felul schimbării („${c.kind}”)`);
    now.set(c.pair, c.kind === 'absent' || c.kind === 'closed' ? { ...p, spot: null, lost: { cause: c.kind, date: c.from!.date, reason: c.reason } } : { ...p, spot: c.to });
  }
  return [...now.values()];
}

/** Orarul de acum: datele semestrului cu evenimentele adăugate, perechile și deciziile care au dus la ele. */
export interface State { d: SemesterData; pairs: Pair[]; ledger: Ledger }

export function buildState(d: SemesterData, placements: readonly Placement[], ledger: Ledger): State {
  const events = ledger.events.flatMap((e) => Array.from({ length: e.length }, (_, i): Pair => {
    const series = `${eventId(e)}-${i + 1}`;
    return { id: `${series}@${e.date}`, series, assignment: eventId(e), date: e.date, spot: { date: e.date, period: e.period + i, room: e.room } };
  }));
  return {
    d: { ...d, assignments: [...d.assignments, ...ledger.events.map((e) => eventAssignment(d, e))], courses: [...d.courses, ...ledger.events.map((e) => ({ id: eventId(e), name: e.title }))] },
    pairs: applyChanges([...basePairs(d, placements), ...events], ledger.changes),
    ledger,
  };
}

/** Starea după ce se adaugă rânduri noi în decizii; `line` se pune ca la recitirea fișierelor. */
export function addRows(d: SemesterData, placements: readonly Placement[], ledger: Ledger, more: Partial<Ledger>): State {
  const lines = <T extends { line: number }>(list: readonly T[]) => list.map((x, i) => ({ ...x, line: i + 2 }));
  return buildState(d, placements, {
    changes: lines([...ledger.changes, ...(more.changes ?? [])]),
    disruptions: lines([...ledger.disruptions, ...(more.disruptions ?? [])]),
    events: lines([...ledger.events, ...(more.events ?? [])]),
  });
}

const decisionsOf = (l: Ledger) => [...l.changes, ...l.disruptions, ...l.events].map((x) => x.decision);

/** Codul deciziei următoare: C-001, C-002… */
export const nextDecision = (l: Ledger): string => `C-${String(1 + Math.max(0, ...decisionsOf(l).map((x) => Number(x.slice(2))))).padStart(3, '0')}`;

/** Scoate o decizie întreagă; se oprește dacă una mai nouă pornește din rezultatul ei. */
export function undo(l: Ledger, decision: string): Ledger {
  if (!decisionsOf(l).includes(decision)) throw new Error(`decizia ${decision} nu există`);
  const event = `E${decision.slice(1)}-`;
  const last = l.changes.findLastIndex((c) => c.decision === decision);
  const touched = new Set(l.changes.filter((c) => c.decision === decision).map((c) => c.pair));
  const later = l.changes.find((c, i) => c.decision !== decision && ((i > last && touched.has(c.pair)) || c.pair.startsWith(event)));
  if (later) throw new Error(`decizia ${decision} nu se poate anula înaintea deciziei ${later.decision}, care pornește din ea`);
  const others = <T extends { decision: string }>(list: readonly T[]) => list.filter((x) => x.decision !== decision);
  return { changes: others(l.changes), disruptions: others(l.disruptions), events: others(l.events) };
}
