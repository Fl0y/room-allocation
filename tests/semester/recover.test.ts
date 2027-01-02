// Etapa 4, partea A: perechile pierdute, propunerile, schimbările și verificatorul lor, pe facultatea mică.

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { addRows, basePairs, buildState, EMPTY, undo } from '../../src/semester/days.ts';
import { convertFaculty } from '../../src/semester/convert.ts';
import { serializeLedger } from '../../src/semester/format.ts';
import { importFaculty } from '../../src/semester/import.ts';
import { readWorkbook } from '../../src/semester/io.ts';
import { parseLedger, parseTimetable } from '../../src/semester/read.ts';
import { acceptOption, bestPerDay, placeAll, Recoveries } from '../../src/semester/recover.ts';
import { buildSeries } from '../../src/semester/series.ts';
import type { Change, Ledger, Placement, SemesterData } from '../../src/semester/types.ts';
import { verifyChanges } from '../../src/semester/verify-changes.ts';
import { verifyTimetable } from '../../src/semester/verify.ts';
import { mulberry32 } from '../../src/sim/rng.ts';

const dir = join(dirname(fileURLToPath(import.meta.url)), '../fixtures/semester');
const { input } = importFaculty((await readWorkbook(join(dir, 'mini.xlsx'))).sheets);
const data = convertFaculty({ ...input, options: { ...input.options, saturday: 'recuperări' } });
const placements = parseTimetable(readFileSync(join(dir, 'mini-timetable.csv'), 'utf8')).placements;
const pairs = basePairs(data, placements);
const start = buildState(data, placements, EMPTY);
const ledger = (...changes: Change[]): Ledger => ({ ...EMPTY, changes });
const lostPair = pairs.find((p) => !p.spot)!;
const LOST = 'A-006-1@2026-10-14';
const sum = (m: Map<string, number>) => [...m.values()].reduce((x, y) => x + y, 0);
const recovery = (date: string, period: number, room: string, more: Partial<Change> = {}): Change =>
  ({ line: 2, decision: 'C-001', kind: 'place', pair: LOST, from: null, to: { date, period, room }, reason: '', ...more });

describe('perechile semestrului', () => {
  it('toate perechile apar o dată; cea pierdută are motivul ei', () => {
    expect(pairs).toHaveLength(data.assignments.reduce((n, a) => n + a.pairs, 0));
    expect(new Set(pairs.map((p) => p.id)).size).toBe(pairs.length);
    expect(pairs.filter((p) => !p.spot)).toMatchObject([{ id: LOST, date: '2026-10-14' }]);
    expect(lostPair.lost).toMatchObject({ cause: 'calendar', date: '2026-10-14' });
  });
  it('sâmbetele: doar după începutul studiilor, fără sărbători și doar dacă opțiunea le permite', () => {
    expect(data.saturdays[0]).toEqual({ date: '2026-09-05', week: 1 });
    expect(data.saturdays).toHaveLength(15);
    const holiday = { ...input, options: { ...input.options, saturday: 'da' as const }, holidays: [...input.holidays, { row: 9, date: '2026-09-12', name: 'x' }] };
    expect(convertFaculty(holiday).saturdays.map((s) => s.date)).not.toContain('2026-09-12');
    expect(convertFaculty({ ...input, options: { ...input.options, saturday: 'nu' } }).saturdays).toEqual([]);
  });
  it('o serie cu o săptămână de rezervă pierde doar ultima zi liberă', () => {
    const d = structuredClone(data);
    for (const c of d.calendar) if (c.date === '2026-09-09') Object.assign(c, { study: false, reason: 'liber' });
    d.assignments.find((a) => a.id === 'A-006')!.pairs = 14;
    d.series.find((s) => s.id === 'A-006-1')!.pairs = 14;
    expect(basePairs(d, placements).filter((p) => !p.spot).map((p) => p.id)).toEqual([LOST]);
  });
});

/**
 * Facultatea mică, cu un semestru de cinci săptămâni (ca încercarea tuturor locurilor să fie rapidă) și schimbată
 * aleatoriu: două zile libere în plus, alte săli, altă limită pe zi, alt profesor, alte locuri în orar.
 */
function variant(seed: number): { d: SemesterData; list: Placement[] } | null {
  const rng = mulberry32(seed);
  const pick = (n: number) => Math.floor(rng() * n);
  const d = structuredClone(data);
  d.calendar = d.calendar.filter((c) => c.week <= 5);
  d.saturdays = d.saturdays.filter((c) => c.week <= 5);
  for (const a of d.assignments) Object.assign(a, { weeks: 5, pairs: a.pairs === 8 ? 3 : a.pairs === 7 ? 2 : 5 });
  d.series = buildSeries(d.assignments);
  for (let i = 0; i < 2; i++) Object.assign(d.calendar[pick(20)]!, { study: false, reason: 'liber' });
  if (pick(3) === 0) d.rooms.push({ ...d.rooms.find((r) => r.id === 'S-1')!, id: 'S-0' });
  d.options.maxPairsPerDay = 3 + pick(2);
  d.options.lastPeriod = 3 + pick(3);
  const list = structuredClone(placements);
  // la jumătate din variante, cursul A-006 pierde miercurea și încape doar în S-1, ocupată lunea de o grupă mică
  const tight = seed % 2 === 0;
  d.rooms.find((r) => r.id === 'S-2')!.capacity = tight ? 12 + pick(5) : 20 + pick(12);
  if (tight) {
    Object.assign(list.find((p) => p.series === 'A-003-1')!, { weekday: 1, period: 1 + pick(3) });
    Object.assign(d.assignments.find((x) => x.id === 'A-006')!, { teachers: ['P-003'], roomTypes: ['seminar'] });
    Object.assign(d.calendar.find((c) => c.week === 2 && c.weekday === 3)!, { study: false, reason: 'liber' });
  }
  return verifyTimetable(d, list).issues.length ? null : { d, list };
}

describe('propunerile față de încercarea tuturor locurilor', () => {
  it('aceleași locuri și aceleași ferestre; mutările doar unde nu există un loc liber', () => {
    const seen = { lost: 0, moves: 0 };
    for (let seed = 1; seed <= 20; seed++) {
      const v = variant(seed);
      if (!v) continue;
      const { d, list } = v;
      const all = basePairs(d, list);
      const windows = sum(verifyChanges(d, list, EMPTY).windows);
      const dates = [...d.calendar.map((c) => c.date), ...d.saturdays.map((s) => s.date), '2026-09-06', '2026-10-05'];
      for (const pair of all.filter((p) => !p.spot).sort((a, b) => Number(b.assignment === 'A-006') - Number(a.assignment === 'A-006')).slice(0, 2)) {
        seen.lost++;
        const r = new Recoveries(buildState(d, list, EMPTY)).options(pair);
        const options = [...r.weekdays, ...r.saturdays];
        const free = new Map<string, number>();
        for (const date of dates)
          for (let period = 1; period <= d.options.lastPeriod + 1; period++)
            for (const room of d.rooms) {
              const x = verifyChanges(d, list, ledger(recovery(date, period, room.id, { pair: pair.id })));
              if (!x.issues.length) free.set(`${date}/${period}`, sum(x.windows) - windows);
            }
        const direct = options.filter((o) => !o.moves.length);
        expect(Object.fromEntries(direct.map((o) => [`${o.spot.date}/${o.spot.period}`, o.windows]))).toEqual(Object.fromEntries(free));
        for (const o of options.filter((x) => x.moves.length)) {
          const x = verifyChanges(d, list, ledger(...acceptOption(EMPTY, pair, o)));
          expect(x.issues).toEqual([]);
          expect(sum(x.windows) - windows).toBe(o.windows);
          seen.moves++;
        }
      }
    }
    expect(seen.lost).toBeGreaterThan(15);
    expect(seen.moves).toBeGreaterThan(10);
  });
});

describe('ordinea propunerilor', () => {
  const r = new Recoveries(start).options(lostPair);
  it('întâi fără mutări, apoi cu mai puține ferestre', () => {
    for (const list of [r.weekdays, r.saturdays])
      list.slice(1).forEach((o, i) => {
        const before = list[i]!;
        expect(before.moves.length < o.moves.length || (before.moves.length === o.moves.length && (before.key[2]! < o.key[2]! || before.windows <= o.windows))).toBe(true);
      });
  });
  it('sâmbăta este separată, iar grupa vine doar pentru recuperare', () => {
    expect(r.weekdays.every((o) => new Date(o.spot.date).getUTCDay() < 6)).toBe(true);
    expect(r.saturdays[0]).toMatchObject({ spot: { date: '2026-10-17', period: 1 }, windows: 0 });
    expect(r.saturdays[0]!.alone.length).toBeGreaterThan(0);
  });
  it('nimic înaintea zilei pierdute sau a datei de la care se poate schimba', () => {
    expect([...r.weekdays, ...r.saturdays].every((o) => o.spot.date > '2026-10-14')).toBe(true);
    const late = new Recoveries(start, '2026-11-20').options(r.pair);
    expect([...late.weekdays, ...late.saturdays].every((o) => o.spot.date >= '2026-11-20')).toBe(true);
  });
  it('cele mai bune locuri sunt în zile diferite', () => {
    const days = bestPerDay(r.weekdays, 3).map((o) => o.spot.date);
    expect(new Set(days).size).toBe(3);
  });
});

describe('recuperarea tuturor perechilor', () => {
  // încă două zile libere: se pierd mai multe perechi ale acelorași grupe
  const d = structuredClone(data);
  for (const c of d.calendar) if (['2026-09-15', '2026-09-17'].includes(c.date)) Object.assign(c, { study: false, reason: 'liber' });
  const from = buildState(d, placements, EMPTY);
  const all = from.pairs;
  for (const prefer of ['weekdays', 'saturdays'] as const)
    it(prefer === 'weekdays' ? 'în zile lucrătoare' : 'sâmbăta, grupate în aceleași zile', () => {
      const r = placeAll(d, placements, from, { prefer, together: true });
      expect(r.stuck).toEqual([]);
      const v = verifyChanges(d, placements, r.state.ledger);
      expect(v).toMatchObject({ issues: [], pending: 0, held: all.length });
      const saturdays = new Set(r.chosen.map((c) => c.to.date).filter((x) => new Date(x).getUTCDay() === 6));
      if (prefer === 'weekdays') expect(saturdays.size).toBe(0);
      else expect(saturdays.size).toBeLessThan(r.chosen.length / 2);
    });
  it('aceleași date, același rezultat', () => {
    const once = () => placeAll(d, placements, from, { prefer: 'weekdays', together: true }).chosen;
    expect(once()).toEqual(once());
  });
});

describe('deciziile', () => {
  const first = acceptOption(EMPTY, lostPair, new Recoveries(start).options(lostPair).weekdays[0]!);
  const one = pairs.find((p) => p.id.startsWith('A-004-1@'))!;
  const move: Change = { line: 0, decision: 'C-002', kind: 'room', pair: one.id, from: one.spot, to: { ...one.spot!, room: 'S-1' }, reason: 'motiv, cu virgulă' };
  const back: Change = { ...move, decision: 'C-003', from: move.to, to: move.from! };
  const all: Ledger = addRows(data, placements, EMPTY, {
    changes: [...first, move],
    disruptions: [{ line: 0, decision: 'C-004', kind: 'closure', target: 'S-2', from: '2026-12-01', to: '2026-12-02', reason: '' }],
    events: [{ line: 0, decision: 'C-005', title: 'Ziua porților, „deschise”', teachers: ['P-001'], units: [], roomTypes: ['auditorium'], students: 30, date: '2026-09-04', period: 1, length: 2, room: 'A-1', fixed: true }],
  }).ledger;
  const files = Object.fromEntries(serializeLedger(all));

  it('scrise și citite înapoi identic', () => expect(parseLedger(files)).toEqual(all));
  it('fișierele care lipsesc înseamnă nicio decizie', () => expect(parseLedger({})).toEqual(EMPTY));
  it('un rând greșit oprește citirea, cu fișierul și linia lui', () => {
    const broken = (name: string, a: string, b: string) => () => parseLedger({ ...files, [name]: files[name]!.replace(a, b) });
    expect(broken('changes.csv', 'place', 'mutare')).toThrow(/changes\.csv, linia 2.*mutare/);
    expect(broken('changes.csv', first[0]!.to!.date, 'luni')).toThrow(/to_date/);
    expect(broken('changes.csv', 'decision', 'x')).toThrow(/changes\.csv: coloanele/);
    expect(broken('disruptions.csv', 'closure', 'foc')).toThrow(/disruptions\.csv, linia 2.*foc/);
    expect(broken('events.csv', 'auditorium', 'cort')).toThrow(/events\.csv, linia 2.*cort/);
  });
  it('anularea readuce exact orarul dinainte', () => {
    expect(buildState(data, placements, undo(ledger(...first), 'C-001'))).toEqual(start);
    expect(undo(ledger(...first, move), 'C-001').changes).toEqual([move]);
  });
  it('o decizie nu se anulează înaintea celei care pornește din ea', () => {
    expect(() => undo(ledger(move, back), 'C-002')).toThrow(/C-003/);
    expect(undo(ledger(move, back), 'C-003').changes).toEqual([move]);
    expect(() => undo(ledger(move), 'C-009')).toThrow(/nu există/);
  });
  it('o schimbare pornește din locul de acum al perechii', () => {
    expect(() => buildState(data, placements, ledger(back))).toThrow(/nu mai este în locul/);
    expect(() => buildState(data, placements, ledger({ ...move, pair: 'A-099-1@2026-09-01' }))).toThrow(/nu există/);
    expect(() => buildState(data, placements, ledger({ ...move, kind: 'closed' }))).toThrow(/nu se potrivesc/);
  });
});

describe('verificatorul schimbărilor găsește fiecare încălcare', () => {
  const room = (id: string, to: Partial<NonNullable<Change['to']>>, more: Partial<Change> = {}): Change => {
    const p = pairs.find((x) => x.id === id)!;
    return { line: 2, decision: 'C-001', kind: 'room', pair: id, from: p.spot, to: { ...p.spot!, ...to } as Change['to'], reason: '', ...more };
  };
  const ok = recovery('2026-10-17', 1, 'S-1');
  const other = pairs.find((p) => p.id.startsWith('A-004-1@'))!.id;
  const codes = (list: Change[], d = data) => verifyChanges(d, placements, ledger(...list)).issues.map((i) => i.code);
  it('o recuperare bună nu are probleme', () => expect(codes([ok])).toEqual([]));

  const cases: [string, string, Change[]][] = [
    ['serie necunoscută', 'PAIR', [{ ...ok, pair: 'A-099-1@2026-10-14' }]],
    ['pornire din alt loc', 'STALE', [room(other, {}, { from: { date: '2026-09-03', period: 7, room: 'S-1' } })]],
    ['pereche care nu s-a pierdut', 'NOT_LOST', [{ ...ok, pair: 'A-006-1@2026-10-13' }]],
    ['recuperată de două ori', 'STALE', [ok, { ...ok, line: 3, to: { ...ok.to!, period: 3 } }]],
    ['înaintea zilei pierdute', 'BEFORE', [recovery('2026-09-12', 1, 'S-1')]],
    ['ora schimbată fără acord', 'TIME', [room(other, { period: 6 })]],
    ['duminica', 'DAY', [recovery('2026-10-18', 1, 'S-1')]],
    ['după sfârșitul semestrului', 'DAY', [recovery('2027-01-04', 1, 'S-1')]],
    ['în afara programului', 'PERIOD', [recovery('2026-10-17', 8, 'S-1')]],
    ['sală inexistentă', 'ROOM', [recovery('2026-10-17', 1, 'S-9')]],
    ['tip de sală greșit', 'ROOM_TYPE', [recovery('2026-10-17', 1, 'L-1')]],
    ['profesor indisponibil', 'UNAVAILABLE', [recovery('2026-10-16', 1, 'S-1')]],
  ];
  for (const [name, code, list] of cases) it(name, () => expect(codes(list)).toContain(code));

  it('sâmbăta nu este permisă dacă opțiunea este „nu”', () => expect(codes([ok], { ...data, saturdays: [] })).toEqual(['DAY']));
  it('suprapunerea cu o pereche existentă, cu linia schimbării', () => {
    const busy = pairs.find((p) => p.spot?.room === 'S-1' && p.date > '2026-10-15' && p.assignment !== 'A-006')!.spot!;
    const r = verifyChanges(data, placements, ledger(recovery(busy.date, busy.period, 'S-1')));
    expect(r.issues.map((i) => i.code)).toContain('ROOM_CLASH');
  });
  it('limita pe zi se aplică și recuperărilor', () => {
    // marți, abc261 are deja trei perechi
    const d = structuredClone(data);
    d.options.maxPairsPerDay = 3;
    expect(codes([recovery('2026-10-20', 4, 'S-1')])).toEqual([]);
    expect(codes([recovery('2026-10-20', 4, 'S-1')], d)).toEqual(['DAY_LIMIT', 'DAY_LIMIT']);
  });
  it('a doua pereche a aceleiași activități, în aceeași zi: doar consecutivă și în aceeași sală', () => {
    const wednesday = (period: number, room: string) => codes([recovery('2026-10-21', period, room)]);
    expect(wednesday(2, 'S-1')).toEqual([]);
    expect(wednesday(3, 'S-1')).toEqual(['BLOCK_SPLIT']);
    expect(wednesday(2, 'S-2')).toContain('BLOCK_ROOM');
    const r = new Recoveries(start).options(lostPair);
    expect(r.weekdays.filter((o) => o.spot.date === '2026-10-21').map((o) => [o.spot.period, o.spot.room])).toEqual([[2, 'S-1']]);
  });
  it('un orar de bază greșit este raportat ca atare', () => {
    const bad: Placement[] = placements.slice(1);
    expect(verifyChanges(data, bad, EMPTY).issues[0]!.code).toBe('MISSING');
  });
});
