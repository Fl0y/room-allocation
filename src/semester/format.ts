// Formatul semestrului pe disc (`room-allocation/semester`, versiunea 3): semester.json și 8 fișiere CSV,
// plus orarul, timetable.csv, produs de planificator (etapa 3). Citirea lor este în read.ts.
// Specificația pentru oameni: info_pack/docs/data-format.md §7. Pur; scrierea este în io.ts.

import { toCsv } from '../data/csv.ts';
import type { Ledger, Placement, SemesterData, Spot } from './types.ts';

export const SEMESTER_FORMAT = 'room-allocation/semester';
export const SEMESTER_VERSION = 3;

/** Coloanele fiecărui fișier CSV; `timetable.csv` nu se scrie la import. */
export const SEMESTER_COLUMNS = {
  'rooms.csv': ['id', 'type', 'capacity', 'computers', 'projector', 'board'],
  'units.csv': ['id', 'kind', 'parent', 'size', 'name'],
  'teachers.csv': ['id', 'unavailable_days'],
  'courses.csv': ['id', 'name'],
  'assignments.csv': ['id', 'course', 'activity', 'teachers', 'units', 'room_types', 'min_computers', 'pairs', 'weeks'],
  'series.csv': ['id', 'assignment', 'pairs', 'parities'],
  'programs.csv': ['unit', 'weeks', 'first_day', 'last_day', 'study_days'],
  'calendar.csv': ['date', 'week', 'parity', 'weekday', 'study', 'reason'],
} as const;
export const TIMETABLE_FILE = 'timetable.csv';
export const TIMETABLE_COLUMNS = ['series', 'weekday', 'period', 'parity', 'room'] as const;
/** Deciziile luate peste orarul de bază (etapa 4); changes.json spune pentru ce orar au fost făcute. */
export const CHANGES_FILE = 'changes.csv';
export const DISRUPTIONS_FILE = 'disruptions.csv';
export const EVENTS_FILE = 'events.csv';
export const LEDGER_COLUMNS = {
  [CHANGES_FILE]: ['decision', 'kind', 'pair', 'from_date', 'from_period', 'from_room', 'to_date', 'to_period', 'to_room', 'reason'],
  [DISRUPTIONS_FILE]: ['decision', 'kind', 'target', 'from', 'to', 'reason'],
  [EVENTS_FILE]: ['decision', 'title', 'teachers', 'units', 'room_types', 'students', 'date', 'period', 'length', 'room', 'fixed'],
} as const;

/** Fișierele, în ordinea scrierii; `semester.json` este ultimul. */
export function serializeSemester(d: SemesterData, source: { file: string; sha256: string }): [name: string, content: string][] {
  const manifest = { format: SEMESTER_FORMAT, version: SEMESTER_VERSION, academicYear: d.academicYear, semester: d.options.semester, options: d.options, saturdays: d.saturdays, source };
  return [
    ['rooms.csv', toCsv(SEMESTER_COLUMNS['rooms.csv'], d.rooms.map((r) => [r.id, r.type, r.capacity, r.computers, r.projector, r.board]))],
    ['units.csv', toCsv(SEMESTER_COLUMNS['units.csv'], d.units.map((u) => [u.id, u.kind, u.parent, u.size, u.name]))],
    ['teachers.csv', toCsv(SEMESTER_COLUMNS['teachers.csv'], d.teachers.map((t) => [t.id, t.unavailable.join(';')]))],
    ['courses.csv', toCsv(SEMESTER_COLUMNS['courses.csv'], d.courses.map((c) => [c.id, c.name]))],
    ['assignments.csv', toCsv(SEMESTER_COLUMNS['assignments.csv'], d.assignments.map((a) => [a.id, a.course, a.activity, a.teachers.join(';'), a.units.join(';'), a.roomTypes.join(';'), a.minComputers ?? undefined, a.pairs, a.weeks]))],
    ['series.csv', toCsv(SEMESTER_COLUMNS['series.csv'], d.series.map((x) => [x.id, x.assignment, x.pairs, x.parities.join(';')]))],
    ['programs.csv', toCsv(SEMESTER_COLUMNS['programs.csv'], d.programs.map((p) => [p.unit, p.weeks, p.first, p.last, p.days]))],
    ['calendar.csv', toCsv(SEMESTER_COLUMNS['calendar.csv'], d.calendar.map((c) => [c.date, c.week, c.parity, c.weekday, c.study, c.reason]))],
    ['semester.json', `${JSON.stringify(manifest, null, 2)}\n`],
  ];
}

export const serializeTimetable = (list: readonly Omit<Placement, 'line'>[]): string =>
  toCsv(TIMETABLE_COLUMNS, list.map((p) => [p.series, p.weekday, p.period, p.parity, p.room]));

export function serializeLedger(l: Ledger): [name: string, content: string][] {
  const spot = (s: Spot | null) => [s?.date, s?.period, s?.room];
  return [
    [CHANGES_FILE, toCsv(LEDGER_COLUMNS[CHANGES_FILE], l.changes.map((c) => [c.decision, c.kind, c.pair, ...spot(c.from), ...spot(c.to), c.reason]))],
    [DISRUPTIONS_FILE, toCsv(LEDGER_COLUMNS[DISRUPTIONS_FILE], l.disruptions.map((x) => [x.decision, x.kind, x.target, x.from, x.to, x.reason]))],
    [EVENTS_FILE, toCsv(LEDGER_COLUMNS[EVENTS_FILE], l.events.map((e) => [e.decision, e.title, e.teachers.join(';'), e.units.join(';'), e.roomTypes.join(';'), e.students, e.date, e.period, e.length, e.room, e.fixed]))],
  ];
}
