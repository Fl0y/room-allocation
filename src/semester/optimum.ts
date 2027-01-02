// Compararea metodelor de reparare după închiderea unei săli (specificația etapei 4, partea C): fiecare dată separat,
// întâi seria întreagă, optimul solverului (planner/repair.py). Aici sunt cererea către solver, aplicarea
// răspunsului ca decizii obișnuite și măsurile, aceleași pentru toate metodele.

import { nextDecision, type State } from './days.ts';
import { placesPerSeries } from './recover.ts';
import type { Change, Ledger, Placement, SemesterData } from './types.ts';
import { verifyChanges } from './verify-changes.ts';

/**
 * `unplaced` = perechi fără loc în săptămâna lor; `places` = locuri noi diferite (zi, oră, sală), adunate pe serii;
 * `moves` = alte perechi care își schimbă sala; `windows` = ferestrele adăugate studenților.
 */
export const REPAIR_CRITERIA = ['unplaced', 'places', 'moves', 'windows'] as const;
export type RepairCriterion = (typeof REPAIR_CRITERIA)[number];
export type Measures = Record<RepairCriterion, number>;

export interface RepairRequest {
  data: SemesterData;
  open: { id: string; series: string; assignment: string; date: string; period: number }[];
  held: { id: string; assignment: string; date: string; period: number; room: string }[];
  closures: { room: string; from: string; to: string }[];
  sameHour: boolean;
  criteria: RepairCriterion[];
  /** Cel mult atâtea locuri noi diferite: pentru compromisul dintre locuri și ferestre. */
  maxPlaces?: number;
}
export interface RepairResponse {
  solver: string;
  seconds: number;
  /** Doar când solverul nu a găsit nicio soluție în timpul dat. */
  status?: string;
  /** `optimal` = valoarea este dovedită ca cea mai mică, cu criteriile dinainte păstrate la valorile lor. */
  criteria: { name: RepairCriterion; value: number; optimal: boolean }[];
  placed: { pair: string; date: string; period: number; room: string }[];
  moved: { pair: string; room: string }[];
}

/** Perechile rămase fără sală din `state`; cele pierdute din alte motive nu intră. */
export function repairRequest(state: State, criteria: RepairCriterion[], sameHour = false): RepairRequest {
  const from = new Map(state.ledger.changes.filter((c) => c.kind === 'closed').map((c) => [c.pair, c.from!]));
  return {
    data: state.d, criteria, sameHour,
    open: state.pairs.filter((p) => !p.spot && p.lost!.cause === 'closed').map(({ id, series, assignment }) => ({ id, series, assignment, date: from.get(id)!.date, period: from.get(id)!.period })),
    held: state.pairs.flatMap(({ id, assignment, spot }) => (spot ? [{ id, assignment, ...spot }] : [])),
    closures: state.ledger.disruptions.filter((x) => x.kind === 'closure').map((x) => ({ room: x.target, from: x.from, to: x.to })),
  };
}

/** Răspunsul solverului ca schimbări obișnuite, ca să treacă prin același verificator. */
export function repairChanges(state: State, r: RepairResponse): Change[] {
  if (r.status) throw new Error(`solverul nu a găsit o soluție în timpul dat (${r.status})`);
  const spot = new Map(state.pairs.map((p) => [p.id, p.spot]));
  const row = { line: 0, decision: nextDecision(state.ledger), reason: 'optimul solverului' };
  return [
    ...r.placed.map(({ pair, ...to }): Change => ({ ...row, kind: 'place', pair, from: null, to })),
    ...r.moved.map(({ pair, room }): Change => ({ ...row, kind: 'room', pair, from: spot.get(pair)!, to: { ...spot.get(pair)!, room } })),
  ];
}

/** Starea cu toate perechile din sala închisă scoase din orar: de aici pornește optimul la aceeași oră. */
export function emptyRoom(state: State, room: string, p: { from: string; to: string }): Pick<Ledger, 'changes' | 'disruptions'> {
  const decision = nextDecision(state.ledger);
  return {
    disruptions: [{ line: 0, decision, kind: 'closure', target: room, ...p, reason: '' }],
    changes: state.pairs.filter((x) => x.spot?.room === room && x.spot.date >= p.from && x.spot.date <= p.to)
      .map((x) => ({ line: 0, decision, kind: 'closed', pair: x.id, from: x.spot, to: null, reason: `sala ${room} închisă` })),
  };
}

const sum = (m: Map<string, number>) => [...m.values()].reduce((n, x) => n + x, 0);

/** Măsoară drumul de la `before` (după închidere) la `after`; se oprește dacă verificatorul găsește o problemă. */
export function measure(d: SemesterData, placements: readonly Placement[], before: State, after: State): Measures {
  const [x, y] = [before, after].map((s) => verifyChanges(d, placements, s.ledger));
  const issue = [...x!.issues, ...y!.issues][0];
  if (issue) throw new Error(`orarul nu trece verificatorul: ${issue.code} — ${issue.message}`);
  const old = new Map(before.pairs.map((p) => [p.id, p]));
  const changed = after.pairs.filter((p) => p.spot && old.get(p.id)!.spot && p.spot.room !== old.get(p.id)!.spot!.room);
  const placed = after.pairs.flatMap((p) => (p.spot && !old.get(p.id)!.spot ? [{ pair: p, to: p.spot }] : []));
  return {
    unplaced: after.pairs.filter((p) => !p.spot && p.lost!.cause === 'closed').length,
    places: sum(placesPerSeries(placed)), moves: changed.length, windows: sum(y!.windows) - sum(x!.windows),
  };
}

/** Valorile solverului trebuie să fie cele măsurate din orarul rezultat. */
export function checkOptimum(r: RepairResponse, m: Measures): void {
  for (const c of r.criteria) if (c.value !== m[c.name]) throw new Error(`criteriul ${c.name}: solverul a raportat ${c.value}, măsurat ${m[c.name]}`);
}
