// Verificările dintre foi (specificația etapei 1, §5). Presupune că citirea (parse.ts) nu a găsit erori.
// O eroare înseamnă că datele nu se scriu; un avertisment, că merită privite.

import type { Issue } from '../data/format.ts';
import { addDays, buildCalendar, firstStudyDay, mondayOf } from './calendar.ts';
import { roomDemand, unitSizes, weeklyLoads } from './load.ts';
import { SHEET } from './parse.ts';
import type { AssignmentIn, FacultyInput, GroupIn, SemesterActivity } from './types.ts';

export const LIMITS = { roomUse: 0.85, teacherPairs: 12 } as const;
const NAME: Record<SemesterActivity, string> = { lecture: 'curs', seminar: 'seminar', lab: 'laborator', sport: 'sport' };
const round = (x: number) => Math.round(x * 10) / 10;

export function checkFaculty(f: FacultyInput): Issue[] {
  const issues: Issue[] = [];
  const add = (severity: Issue['severity'], file: string, line: number | undefined, code: string, message: string) => issues.push({ severity, file, line, code, message });
  const err = (file: string, line: number | undefined, code: string, message: string) => add('error', file, line, code, message);
  const warn = (file: string, line: number | undefined, code: string, message: string) => add('warning', file, line, code, message);
  /** Valoarea calculată de Excel față de cea a convertorului: diferă dacă fișierul n-a fost recalculat sau formula a fost schimbată. */
  const formula = (file: string, line: number, what: string, excel: string | number, ours: string | number) => {
    const same = typeof excel === 'number' && typeof ours === 'number' ? Math.abs(excel - ours) < 1e-6 : excel === ours;
    if (!same) err(file, line, 'FORMULA', `${what}: în Excel este „${excel}”, calculul dă „${ours}”; fișierul trebuie recalculat sau corectat`);
  };

  const { options: o } = f;

  // ── Specialitățile, grupele, calendarul ────────────────────────────────
  const programs = new Map(f.programs.map((p) => [p.id, p]));
  const known = (file: string, row: number, program: string, year: number): boolean => {
    const p = programs.get(program);
    if (!p) err(file, row, 'REF', `specialitatea „${program}” nu există`);
    else if (year > p.years) err(file, row, 'REF', `„${program}” nu are anul ${year}`);
    else return true;
    return false;
  };
  const maxLab = Math.max(0, ...f.rooms.filter((r) => r.type === 'lab').map((r) => r.capacity));
  const academicYear = Number(o.start.slice(0, 4));
  for (const g of f.groups) {
    known(SHEET.groups, g.row, g.program, g.year);
    const startYear = academicYear - g.year + 1;
    formula(SHEET.groups, g.row, 'anul de început', g.startYear, startYear);
    formula(SHEET.groups, g.row, 'numele grupei', g.id, `${g.program}${String(startYear).slice(2)}${g.number}`);
    formula(SHEET.groups, g.row, 'limba', g.language, g.number === 1 ? 'română' : 'limbă străină');
    formula(SHEET.groups, g.row, 'numărul de subgrupe', g.subgroups, g.students > maxLab ? 2 : 1);
  }
  const holidays = new Map(f.holidays.map((h) => [h.date, h.name]));
  const first = firstStudyDay(o.start, holidays);
  const monday = mondayOf(first);
  const weeksOf = new Map<string, number>();
  for (const c of f.calendar) {
    if (!known(SHEET.calendar, c.row, c.program, c.year)) continue;
    weeksOf.set(`${c.program}-${c.year}`, c.weeks);
    formula(SHEET.calendar, c.row, 'prima zi de studii', c.first, first);
    formula(SHEET.calendar, c.row, 'ziua de luni a săptămânii 1', c.monday, monday);
    formula(SHEET.calendar, c.row, 'ultima zi', c.last, addDays(monday, 7 * c.weeks - 1));
  }
  for (const p of f.programs)
    for (let y = 1; y <= p.years; y++) {
      const n = f.groups.filter((g) => g.program === p.id && g.year === y).length;
      if (n !== p.groupsPerYear) err(SHEET.programs, p.row, 'GROUPS', `anul ${y} are ${n} grupe în foaia „${SHEET.groups}”, nu ${p.groupsPerYear}`);
      if (!weeksOf.has(`${p.id}-${y}`)) err(SHEET.programs, p.row, 'REF', `anul ${y} nu are rând în foaia „${SHEET.calendar}”`);
    }

  // ── Planul de învățământ ───────────────────────────────────────────────
  const optional = new Map<string, { row: number; chosen: number }>();
  for (const p of f.plan) {
    if (known(SHEET.plan, p.row, p.program, p.year) && Math.ceil(p.semester / 2) !== p.year)
      err(SHEET.plan, p.row, 'SEMESTER', `semestrul ${p.semester} nu este în anul ${p.year}`);
    if (!p.optionalGroup) {
      if (!p.chosen) err(SHEET.plan, p.row, 'OPTIONAL', `„${p.course}” nu este opțională, deci trebuie să aibă „da” la „Aleasă”`);
      continue;
    }
    const k = optional.get(p.optionalGroup) ?? { row: p.row, chosen: 0 };
    k.chosen += Number(p.chosen);
    optional.set(p.optionalGroup, k);
  }
  for (const [id, k] of optional) if (k.chosen !== 1) err(SHEET.plan, k.row, 'OPTIONAL', `grupul opțional „${id}” are ${k.chosen} discipline alese, nu una`);

  // ── Repartizarea ───────────────────────────────────────────────────────
  const groups = new Map(f.groups.map((g) => [g.id, g]));
  const teachers = new Map(f.teachers.map((t) => [t.id, t]));
  const sizes = unitSizes(f.groups);
  const groupOf = (unit: string): GroupIn | undefined => groups.get(unit.split('/')[0]!);
  /** Orele repartizate: unitate + disciplină + activitate (sportul se numără la seminar, ca în plan). */
  const given = new Map<string, { hours: number; row: number }>();
  const key = (unit: string, course: string, a: SemesterActivity) => `${unit}|${course}|${a === 'sport' ? 'seminar' : a}`;
  const usable: AssignmentIn[] = [];
  for (const a of f.assignments) {
    const at = (code: string, message: string) => err(SHEET.assignments, a.row, code, message);
    const before = issues.length;
    for (const t of a.teachers) if (!teachers.has(t)) at('REF', `profesorul „${t}” nu există`);
    if (new Set(a.teachers).size !== a.teachers.length) at('DUPLICATE', 'același profesor apare de două ori');
    if (new Set(a.units).size !== a.units.length) at('DUPLICATE', 'aceeași grupă apare de două ori');
    for (const u of a.units) {
      const g = groupOf(u);
      const split = g !== undefined && g.students > maxLab;
      if (!g) at('REF', `grupa „${u}” nu există`);
      else if (u !== g.id && (!split || a.activity !== 'lab')) at('SPLIT', split ? `„${u}”: grupa se împarte doar la laborator` : `„${u}”: grupa ${g.id} (${g.students} studenți) încape la laborator, deci nu se împarte`);
      else if (u === g.id && split && a.activity === 'lab') at('SPLIT', `grupa ${g.id} (${g.students} studenți) nu încape la laborator (cel mult ${maxLab}); trebuie ${g.id}/1 și ${g.id}/2`);
      else if (!sizes.has(u)) at('REF', `subgrupa „${u}” nu există (doar ${g.id}/1 și ${g.id}/2)`);
      else {
        const w = weeksOf.get(`${g.program}-${g.year}`);
        if (w !== undefined && w !== a.weeks) at('WEEKS', `grupa ${g.id} are ${w} săptămâni de studii, nu ${a.weeks}`);
        const k = key(u, a.course, a.activity);
        given.set(k, { hours: (given.get(k)?.hours ?? 0) + a.hours, row: a.row });
        if (a.activity !== 'lecture' && a.activity !== 'sport' && g.number !== 1)
          for (const t of a.teachers) if (teachers.get(t)?.foreign === false) warn(SHEET.assignments, a.row, 'LANGUAGE', `${t} nu este marcat că predă la grupele în limba străină (${u})`);
      }
    }
    if (a.hours % 2) at('ODD_HOURS', `${a.hours} ore: o pereche are 2 ore, deci numărul trebuie să fie par`);
    formula(SHEET.assignments, a.row, 'perechi pe săptămână', a.perWeek, a.hours / 2 / a.weeks);
    if (issues.slice(before).some((i) => i.severity === 'error')) continue;
    const n = a.units.reduce((s, u) => s + sizes.get(u)!, 0);
    formula(SHEET.assignments, a.row, 'numărul de studenți', a.students, n);
    if (!f.rooms.some((r) => a.roomTypes.includes(r.type) && r.capacity >= n && (a.activity !== 'lab' || r.computers >= n)))
      at('NO_ROOM', `nicio sală de tipul cerut nu are ${n} locuri${a.activity === 'lab' ? ' și calculatoare' : ''}`);
    usable.push(a);
  }

  // ── Repartizarea față de plan ──────────────────────────────────────────
  const expected = new Set<string>();
  for (const p of f.plan) {
    if (!p.chosen || p.semester % 2 !== o.semester % 2) continue;
    for (const g of f.groups.filter((x) => x.program === p.program && x.year === p.year))
      for (const a of ['lecture', 'seminar', 'lab'] as const) {
        if (!p.hours[a]) continue;
        for (const u of a === 'lab' && g.students > maxLab ? [`${g.id}/1`, `${g.id}/2`] : [g.id]) {
          const k = key(u, p.course, a);
          expected.add(k);
          const x = given.get(k);
          if (!x) err(SHEET.plan, p.row, 'COVERAGE', `${u}, „${p.course}”, ${NAME[a]}: ${p.hours[a]} ore în plan, dar nicio repartizare`);
          else if (x.hours !== p.hours[a]) err(SHEET.assignments, x.row, 'COVERAGE', `${u}, „${p.course}”, ${NAME[a]}: ${x.hours} ore repartizate, ${p.hours[a]} în plan`);
        }
      }
  }
  for (const [k, x] of given)
    if (!expected.has(k)) {
      const [u, course, a] = k.split('|') as [string, string, SemesterActivity];
      err(SHEET.assignments, x.row, 'COVERAGE', `${u}, „${course}”, ${NAME[a]}: nu este în planul de toamnă al grupei`);
    }

  // ── Încărcările ────────────────────────────────────────────────────────
  const periods = o.lastPeriod - o.firstPeriod + 1;
  const load = weeklyLoads(f, usable);
  for (const t of f.teachers) {
    const x = load.teachers.get(t.id) ?? 0;
    const slots = (5 - t.unavailable.length) * periods;
    if (x > slots) err(SHEET.teachers, t.row, 'TEACHER_LOAD', `${t.id}: ${round(x)} perechi pe săptămână, dar are doar ${slots} disponibile`);
    else if (x > LIMITS.teacherPairs) warn(SHEET.teachers, t.row, 'TEACHER_LOAD', `${t.id}: ${round(x)} perechi pe săptămână (peste ${LIMITS.teacherPairs})`);
    else if (x === 0) warn(SHEET.teachers, t.row, 'UNUSED', `${t.id} nu are nicio activitate`);
  }
  const perDay = Math.min(o.maxPairsPerDay, periods);
  for (const g of f.groups)
    for (const u of g.students > maxLab ? [`${g.id}/1`, `${g.id}/2`] : [g.id]) {
      const x = load.units.get(u) ?? 0;
      if (x > 5 * perDay) err(SHEET.groups, g.row, 'GROUP_LOAD', `${u}: ${round(x)} perechi pe săptămână, dar încap cel mult ${5 * perDay}`);
    }
  for (const d of roomDemand(f, usable)) {
    const what = `${d.label}${d.over ? ` cu peste ${d.over} locuri` : ''}: ${round(d.pairs)} perechi cerute din ${d.slots} disponibile pe săptămână`;
    if (d.pairs > d.slots) err(SHEET.rooms, undefined, 'ROOM_LOAD', what);
    else if (d.pairs > LIMITS.roomUse * d.slots) warn(SHEET.rooms, undefined, 'ROOM_LOAD', `${what} (peste ${LIMITS.roomUse * 100}%)`);
  }
  for (const r of f.rooms)
    if (!usable.some((a) => a.roomTypes.includes(r.type) && a.students <= r.capacity && (a.activity !== 'lab' || a.students <= r.computers)))
      warn(SHEET.rooms, r.row, 'UNUSED', `${r.id} nu este potrivită pentru nicio activitate`);
  return issues;
}

/** Zilele de luni până vineri fără studii, cu motivul lor. */
export const lostDays = (f: FacultyInput) =>
  buildCalendar(f.options.start, Math.max(...f.calendar.map((c) => c.weeks)), new Map(f.holidays.map((h) => [h.date, h.name]))).filter((d) => !d.study);
