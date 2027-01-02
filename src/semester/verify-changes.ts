// Verificatorul orarului cu deciziile aplicate (specificația etapei 4, §6). Independent de propuneri: nu folosește
// days.ts, places.ts, recover.ts, adapt.ts sau motorul. Reface singur orarul și aplică regulile etapei 2, plus
// sâmbetele, sălile închise, absențele și evenimentele.

import type { Issue } from '../data/format.ts';
import { addDays, mondayOf, weekdayOf } from './calendar.ts';
import { CHANGES_FILE, DISRUPTIONS_FILE, EVENTS_FILE } from './format.ts';
import { seriesDates } from './series.ts';
import type { Ledger, Placement, SemesterAssignment, SemesterData, Series } from './types.ts';
import { checkDays, roomProblems, verifyTimetable, type Meeting } from './verify.ts';

export interface ChangesResult {
  issues: Issue[];
  /** Perechile semestrului care au loc, fără evenimente. */
  held: number;
  /** Perechile fără loc: pierdute sau scoase și încă nepuse în altă parte (și cele ale evenimentelor). */
  pending: number;
  /** Ferestrele fiecărei grupe sau subgrupe, pe tot semestrul, cu deciziile aplicate. */
  windows: Map<string, number>;
}

export function verifyChanges(d: SemesterData, placements: readonly Placement[], { changes, disruptions, events }: Ledger): ChangesResult {
  const base = verifyTimetable(d, placements);
  if (base.issues.length) return { issues: base.issues, held: base.held, pending: 0, windows: base.windows };
  const issues: Issue[] = [];
  const add = (file: string, line: number, code: string, message: string) => issues.push({ severity: 'error', file, line, code, message });
  const series = new Map<string, Series>(d.series.map((s) => [s.id, s]));
  const assignments = new Map<string, SemesterAssignment>(d.assignments.map((a) => [a.id, a]));
  const rooms = new Map(d.rooms.map((r) => [r.id, r]));
  const teachers = new Map(d.teachers.map((t) => [t.id, t]));
  const placement = new Map(placements.map((p) => [p.series, p]));
  const missing = new Map(base.recoveries.map((r) => [r.series, r.pairs]));
  const calendar = new Map(d.calendar.map((c) => [c.date, c]));
  const saturdays = new Map(d.saturdays.map((s) => [s.date, s]));
  const weeks = Math.max(...d.programs.map((p) => p.weeks));

  for (const x of disruptions) {
    if (!(x.kind === 'closure' ? rooms : teachers).has(x.target)) add(DISRUPTIONS_FILE, x.line, 'TARGET', `„${x.target}” nu există`);
    if (x.from > x.to) add(DISRUPTIONS_FILE, x.line, 'DATES', `perioada ${x.from} – ${x.to} este inversată`);
  }
  const hit = (kind: 'closure' | 'absence', target: string, date: string, decision?: string) =>
    disruptions.some((x) => x.kind === kind && x.target === target && x.from <= date && date <= x.to && (decision === undefined || x.decision === decision));

  // ── Orarul de bază și evenimentele ─────────────────────────────────────
  const meetings = new Map<string, Meeting>();
  for (const p of placements) {
    const s = series.get(p.series)!;
    const a = assignments.get(s.assignment)!;
    for (const date of seriesDates(d.calendar, a.weeks, s.pairs, p.weekday, p.parity).dates) meetings.set(`${s.id}@${date}`, { p, s, a, date });
  }
  const regular = new Set(meetings.keys());
  for (const e of events) {
    const id = `E${e.decision.slice(1)}`;
    const unknown = [...e.units.filter((u) => !d.units.some((x) => x.id === u)), ...e.teachers.filter((t) => !teachers.has(t))];
    if (unknown.length) { add(EVENTS_FILE, e.line, 'REF', `${id}: nu există ${unknown.join(', ')}`); continue; }
    if (assignments.has(id)) { add(EVENTS_FILE, e.line, 'DUPLICATE', `${id} apare de două ori`); continue; }
    const a: SemesterAssignment = { id, course: id, activity: 'event', teachers: e.teachers, units: e.units, roomTypes: e.roomTypes, minComputers: null, pairs: e.length, weeks, students: e.students };
    assignments.set(id, a);
    for (let i = 0; i < e.length; i++) {
      const s: Series = { id: `${id}-${i + 1}`, assignment: id, pairs: 1, parities: ['all'] };
      series.set(s.id, s);
      meetings.set(`${s.id}@${e.date}`, { p: { line: e.line, series: s.id, weekday: weekdayOf(e.date), period: e.period + i, parity: 'all', room: e.room }, s, a, date: e.date, file: EVENTS_FILE });
    }
  }

  // ── Schimbările, în ordine ─────────────────────────────────────────────
  /** Perechile scoase din orar: de unde și de ce. */
  const out = new Map<string, { kind: 'absent' | 'closed'; date: string }>();
  const recovered = new Map<string, number>();
  for (const c of changes) {
    const err = (code: string, message: string) => add(CHANGES_FILE, c.line, code, `${c.pair}: ${message}`);
    const [id = '', original = ''] = c.pair.split('@');
    const s = series.get(id);
    if (!s) { err('PAIR', 'seria nu există'); continue; }
    const a = assignments.get(s.assignment)!;
    const now = meetings.get(c.pair);
    if (now?.date !== c.from?.date || now?.p.period !== c.from?.period || now?.p.room !== c.from?.room) { err('STALE', 'nu se află în locul de la care pornește schimbarea'); continue; }

    if (c.kind === 'absent' || c.kind === 'closed') {
      if (!now || c.to) { err('KIND', 'doar o pereche care are loc poate rămâne fără el'); continue; }
      const justified = c.kind === 'closed' ? hit('closure', now.p.room, now.date, c.decision) : a.teachers.some((t) => hit('absence', t, now.date, c.decision));
      if (!justified) err('DROPPED', 'a fost scoasă din orar fără o sală închisă sau o absență care să o ceară');
      meetings.delete(c.pair);
      out.set(c.pair, { kind: c.kind, date: now.date });
      continue;
    }
    if (!c.to) { err('KIND', 'schimbarea nu are un loc nou'); continue; }
    if (c.kind === 'place') {
      const removed = out.get(c.pair);
      const p = placement.get(id);
      const day = calendar.get(original);
      const lost = !regular.has(c.pair) && p && day && !day.study && day.week <= a.weeks && day.weekday === p.weekday && (p.parity === 'all' || p.parity === day.parity);
      if (now || (!removed && !lost)) { err('NOT_LOST', 'nu este o pereche fără loc'); continue; }
      if (!removed) {
        const n = (recovered.get(id) ?? 0) + 1;
        recovered.set(id, n);
        if (n > (missing.get(id) ?? 0)) err('EXTRA', `seria a pierdut ${missing.get(id) ?? 0} perechi, dar recuperează ${n}`);
      }
      const first = !removed ? addDays(original, 1) : removed.kind === 'absent' ? addDays(removed.date, 1) : mondayOf(removed.date);
      if (c.to.date < first) err('BEFORE', `locul nou (${c.to.date}) este prea devreme; cel mai devreme: ${first}`);
      out.delete(c.pair);
    } else if (!now) { err('LOST', 'o pereche fără loc nu își poate schimba sala'); continue; }
    else if (c.to.date !== now.date || c.to.period !== now.p.period) err('TIME', 'ora unei perechi existente s-a schimbat fără acord');
    meetings.set(c.pair, { p: { line: c.line, series: id, weekday: weekdayOf(c.to.date), period: c.to.period, parity: 'all', room: c.to.room }, s, a, date: c.to.date, file: CHANGES_FILE });
  }

  // ── Orarul rezultat, pereche cu pereche, apoi zi cu zi ─────────────────
  for (const [id, m] of meetings) {
    const err = (code: string, message: string) => add(m.file ?? CHANGES_FILE, m.p.line, code, `${id}: ${message}`);
    if (hit('closure', m.p.room, m.date)) err('CLOSED', `sala ${m.p.room} este închisă la ${m.date}`);
    for (const t of m.a.teachers) if (hit('absence', t, m.date)) err('ABSENT', `${t} este absent la ${m.date}`);
    if (!m.file) continue; // locul din orarul de bază a fost verificat cu el
    const day = calendar.get(m.date);
    const saturday = saturdays.get(m.date);
    if (!(day?.study && day.week <= m.a.weeks) && !(m.file === CHANGES_FILE && saturday && saturday.week <= m.a.weeks)) err('DAY', `${m.date} nu este o zi în care se pot ține ore pentru aceste grupe`);
    if (m.p.period < d.options.firstPeriod || m.p.period > d.options.lastPeriod) err('PERIOD', `perechea ${m.p.period} este în afara programului`);
    for (const t of m.a.teachers) if (teachers.get(t)!.unavailable.some((x) => x === m.p.weekday)) err('UNAVAILABLE', `${t} este indisponibil la ${m.date}`);
    const r = rooms.get(m.p.room);
    if (!r) err('ROOM', `sala „${m.p.room}” nu există`);
    else for (const x of roomProblems(m.a, r)) err(x.code, x.message);
  }
  // o sală inexistentă nu se poate număra la ocupare
  const days = checkDays({ ...d, assignments: [...assignments.values()] }, [...meetings.values()].filter((m) => rooms.has(m.p.room)));
  const sum = (m: Map<string, number>) => [...m.values()].reduce((x, y) => x + y, 0);
  return {
    issues: [...issues, ...days.issues], held: [...meetings.values()].filter((m) => m.a.activity !== 'event').length,
    pending: sum(missing) - sum(recovered) + out.size, windows: days.windows,
  };
}
