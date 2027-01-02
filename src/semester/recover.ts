// Recuperarea perechilor pierdute (specificația etapei 4, partea A; P19, D62). Propune zile, perechi și săli;
// omul alege. Sala și eventualele mutări le decide motorul (src/engine/, neschimbat); aici se adaugă regulile
// pe care motorul nu le cunoaște: zilele permise, limita pe zi, zilele indisponibile, activitățile cu doi profesori.

import { tryPlace } from '../engine/allocate.ts';
import { compareKeys } from '../engine/score.ts';
import type { ActivityType, Booking, Instance, Request, RoomType } from '../engine/types.ts';
import { weekdayOf } from './calendar.ts';
import { applyChanges, nextDecision } from './days.ts';
import { LATE_PERIOD } from './plan.ts';
import type { Change, Pair, SemesterAssignment, SemesterData, Spot } from './types.ts';

/** Câte mutări ale altor perechi sunt permise (P04). */
const MAX_MOVES = 2;

export interface Option {
  spot: Spot;
  saturday: boolean;
  /** Perechile care își schimbă sala, la aceeași oră, ca să facă loc. */
  moves: { pair: string; from: Spot; to: Spot }[];
  /** Câte ferestre se adaugă (negativ: dispar), adunate pe grupe și subgrupe. */
  windows: number;
  /** Grupele și subgrupele care vin în acea zi doar pentru această pereche. */
  alone: string[];
  key: (number | string)[];
}

export interface Recovery {
  pair: Pair;
  /** Toate locurile posibile, de la cel mai bun la cel mai slab. */
  weekdays: Option[];
  saturdays: Option[];
}

export class Recoveries {
  readonly d: SemesterData;
  readonly pairs: Pair[];
  private readonly from: string;
  private readonly assignments: Map<string, SemesterAssignment>;
  private readonly atoms: Map<string, string[]>;
  private readonly unavailable: Map<string, readonly number[]>;
  private readonly instance: Instance;
  private readonly byDate: Map<string, Pair[]>;

  /** `from` = prima zi în care se mai poate pune ceva; zilele dinaintea ei nu se modifică. */
  constructor(d: SemesterData, pairs: Pair[], from = '') {
    this.d = d;
    this.pairs = pairs;
    this.from = from;
    this.assignments = new Map(d.assignments.map((a) => [a.id, a]));
    this.unavailable = new Map(d.teachers.map((t) => [t.id, t.unavailable]));
    const children = Map.groupBy(d.units.filter((u) => u.parent !== undefined), (u) => u.parent!);
    const atomsOf = (u: string): string[] => children.get(u)?.flatMap((c) => atomsOf(c.id)) ?? [u];
    this.atoms = new Map(d.assignments.map((a) => [a.id, [...new Set(a.units.flatMap(atomsOf))]]));
    this.byDate = Map.groupBy(pairs.filter((p) => p.spot), (p) => p.spot!.date);
    this.instance = {
      grid: { periods: Array.from({ length: d.options.lastPeriod }, (_, i) => ({ index: i + 1, start: '', end: '' })) },
      // motorul compară tipurile doar între ele, deci „sport” îi poate fi dat ca orice alt tip
      rooms: d.rooms.map((r) => ({ ...r, type: r.type as RoomType })),
      units: d.units.map(({ id, parent, size }) => ({ id, parent, size })),
      dates: [],
    };
  }

  /** Perechile pierdute care nu au încă un loc, cu propunerile lor. */
  list(): Recovery[] {
    return this.pairs.filter((p) => !p.spot).map((p) => this.options(p));
  }

  /** Locurile permise: după data pierdută, până la sfârșitul semestrului grupelor, doar în zile de studii sau sâmbete. */
  options(pair: Pair): Recovery {
    const weeks = this.assignments.get(pair.assignment)!.weeks;
    const usable = (x: { date: string; week: number }) => x.week <= weeks && x.date > pair.date && x.date >= this.from;
    const periods = Array.from({ length: this.d.options.lastPeriod - this.d.options.firstPeriod + 1 }, (_, i) => this.d.options.firstPeriod + i);
    const all = (dates: string[], saturday: boolean) =>
      dates.flatMap((date) => periods.flatMap((period) => this.at(pair, date, period, saturday) ?? [])).sort((a, b) => compareKeys(a.key, b.key));
    return {
      pair,
      weekdays: all(this.d.calendar.filter((c) => c.study && usable(c)).map((c) => c.date), false),
      saturdays: all(this.d.saturdays.filter(usable).map((c) => c.date), true),
    };
  }

  private at(pair: Pair, date: string, period: number, saturday: boolean): Option | null {
    const a = this.assignments.get(pair.assignment)!;
    const mine = this.atoms.get(a.id)!;
    const day = this.byDate.get(date) ?? [];
    if (a.teachers.some((t) => this.unavailable.get(t)!.includes(weekdayOf(date)))) return null;
    const load = new Map(mine.map((x) => [x, 0]));
    for (const p of day) {
      const b = this.assignments.get(p.assignment)!;
      const shared = this.atoms.get(b.id)!.filter((x) => load.has(x));
      if (p.spot!.period === period && (shared.length || b.teachers.some((t) => a.teachers.includes(t)))) return null;
      for (const x of shared) load.set(x, load.get(x)! + 1);
    }
    if (Math.max(...load.values()) >= this.d.options.maxPairsPerDay) return null;

    // aceeași activitate în aceeași zi: doar lipită de perechile ei și în aceeași sală (D60), fără mutări
    const same = day.filter((p) => p.assignment === a.id);
    const around = same.map((p) => p.spot!.period);
    if (same.length && period !== Math.min(...around) - 1 && period !== Math.max(...around) + 1) return null;
    const instance = same.length ? { ...this.instance, rooms: this.instance.rooms.filter((r) => r.id === same[0]!.spot!.room) } : this.instance;

    const request: Request = { ...this.request(a), id: pair.id, date, start: period, length: 1, declaredStudents: a.students };
    const placed = tryPlace(instance, { bookings: this.bookings(day), closures: [] }, request, 'score', same.length ? 0 : MAX_MOVES, false);
    if (!placed.ok) return null;
    const { evaluation: e, moves } = placed.plan;
    const moved = moves.flatMap((m) => m.bookingId.split('+').map((id) => {
      const from = day.find((p) => p.id === id)!.spot!;
      return { pair: id, from, to: { ...from, room: m.to } };
    }));
    const alone = mine.filter((x) => load.get(x) === 0);
    return {
      spot: { date, period, room: placed.booking.roomId }, saturday, moves: moved, windows: e.windows, alone,
      // D31 (mutări → săli rare → ferestre), apoi ca în D61: zile cu o singură pereche, perechi târzii; apoi cât mai curând
      key: [moves.length, e.rarity, e.windows, alone.length, Number(period >= LATE_PERIOD), date, period],
    };
  }

  private request(a: SemesterAssignment) {
    return {
      teacher: a.teachers.join('+'), units: a.units, activity: (a.activity === 'sport' ? 'other' : a.activity) as ActivityType,
      needs: { roomTypes: a.roomTypes as RoomType[], ...(a.minComputers ? { minComputers: a.students } : {}) },
    };
  }

  /** Ziua, ca rezervări pentru motor; perechile consecutive ale aceleiași activități formează un bloc (D06). */
  private bookings(day: readonly Pair[]): Booking[] {
    const out: Booking[] = [];
    for (const [id, list] of Map.groupBy(day, (p) => p.assignment)) {
      const a = this.assignments.get(id)!;
      let last: Booking | undefined;
      for (const p of list.toSorted((x, y) => x.spot!.period - y.spot!.period)) {
        const { period, room } = p.spot!;
        if (last && last.start + last.length === period && last.roomId === room) {
          last.id += `+${p.id}`;
          last.length++;
        } else out.push((last = { ...this.request(a), id: p.id, date: p.spot!.date, start: period, length: 1, students: a.students, roomId: room, status: 'movable' }));
      }
    }
    return out;
  }
}

/** Schimbările unei recuperări acceptate: perechea recuperată, apoi perechile mutate ca să-i facă loc. */
export function acceptOption(changes: readonly Change[], pair: Pair, o: Option): Change[] {
  const decision = nextDecision(changes);
  const line = changes.length + 2;
  return [
    { line, decision, kind: 'recovery', pair: pair.id, from: null, to: o.spot, reason: `recuperare: ${pair.lost}` },
    ...o.moves.map((m, i): Change => ({ line: line + 1 + i, decision, kind: 'room', pair: m.pair, from: m.from, to: m.to, reason: `face loc pentru ${pair.id}` })),
  ];
}

/**
 * Previzualizare: toate recuperările, acceptând mereu prima propunere. Începe cu perechea care are cele mai puține
 * locuri și recalculează după fiecare alegere.
 */
export function recoverAll(d: SemesterData, pairs: Pair[], changes: readonly Change[], prefer: 'weekdays' | 'saturdays', from = ''): { added: Change[]; chosen: { pair: Pair; option: Option }[]; stuck: Pair[] } {
  const added: Change[] = [];
  const chosen: { pair: Pair; option: Option }[] = [];
  let now = pairs;
  for (;;) {
    const open = new Recoveries(d, now, from).list();
    const next = open.filter((r) => r.weekdays.length + r.saturdays.length)
      .sort((a, b) => a.weekdays.length + a.saturdays.length - b.weekdays.length - b.saturdays.length || (a.pair.id < b.pair.id ? -1 : 1))[0];
    if (!next) return { added, chosen, stuck: open.map((r) => r.pair) };
    const option = next[prefer][0] ?? next[prefer === 'weekdays' ? 'saturdays' : 'weekdays'][0]!;
    const rows = acceptOption([...changes, ...added], next.pair, option);
    added.push(...rows);
    chosen.push({ pair: next.pair, option });
    now = applyChanges(now, rows);
  }
}

/** Cel mai bun loc din fiecare zi, ca propunerile să ofere zile diferite. */
export function bestPerDay(list: readonly Option[], count: number): Option[] {
  const days = new Set<string>();
  return list.filter((o) => !days.has(o.spot.date) && days.add(o.spot.date)).slice(0, count);
}
