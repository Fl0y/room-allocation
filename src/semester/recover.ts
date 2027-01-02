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

/** Același loc din săptămână pentru mai multe perechi ale unei serii, rămase fără sală la aceeași închidere. */
export interface CommonOption {
  weekday: number;
  period: number;
  room: string;
  /** Perechile care încap acolo și locul fiecăreia, în săptămâna ei. */
  spots: { pair: Pair; to: Spot }[];
  windows: number;
  alone: number;
  key: (number | string)[];
}
export interface Group { series: string; pairs: Pair[]; options: CommonOption[] }

/** Propunerile pentru starea de acum. `from` = prima zi în care se mai poate pune ceva. */
export class Recoveries {
  private readonly places: Places;
  private readonly from: string;
  private readonly sameWeek: boolean;

  /** `sameWeek` = doar perechile rămase fără sală și doar luni–vineri, în săptămâna lor (comparația din partea C). */
  constructor(state: State, from = '', sameWeek = false) {
    this.places = new Places(state);
    this.from = from;
    this.sameWeek = sameWeek;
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
    const a = this.places.assignment(pairs[0]!.assignment);
    const study = new Set(this.places.d.calendar.filter((c) => c.study && c.week <= a.weeks && c.date >= this.from).map((c) => c.date));
    const out: CommonOption[] = [];
    for (let weekday = 1; weekday <= 5; weekday++)
      for (const period of this.places.periods()) {
        const byRoom = new Map<string, { spots: CommonOption['spots']; windows: number; alone: number; rank: number }>();
        for (const pair of pairs) {
          const date = addDays(mondayOf(pair.lost!.date), weekday - 1);
          const fit = study.has(date) ? this.places.fit(a, date, period) : '';
          if (typeof fit === 'string') continue;
          this.places.freeRooms(a, date, period).forEach((r, rank) => {
            if (fit.room && fit.room !== r.id) return;
            const x = byRoom.get(r.id) ?? { spots: [], windows: 0, alone: 0, rank: 0 };
            x.spots.push({ pair, to: { date, period, room: r.id } });
            x.windows += fit.windows;
            x.alone += fit.alone.length;
            x.rank += rank;
            byRoom.set(r.id, x);
          });
        }
        for (const [room, { rank, ...x }] of byRoom)
          if (x.spots.length > 1) out.push({ weekday, period, room, ...x, key: [-x.spots.length, x.windows, x.alone, Number(period >= LATE_PERIOD), rank / x.spots.length, weekday, period, room] });
      }
    return out.sort((x, y) => compareKeys(x.key, y.key));
  }
}

/** Rândurile unui loc acceptat: perechea, apoi perechile mutate ca să-i facă loc. */
export function acceptOption(ledger: Ledger, pair: Pair, o: Option): Change[] {
  const decision = nextDecision(ledger);
  return [
    { line: 0, decision, kind: 'place', pair: pair.id, from: null, to: o.spot, reason: `loc nou: ${pair.lost!.reason}` },
    ...o.moves.map((m): Change => ({ line: 0, decision, kind: 'room', pair: m.pair, from: m.from, to: m.to, reason: `face loc pentru ${pair.id}` })),
  ];
}
export function acceptCommon(ledger: Ledger, o: CommonOption): Change[] {
  const decision = nextDecision(ledger);
  return o.spots.map(({ pair, to }) => ({ line: 0, decision, kind: 'place', pair: pair.id, from: null, to, reason: `loc nou: ${pair.lost!.reason}` }));
}

export interface PlacedAll { state: State; chosen: { pair: Pair; to: Spot; moves: number }[]; stuck: Pair[] }
/**
 * Previzualizare: toate perechile fără loc, acceptând mereu prima propunere. Cu `together`, seriile primesc întâi un
 * loc comun. Ordinea: de la cele cu cele mai puține locuri, recalculate după fiecare alegere.
 */
export function placeAll(d: SemesterData, placements: readonly Placement[], start: State, options: { prefer: 'weekdays' | 'saturdays'; together: boolean; from?: string; sameWeek?: boolean }): PlacedAll {
  const chosen: PlacedAll['chosen'] = [];
  let state = start;
  const add = (changes: Change[]) => {
    state = addRows(d, placements, state.ledger, { changes });
    const moves = changes.filter((c) => c.kind === 'room').length;
    for (const c of changes) if (c.kind === 'place') chosen.push({ pair: start.pairs.find((p) => p.id === c.pair)!, to: c.to!, moves });
  };
  if (options.together)
    for (;;) {
      const next = new Recoveries(state, options.from, options.sameWeek).groups().filter((g) => g.options.length)
        .sort((x, y) => x.options.length - y.options.length || y.pairs.length - x.pairs.length || (x.series < y.series ? -1 : 1))[0];
      if (!next) break;
      add(acceptCommon(state.ledger, next.options[0]!));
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
