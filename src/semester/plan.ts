// Planificatorul (specificația etapei 3), partea fără disc și fără Docker: ce fluxuri se planifică, măsurile
// orarului pe săptămânile-tip și acceptarea rezultatului. Modelul propriu-zis este în planner/planner.py.

import type { Placement, SemesterData } from './types.ts';
import { verifyTimetable, type VerifyResult } from './verify.ts';

/** Criteriile unui orar bun, în ordinea importanței (§3). */
export const CRITERIA = ['recoveries', 'studentWindows', 'singlePairDays', 'teacherWindows', 'latePairs'] as const;
export type Criterion = (typeof CRITERIA)[number];
/** Perechile 6 și 7 sunt târzii. */
export const LATE_PERIOD = 6;

export interface PlanOptions { seconds: number; workers: number; seed: number }
export interface PlanResponse {
  status: 'ok' | 'infeasible' | 'timeout';
  solver: string;
  seconds?: number;
  /** După câte secunde a existat primul orar corect. */
  firstSeconds?: number;
  placements: Omit<Placement, 'line'>[];
  /** `optimal` = valoarea este dovedită ca cea mai bună, cu criteriile dinainte păstrate la valorile lor. */
  criteria: { name: Criterion; value: number; optimal: boolean }[];
  recoveries: Record<string, number>;
}
export interface Plan {
  placements: Placement[];
  metrics: Record<Criterion, number>;
  optimal: Record<Criterion, boolean>;
  verified: VerifyResult;
}

/** Doar activitățile la care participă cel puțin o grupă din fluxurile cerute; cursurile comune rămân întregi. */
export function selectFluxes(d: SemesterData, fluxes: readonly string[]): SemesterData {
  const units = new Map(d.units.map((u) => [u.id, u]));
  for (const f of fluxes) if (units.get(f)?.kind !== 'flux') throw new Error(`fluxul „${f}” nu există (există: ${d.units.filter((u) => u.kind === 'flux').map((u) => u.id).join(', ')})`);
  const fluxOf = (id: string): string => { const p = units.get(id)!.parent; return p === undefined ? id : fluxOf(p); };
  const assignments = d.assignments.filter((a) => a.units.some((u) => fluxes.includes(fluxOf(u))));
  const kept = new Set(assignments.map((a) => a.id));
  return { ...d, assignments, series: d.series.filter((s) => kept.has(s.assignment)) };
}

/** Criteriile măsurate pe cele două săptămâni-tip (impară și pară); recuperările, pe tot semestrul. */
export function planMetrics(d: SemesterData, placements: readonly Omit<Placement, 'line'>[], recoveries: number): Record<Criterion, number> {
  const assignment = new Map(d.assignments.map((a) => [a.id, a]));
  const series = new Map(d.series.map((s) => [s.id, s]));
  const children = Map.groupBy(d.units.filter((u) => u.parent !== undefined), (u) => u.parent!);
  const atomsOf = (u: string): string[] => children.get(u)?.flatMap((c) => atomsOf(c.id)) ?? [u];
  const students = new Map<string, Set<number>>();
  const teachers = new Map<string, Set<number>>();
  const add = (m: Map<string, Set<number>>, who: string, p: Omit<Placement, 'line'>, week: string) => {
    const k = `${who}|${p.weekday}|${week}`;
    if (!m.has(k)) m.set(k, new Set());
    m.get(k)!.add(p.period);
  };
  for (const p of placements) {
    const a = assignment.get(series.get(p.series)!.assignment)!;
    for (const week of p.parity === 'all' ? ['odd', 'even'] : [p.parity]) {
      for (const u of new Set(a.units.flatMap(atomsOf))) add(students, u, p, week);
      for (const t of a.teachers) add(teachers, t, p, week);
    }
  }
  const windows = (m: Map<string, Set<number>>) => [...m.values()].reduce((n, s) => n + Math.max(...s) - Math.min(...s) + 1 - s.size, 0);
  const days = [...students.values()];
  return {
    recoveries, studentWindows: windows(students), singlePairDays: days.filter((s) => s.size === 1).length, teacherWindows: windows(teachers),
    latePairs: days.reduce((n, s) => n + [...s].filter((p) => p >= LATE_PERIOD).length, 0),
  };
}

/** Rezultatul solverului trece prin verificator; orice problemă sau diferență la recuperări oprește rularea. */
export function acceptPlan(d: SemesterData, r: PlanResponse): Plan {
  if (r.status === 'infeasible') throw new PlanError('Nu există niciun orar care să respecte toate regulile pentru aceste date.');
  if (r.status === 'timeout') throw new PlanError('Nu s-a găsit un orar în timpul dat; poate exista totuși unul. Încercați cu mai mult timp (--seconds).');
  const placements = r.placements.map((p, i) => ({ line: i + 2, ...p }));
  const verified = verifyTimetable(d, placements);
  if (verified.issues.length) throw new Error(`orarul planificatorului nu trece verificatorul: ${verified.issues.slice(0, 3).map((i) => i.message).join('; ')}`);
  const ours = Object.fromEntries(verified.recoveries.map((x) => [x.series, x.pairs]));
  const same = (a: Record<string, number>, b: Record<string, number>) => Object.keys(a).every((k) => a[k] === b[k]);
  if (!same(ours, r.recoveries) || !same(r.recoveries, ours)) throw new Error('planificatorul și verificatorul au numărat diferit perechile de recuperat');
  const metrics = planMetrics(d, placements, verified.recoveries.reduce((n, x) => n + x.pairs, 0));
  for (const c of r.criteria) if (c.value !== metrics[c.name]) throw new Error(`criteriul ${c.name}: planificatorul a raportat ${c.value}, măsurat ${metrics[c.name]}`);
  return {
    placements, verified, metrics,
    optimal: Object.fromEntries(CRITERIA.map((c) => [c, r.criteria.find((x) => x.name === c)?.optimal ?? false])) as Record<Criterion, boolean>,
  };
}

/** Datele nu au soluție sau timpul nu a ajuns: un mesaj pentru om, nu o defecțiune. */
export class PlanError extends Error {}
