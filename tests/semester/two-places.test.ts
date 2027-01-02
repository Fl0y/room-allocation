// P20 (D63): al doilea loc nou al unei serii, doar dacă scutește destule ferestre. Căutarea este comparată cu
// încercarea tuturor combinațiilor, prin verificator, fără codul propunerilor.

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { closeRoom } from '../../src/semester/adapt.ts';
import { convertFaculty } from '../../src/semester/convert.ts';
import { addRows, buildState, EMPTY, undo, type State } from '../../src/semester/days.ts';
import { importFaculty } from '../../src/semester/import.ts';
import { readWorkbook } from '../../src/semester/io.ts';
import { parseTimetable } from '../../src/semester/read.ts';
import { acceptCommon, placeAll, placesPerSeries, Recoveries, type Group } from '../../src/semester/recover.ts';
import type { Pair, SemesterData, Spot } from '../../src/semester/types.ts';
import { verifyChanges } from '../../src/semester/verify-changes.ts';
import { mulberry32 } from '../../src/sim/rng.ts';

const dir = join(dirname(fileURLToPath(import.meta.url)), '../fixtures/semester');
const { input } = importFaculty((await readWorkbook(join(dir, 'mini.xlsx'))).sheets);
const data = convertFaculty({ ...input, options: { ...input.options, saturday: 'recuperări' } });
const placements = parseTimetable(readFileSync(join(dir, 'mini-timetable.csv'), 'utf8')).placements;
const MONTH = { from: '2026-09-14', to: '2026-10-09', reason: '' };
const total = (m: Map<string, number>) => [...m.values()].reduce((x, y) => x + y, 0);
const DAY = 864e5;
const monday = (date: string) => Date.parse(date) - ((new Date(date).getUTCDay() + 6) % 7) * DAY;

/** Sala L-1 închisă patru săptămâni; L-2 există, dar este ocupată la întâmplare de evenimente, ca și grupele. */
function scenario(seed: number): { d: SemesterData; closed: State } {
  const rng = mulberry32(seed);
  const pick = (n: number) => Math.floor(rng() * n);
  const d = structuredClone(data);
  d.rooms.push({ ...d.rooms.find((r) => r.id === 'L-1')!, id: 'L-2', capacity: 12, computers: 12 });
  let s = buildState(d, placements, EMPTY);
  const event = (date: string, period: number, room: string) => {
    if (s.pairs.some((p) => p.spot?.date === date && p.spot.period === period && p.spot.room === room)) return;
    const decision = `C-${String(s.ledger.events.length + 1).padStart(3, '0')}`;
    const next = addRows(d, placements, s.ledger, { events: [{ line: 0, decision, title: 'x', teachers: [], units: [], roomTypes: ['lab'], students: 5, date, period, length: 1, room, fixed: true }] });
    if (!verifyChanges(d, placements, next.ledger).issues.length) s = next;
  };
  for (const p of s.pairs.filter((x) => x.spot?.room === 'L-1' && x.date >= MONTH.from && x.date <= MONTH.to)) event(p.date, p.spot!.period, 'L-2');
  for (let i = 0; i < 50; i++) event(new Date(Date.parse(MONTH.from) + (7 * pick(4) + pick(5)) * DAY).toISOString().slice(0, 10), 1 + pick(d.options.lastPeriod), 'L-2');
  return { d, closed: addRows(d, placements, s.ledger, closeRoom(s, 'L-1', MONTH).rows) };
}
const scenarios = Array.from({ length: 8 }, (_, i) => scenario(i + 1));
const all = scenarios.flatMap(({ d, closed }) => {
  const now = new Recoveries(closed);
  return now.groups().filter((g) => g.options.length).map((g) => ({ d, closed, now, g }));
});
const accept = (d: SemesterData, s: State, o: Parameters<typeof acceptCommon>[1]) => addRows(d, placements, s.ledger, { changes: acceptCommon(s.ledger, o) });

/** Toate locurile din săptămână, cu ferestrele adăugate în fiecare săptămână, aflate doar de la verificator. */
function tryAll(d: SemesterData, closed: State, pairs: Pair[]) {
  const before = total(verifyChanges(d, placements, closed.ledger).windows);
  const out: (number | undefined)[][] = [];
  for (let day = 0; day < 5; day++)
    for (let period = 1; period <= d.options.lastPeriod; period++)
      for (const room of d.rooms.filter((r) => r.type === 'lab')) {
        const at = pairs.map((pair) => {
          const to: Spot = { date: new Date(monday(pair.date) + day * DAY).toISOString().slice(0, 10), period, room: room.id };
          const v = verifyChanges(d, placements, { ...closed.ledger, changes: [...closed.ledger.changes, { line: 0, decision: 'C-999', kind: 'place', pair: pair.id, from: null, to, reason: '' }] });
          return v.issues.length ? undefined : total(v.windows) - before;
        });
        if (at.some((x) => x !== undefined)) out.push(at);
      }
  return out;
}

describe('două locuri noi pentru o serie', () => {
  it('cele mai bune propuneri sunt cele găsite prin încercarea tuturor combinațiilor', () => {
    type Result = [covered: number, windows: number];
    const isBetter = (x: Result, y?: Result) => !y || x[0] > y[0] || (x[0] === y[0] && x[1] < y[1]);
    const seen = { two: 0, one: 0 };
    for (const { d, closed, now, g } of all) {
      const list = tryAll(d, closed, g.pairs);
      let [single, double]: (Result | undefined)[] = [];
      for (const at of list) {
        const r: Result = [at.filter((x) => x !== undefined).length, at.reduce<number>((n, x) => n + (x ?? 0), 0)];
        if (isBetter(r, single)) single = r;
      }
      for (let i = 0; i < list.length; i++)
        for (let j = i + 1; j < list.length; j++)
          // în fiecare săptămână: primul loc, al doilea sau niciunul
          for (let choice = 0; choice < 3 ** g.pairs.length; choice++) {
            const r: Result = [0, 0];
            const ok = g.pairs.every((_, w) => {
              const use = Math.floor(choice / 3 ** w) % 3;
              if (!use) return true;
              const x = list[use === 1 ? i : j]![w];
              r[0]++;
              r[1] += x ?? 0;
              return x !== undefined;
            });
            if (ok && isBetter(r, double)) double = r;
          }
      const one = g.options[0]!;
      expect([one.spots.length, one.windows]).toEqual(single);
      const two = now.proposals(g, 1).find((o) => 'places' in o);
      // al doilea loc se propune exact când aduce ceva față de cel mai bun loc unic
      expect(two ? [two.spots.length, two.windows] : undefined).toEqual(isBetter(double!, single) ? double : undefined);
      seen[two ? 'two' : 'one']++;
    }
    expect(seen.two).toBeGreaterThan(5);
    expect(seen.one).toBeGreaterThan(0);
  }, 60_000);

  it('ordinea: sub prag un loc, de la prag două; ambele apar', () => {
    let seen = 0;
    for (const { now, g } of all) {
      const one = g.options[0]!;
      const two = now.twoPlaces(g.pairs);
      const saved = two ? one.windows - two.windows : 0;
      if (!two || two.spots.length !== one.spots.length || saved < 1) continue;
      seen++;
      expect(now.proposals(g, saved)).toEqual([two, one]);
      expect(now.proposals(g, saved + 1)).toEqual([one, two]);
    }
    expect(seen).toBeGreaterThan(3);
  });
  it('două locuri care cuprind mai multe perechi sunt primele la orice prag', () => {
    const list = all.flatMap(({ now, g }) => { const two = now.twoPlaces(g.pairs); return two && two.spots.length > g.options[0]!.spots.length ? [now.proposals(g, 1000)] : []; });
    expect(list.length).toBeGreaterThan(0);
    for (const p of list) expect(p[0]).toHaveProperty('places');
  });
  it('acceptate ca o singură decizie, trec verificatorul; anularea readuce orarul dinainte', () => {
    for (const { d, closed, now, g } of all) {
      const two = now.twoPlaces(g.pairs);
      if (!two) continue;
      const after = accept(d, closed, two);
      const v = verifyChanges(d, placements, after.ledger);
      expect(v.issues).toEqual([]);
      expect(total(v.windows) - total(verifyChanges(d, placements, closed.ledger).windows)).toBe(two.windows);
      expect(placesPerSeries(two.spots).get(g.series)).toBe(2);
      expect(two.places.map((p) => p.pairs).reduce((a, b) => a + b)).toBe(two.spots.length);
      const decision = after.ledger.changes.at(-1)!.decision;
      expect(after.ledger.changes.filter((c) => c.decision === decision)).toHaveLength(two.spots.length);
      expect(buildState(d, placements, undo(after.ledger, decision))).toEqual(closed);
    }
  });
  it('orele cerute de om se găsesc în orice ordine', () => {
    const { now, g } = all.find((x) => x.now.twoPlaces(x.g.pairs))!;
    const two = now.twoPlaces(g.pairs)!;
    const [a, b] = two.places;
    expect(now.twoPlaces(g.pairs, [a!, b!])).toEqual(two);
    expect(now.twoPlaces(g.pairs, [b!, a!])).toEqual(two);
    expect(now.twoPlaces(g.pairs, [{ weekday: 6, period: 1 }, a!])).toBeUndefined();
  });
  it('o serie care are deja un loc nou nu mai primește altul doar pentru ferestre', () => {
    let seen = 0;
    for (const { d, closed, now, g } of all) {
      const split = g.pairs.length < 4 ? undefined : g.options.find((o) => o.spots.length >= 2);
      if (!split) continue;
      const after = accept(d, closed, { ...split, spots: split.spots.slice(0, 1) });
      const later = new Recoveries(after);
      const rest = later.groups().find((x: Group) => x.series === g.series);
      const one = rest?.options[0];
      const two = rest && later.twoPlaces(rest.pairs);
      if (!rest || !one || !two || two.spots.length !== one.spots.length || one.windows <= two.windows) continue;
      seen++;
      expect(later.proposals(rest, 1)).toEqual([one, two]);
      expect(now.proposals(g, 1)).toHaveLength(2);
    }
    expect(seen).toBeGreaterThan(0);
  });
  it('previzualizarea: corectă, aceeași de fiecare dată, fără ferestre în plus față de un singur loc', () => {
    let [one, two] = [0, 0];
    for (const { d, closed } of scenarios) {
      const run = (threshold?: number) => placeAll(d, placements, closed, { prefer: 'weekdays', together: true, threshold });
      const r = run(4);
      expect(verifyChanges(d, placements, r.state.ledger).issues).toEqual([]);
      expect(run(4).chosen).toEqual(r.chosen);
      two += total(verifyChanges(d, placements, r.state.ledger).windows);
      one += total(verifyChanges(d, placements, run().state.ledger).windows);
    }
    expect(two).toBeLessThanOrEqual(one);
  });
});
