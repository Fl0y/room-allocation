// Citirea formatului semestrului de pe disc (textul fișierelor; discul este în io.ts). Datele semestrului sunt
// generate, deci o greșeală în ele oprește citirea; orarul poate fi scris de altcineva, deci problemele lui se
// adună, cu linia din fișier.

import { parseCsv, type CsvRow } from '../data/csv.ts';
import type { Issue } from '../data/format.ts';
import { CHANGES_FILE, DISRUPTIONS_FILE, EVENTS_FILE, LEDGER_COLUMNS, SEMESTER_COLUMNS, SEMESTER_FORMAT, SEMESTER_VERSION, TIMETABLE_COLUMNS, TIMETABLE_FILE } from './format.ts';
import type { Change, Disruption, Ledger, Options, Parity, Placement, RoomKind, SemesterActivity, SemesterData, SemesterUnit, Weekday } from './types.ts';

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

type LedgerFile = keyof typeof LEDGER_COLUMNS;
/** Citește deciziile. Sunt scrise de program, deci o greșeală oprește citirea, cu fișierul și linia ei. */
export function parseLedger(files: Partial<Record<LedgerFile, string>>): Ledger {
  const rows = <T>(name: LedgerFile, make: (r: { line: number; v: Record<string, string>; fail: (col: string) => never; str: (c: string) => string; date: (c: string) => string; int: (c: string) => number; list: (c: string) => string[] }) => T): T[] => {
    if (files[name] === undefined) return [];
    const t = parseCsv(files[name]);
    if (t.header.join() !== LEDGER_COLUMNS[name].join()) throw new Error(`${name}: coloanele trebuie să fie ${LEDGER_COLUMNS[name].join(', ')}`);
    return t.rows.map(({ line, values: v }) => {
      const fail = (col: string): never => { throw new Error(`${name}, linia ${line}: valoare greșită la „${col}”: „${v[col]}”`); };
      return make({
        line, v, fail, str: (c) => v[c] || fail(c), date: (c) => (/^\d{4}-\d{2}-\d{2}$/.test(v[c]!) ? v[c]! : fail(c)),
        int: (c) => (isInt(v[c]!) ? Number(v[c]) : fail(c)), list: (c) => v[c]!.split(';').filter(Boolean),
      });
    });
  };
  return {
    changes: rows(CHANGES_FILE, ({ line, v, fail, str, date, int }) => {
      const spot = (at: 'from' | 'to') => (!v[`${at}_date`] && !v[`${at}_period`] && !v[`${at}_room`] ? null : { date: date(`${at}_date`), period: int(`${at}_period`), room: str(`${at}_room`) });
      const kind = oneOf(['place', 'room', 'absent', 'closed'] as const, v.kind!) ? v.kind as Change['kind'] : fail('kind');
      return { line, decision: str('decision'), kind, pair: str('pair'), from: spot('from'), to: spot('to'), reason: v.reason! };
    }),
    disruptions: rows(DISRUPTIONS_FILE, ({ line, v, fail, str, date }) => ({
      line, decision: str('decision'), kind: oneOf(['closure', 'absence'] as const, v.kind!) ? v.kind as Disruption['kind'] : fail('kind'), target: str('target'), from: date('from'), to: date('to'), reason: v.reason!,
    })),
    events: rows(EVENTS_FILE, ({ line, v, fail, str, date, int, list }) => {
      const types = list('room_types');
      if (!types.length || !types.every((x) => oneOf(KINDS, x))) fail('room_types');
      return {
        line, decision: str('decision'), title: str('title'), teachers: list('teachers'), units: list('units'), roomTypes: types as RoomKind[], students: int('students'),
        date: date('date'), period: int('period'), length: int('length'), room: str('room'), fixed: v.fixed === '1' ? true : v.fixed === '0' ? false : fail('fixed'),
      };
    }),
  };
}
