// Verificatorul orarului cu schimbările aplicate (specificația etapei 4, §6). Independent de propuneri: nu
// folosește days.ts, recover.ts sau motorul. Reface singur orarul zi cu zi și aplică regulile etapei 2.

import type { Issue } from '../data/format.ts';
import { weekdayOf } from './calendar.ts';
import { CHANGES_FILE } from './format.ts';
import { seriesDates } from './series.ts';
import type { Change, Placement, SemesterData } from './types.ts';
import { checkDays, roomProblems, verifyTimetable, type Meeting } from './verify.ts';

export interface ChangesResult {
  issues: Issue[];
  held: number;
  /** Perechile pierdute care nu au fost încă recuperate. */
  pending: number;
  /** Ferestrele fiecărei grupe sau subgrupe, pe tot semestrul, cu schimbările aplicate. */
  windows: Map<string, number>;
}

export function verifyChanges(d: SemesterData, placements: readonly Placement[], changes: readonly Change[]): ChangesResult {
  const base = verifyTimetable(d, placements);
  if (base.issues.length) return { issues: base.issues, held: base.held, pending: 0, windows: base.windows };
  const issues: Issue[] = [];
  const series = new Map(d.series.map((s) => [s.id, s]));
  const assignments = new Map(d.assignments.map((a) => [a.id, a]));
  const rooms = new Map(d.rooms.map((r) => [r.id, r]));
  const placement = new Map(placements.map((p) => [p.series, p]));
  const missing = new Map(base.recoveries.map((r) => [r.series, r.pairs]));
  const calendar = new Map(d.calendar.map((c) => [c.date, c]));
  const saturdays = new Map(d.saturdays.map((s) => [s.date, s]));

  const meetings = new Map<string, Meeting>();
  for (const p of placements) {
    const s = series.get(p.series)!;
    const a = assignments.get(s.assignment)!;
    for (const date of seriesDates(d.calendar, a.weeks, s.pairs, p.weekday, p.parity).dates) meetings.set(`${s.id}@${date}`, { p, s, a, date });
  }
  const recovered = new Map<string, number>();
  for (const c of changes) {
    const err = (code: string, message: string) => issues.push({ severity: 'error', file: CHANGES_FILE, line: c.line, code, message: `${c.pair}: ${message}` });
    const [id = '', original = ''] = c.pair.split('@');
    const s = series.get(id);
    const p = placement.get(id);
    if (!s || !p) { err('PAIR', 'seria nu există'); continue; }
    const a = assignments.get(s.assignment)!;
    const now = meetings.get(c.pair);
    const at = now && { date: now.date, period: now.p.period, room: now.p.room };
    if (at?.date !== c.from?.date || at?.period !== c.from?.period || at?.room !== c.from?.room) { err('STALE', 'nu se află în locul de la care pornește schimbarea'); continue; }

    if (c.kind === 'recovery') {
      const day = calendar.get(original);
      const own = day && !day.study && day.week <= a.weeks && day.weekday === p.weekday && (p.parity === 'all' || p.parity === day.parity);
      if (now || !own) { err('NOT_LOST', 'nu este o pereche pierdută'); continue; }
      const n = (recovered.get(id) ?? 0) + 1;
      recovered.set(id, n);
      if (n > (missing.get(id) ?? 0)) err('EXTRA', `seria a pierdut ${missing.get(id) ?? 0} perechi, dar recuperează ${n}`);
      if (c.to.date <= original) err('BEFORE', `recuperarea (${c.to.date}) este înaintea zilei pierdute`);
    } else if (!now) { err('LOST', 'o pereche pierdută nu își poate schimba sala'); continue; }
    else if (c.to.date !== now.date || c.to.period !== now.p.period) err('TIME', 'ora unei perechi existente s-a schimbat fără acord');

    const saturday = saturdays.get(c.to.date);
    const day = calendar.get(c.to.date);
    if (!(day?.study && day.week <= a.weeks) && !(c.kind === 'recovery' && saturday && saturday.week <= a.weeks)) err('DAY', `${c.to.date} nu este o zi în care se pot ține ore pentru aceste grupe`);
    if (c.to.period < d.options.firstPeriod || c.to.period > d.options.lastPeriod) err('PERIOD', `perechea ${c.to.period} este în afara programului`);
    const weekday = weekdayOf(c.to.date);
    for (const t of a.teachers) if (d.teachers.find((x) => x.id === t)!.unavailable.some((x) => x === weekday)) err('UNAVAILABLE', `${t} este indisponibil la ${c.to.date}`);
    const r = rooms.get(c.to.room);
    if (!r) err('ROOM', `sala „${c.to.room}” nu există`);
    else for (const x of roomProblems(a, r)) err(x.code, x.message);
    meetings.set(c.pair, { p: { line: c.line, series: id, weekday, period: c.to.period, parity: p.parity, room: c.to.room }, s, a, date: c.to.date, file: CHANGES_FILE });
  }
  // o sală inexistentă nu se poate număra la ocupare
  const days = checkDays(d, [...meetings.values()].filter((m) => rooms.has(m.p.room)));
  const lost = [...missing.values()].reduce((x, y) => x + y, 0);
  return { issues: [...issues, ...days.issues], held: meetings.size, pending: lost - [...recovered.values()].reduce((x, y) => x + y, 0), windows: days.windows };
}
