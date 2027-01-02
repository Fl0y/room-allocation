// Un loc nou pentru perechile fără loc (specificația etapei 4; P19, D62): pierdute din cauza calendarului, a unui
// profesor absent sau a unei săli închise. Aici se fac propunerile; omul alege.

import { compareKeys } from '../engine/score.ts';
import { addDays, mondayOf, weekdayOf } from './calendar.ts';
import { addRows, nextDecision, type State } from './days.ts';
import { Places, type Option } from './places.ts';
import { LATE_PERIOD } from './plan.ts';
import type { Change, Ledger, Pair, Placement, SemesterData, Spot } from './types.ts';

export interface Recovery {
  pair: Pair;
  /** Toate locurile posibile, de la cel mai bun la cel mai slab. */
  weekdays: Option[];
  saturdays: Option[];
}

/** Al doilea loc nou al unei serii este propus primul doar dacă scutește cel puțin atâtea ferestre (D63). */
export const SECOND_PLACE_WINDOWS = 4;

/** Un loc din săptămână: aceeași zi, pereche și sală. */
export interface WeekPlace { weekday: number; period: number; room: string }
/** O propunere pentru mai multe perechi ale unei serii, rămase fără sală la aceeași închidere. */
export interface SeriesOption {
  /** Perechile care încap și locul fiecăreia, în săptămâna ei. */
  spots: { pair: Pair; to: Spot }[];
  windows: number;
  alone: number;
  key: (number | string)[];
}
/** Același loc în fiecare săptămână. */
export interface CommonOption extends SeriesOption, WeekPlace {}
/** Două locuri: în fiecare săptămână, cel cu mai puține ferestre. Primul este cel folosit mai des (`pairs`). */
export interface TwoPlaces extends SeriesOption { places: (WeekPlace & { pairs: number })[] }
/** Un loc din săptămână și ce înseamnă el pentru fiecare pereche a seriei; lipsește unde nu încape. */
interface Candidate extends WeekPlace { at: ({ to: Spot; windows: number; alone: number; rank: number } | undefined)[] }
export interface Group { series: string; pairs: Pair[]; options: CommonOption[] }

/** Propunerile pentru starea de acum. `from` = prima zi în care se mai poate pune ceva. */
export class Recoveries {
  private readonly places: Places;
  private readonly from: string;
  private readonly sameWeek: boolean;
  private readonly ledger: Ledger;

  /** `sameWeek` = doar perechile rămase fără sală și doar luni–vineri, în săptămâna lor (comparația din partea C). */
  constructor(state: State, from = '', sameWeek = false) {
    this.places = new Places(state);
    this.from = from;
    this.sameWeek = sameWeek;
    this.ledger = state.ledger;
  }

  pending(): Pair[] {
    return this.places.pairs.filter((p) => !p.spot && (!this.sameWeek || p.lost!.cause === 'closed'));
  }
  list(): Recovery[] {
    return this.pending().map((p) => this.options(p));
  }

  /**
   * Zilele permise: de studii sau sâmbete, până la sfârșitul semestrului grupelor. O pereche pierdută se pune după
   * data ei; una rămasă fără sală, în orice zi a săptămânii ei (preferată) sau mai târziu.
   */
  options(pair: Pair): Recovery {
    const a = this.places.assignment(pair.assignment);
    const { cause, date: lost } = pair.lost!;
    const first = cause === 'closed' ? mondayOf(lost) : addDays(lost, 1);
    const usable = (x: { date: string; week: number }) => x.week <= a.weeks && x.date >= first && x.date >= this.from && (!this.sameWeek || mondayOf(x.date) === first);
    const all = (dates: string[]) =>
      dates.flatMap((date) => this.places.periods().flatMap((period) => {
        const o = this.places.at(a, pair.id, date, period);
        if (typeof o === 'string' || Array.isArray(o)) return [];
        return { ...o, key: [Number(cause === 'closed' && mondayOf(date) !== mondayOf(lost)), ...o.key] };
      })).sort((x, y) => compareKeys(x.key, y.key));
    const { calendar, saturdays } = this.places.d;
    return { pair, weekdays: all(calendar.filter((c) => c.study && usable(c)).map((c) => c.date)), saturdays: this.sameWeek ? [] : all(saturdays.filter(usable).map((c) => c.date)) };
  }

  /** Seriile cu cel puțin două perechi rămase fără sală: întâi se caută un singur loc pentru toate (D62). */
  groups(): Group[] {
    return [...Map.groupBy(this.pending().filter((p) => p.lost!.cause === 'closed'), (p) => p.series)]
      .filter(([, pairs]) => pairs.length > 1)
      .map(([series, pairs]) => ({ series, pairs, options: this.common(pairs) }));
  }

  /** Locurile comune care cuprind cel puțin două perechi, fără mutări; întâi cele care cuprind mai multe. */
  common(pairs: readonly Pair[]): CommonOption[] {
    const own = onePerWeek(pairs);
    return this.candidates(own).flatMap(({ at, ...place }): CommonOption[] => {
      const spots = own.flatMap((pair, i) => (at[i] ? [{ pair, to: at[i].to }] : []));
      if (spots.length < 2) return [];
      const sum = (f: 'windows' | 'alone' | 'rank') => at.reduce((n, x) => n + (x?.[f] ?? 0), 0);
      const [windows, alone] = [sum('windows'), sum('alone')];
      return [{ ...place, spots, windows, alone, key: [-spots.length, windows, alone, Number(place.period >= LATE_PERIOD), sum('rank') / spots.length, place.weekday, place.period, place.room] }];
    }).sort((x, y) => compareKeys(x.key, y.key));
  }

  /**
   * Cea mai bună pereche de locuri (D63): cât mai multe perechi cuprinse, apoi cât mai puține ferestre. `hours` cere
   * anumite ore, în orice ordine. Lipsește dacă nu există două locuri folosite amândouă.
   */
  twoPlaces(pairs: readonly Pair[], hours?: readonly [Hour, Hour]): TwoPlaces | undefined {
    const own = onePerWeek(pairs);
    const list = this.candidates(own);
    const is = (c: Candidate, h: Hour) => c.weekday === h.weekday && c.period === h.period;
    let best: { key: number[]; x: Candidate; y: Candidate; second: number } | undefined;
    for (const [i, x] of list.entries())
      for (const y of list.slice(i + 1)) {
        if (hours && !(is(x, hours[0]) && is(y, hours[1])) && !(is(x, hours[1]) && is(y, hours[0]))) continue;
        let [covered, windows, alone, late, rank, second] = [0, 0, 0, 0, 0, 0];
        for (let w = 0; w < own.length; w++) {
          const c = better(x, y, w);
          const spot = c?.at[w];
          if (!spot) continue;
          covered++;
          windows += spot.windows;
          alone += spot.alone;
          late += Number(c.period >= LATE_PERIOD);
          rank += spot.rank;
          second += Number(c === y);
        }
        if (!second || second === covered) continue;
        const key = [-covered, windows, alone, late, rank];
        // la egalitate rămâne prima pereche găsită: candidații au mereu aceeași ordine
        if (!best || compareKeys(key, best.key) < 0) best = { key, x, y, second };
      }
    if (!best) return undefined;
    const { x, y, key, second } = best;
    const covered = -key[0]!;
    const place = ({ weekday, period, room }: Candidate, n: number) => ({ weekday, period, room, pairs: n });
    return {
      places: [place(x, covered - second), place(y, second)].sort((a, b) => b.pairs - a.pairs), key, windows: key[1]!, alone: key[2]!,
      spots: own.flatMap((pair, w) => { const spot = better(x, y, w)?.at[w]; return spot ? [{ pair, to: spot.to }] : []; }),
    };
  }

  /**
   * Cel mai bun loc unic și cea mai bună pereche de locuri, în ordinea regulii D63: două locuri sunt primele doar
   * dacă scutesc cel puțin `threshold` ferestre sau cuprind mai multe perechi. Perechea de locuri lipsește când nu
   * aduce nimic. O serie care are deja un loc nou din aceeași închidere nu mai primește altul doar pentru ferestre.
   */
  proposals(g: Group, threshold: number): (CommonOption | TwoPlaces)[] {
    const one = g.options[0];
    if (!one) return [];
    const two = this.twoPlaces(g.pairs);
    if (!two) return [one];
    const more = two.spots.length - one.spots.length;
    const saved = one.windows - two.windows;
    if (more <= 0 && saved <= 0) return [one];
    return more > 0 || (saved >= threshold && !this.hasNewPlace(g)) ? [two, one] : [one, two];
  }

  private hasNewPlace({ series, pairs }: Group): boolean {
    const { changes } = this.ledger;
    const closure = new Map(changes.filter((c) => c.kind === 'closed').map((c) => [c.pair, c.decision]));
    const own = new Set(pairs.map((p) => closure.get(p.id)));
    return changes.some((c) => c.kind === 'place' && c.pair.startsWith(`${series}@`) && own.has(closure.get(c.pair)));
  }

  /** Toate locurile din săptămână, luni–vineri, în care încape cel puțin o pereche, fără mutări. */
  private candidates(pairs: readonly Pair[]): Candidate[] {
    const a = this.places.assignment(pairs[0]!.assignment);
    const study = new Set(this.places.d.calendar.filter((c) => c.study && c.week <= a.weeks && c.date >= this.from).map((c) => c.date));
    const out: Candidate[] = [];
    for (let weekday = 1; weekday <= 5; weekday++)
      for (const period of this.places.periods()) {
        const byRoom = new Map<string, Candidate>();
        for (const [i, pair] of pairs.entries()) {
          const date = addDays(mondayOf(pair.lost!.date), weekday - 1);
          const fit = study.has(date) ? this.places.fit(a, date, period) : '';
          if (typeof fit === 'string') continue;
          this.places.freeRooms(a, date, period).forEach((r, rank) => {
            if (fit.room && fit.room !== r.id) return;
            const x = byRoom.get(r.id) ?? { weekday, period, room: r.id, at: [] };
            x.at[i] = { to: { date, period, room: r.id }, windows: fit.windows, alone: fit.alone.length, rank };
            byRoom.set(r.id, x);
          });
        }
        out.push(...byRoom.values());
      }
    return out;
  }
}

type Hour = Pick<WeekPlace, 'weekday' | 'period'>;
/** Locul folosit în săptămâna `w`: cel cu mai puține ferestre, apoi cu mai puține zile cu o singură pereche. */
function better(x: Candidate, y: Candidate, w: number): Candidate | undefined {
  const [a, b] = [x.at[w], y.at[w]];
  if (!a || !b) return a ? x : b && y;
  return (b.windows - a.windows || b.alone - a.alone) < 0 ? y : x;
}
/** Un loc din săptămână ajunge pentru o singură pereche pe săptămână; celelalte rămân pentru propunerea următoare. */
function onePerWeek(pairs: readonly Pair[]): Pair[] {
  return [...new Map(pairs.toReversed().map((p) => [mondayOf(p.lost!.date), p])).values()].reverse();
}

/** Rândurile unui loc acceptat: perechea, apoi perechile mutate ca să-i facă loc. */
export function acceptOption(ledger: Ledger, pair: Pair, o: Option): Change[] {
  const decision = nextDecision(ledger);
  return [
    { line: 0, decision, kind: 'place', pair: pair.id, from: null, to: o.spot, reason: `loc nou: ${pair.lost!.reason}` },
    ...o.moves.map((m): Change => ({ line: 0, decision, kind: 'room', pair: m.pair, from: m.from, to: m.to, reason: `face loc pentru ${pair.id}` })),
  ];
}
export function acceptCommon(ledger: Ledger, o: SeriesOption): Change[] {
  const decision = nextDecision(ledger);
  return o.spots.map(({ pair, to }) => ({ line: 0, decision, kind: 'place', pair: pair.id, from: null, to, reason: `loc nou: ${pair.lost!.reason}` }));
}

export interface PlacedAll { state: State; chosen: { pair: Pair; to: Spot; moves: number }[]; stuck: Pair[] }
/**
 * Previzualizare: toate perechile fără loc, acceptând mereu prima propunere. Cu `together`, seriile primesc întâi un
 * loc comun, iar cu `threshold`, și al doilea, după regula D63. Ordinea: de la cele cu cele mai puține locuri, recalculate după fiecare alegere.
 */
export function placeAll(d: SemesterData, placements: readonly Placement[], start: State, options: { prefer: 'weekdays' | 'saturdays'; together: boolean; threshold?: number; from?: string; sameWeek?: boolean }): PlacedAll {
  const chosen: PlacedAll['chosen'] = [];
  let state = start;
  const add = (changes: Change[]) => {
    state = addRows(d, placements, state.ledger, { changes });
    const moves = changes.filter((c) => c.kind === 'room').length;
    for (const c of changes) if (c.kind === 'place') chosen.push({ pair: start.pairs.find((p) => p.id === c.pair)!, to: c.to!, moves });
  };
  if (options.together)
    for (;;) {
      const now = new Recoveries(state, options.from, options.sameWeek);
      const next = now.groups().filter((g) => g.options.length)
        .sort((x, y) => x.options.length - y.options.length || y.pairs.length - x.pairs.length || (x.series < y.series ? -1 : 1))[0];
      if (!next) break;
      add(acceptCommon(state.ledger, options.threshold === undefined ? next.options[0]! : now.proposals(next, options.threshold)[0]!));
    }
  for (;;) {
    const open = new Recoveries(state, options.from, options.sameWeek).list();
    const count = (r: Recovery) => r.weekdays.length + r.saturdays.length;
    const next = open.filter(count).sort((x, y) => count(x) - count(y) || (x.pair.id < y.pair.id ? -1 : 1))[0];
    if (!next) return { state, chosen, stuck: open.map((r) => r.pair) };
    add(acceptOption(state.ledger, next.pair, next[options.prefer][0] ?? next[options.prefer === 'weekdays' ? 'saturdays' : 'weekdays'][0]!));
  }
}

/** Cel mai bun loc din fiecare zi, ca propunerile să ofere zile diferite. */
export function bestPerDay(list: readonly Option[], count: number): Option[] {
  const days = new Set<string>();
  return list.filter((o) => !days.has(o.spot.date) && days.add(o.spot.date)).slice(0, count);
}

/** Câte locuri diferite din săptămână primește fiecare serie (1 = mereu același). */
export function placesPerSeries(list: readonly { pair: Pair; to: Spot }[]): Map<string, number> {
  return new Map([...Map.groupBy(list, (x) => x.pair.series)].map(([s, l]) => [s, new Set(l.map(({ to }) => `${weekdayOf(to.date)}/${to.period}/${to.room}`)).size]));
}
