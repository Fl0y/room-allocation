// Citirea foilor Excel ale facultății (specificația etapei 1, §2). Pur: primește celulele, întoarce datele
// și problemele găsite, fiecare cu foaia și rândul. Verificările dintre foi sunt în check.ts.

import type { Issue } from '../data/format.ts';
import { WEEKDAYS, type AssignmentIn, type CalendarIn, type FacultyInput, type GroupIn, type HolidayIn, type Options, type PlanIn, type ProgramIn, type RoomIn, type RoomKind, type SemesterActivity, type TeacherIn, type Weekday } from './types.ts';

export type Cell = string | number | boolean | Date | null | undefined;
/** Foile fișierului: numele foii → rândurile ei (rândul 1 din Excel este indexul 0). */
export type Sheets = Record<string, Cell[][]>;

export const SHEET = {
  options: 'Opțiuni', programs: 'Specialități', groups: 'Grupe', rooms: 'Săli', teachers: 'Profesori',
  calendar: 'Calendar', holidays: 'Sărbători', plan: 'Plan de învățământ', assignments: 'Repartizare',
} as const;

const ROOM_KINDS: Record<string, RoomKind> = { amfiteatru: 'auditorium', seminar: 'seminar', laborator: 'lab', 'sală de sport': 'sport' };
const ACTIVITIES: Record<string, SemesterActivity> = { curs: 'lecture', seminar: 'seminar', laborator: 'lab', sport: 'sport' };
const YES_NO: Record<string, boolean> = { da: true, nu: false };

const text = (v: Cell): string => (v === null || v === undefined ? '' : v instanceof Date ? v.toISOString().slice(0, 10) : String(v).normalize('NFC').trim());

/** Un rând al unei foi; metodele raportează problema și întorc o valoare neutră. */
class Row {
  readonly row: number;
  ok = true;
  private readonly sheet: string;
  private readonly cells: Map<string, Cell>;
  private readonly issues: Issue[];
  constructor(sheet: string, row: number, cells: Map<string, Cell>, issues: Issue[]) {
    this.sheet = sheet;
    this.row = row;
    this.cells = cells;
    this.issues = issues;
  }

  private fail(code: string, message: string) {
    this.ok = false;
    this.issues.push({ severity: 'error', file: this.sheet, line: this.row, code, message });
  }

  opt(col: string): string {
    return text(this.cells.get(col));
  }

  str(col: string): string {
    const v = this.opt(col);
    if (v === '') this.fail('MISSING', `coloana „${col}” este goală`);
    return v;
  }

  num(col: string, min = 0, integer = true): number {
    const v = this.cells.get(col);
    if (text(v) === '') {
      this.fail('MISSING', `coloana „${col}” este goală`);
      return 0;
    }
    if (typeof v !== 'number' || (integer && !Number.isInteger(v)) || v < min) {
      this.fail('NUMBER', `coloana „${col}”: se aștepta un număr${integer ? ' întreg' : ''} ≥ ${min}, s-a găsit „${text(v)}”`);
      return 0;
    }
    return v;
  }

  date(col: string): string {
    const v = this.cells.get(col);
    if (v instanceof Date) return text(v);
    if (text(v) === '') this.fail('MISSING', `coloana „${col}” este goală`);
    else this.fail('DATE', `coloana „${col}”: se aștepta o dată, s-a găsit „${text(v)}”`);
    return '';
  }

  one<T>(col: string, allowed: Record<string, T>): T {
    const [v] = this.many(col, allowed, true);
    return v as T;
  }

  /** Lista separată cu `;`. */
  many<T>(col: string, allowed: Record<string, T>, required: boolean): T[] {
    const parts = this.list(col);
    if (required && !parts.length) this.fail('MISSING', `coloana „${col}” este goală`);
    return parts.flatMap((p) => {
      if (Object.hasOwn(allowed, p)) return [allowed[p]!];
      this.fail('ENUM', `coloana „${col}”: „${p}” nu este una dintre ${Object.keys(allowed).join(', ')}`);
      return [];
    });
  }

  list(col: string): string[] {
    return this.opt(col).split(';').map((s) => s.trim()).filter(Boolean);
  }
}

function rowsOf(sheets: Sheets, sheet: string, columns: readonly string[], issues: Issue[]): Row[] {
  const data = sheets[sheet];
  if (!data) {
    issues.push({ severity: 'error', file: sheet, code: 'SHEET_MISSING', message: 'foaia lipsește' });
    return [];
  }
  const header = (data[0] ?? []).map(text);
  const missing = columns.filter((c) => !header.includes(c));
  if (missing.length) {
    issues.push({ severity: 'error', file: sheet, line: 1, code: 'COLUMNS', message: `lipsesc coloanele: ${missing.join(', ')}` });
    return [];
  }
  const rows: Row[] = [];
  data.forEach((cells, i) => {
    // rândurile goale și rândul „Total” (o formulă de control) nu sunt date
    if (i === 0 || cells.every((c) => text(c) === '') || text(cells[0]) === 'Total') return;
    rows.push(new Row(sheet, i + 1, new Map(header.map((h, k) => [h, cells[k]])), issues));
  });
  if (!rows.length && sheet !== SHEET.holidays) issues.push({ severity: 'error', file: sheet, code: 'EMPTY', message: 'foaia nu are niciun rând de date' });
  return rows;
}

function unique<T extends { row: number }>(sheet: string, items: T[], key: (x: T) => string, issues: Issue[]): void {
  const seen = new Map<string, number>();
  for (const x of items) {
    const k = key(x);
    const first = seen.get(k);
    if (first !== undefined) issues.push({ severity: 'error', file: sheet, line: x.row, code: 'DUPLICATE', message: `„${k}” apare deja la rândul ${first}` });
    else seen.set(k, x.row);
  }
}

function parseOptions(sheets: Sheets, issues: Issue[]): Options {
  const rows = new Map(rowsOf(sheets, SHEET.options, ['Opțiune', 'Valoare'], issues).map((r) => [r.opt('Opțiune'), r]));
  const get = <T>(label: string, fallback: T, read: (r: Row) => T): T => {
    const r = rows.get(label);
    if (r) return read(r);
    if (rows.size) issues.push({ severity: 'error', file: SHEET.options, code: 'MISSING', message: `lipsește opțiunea „${label}”` });
    return fallback;
  };
  const V = 'Valoare';
  const o: Options = {
    start: get('Data de început a anului', '', (r) => r.date(V)),
    semester: get('Semestrul planificat', 1, (r) => r.num(V, 1)),
    saturday: get('Sâmbăta', 'nu', (r) => r.one(V, { nu: 'nu', recuperări: 'recuperări', da: 'da' } as const)),
    recoverHolidays: get('Recuperarea zilelor de sărbătoare', true, (r) => r.one(V, YES_NO)),
    recoverFirstWeek: get('Recuperarea zilei de luni din săptămâna 1', true, (r) => r.one(V, YES_NO)),
    firstPeriod: get('Prima pereche permisă', 1, (r) => r.num(V, 1)),
    lastPeriod: get('Ultima pereche permisă', 7, (r) => r.num(V, 1)),
    maxPairsPerDay: get('Maximum de perechi pe zi pentru o grupă', 4, (r) => r.num(V, 1)),
  };
  if (o.lastPeriod > 7 || o.firstPeriod > o.lastPeriod)
    issues.push({ severity: 'error', file: SHEET.options, line: rows.get('Ultima pereche permisă')?.row, code: 'NUMBER', message: `perechile permise ${o.firstPeriod}–${o.lastPeriod} nu sunt în grila 1–7` });
  if (rows.size && o.semester !== 1)
    issues.push({ severity: 'error', file: SHEET.options, line: rows.get('Semestrul planificat')?.row, code: 'SEMESTER', message: `semestrul ${o.semester} nu este suportat încă: doar toamna (1)` });
  if (o.saturday === 'da')
    issues.push({ severity: 'warning', file: SHEET.options, line: rows.get('Sâmbăta')?.row, code: 'SATURDAY', message: 'sâmbăta ca zi obișnuită nu este folosită încă: calendarul are zilele de luni până vineri' });
  return o;
}

export function parseFaculty(sheets: Sheets): { input: FacultyInput; issues: Issue[] } {
  const issues: Issue[] = [];
  /** Citește o foaie; rândurile cu erori sunt raportate și omise. */
  const read = <T>(sheet: string, columns: readonly string[], f: (r: Row) => T): T[] =>
    rowsOf(sheets, sheet, columns, issues).flatMap((r) => {
      const v = f(r);
      return r.ok ? [v] : [];
    });

  const options = parseOptions(sheets, issues);
  const programs = read(SHEET.programs, ['Abreviere', 'Denumire', 'Durata (ani)', 'Grupe pe an'], (r): ProgramIn => ({
    row: r.row, id: r.str('Abreviere'), name: r.str('Denumire'), years: r.num('Durata (ani)', 1), groupsPerYear: r.num('Grupe pe an', 1),
  }));
  const groups = read(SHEET.groups, ['Grupa', 'Specialitate', 'Anul de studii', 'Anul de început', 'Nr. grupei', 'Limba', 'Studenți', 'Subgrupe'], (r): GroupIn => ({
    row: r.row, id: r.str('Grupa'), program: r.str('Specialitate'), year: r.num('Anul de studii', 1), startYear: r.num('Anul de început', 1),
    number: r.num('Nr. grupei', 1), language: r.str('Limba'), students: r.num('Studenți', 1), subgroups: r.num('Subgrupe', 1),
  }));
  const rooms = read(SHEET.rooms, ['Sala', 'Tip', 'Locuri', 'Calculatoare', 'Proiector', 'Tablă'], (r): RoomIn => ({
    row: r.row, id: r.str('Sala'), type: r.one('Tip', ROOM_KINDS), capacity: r.num('Locuri', 1), computers: r.num('Calculatoare'),
    projector: r.one('Proiector', YES_NO), board: r.one('Tablă', YES_NO),
  }));
  const days = Object.fromEntries(WEEKDAYS.map((d, i) => [d, (i + 1) as Weekday]));
  const teachers = read(SHEET.teachers, ['Cod', 'Catedra', 'Zile indisponibile', 'Predă la grupele în limba străină'], (r): TeacherIn => ({
    row: r.row, id: r.str('Cod'), department: r.str('Catedra'), unavailable: [...new Set(r.many('Zile indisponibile', days, false))].sort(),
    foreign: r.one('Predă la grupele în limba străină', YES_NO),
  }));
  const calendar = read(SHEET.calendar, ['Specialitate', 'Anul de studii', 'Studii sem. I', 'Practică sem. I', 'Sem. I: luni, săpt. 1', 'Sem. I: prima zi', 'Sem. I: ultima zi (duminică)'], (r): CalendarIn => ({
    row: r.row, program: r.str('Specialitate'), year: r.num('Anul de studii', 1), weeks: r.num('Studii sem. I', 1), practiceWeeks: r.num('Practică sem. I'),
    monday: r.date('Sem. I: luni, săpt. 1'), first: r.date('Sem. I: prima zi'), last: r.date('Sem. I: ultima zi (duminică)'),
  }));
  const holidays = read(SHEET.holidays, ['Data', 'Denumire'], (r): HolidayIn => ({ row: r.row, date: r.date('Data'), name: r.str('Denumire') }));
  const plan = read(SHEET.plan, ['Specialitate', 'Anul de studii', 'Semestrul', 'Disciplina', 'Grup opțional', 'Aleasă', 'Ore curs', 'Ore seminar', 'Ore laborator'], (r): PlanIn => ({
    row: r.row, program: r.str('Specialitate'), year: r.num('Anul de studii', 1), semester: r.num('Semestrul', 1), course: r.str('Disciplina'),
    optionalGroup: r.opt('Grup opțional'), chosen: r.one('Aleasă', YES_NO),
    hours: { lecture: r.num('Ore curs'), seminar: r.num('Ore seminar'), lab: r.num('Ore laborator') },
  }));
  const assignments = read(
    SHEET.assignments,
    ['Disciplina', 'Activitatea', 'Profesor', 'Al doilea profesor', 'Grupe', 'Studenți', 'Tip de sală acceptat', 'Ore pe semestru', 'Săptămâni', 'Perechi pe săptămână'],
    (r): AssignmentIn => {
      const second = r.opt('Al doilea profesor');
      r.str('Grupe');
      return {
        row: r.row, course: r.str('Disciplina'), activity: r.one('Activitatea', ACTIVITIES), teachers: [r.str('Profesor'), ...(second ? [second] : [])],
        units: r.list('Grupe'), students: r.num('Studenți', 1), roomTypes: r.many('Tip de sală acceptat', ROOM_KINDS, true),
        hours: r.num('Ore pe semestru', 1), weeks: r.num('Săptămâni', 1), perWeek: r.num('Perechi pe săptămână', 0, false),
      };
    },
  );

  unique(SHEET.programs, programs, (x) => x.id, issues);
  unique(SHEET.groups, groups, (x) => x.id, issues);
  unique(SHEET.rooms, rooms, (x) => x.id, issues);
  unique(SHEET.teachers, teachers, (x) => x.id, issues);
  unique(SHEET.calendar, calendar, (x) => `${x.program}, anul ${x.year}`, issues);
  unique(SHEET.holidays, holidays, (x) => x.date, issues);
  unique(SHEET.plan, plan, (x) => `${x.program}, semestrul ${x.semester}, ${x.course}`, issues);
  return { input: { options, programs, groups, rooms, teachers, calendar, holidays, plan, assignments }, issues };
}
