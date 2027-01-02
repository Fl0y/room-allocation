// Tipurile semestrului (info_pack/specs/01-date-semestru.md, 02-saptamani-pare-impare.md): ce se citește din
// fișierul Excel al facultății, formatul semestrului (`room-allocation/semester`) și orarul semestrial.
// Formatul săptămânii-tip din src/data/format.ts rămâne separat și neschimbat.

export type RoomKind = 'auditorium' | 'seminar' | 'lab' | 'sport';
export type SemesterActivity = 'lecture' | 'seminar' | 'lab' | 'sport';
/** 1 = luni … 5 = vineri. */
export type Weekday = 1 | 2 | 3 | 4 | 5;
export const WEEKDAYS = ['luni', 'marți', 'miercuri', 'joi', 'vineri'] as const;

export interface Options {
  /** Prima zi a anului de învățământ (ISO), D55. */
  start: string;
  semester: number;
  saturday: 'nu' | 'recuperări' | 'da';
  recoverHolidays: boolean;
  recoverFirstWeek: boolean;
  firstPeriod: number;
  lastPeriod: number;
  maxPairsPerDay: number;
}

/** `row` = numărul rândului din foaia Excel (antetul este rândul 1). */
export interface ProgramIn { row: number; id: string; name: string; years: number; groupsPerYear: number }
export interface GroupIn { row: number; id: string; program: string; year: number; startYear: number; number: number; language: string; students: number; subgroups: number }
export interface RoomIn { row: number; id: string; type: RoomKind; capacity: number; computers: number; projector: boolean; board: boolean }
export interface TeacherIn { row: number; id: string; department: string; unavailable: Weekday[]; foreign: boolean }
export interface CalendarIn {
  row: number; program: string; year: number; weeks: number; practiceWeeks: number;
  /** Valorile calculate de Excel, comparate cu cele ale convertorului. */
  monday: string; first: string; last: string;
}
export interface HolidayIn { row: number; date: string; name: string }
export interface PlanIn {
  row: number; program: string; year: number; semester: number; course: string; optionalGroup: string; chosen: boolean;
  hours: { lecture: number; seminar: number; lab: number };
}
export interface AssignmentIn {
  row: number; course: string; activity: SemesterActivity; teachers: string[]; units: string[];
  students: number; roomTypes: RoomKind[]; hours: number; weeks: number; perWeek: number;
}

export interface FacultyInput {
  options: Options;
  programs: ProgramIn[];
  groups: GroupIn[];
  rooms: RoomIn[];
  teachers: TeacherIn[];
  calendar: CalendarIn[];
  holidays: HolidayIn[];
  plan: PlanIn[];
  assignments: AssignmentIn[];
}

export interface CalendarDay { date: string; week: number; parity: 'odd' | 'even'; weekday: Weekday; study: boolean; reason: string }
export interface ProgramSpan { unit: string; weeks: number; first: string; last: string; days: number }
export interface SemesterUnit { id: string; kind: 'flux' | 'group' | 'subgroup'; parent?: string; size?: number; name: string }
export interface SemesterAssignment {
  id: string; course: string; activity: SemesterActivity | 'event'; teachers: string[]; units: string[]; roomTypes: RoomKind[];
  /** Laboratorul cere câte un calculator pentru fiecare student. */
  minComputers: 'students' | null;
  /** Totalul de perechi pe semestru; împărțirea lor pe săptămâni este în `Series`. */
  pairs: number;
  weeks: number;
  students: number;
  /** Doar la evenimente: nu se mută (D19). */
  fixed?: boolean;
}

/** Săptămânile în care se repetă o serie: toate, doar cele impare sau doar cele pare. */
export type Parity = 'all' | 'odd' | 'even';
/** O pereche care se repetă în același loc din orar: aceeași zi, aceeași pereche, aceeași sală (etapa 2, §2). */
export interface Series { id: string; assignment: string; pairs: number; parities: Parity[] }
/** Locul unei serii în orar; `line` = linia din timetable.csv. */
export interface Placement { line: number; series: string; weekday: number; period: number; parity: Parity; room: string }

export interface SemesterData {
  academicYear: string;
  options: Options;
  rooms: Omit<RoomIn, 'row'>[];
  units: SemesterUnit[];
  teachers: { id: string; unavailable: Weekday[] }[];
  courses: { id: string; name: string }[];
  assignments: SemesterAssignment[];
  series: Series[];
  programs: ProgramSpan[];
  calendar: CalendarDay[];
  /** Sâmbetele în care se pot pune recuperări (etapa 4); fără elemente dacă opțiunea „Sâmbăta” este „nu”. */
  saturdays: { date: string; week: number }[];
}

/** Locul unei perechi într-o zi concretă. */
export interface Spot { date: string; period: number; room: string }
/** De ce nu are loc o pereche: zi fără studii, profesor absent sau sală închisă. */
export type Cause = 'calendar' | 'absent' | 'closed';
/**
 * O pereche a semestrului (etapa 4): `id` = seria și data ei din orarul de bază. Fără loc (`spot` = null), are
 * `lost` = de ce și din ce zi. Perechile evenimentelor au aceeași formă.
 */
export interface Pair { id: string; series: string; assignment: string; date: string; lost?: { cause: Cause; date: string; reason: string }; spot: Spot | null }
/**
 * Un rând din changes.csv. `place` = o pereche fără loc primește unul, ales de om; `room` = doar altă sală, la
 * aceeași oră; `absent` și `closed` = perechea rămâne fără loc (profesor absent, sală închisă).
 */
export interface Change { line: number; decision: string; kind: 'place' | 'room' | 'absent' | 'closed'; pair: string; from: Spot | null; to: Spot | null; reason: string }
/** O sală închisă sau un profesor absent, între două date inclusiv (disruptions.csv). */
export interface Disruption { line: number; decision: string; kind: 'closure' | 'absence'; target: string; from: string; to: string; reason: string }
/** Un eveniment adăugat în orar (events.csv); `fixed` = nu se mută, decât dacă i se închide sala (D19). */
export interface EventRow {
  line: number; decision: string; title: string; teachers: string[]; units: string[]; roomTypes: RoomKind[]; students: number;
  date: string; period: number; length: number; room: string; fixed: boolean;
}
/** Toate deciziile luate peste orarul de bază. Rândurile aceleiași decizii se aplică și se anulează împreună. */
export interface Ledger { changes: Change[]; disruptions: Disruption[]; events: EventRow[] }
