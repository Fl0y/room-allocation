// Verificatorul orarului semestrial (specificația etapei 2, §5). Lucrează pe date concrete, nu pe tipare: așază
// fiecare serie în calendar, apoi caută încălcările zi cu zi. Rămâne independent de planificator (etapa 3), ca
// să nu repete aceleași greșeli: planificatorul nu folosește nimic de aici.

import type { Issue } from '../data/format.ts';
import { TIMETABLE_FILE } from './format.ts';
import { seriesDates } from './series.ts';
import { WEEKDAYS, type Placement, type SemesterAssignment, type SemesterData, type Series } from './types.ts';

export interface Recovery { series: string; assignment: string; weekday: number; pairs: number }
export interface VerifyResult {
  issues: Issue[];
  /** Seriile puse în orar care pierd perechi din cauza calendarului. */
  recoveries: Recovery[];
  /** Ferestrele fiecărei grupe sau subgrupe, adunate pe tot semestrul. */
  windows: Map<string, number>;
  /** Perechile ținute în fiecare sală, pe tot semestrul. */
  roomPairs: Map<string, number>;
  /** Perechile ținute în total. */
  held: number;
}

/** O pereche ținută la o dată; `weekday` 6 = sâmbătă, doar la recuperări (etapa 4). */
export interface Meeting { p: Placement; s: Series; a: SemesterAssignment; date: string; file?: string }

/** Ce nu se potrivește între o activitate și o sală. */
export function roomProblems(a: SemesterAssignment, r: SemesterData['rooms'][number]): { code: string; message: string }[] {
  const out: { code: string; message: string }[] = [];
  if (!a.roomTypes.includes(r.type)) out.push({ code: 'ROOM_TYPE', message: `sala ${r.id} are tipul „${r.type}”, dar se cere ${a.roomTypes.join(' sau ')}` });
  if (r.capacity < a.students) out.push({ code: 'CAPACITY', message: `sala ${r.id} are ${r.capacity} locuri pentru ${a.students} studenți` });
  if (a.minComputers === 'students' && r.computers < a.students) out.push({ code: 'COMPUTERS', message: `sala ${r.id} are ${r.computers} calculatoare pentru ${a.students} studenți` });
  return out;
}

export function verifyTimetable(d: SemesterData, placements: readonly Placement[]): VerifyResult {
  const issues: Issue[] = [];
  const err = (line: number | undefined, code: string, message: string) => issues.push({ severity: 'error', file: TIMETABLE_FILE, line, code, message });
  const { firstPeriod, lastPeriod } = d.options;
  const series = new Map(d.series.map((s) => [s.id, s]));
  const assignments = new Map(d.assignments.map((a) => [a.id, a]));
  const rooms = new Map(d.rooms.map((r) => [r.id, r]));
  const teachers = new Map(d.teachers.map((t) => [t.id, t]));

  // ── Fiecare serie, luată separat ───────────────────────────────────────
  const placed = new Map<string, Placement>();
  const meetings: Meeting[] = [];
  const recoveries: Recovery[] = [];
  for (const p of placements) {
    const s = series.get(p.series);
    if (!s) { err(p.line, 'SERIES', `seria „${p.series}” nu există`); continue; }
    const earlier = placed.get(s.id);
    if (earlier) { err(p.line, 'DUPLICATE', `seria ${s.id} este pusă de două ori (și pe linia ${earlier.line})`); continue; }
    placed.set(s.id, p);
    const a = assignments.get(s.assignment)!;
    let usable = true;
    if (!s.parities.includes(p.parity)) { err(p.line, 'PARITY', `seria ${s.id} nu poate avea paritatea „${p.parity}” (permis: ${s.parities.join(', ')})`); usable = false; }
    if (p.weekday < 1 || p.weekday > 5) { err(p.line, 'WEEKDAY', `seria ${s.id}: ziua ${p.weekday} nu este între 1 (luni) și 5 (vineri)`); usable = false; }
    if (p.period < firstPeriod || p.period > lastPeriod) { err(p.line, 'PERIOD', `seria ${s.id}: perechea ${p.period} nu este între ${firstPeriod} și ${lastPeriod}`); usable = false; }
    const r = rooms.get(p.room);
    if (!r) { err(p.line, 'ROOM', `seria ${s.id}: sala „${p.room}” nu există`); usable = false; }
    else for (const x of roomProblems(a, r)) err(p.line, x.code, `seria ${s.id}: ${x.message}`);
    if (!usable) continue;
    const { dates, missing } = seriesDates(d.calendar, a.weeks, s.pairs, p.weekday, p.parity);
    if (missing) recoveries.push({ series: s.id, assignment: a.id, weekday: p.weekday, pairs: missing });
    for (const t of a.teachers)
      if (dates.length && teachers.get(t)!.unavailable.some((x) => x === p.weekday)) err(p.line, 'UNAVAILABLE', `seria ${s.id}: ${t} este indisponibil ${WEEKDAYS[p.weekday - 1]} (prima dată: ${dates[0]})`);
    for (const date of dates) meetings.push({ p, s, a, date });
  }
  for (const s of d.series) if (!placed.has(s.id)) err(undefined, 'MISSING', `seria ${s.id} nu este pusă în orar`);

  const days = checkDays(d, meetings);
  return { issues: [...issues, ...days.issues], recoveries, windows: days.windows, roomPairs: days.roomPairs, held: meetings.length };
}

/** Zi cu zi: suprapunerile, limita pe zi, perechile aceleiași activități, ferestrele și ocuparea sălilor. */
export function checkDays(d: SemesterData, meetings: Meeting[]): Pick<VerifyResult, 'issues' | 'windows' | 'roomPairs'> {
  const issues: Issue[] = [];
  const { maxPairsPerDay } = d.options;
  const childrenOf = Map.groupBy(d.units.filter((u) => u.parent !== undefined), (u) => u.parent!);
  /** Unitățile atomice (D21): subgrupele sau grupa fără subgrupe. */
  const atomsOf = (unit: string): string[] => childrenOf.get(unit)?.flatMap((c) => atomsOf(c.id)) ?? [unit];
  const atoms = new Map(d.assignments.map((a) => [a.id, [...new Set(a.units.flatMap(atomsOf))]]));
  const when = (m: Meeting) => `${m.date}, ${WEEKDAYS[m.p.weekday - 1] ?? 'sâmbătă'}, perechea ${m.p.period}`;
  meetings.sort((x, y) => (x.date < y.date ? -1 : x.date > y.date ? 1 : x.p.period - y.p.period || x.p.line - y.p.line));
  /** Aceeași încălcare se repetă săptămâni la rând: se raportează o dată, cu prima dată și numărul de zile. */
  const found = new Map<string, { line: number; code: string; text: string; first: Meeting; days: Set<string> }>();
  const report = (key: string, code: string, text: string, m: Meeting) => {
    const k = `${code}|${key}`;
    const x = found.get(k);
    if (x) x.days.add(m.date);
    else found.set(k, { line: m.p.line, code, text, first: m, days: new Set([m.date]) });
  };
  const windows = new Map(d.units.filter((u) => !childrenOf.has(u.id)).map((u) => [u.id, 0]));
  const roomPairs = new Map(d.rooms.map((r) => [r.id, 0]));
  for (const day of Map.groupBy(meetings, (m) => m.date).values()) {
    const clash = (code: string, what: string, resourcesOf: (m: Meeting) => string[]) => {
      const busy = new Map<string, Meeting>();
      for (const m of day)
        for (const x of resourcesOf(m)) {
          const k = `${x}|${m.p.period}`;
          const other = busy.get(k);
          if (other) report(`${x}|${other.s.id}|${m.s.id}`, code, `${what} ${x}: seriile ${other.s.id} și ${m.s.id} se suprapun`, m);
          else busy.set(k, m);
        }
    };
    clash('ROOM_CLASH', 'sala', (m) => [m.p.room]);
    clash('TEACHER_CLASH', 'profesorul', (m) => m.a.teachers);
    clash('UNIT_CLASH', 'grupa', (m) => atoms.get(m.a.id)!);

    const byAtom = new Map<string, Meeting[]>();
    for (const m of day) {
      roomPairs.set(m.p.room, roomPairs.get(m.p.room)! + 1);
      for (const x of atoms.get(m.a.id)!) byAtom.set(x, [...(byAtom.get(x) ?? []), m]);
    }
    for (const [x, list] of byAtom) {
      if (list.length > maxPairsPerDay) report(`${x}|${list[0]!.p.weekday}`, 'DAY_LIMIT', `grupa ${x} are ${list.length} perechi într-o zi (cel mult ${maxPairsPerDay})`, list.at(-1)!);
      const periods = [...new Set(list.map((m) => m.p.period))];
      windows.set(x, windows.get(x)! + (Math.max(...periods) - Math.min(...periods) + 1 - periods.length));
    }
    // perechile aceleiași activități, în aceeași zi: consecutive și în aceeași sală (D06)
    for (const list of Map.groupBy(day, (m) => m.a.id).values())
      list.slice(1).forEach((m, i) => {
        const prev = list[i]!;
        const pair = `${prev.s.id}|${m.s.id}`;
        if (m.p.period - prev.p.period > 1) report(pair, 'BLOCK_SPLIT', `seriile ${prev.s.id} și ${m.s.id} ale aceleiași activități sunt în aceeași zi, dar nu consecutive`, m);
        if (m.p.room !== prev.p.room) report(pair, 'BLOCK_ROOM', `seriile ${prev.s.id} și ${m.s.id} ale aceleiași activități sunt în aceeași zi, în săli diferite (${prev.p.room}, ${m.p.room})`, m);
      });
  }
  for (const x of found.values())
    issues.push({ severity: 'error', file: x.first.file ?? TIMETABLE_FILE, line: x.line, code: x.code, message: `${x.text}: ${when(x.first)}${x.days.size > 1 ? ` și încă ${x.days.size - 1} ${x.days.size === 2 ? 'zi' : 'zile'}` : ''}` });
  return { issues, windows, roomPairs };
}
