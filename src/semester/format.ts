// Formatul semestrului pe disc (`room-allocation/semester`, versiunea 1): semester.json și 7 fișiere CSV.
// Specificația pentru oameni: info_pack/docs/data-format.md §7. Pur; scrierea este în io.ts.

import { toCsv } from '../data/csv.ts';
import type { SemesterData } from './types.ts';

export const SEMESTER_FORMAT = 'room-allocation/semester';
export const SEMESTER_VERSION = 1;

/** Fișierele, în ordinea scrierii; `semester.json` este ultimul. */
export function serializeSemester(d: SemesterData, source: { file: string; sha256: string }): [name: string, content: string][] {
  const manifest = { format: SEMESTER_FORMAT, version: SEMESTER_VERSION, academicYear: d.academicYear, semester: d.options.semester, options: d.options, source };
  return [
    ['rooms.csv', toCsv(['id', 'type', 'capacity', 'computers', 'projector', 'board'], d.rooms.map((r) => [r.id, r.type, r.capacity, r.computers, r.projector, r.board]))],
    ['units.csv', toCsv(['id', 'kind', 'parent', 'size', 'name'], d.units.map((u) => [u.id, u.kind, u.parent, u.size, u.name]))],
    ['teachers.csv', toCsv(['id', 'unavailable_days'], d.teachers.map((t) => [t.id, t.unavailable.join(';')]))],
    ['courses.csv', toCsv(['id', 'name'], d.courses.map((c) => [c.id, c.name]))],
    ['assignments.csv', toCsv(
      ['id', 'course', 'activity', 'teachers', 'units', 'room_types', 'min_computers', 'pairs', 'weeks'],
      d.assignments.map((a) => [a.id, a.course, a.activity, a.teachers.join(';'), a.units.join(';'), a.roomTypes.join(';'), a.minComputers ?? undefined, a.pairs, a.weeks]),
    )],
    ['programs.csv', toCsv(['unit', 'weeks', 'first_day', 'last_day', 'study_days'], d.programs.map((p) => [p.unit, p.weeks, p.first, p.last, p.days]))],
    ['calendar.csv', toCsv(['date', 'week', 'parity', 'weekday', 'study', 'reason'], d.calendar.map((c) => [c.date, c.week, c.parity, c.weekday, c.study, c.reason]))],
    ['semester.json', `${JSON.stringify(manifest, null, 2)}\n`],
  ];
}
