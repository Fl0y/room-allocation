// Etapa 3 (info_pack/specs/03-planificatorul.md, §8): planificatorul întreg, cu solverul în container.

import { execFile } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { beforeAll, describe, expect, it } from 'vitest';
import { buildCalendar } from '../../src/semester/calendar.ts';
import { serializeSemester } from '../../src/semester/format.ts';
import { importFaculty } from '../../src/semester/import.ts';
import { readWorkbook, writeSemester } from '../../src/semester/io.ts';
import { acceptPlan, CRITERIA, selectFluxes, type Plan } from '../../src/semester/plan.ts';
import { buildSeries } from '../../src/semester/series.ts';
import { buildSolver, runSolver } from '../../src/semester/solver.ts';
import type { SemesterAssignment, SemesterData, Weekday } from '../../src/semester/types.ts';
import { bestByExhaustion } from './exhaustive.ts';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const { sheets, source } = await readWorkbook(join(dirname(fileURLToPath(import.meta.url)), '../fixtures/semester/mini.xlsx'));
const mini = importFaculty(sheets).data!;
beforeAll(async () => { await buildSolver(); });

const plan = async (d: SemesterData, seconds = 20): Promise<Plan> => acceptPlan(d, await runSolver(d, { seconds, workers: 2, seed: 1 }));
const values = (p: Plan) => CRITERIA.map((c) => p.metrics[c]);
const LAB = { L1: 20, L2: 20 };

/** Date foarte mici: activitățile ca [profesor, grupe, perechi]; zilele libere ale profesorilor; sălile cu locurile lor. */
function tiny(o: { activities: [teacher: string, units: string[], pairs: number][]; days?: Record<string, number[]>; rooms?: Record<string, number>; periods?: number; max?: number }): SemesterData {
  const teachers = [...new Set(o.activities.map((a) => a[0]))];
  const groups = [...new Set(o.activities.flatMap((a) => a[1]))];
  const assignments = o.activities.map(([t, units, pairs], i): SemesterAssignment => ({
    id: `A-${i + 1}`, course: 'D-001', activity: 'seminar', teachers: [t], units, roomTypes: ['seminar'], minComputers: null, pairs, weeks: 15, students: units.length * 10,
  }));
  return {
    ...mini, options: { ...mini.options, lastPeriod: o.periods ?? 3, maxPairsPerDay: o.max ?? 4 },
    rooms: Object.entries(o.rooms ?? LAB).map(([id, capacity]) => ({ id, type: 'seminar', capacity, computers: 0, projector: true, board: true })),
    units: [{ id: 'f', kind: 'flux', name: 'f' }, ...groups.map((id) => ({ id, kind: 'group' as const, parent: 'f', size: 10, name: id }))],
    teachers: teachers.map((id) => ({ id, unavailable: ([1, 2, 3, 4, 5] as Weekday[]).filter((x) => o.days?.[id] && !o.days[id].includes(x)) })),
    courses: [{ id: 'D-001', name: 'Disciplina' }], assignments, series: buildSeries(assignments), programs: [],
    calendar: buildCalendar('2026-08-31', 15, new Map([['2026-08-31', 'x'], ['2026-10-14', 'x']])),
  };
}

describe('fiecare criteriu: orarul mai bun este cunoscut dinainte', () => {
  it.concurrent('recuperările: între luni și marți se alege marți', async () => {
    const p = await plan(tiny({ activities: [['P', ['g'], 15]], days: { P: [1, 2] } }));
    expect(p.placements[0]!.weekday).toBe(2);
    expect(p.metrics.recoveries).toBe(0);
    expect(p.optimal.recoveries).toBe(true);
  });
  it.concurrent('ferestrele studenților: trei activități în aceeași zi stau una după alta', async () => {
    const p = await plan(tiny({ activities: [['P', ['g'], 15], ['R', ['g'], 15], ['S', ['g'], 15]], days: { P: [2], R: [2], S: [2] }, periods: 7 }));
    const at = p.placements.map((x) => x.period).sort();
    expect(at[2]! - at[0]!).toBe(2);
    expect(values(p)).toEqual([0, 0, 0, 0, 0]);
  });
  it.concurrent('zilele cu o singură pereche: două activități se pun în aceeași zi', async () => {
    const p = await plan(tiny({ activities: [['P', ['g'], 15], ['R', ['g'], 15]], days: { P: [2, 4], R: [2, 5] } }));
    expect(p.placements.map((x) => x.weekday)).toEqual([2, 2]);
  });
  it.concurrent('ferestrele profesorilor: două grupe, una după alta', async () => {
    const p = await plan(tiny({ activities: [['P', ['g'], 15], ['P', ['h'], 15]], days: { P: [2] }, periods: 7 }));
    expect(Math.abs(p.placements[0]!.period - p.placements[1]!.period)).toBe(1);
  });
  it.concurrent('perechile târzii: se evită 6 și 7', async () => {
    const p = await plan(tiny({ activities: [['P', ['g'], 15]], periods: 7 }));
    expect(p.placements[0]!.period).toBeLessThan(6);
  });
  it.concurrent('ordinea criteriilor: o recuperare mai puțin contează mai mult decât o zi cu o singură pereche', async () => {
    const p = await plan(tiny({ activities: [['P', ['g'], 15], ['R', ['g'], 15]], days: { P: [1], R: [1, 2] } }));
    expect(values(p)).toEqual([1, 0, 4, 0, 0]);
  });
});

describe('aceeași valoare optimă ca la căutarea exhaustivă', () => {
  const cases: Record<string, SemesterData> = {
    'două perechi pe săptămână, o singură zi': tiny({ activities: [['P', ['g'], 30], ['R', ['g'], 15]], days: { P: [1], R: [1] } }),
    'pereche impară legată de una săptămânală': tiny({ activities: [['P', ['g'], 23], ['R', ['h'], 22]], days: { P: [2], R: [2] }, rooms: { L1: 20 } }),
    'săli puține, zile strânse': tiny({ activities: [['P', ['g'], 15], ['P', ['h'], 15], ['R', ['g', 'h'], 8], ['S', ['g'], 7]], days: { P: [1, 2], R: [1, 2], S: [2, 3] }, periods: 2, rooms: { L1: 20 } }),
    'săli de mărimi diferite': tiny({ activities: [['P', ['g', 'h'], 15], ['R', ['g'], 15], ['S', ['h'], 22]], days: { P: [1, 3], R: [1, 2], S: [1, 2] }, periods: 3, rooms: { mare: 20, mica: 10 } }),
    'două săli identice, serii legate cu parități diferite': tiny({ activities: [['P', ['g'], 22], ['R', ['h'], 22], ['S', ['k'], 15]], days: { P: [2], R: [2], S: [2] }, periods: 3 }),
    'cel mult două perechi pe zi': tiny({ activities: [['P', ['g'], 15], ['R', ['g'], 15], ['S', ['g'], 22]], days: { P: [1, 2], R: [1, 2], S: [1, 2, 3] }, periods: 3, max: 2 }),
    'serie mai scurtă': tiny({ activities: [['P', ['g'], 10], ['R', ['g'], 25]], days: { P: [1, 3], R: [1, 3] }, periods: 3 }),
    'trei perechi pe săptămână': tiny({ activities: [['P', ['g'], 37], ['R', ['g', 'h'], 8]], days: { P: [1], R: [1] }, periods: 4 }),
  };
  for (const [name, d] of Object.entries(cases))
    it.concurrent(name, async () => {
      const want = bestByExhaustion(d);
      expect(want).toBeDefined();
      const p = await plan(d);
      expect(values(p)).toEqual(want);
      expect(Object.values(p.optimal).every(Boolean)).toBe(true);
    });

  // facultatea mică, cu numai două perechi pe zi: profesorul P-002 trebuie să predea și miercurea
  it.concurrent('facultatea mică: recuperările și ferestrele', async () => {
    const d = { ...mini, options: { ...mini.options, lastPeriod: 2 } };
    const p = await plan(d);
    expect(values(p).slice(0, 2)).toEqual(bestByExhaustion(d, 2));
    expect(p.optimal.recoveries && p.optimal.studentWindows).toBe(true);
  });
});

describe('când nu se obține un orar', () => {
  it.concurrent('nu există: mesaj clar', async () => {
    await expect(plan(tiny({ activities: [['P', ['g'], 45]], days: { P: [2] }, periods: 2 }))).rejects.toThrow(/Nu există niciun orar/);
  });
  it('timpul nu a ajuns: alt mesaj', () => {
    expect(() => acceptPlan(mini, { status: 'timeout', solver: '', placements: [], criteria: [], recoveries: {} })).toThrow(/Nu s-a găsit un orar în timpul dat/);
  });
});

describe('controlul rezultatului solverului', () => {
  const d = tiny({ activities: [['P', ['g'], 15], ['R', ['g'], 15]] });
  const spot = (series: string, weekday: number) => ({ series, weekday, period: 1, parity: 'all' as const, room: 'L1' });
  const response = (weekdays: [number, number], recoveries = {}) => ({ status: 'ok' as const, solver: '', placements: [spot('A-1-1', weekdays[0]), spot('A-2-1', weekdays[1])], criteria: [], recoveries });
  it('un orar greșit este respins', () => expect(() => acceptPlan(d, response([2, 2]))).toThrow(/nu trece verificatorul/));
  it('recuperări numărate diferit: eroare', () => {
    expect(() => acceptPlan(d, response([1, 2]))).toThrow(/diferit perechile de recuperat/);
    expect(acceptPlan(d, response([1, 2], { 'A-1-1': 1 })).metrics.recoveries).toBe(1);
  });
  it('fluxurile alese păstrează întregi cursurile comune', () => {
    const x = selectFluxes(mini, ['xyz-1']);
    expect(x.assignments.map((a) => a.id)).toEqual(['A-001', 'A-003', 'A-004', 'A-005']);
    expect(x.assignments[0]!.units).toContain('abc261');
    expect(() => selectFluxes(mini, ['zzz-1'])).toThrow(/zzz-1/);
  });
});

describe('comanda semester:plan', () => {
  const run = (root: string, ...args: string[]) => new Promise<{ code: number; out: string }>((resolve) => {
    execFile('node', ['scripts/semester-plan.ts', '--seconds', '15', ...args], { cwd: ROOT, env: { ...process.env, RA_DATA_DIR: root } }, (e, out, err) => resolve({ code: e ? Number(e.code) : 0, out: out + err }));
  });

  it('scrie orarul, urma rulării și raportul; o eroare păstrează orarul anterior', async () => {
    const root = mkdtempSync(join(tmpdir(), 'ra-plan-'));
    try {
      const dir = join(root, 'synthetic', 'semester');
      mkdirSync(dirname(dir), { recursive: true });
      writeSemester(dir, serializeSemester(mini, source));
      const partial = await run(root, '--fluxes', 'abc-2');
      expect(partial.code, partial.out).toBe(0);
      expect(existsSync(join(dir, 'timetable.csv'))).toBe(false);

      const full = await run(root);
      expect(full.code, full.out).toBe(0);
      const before = readFileSync(join(dir, 'timetable.csv'), 'utf8');
      expect(before.trim().split('\n')).toHaveLength(1 + mini.series.length);
      expect(JSON.parse(readFileSync(join(dir, 'timetable.json'), 'utf8'))).toMatchObject({ seed: 1, seconds: 15, fluxes: null });
      const html = readFileSync(join(root, 'synthetic/reports/plan.html'), 'utf8');
      for (const id of ['g-abc261/1', 'g-xyz262', 'p-P-004', 's-L-1']) expect(html).toContain(`<h3 id="${id}">`);
      expect(html).toMatch(/class="odd">impar</);

      const manifest = join(dir, 'semester.json');
      writeFileSync(manifest, readFileSync(manifest, 'utf8').replace('"lastPeriod": 7', '"lastPeriod": 1'));
      const failed = await run(root);
      expect(failed.code).toBe(1);
      expect(failed.out).toMatch(/Nu există niciun orar/);
      expect(readFileSync(join(dir, 'timetable.csv'), 'utf8')).toBe(before);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
});
