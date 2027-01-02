// Etapa 4, partea C: optimul reparării după închiderea unei săli (planner/repair.py), față de căutarea exhaustivă și
// față de cele două euristici.

import { execFile } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { beforeAll, describe, expect, it } from 'vitest';
import { closeRoom } from '../../src/semester/adapt.ts';
import { buildCalendar } from '../../src/semester/calendar.ts';
import { convertFaculty } from '../../src/semester/convert.ts';
import { addRows, buildState, EMPTY, type State } from '../../src/semester/days.ts';
import { serializeSemester } from '../../src/semester/format.ts';
import { importFaculty } from '../../src/semester/import.ts';
import { readWorkbook, writeSemester } from '../../src/semester/io.ts';
import { checkOptimum, emptyRoom, measure, REPAIR_CRITERIA, repairChanges, repairRequest, type RepairCriterion, type RepairRequest } from '../../src/semester/optimum.ts';
import { parseTimetable } from '../../src/semester/read.ts';
import { placeAll } from '../../src/semester/recover.ts';
import { buildSolver, runRepair } from '../../src/semester/solver.ts';
import type { SemesterData } from '../../src/semester/types.ts';
import { bestRepair } from './exhaustive-repair.ts';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const fixtures = join(dirname(fileURLToPath(import.meta.url)), '../fixtures/semester');
const { sheets, source } = await readWorkbook(join(fixtures, 'mini.xlsx'));
const mini = convertFaculty(importFaculty(sheets).input);
const csv = readFileSync(join(fixtures, 'mini-timetable.csv'), 'utf8');
const placements = parseTimetable(csv).placements;
beforeAll(async () => { await buildSolver(); });

const WINDOWS_FIRST: RepairCriterion[] = ['unplaced', 'moves', 'windows', 'places'];
const solve = (q: RepairRequest) => runRepair({ ...q, seconds: 30, seed: 1 });

/** Cazuri aleatoare foarte mici, reproductibile: 2–3 perechi fără sală, în 2 săptămâni, peste câteva perechi puse. */
function random(seed: number): RepairRequest {
  let x = seed * 7919 + 1;
  const below = (n: number) => { x = (x * 48271) % 2147483647; return x % n; };
  const groups = ['g', 'h'];
  const lastPeriod = 3;
  const calendar = buildCalendar('2026-08-31', 15, new Map()).filter((c) => c.week >= 2 && c.week <= 3 && c.weekday <= 2);
  const size = { g: 10, h: 10 };
  const activities = Array.from({ length: 5 }, (_, i) => {
    const units = below(3) ? [groups[below(2)]!] : groups;
    return { id: `A-${i}`, course: 'D', activity: 'seminar' as const, teachers: [`P-${below(3)}`], units, roomTypes: ['seminar' as const], minComputers: null, pairs: 15, weeks: 15, students: units.length * 10 };
  });
  const data: SemesterData = {
    ...mini, options: { ...mini.options, firstPeriod: 1, lastPeriod, maxPairsPerDay: 2 + below(2) },
    rooms: ['X', 'L1', 'L2'].map((id, i) => ({ id, type: 'seminar', capacity: i === 2 ? 10 : 20, computers: 0, projector: true, board: true })),
    units: [{ id: 'f', kind: 'flux', name: 'f' }, ...groups.map((id) => ({ id, kind: 'group' as const, parent: 'f', size: size[id as 'g'], name: id }))],
    teachers: [0, 1, 2].map((i) => ({ id: `P-${i}`, unavailable: below(5) ? [] : [1] })), courses: [], assignments: activities, series: [], programs: [], calendar,
  };
  const closures = [{ room: 'X', from: calendar[0]!.date, to: calendar.at(-1)!.date }];
  const held: RepairRequest['held'] = [];
  for (const c of calendar)
    for (let n = 0; n < 2; n++) {
      // doar perechi care respectă regulile, în săli deschise
      const h = { id: `H${held.length}@${c.date}`, assignment: `A-${2 + below(3)}`, date: c.date, period: 1 + below(lastPeriod), room: below(2) ? 'L1' : 'L2' };
      const a = activities.find((y) => y.id === h.assignment)!;
      const clash = held.some((o) => {
        const b = activities.find((y) => y.id === o.assignment)!;
        return o.date === h.date && (o.assignment === h.assignment || (o.period === h.period && (o.room === h.room || a.units.some((u) => b.units.includes(u)) || a.teachers[0] === b.teachers[0])));
      });
      if (!clash && !(h.room === 'L2' && a.students > 10) && !(data.teachers.find((t) => t.id === a.teachers[0])!.unavailable as number[]).includes(c.weekday)) held.push(h);
    }
  const open = [0, 1, 2].map((i) => {
    const c = calendar[(i % 2) * 2 + below(2)]!;
    return { id: `O${i}@${c.date}`, series: i < 2 ? 'S-0' : 'S-1', assignment: i < 2 ? 'A-0' : 'A-1', date: c.date, period: 1 + below(lastPeriod) };
  });
  return { data, open, held, closures, sameHour: seed % 5 === 0, criteria: seed % 2 ? [...REPAIR_CRITERIA] : WINDOWS_FIRST, ...(seed % 4 === 2 ? { maxPlaces: 2 } : {}) };
}

describe('optimul este cel găsit prin căutare exhaustivă', () => {
  for (let seed = 1; seed <= 24; seed++)
    it.concurrent(`cazul ${seed}`, async () => {
      const q = random(seed);
      const r = await solve(q);
      expect(r.status).toBeUndefined();
      expect(r.criteria.every((c) => c.optimal)).toBe(true);
      expect(r.criteria.map((c) => c.value)).toEqual(bestRepair(q));
    });
});

describe('facultatea mică, fiecare sală închisă patru săptămâni', () => {
  const d = mini;
  const start = buildState(d, placements, EMPTY);
  const MONTH = { from: '2026-09-14', to: '2026-10-09', reason: '' };
  const apply = (s: State, changes: State['ledger']['changes']) => addRows(d, placements, s.ledger, { changes });
  for (const room of ['A-1', 'S-1', 'S-2', 'L-1'])
    it.concurrent(`${room}: trece verificatorul; nicio metodă nu este mai bună`, async () => {
      const closed = closeRoom(start, room, MONTH);
      const before = addRows(d, placements, EMPTY, closed.rows);
      const heuristics = [false, true].map((together) => measure(d, placements, before, placeAll(d, placements, before, { prefer: 'weekdays', together, sameWeek: true }).state));
      for (const criteria of [[...REPAIR_CRITERIA], WINDOWS_FIRST]) {
        const r = await solve(repairRequest(before, criteria));
        const m = measure(d, placements, before, apply(before, repairChanges(before, r)));
        checkOptimum(r, m);
        for (const h of heuristics) {
          const c = criteria.find((x) => h[x] !== m[x]);
          if (c) expect(h[c]).toBeGreaterThan(m[c]);
        }
      }
      // la aceeași oră: motorul nu păstrează mai multe perechi decât optimul
      const empty = addRows(d, placements, EMPTY, emptyRoom(start, room, MONTH));
      const hour = await solve(repairRequest(empty, ['unplaced', 'moves'], true));
      const m = measure(d, placements, empty, apply(empty, repairChanges(empty, hour)));
      checkOptimum(hour, m);
      expect(m.unplaced).toBeLessThanOrEqual(closed.open);
    });
});

describe('comanda semester:compare', () => {
  it('scrie raportul și nu schimbă orarul', async () => {
    const root = mkdtempSync(join(tmpdir(), 'ra-compare-'));
    try {
      const dir = join(root, 'synthetic', 'semester');
      mkdirSync(dirname(dir), { recursive: true });
      writeSemester(dir, [...serializeSemester(mini, source), ['timetable.csv', csv]]);
      const run = await new Promise<{ code: number; out: string }>((resolve) => {
        execFile('node', ['scripts/semester-compare.ts', '--weeks', '4', '--rooms', 'S-1,L-1'], { cwd: ROOT, env: { ...process.env, RA_DATA_DIR: root } }, (e, out, err) => resolve({ code: e ? Number(e.code) : 0, out: out + err }));
      });
      expect(run.code, run.out).toBe(0);
      const report = JSON.parse(readFileSync(join(root, 'synthetic/reports/compare.json'), 'utf8'));
      expect(report.cases.map((c: { room: string; proven: boolean }) => [c.room, c.proven]).sort()).toEqual([['L-1', true], ['S-1', true]]);
      expect(report.sections[0].tradeoff).toHaveLength(5);
      expect(readFileSync(join(dir, 'timetable.csv'), 'utf8')).toBe(csv);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
});
