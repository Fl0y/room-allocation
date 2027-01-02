// Locurile posibile pentru o pereche (etapa 4). Sala și mutările le decide motorul (src/engine/, neschimbat); aici
// se adaugă regulile pe care el nu le cunoaște: limita pe zi, zilele indisponibile, absențele, activitățile cu doi
// profesori, perechile aceleiași activități în aceeași zi.

import { tryPlace, type Reason } from '../engine/allocate.ts';
import { closureOf, roomMismatch } from '../engine/compat.ts';
import { DEFAULT_GRID } from '../engine/grid.ts';
import { rarityOf } from '../engine/score.ts';
import type { ActivityType, Booking, Closure, Instance, Request, Room, RoomType } from '../engine/types.ts';
import { windowsOf } from '../engine/windows.ts';
import { weekdayOf } from './calendar.ts';
import type { State } from './days.ts';
import { LATE_PERIOD } from './plan.ts';
import type { Pair, SemesterAssignment, SemesterData, Spot } from './types.ts';

/** Câte mutări ale altor perechi sunt permise (P04). */
export const MAX_MOVES = 2;

export interface Option {
  spot: Spot;
  /** Perechile care își schimbă sala, la aceeași oră, ca să facă loc. */
  moves: { pair: string; from: Spot; to: Spot }[];
  /** Câte ferestre se adaugă (negativ: dispar), adunate pe grupe și subgrupe. */
  windows: number;
  /** Grupele și subgrupele care vin în acea zi doar pentru această activitate. */
  alone: string[];
  key: (number | string)[];
}

/** Rezultatul regulilor pentru o zi și o pereche, fără sală. */
interface Fit { windows: number; alone: string[]; /** Sala obligatorie, lângă o pereche a aceleiași activități. */ room?: string }

const range = (from: number, length: number) => Array.from({ length }, (_, i) => from + i);

export class Places {
  readonly d: SemesterData;
  readonly pairs: Pair[];
  readonly instance: Instance;
  readonly closures: Closure[];
  private readonly absences: { target: string; from: string; to: string }[];
  private readonly assignments: Map<string, SemesterAssignment>;
  private readonly atoms: Map<string, string[]>;
  private readonly unavailable: Map<string, readonly number[]>;
  private readonly byDate: Map<string, Pair[]>;

  constructor({ d, pairs, ledger }: State) {
    this.d = d;
    this.pairs = pairs;
    this.assignments = new Map(d.assignments.map((a) => [a.id, a]));
    this.unavailable = new Map(d.teachers.map((t) => [t.id, t.unavailable]));
    const children = Map.groupBy(d.units.filter((u) => u.parent !== undefined), (u) => u.parent!);
    const atomsOf = (u: string): string[] => children.get(u)?.flatMap((c) => atomsOf(c.id)) ?? [u];
    this.atoms = new Map(d.assignments.map((a) => [a.id, [...new Set(a.units.flatMap(atomsOf))]]));
    this.byDate = Map.groupBy(pairs.filter((p) => p.spot), (p) => p.spot!.date);
    this.closures = ledger.disruptions.filter((x) => x.kind === 'closure').map((x) => ({ roomId: x.target, from: x.from, to: x.to, reason: 'other' }));
    this.absences = ledger.disruptions.filter((x) => x.kind === 'absence');
    this.instance = {
      grid: { periods: DEFAULT_GRID.periods.slice(0, d.options.lastPeriod) },
      // motorul compară tipurile doar între ele, deci „sport” îi poate fi dat ca orice alt tip
      rooms: d.rooms.map((r) => ({ ...r, type: r.type as RoomType })),
      units: d.units.map(({ id, parent, size }) => ({ id, parent, size })),
      dates: [],
    };
  }

  assignment(id: string): SemesterAssignment {
    return this.assignments.get(id)!;
  }
  on(date: string): Pair[] {
    return this.byDate.get(date) ?? [];
  }
  periods(): number[] {
    return range(this.d.options.firstPeriod, this.d.options.lastPeriod - this.d.options.firstPeriod + 1);
  }

  /** Regulile oamenilor; un text înseamnă că locul nu este permis și de ce. */
  fit(a: SemesterAssignment, date: string, period: number, length = 1): Fit | string {
    if (period < this.d.options.firstPeriod || period + length - 1 > this.d.options.lastPeriod) return 'în afara programului';
    for (const t of a.teachers) {
      if (this.unavailable.get(t)!.includes(weekdayOf(date))) return `${t} este indisponibil în această zi`;
      if (this.absences.some((x) => x.target === t && x.from <= date && date <= x.to)) return `${t} este absent`;
    }
    const wanted = range(period, length);
    const busy = new Map(this.atoms.get(a.id)!.map((x) => [x, new Set<number>()]));
    for (const p of this.on(date)) {
      const b = this.assignments.get(p.assignment)!;
      const shared = this.atoms.get(b.id)!.filter((x) => busy.has(x));
      if (wanted.includes(p.spot!.period)) {
        if (shared.length) return `${shared.join(', ')}: are deja ${p.id}`;
        const t = b.teachers.find((x) => a.teachers.includes(x));
        if (t) return `${t} are deja ${p.id}`;
      }
      for (const x of shared) busy.get(x)!.add(p.spot!.period);
    }
    const { maxPairsPerDay } = this.d.options;
    const full = [...busy].find(([, set]) => set.size + length > maxPairsPerDay);
    if (full) return `${full[0]} ar avea peste ${maxPairsPerDay} perechi în această zi`;

    // aceeași activitate în aceeași zi: doar lipită de perechile ei și în aceeași sală (D60)
    const same = this.on(date).filter((p) => p.assignment === a.id).map((p) => p.spot!);
    if (same.length) {
      const at = same.map((s) => s.period);
      if (period + length !== Math.min(...at) && period !== Math.max(...at) + 1) return 'activitatea are deja o pereche în această zi, care nu este alăturată';
    }
    let windows = 0;
    for (const set of busy.values()) windows += windowsOf(new Set([...set, ...wanted])) - windowsOf(set);
    return { windows, alone: [...busy].filter(([, set]) => !set.size).map(([x]) => x), room: same[0]?.room };
  }

  /** Un loc la o zi și o pereche, cu sala aleasă de motor (cu cel mult două mutări), sau de ce nu se poate. */
  at(a: SemesterAssignment, id: string, date: string, period: number, length = 1): Option | Reason[] | string {
    const fit = this.fit(a, date, period, length);
    if (typeof fit === 'string') return fit;
    // lângă o pereche a aceleiași activități, sala este deja aleasă și nu se mută nimic
    const instance = fit.room ? { ...this.instance, rooms: this.instance.rooms.filter((r) => r.id === fit.room) } : this.instance;
    const placed = tryPlace(instance, { bookings: this.bookings(date), closures: this.closures }, this.request(a, id, date, period, length), 'score', fit.room ? 0 : MAX_MOVES, false);
    if (!placed.ok) return placed.reasons;
    const { evaluation: e, moves } = placed.plan;
    return {
      spot: { date, period, room: placed.booking.roomId }, windows: fit.windows, alone: fit.alone,
      moves: moves.flatMap((m) => m.bookingId.split('+').map((pair) => {
        const from = this.on(date).find((p) => p.id === pair)!.spot!;
        return { pair, from, to: { ...from, room: m.to } };
      })),
      key: [moves.length, e.rarity, ...this.order(fit, period + length - 1), date, period],
    };
  }

  /** După D31 (mutări → săli rare → ferestre), ca în D61: zile cu o singură pereche, apoi perechi târzii. */
  order(fit: Fit, period: number): number[] {
    return [fit.windows, fit.alone.length, Number(period >= LATE_PERIOD)];
  }

  /** Sălile libere, potrivite și deschise, de la cea mai potrivită: fără săli rare, cu cât mai puține locuri goale. */
  freeRooms(a: SemesterAssignment, date: string, period: number): Room[] {
    const { needs } = this.request(a, '', date, period, 1);
    const taken = new Set(this.on(date).filter((p) => p.spot!.period === period).map((p) => p.spot!.room));
    return this.instance.rooms
      .filter((r) => !taken.has(r.id) && !roomMismatch(r, needs, a.students) && !closureOf(this.closures, r.id, date))
      .sort((x, y) => rarityOf(x, needs).value - rarityOf(y, needs).value || x.capacity - y.capacity || (x.id < y.id ? -1 : 1));
  }

  request(a: SemesterAssignment, id: string, date: string, start: number, length: number): Request {
    return {
      id, date, start, length, declaredStudents: a.students, teacher: a.teachers.join('+'), units: a.units,
      activity: (a.activity === 'sport' ? 'other' : a.activity) as ActivityType, status: a.fixed ? 'fixed' : 'movable',
      needs: { roomTypes: a.roomTypes as RoomType[], ...(a.minComputers ? { minComputers: a.students } : {}) },
    };
  }

  /** O zi, ca rezervări pentru motor; perechile consecutive ale aceleiași activități formează un bloc (D06). */
  bookings(date: string): Booking[] {
    const out: Booking[] = [];
    for (const [id, list] of Map.groupBy(this.on(date), (p) => p.assignment)) {
      const a = this.assignments.get(id)!;
      let last: Booking | undefined;
      for (const p of list.toSorted((x, y) => x.spot!.period - y.spot!.period)) {
        const { period, room } = p.spot!;
        if (last && last.start + last.length === period && last.roomId === room) {
          last.id += `+${p.id}`;
          last.length++;
        } else {
          const { declaredStudents: _, latest: __, status = 'movable', ...r } = this.request(a, p.id, date, period, 1);
          out.push((last = { ...r, students: a.students, roomId: room, status }));
        }
      }
    }
    return out;
  }
}
