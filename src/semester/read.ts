// Citirea formatului semestrului de pe disc (textul fișierelor; discul este în io.ts). Datele semestrului sunt
// generate, deci o greșeală în ele oprește citirea; orarul poate fi scris de altcineva, deci problemele lui se
// adună, cu linia din fișier.

import { parseCsv, type CsvRow } from '../data/csv.ts';
import type { Issue } from '../data/format.ts';
import { CHANGES_COLUMNS, CHANGES_FILE, SEMESTER_COLUMNS, SEMESTER_FORMAT, SEMESTER_VERSION, TIMETABLE_COLUMNS, TIMETABLE_FILE } from './format.ts';
import type { Change, Options, Parity, Placement, RoomKind, SemesterActivity, SemesterData, SemesterUnit, Weekday } from './types.ts';

type CsvName = keyof typeof SEMESTER_COLUMNS;
export type SemesterFiles = Partial<Record<CsvName | 'semester.json', string>>;

const KINDS = ['auditorium', 'seminar', 'lab', 'sport'] as const satisfies readonly RoomKind[];
const ACTIVITIES = ['lecture', 'seminar', 'lab', 'sport'] as const satisfies readonly SemesterActivity[];
const PARITIES = ['all', 'odd', 'even'] as const satisfies readonly Parity[];
const isInt = (v: string) => /^\d+$/.test(v);
const oneOf = <T extends string>(list: readonly T[], v: string): v is T => (list as readonly string[]).includes(v);
const again = 'rulați din nou `npm run semester:import`';

export function parseSemester(files: SemesterFiles): SemesterData {
  const text = (name: keyof SemesterFiles): string => {
    const t = files[name];
    if (t === undefined) throw new Error(`lipsește ${name}; ${again}`);
    return t;
  };
  const manifest = JSON.parse(text('semester.json')) as { format?: string; version?: number; academicYear: string; options: Options; saturdays: SemesterData['saturdays'] };
  if (manifest.format !== SEMESTER_FORMAT || manifest.version !== SEMESTER_VERSION)
    throw new Error(`semester.json: formatul „${manifest.format}”, versiunea ${manifest.version}, nu „${SEMESTER_FORMAT}”, versiunea ${SEMESTER_VERSION}; ${again}`);

  /** Un câmp citit strict: orice valoare neașteptată oprește citirea, cu fișierul și linia. */
  const reader = (name: CsvName, r: CsvRow) => {
    const fail = (col: string): never => { throw new Error(`${name}, linia ${r.line}: valoare greșită la „${col}”: „${r.values[col]}”`); };
    const str = (col: string) => r.values[col] || fail(col);
    const int = (col: string) => (isInt(r.values[col]!) ? Number(r.values[col]) : fail(col));
    const flag = (col: string) => (r.values[col] === '1' ? true : r.values[col] === '0' ? false : fail(col));
    const pick = <T extends string>(col: string, list: readonly T[]): T => (oneOf(list, r.values[col]!) ? r.values[col] as T : fail(col));
    const list = (col: string) => r.values[col]!.split(';').filter(Boolean);
    const picks = <T extends string>(col: string, allowed: readonly T[]): T[] => {
      const v = list(col);
      return v.length && v.every((x) => oneOf(allowed, x)) ? v as T[] : fail(col);
    };
    const ref = (col: string, known: ReadonlySet<string>, values = [str(col)]) => (values.length && values.every((v) => known.has(v)) ? values : fail(col));
    return { fail, str, int, flag, pick, list, picks, ref, raw: (col: string) => r.values[col]! };
  };
  const rows = <T>(name: CsvName, make: (r: ReturnType<typeof reader>) => T): T[] => {
    const t = parseCsv(text(name));
    if (t.header.join() !== SEMESTER_COLUMNS[name].join()) throw new Error(`${name}: coloanele trebuie să fie ${SEMESTER_COLUMNS[name].join(', ')}; ${again}`);
    return t.rows.map((r) => make(reader(name, r)));
  };
  const ids = (name: CsvName, list: readonly { id: string }[]) => {
    const set = new Set(list.map((x) => x.id));
    if (set.size !== list.length) throw new Error(`${name}: există coduri duplicate`);
    return set;
  };

  const rooms = rows('rooms.csv', (r) => ({
    id: r.str('id'), type: r.pick('type', KINDS), capacity: r.int('capacity'), computers: r.int('computers'), projector: r.flag('projector'), board: r.flag('board'),
  }));
  ids('rooms.csv', rooms);
  const units = rows('units.csv', (r): SemesterUnit => ({
    id: r.str('id'), kind: r.pick('kind', ['flux', 'group', 'subgroup'] as const), parent: r.raw('parent') || undefined,
    size: r.raw('size') ? r.int('size') : undefined, name: r.str('name'),
  }));
  const unitIds = ids('units.csv', units);
  for (const u of units) if (u.parent !== undefined && !unitIds.has(u.parent)) throw new Error(`units.csv: ${u.id} are părintele necunoscut „${u.parent}”`);
  const teachers = rows('teachers.csv', (r) => ({
    id: r.str('id'), unavailable: r.list('unavailable_days').map((d): Weekday => (/^[1-5]$/.test(d) ? Number(d) as Weekday : r.fail('unavailable_days'))),
  }));
  const teacherIds = ids('teachers.csv', teachers);
  const courses = rows('courses.csv', (r) => ({ id: r.str('id'), name: r.str('name') }));
  const courseIds = ids('courses.csv', courses);

  const studentsOf = (unit: string): number => {
    const u = units.find((x) => x.id === unit)!;
    return u.size ?? units.filter((x) => x.parent === unit).reduce((s, x) => s + studentsOf(x.id), 0);
  };
  const assignments = rows('assignments.csv', (r) => {
    const on = r.ref('units', unitIds, r.list('units'));
    return {
      id: r.str('id'), course: r.ref('course', courseIds)[0]!, activity: r.pick('activity', ACTIVITIES), teachers: r.ref('teachers', teacherIds, r.list('teachers')),
      units: on, roomTypes: r.picks('room_types', KINDS), minComputers: r.raw('min_computers') ? r.pick('min_computers', ['students'] as const) : null,
      pairs: r.int('pairs'), weeks: r.int('weeks'), students: on.reduce((s, u) => s + studentsOf(u), 0),
    };
  });
  const assignmentIds = ids('assignments.csv', assignments);
  const series = rows('series.csv', (r) => ({
    id: r.str('id'), assignment: r.ref('assignment', assignmentIds)[0]!, pairs: r.int('pairs'), parities: r.picks('parities', PARITIES),
  }));
  ids('series.csv', series);
  for (const a of assignments) {
    const sum = series.filter((s) => s.assignment === a.id).reduce((n, s) => n + s.pairs, 0);
    if (sum !== a.pairs) throw new Error(`series.csv: ${a.id} are ${sum} perechi în serii, nu ${a.pairs}; ${again}`);
  }
  return {
    academicYear: manifest.academicYear, options: manifest.options, saturdays: manifest.saturdays, rooms, units, teachers, courses, assignments, series,
    programs: rows('programs.csv', (r) => ({ unit: r.ref('unit', unitIds)[0]!, weeks: r.int('weeks'), first: r.str('first_day'), last: r.str('last_day'), days: r.int('study_days') })),
    calendar: rows('calendar.csv', (r) => ({
      date: r.str('date'), week: r.int('week'), parity: r.pick('parity', ['odd', 'even'] as const), weekday: Number(r.pick('weekday', ['1', '2', '3', '4', '5'] as const)) as Weekday,
      study: r.flag('study'), reason: r.raw('reason'),
    })),
  };
}

/** Citește orarul; rândurile care nu se pot citi lipsesc din rezultat și apar ca probleme. */
export function parseTimetable(text: string): { placements: Placement[]; issues: Issue[] } {
  const t = parseCsv(text);
  const issues: Issue[] = [];
  const bad = (line: number, code: string, message: string) => issues.push({ severity: 'error', file: TIMETABLE_FILE, line, code, message });
  const missing = TIMETABLE_COLUMNS.filter((c) => !t.header.includes(c));
  if (missing.length) {
    bad(1, 'COLUMNS', `lipsesc coloanele: ${missing.join(', ')}`);
    return { placements: [], issues };
  }
  const placements = t.rows.flatMap(({ line, values: v }): Placement[] => {
    const wrong = [
      ...(['series', 'room'] as const).filter((c) => !v[c]),
      ...(['weekday', 'period'] as const).filter((c) => !isInt(v[c]!)),
      ...(oneOf(PARITIES, v.parity!) ? [] : ['parity']),
    ];
    if (wrong.length) {
      bad(line, 'VALUE', wrong.map((c) => `valoare greșită la „${c}”: „${v[c]}”`).join('; '));
      return [];
    }
    return [{ line, series: v.series!, weekday: Number(v.weekday), period: Number(v.period), parity: v.parity as Parity, room: v.room! }];
  });
  return { placements, issues };
}

/** Citește schimbările. Sunt scrise de program, deci o greșeală oprește citirea, cu linia ei. */
export function parseChanges(text: string): Change[] {
  const t = parseCsv(text);
  if (t.header.join() !== CHANGES_COLUMNS.join()) throw new Error(`${CHANGES_FILE}: coloanele trebuie să fie ${CHANGES_COLUMNS.join(', ')}`);
  return t.rows.map(({ line, values: v }) => {
    const fail = (col: string): never => { throw new Error(`${CHANGES_FILE}, linia ${line}: valoare greșită la „${col}”: „${v[col]}”`); };
    const spot = (at: 'from' | 'to') => ({
      date: /^\d{4}-\d{2}-\d{2}$/.test(v[`${at}_date`]!) ? v[`${at}_date`]! : fail(`${at}_date`),
      period: isInt(v[`${at}_period`]!) ? Number(v[`${at}_period`]) : fail(`${at}_period`),
      room: v[`${at}_room`] || fail(`${at}_room`),
    });
    const kind = oneOf(['recovery', 'room'] as const, v.kind!) ? v.kind as Change['kind'] : fail('kind');
    const empty = !v.from_date && !v.from_period && !v.from_room;
    return { line, decision: v.decision || fail('decision'), kind, pair: v.pair || fail('pair'), from: empty ? null : spot('from'), to: spot('to'), reason: v.reason! };
  });
}
