// Comparația metodelor de reparare după închiderea unei săli (info_pack/specs/04-adaptarea.md, partea C).
// Rulare: npm run semester:compare                        — fiecare sală obișnuită, închisă 2, 4 și 8 săptămâni
//         npm run semester:compare -- --generate 2,3,4,5  — întâi generează orare noi (câte un minut fiecare), cu aceste
//                                                           seed-uri, în synthetic/semester-variants/; cele existente rămân
//         [--weeks 2,4,8] [--from 2026-09-21] [--rooms S-1,S-2]
// Folosește orarul de bază și toate variantele generate; deciziile salvate nu se iau în calcul și nimic din
// synthetic/semester/ nu se schimbă. Raportul: synthetic/reports/compare.html și compare.json. Necesită Docker pornit.

import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { dataRoot, reportsDir } from '../src/data/io.ts';
import { closeRoom } from '../src/semester/adapt.ts';
import { addDays } from '../src/semester/calendar.ts';
import { addRows, buildState, EMPTY, type State } from '../src/semester/days.ts';
import { serializeTimetable, TIMETABLE_FILE } from '../src/semester/format.ts';
import { readSemester } from '../src/semester/io.ts';
import { checkOptimum, emptyRoom, measure, REPAIR_CRITERIA, repairChanges, repairRequest, type Measures, type RepairCriterion } from '../src/semester/optimum.ts';
import { acceptPlan } from '../src/semester/plan.ts';
import { parseTimetable } from '../src/semester/read.ts';
import { placeAll, SECOND_PLACE_WINDOWS } from '../src/semester/recover.ts';
import { buildSolver, runRepair, runSolver } from '../src/semester/solver.ts';
import type { Placement } from '../src/semester/types.ts';
import { page, table } from './report-html.ts';

const PLACES_FIRST: RepairCriterion[] = ['unplaced', 'places', 'moves', 'windows'];
const WINDOWS_FIRST: RepairCriterion[] = ['unplaced', 'moves', 'windows', 'places'];
const METHODS = ['date', 'series', 'second', 'places', 'windows'] as const;
type Method = (typeof METHODS)[number];
const LABEL: Record<Method, string> = {
  date: 'Fiecare dată separat', series: 'Întâi seria întreagă, un loc',
  second: `Al doilea loc, de la ${SECOND_PLACE_WINDOWS} ferestre`,
  places: 'Optimul: cât mai puține locuri noi', windows: 'Optimul: cât mai puține ferestre',
};
/** Câte locuri noi peste minim se permit, la fiecare închidere, în tabelul compromisului. */
const EXTRA = [0, 1, 2, 3, 5];
/** Compromisul se calculează doar la această durată: fiecare limită înseamnă încă o rulare a solverului. */
const TRADEOFF_WEEKS = 4;

interface Case {
  timetable: string; room: string; weeks: number; affected: number; open: number; series: number; others: number;
  /** Optimul la aceeași oră: perechile care rămân fără sală și cele mutate ca să facă loc. */
  hour: { open: number; moves: number };
  methods: Record<Method, Measures>;
  /** Ferestrele minime, cu cel mult `EXTRA[i]` locuri noi peste minim; gol la celelalte durate. */
  tradeoff: number[];
  proven: boolean;
}

const numbers = (name: string, text: string) => text.split(',').map((x) => {
  const n = Number(x);
  if (!Number.isInteger(n) || n < 1) throw new Error(`--${name}: numere întregi, cel puțin 1, separate prin virgulă`);
  return n;
});

async function main() {
  const text = { type: 'string' } as const;
  const { values: v } = parseArgs({ options: { generate: text, weeks: { ...text, default: '2,4,8' }, from: { ...text, default: '2026-09-21' }, rooms: text } });
  const root = join(dataRoot(), 'synthetic');
  const d = readSemester(join(root, 'semester'));
  const variants = join(root, 'semester-variants');
  const weeks = numbers('weeks', v.weeks);
  const rooms = d.rooms.filter((r) => r.type !== 'sport' && (!v.rooms || v.rooms.split(',').includes(r.id))).map((r) => r.id);
  if (!rooms.length) throw new Error('--rooms: nicio sală cunoscută');
  await buildSolver();

  const cores = Math.max(2, Math.min(8, availableParallelism() - 2)); // două nuclee rămân libere
  for (const seed of v.generate ? numbers('generate', v.generate) : []) {
    const path = join(variants, `seed-${seed}.csv`);
    if (existsSync(path)) continue;
    console.log(`Se generează orarul cu seed ${seed} (cel mult 60 de secunde)…`);
    const plan = acceptPlan(d, await runSolver(d, { seconds: 60, workers: cores, seed }));
    mkdirSync(variants, { recursive: true });
    writeFileSync(path, serializeTimetable(plan.placements));
  }

  const files: [string, string][] = [['orarul de bază', join(root, 'semester', TIMETABLE_FILE)]];
  if (existsSync(variants)) for (const f of readdirSync(variants).filter((x) => x.endsWith('.csv')).sort()) files.push([f.replace('.csv', ''), join(variants, f)]);
  const timetables = files.map(([name, path]) => {
    const csv = readFileSync(path, 'utf8');
    const { placements, issues } = parseTimetable(csv);
    if (issues.length) throw new Error(`${path}: ${issues[0]!.message}`);
    return { name, placements, sha256: createHash('sha256').update(csv).digest('hex') };
  });

  const jobs = timetables.flatMap((t) => weeks.flatMap((w) => rooms.map((room) => ({ ...t, weeks: w, room }))));
  console.log(`${jobs.length} închideri: ${timetables.length} orare × ${rooms.length} săli × ${weeks.length} durate…`);
  const cases: Case[] = [];
  let next = 0;
  let solver = '';
  const worker = async () => {
    for (let i = next++; i < jobs.length; i = next++) {
      const j = jobs[i]!;
      const r = await compare(j.placements, j.room, j.weeks, { from: v.from, to: addDays(v.from, 7 * j.weeks - 3), reason: '' })
        .catch((e) => { throw new Error(`${j.name}, sala ${j.room}, ${j.weeks} săptămâni: ${(e as Error).message}`); });
      solver = r.solver;
      cases[i] = { timetable: j.name, room: j.room, weeks: j.weeks, ...r.result };
    }
  };
  // la prima eroare, celelalte nu mai încep nimic
  await Promise.all(Array.from({ length: cores }, () => worker().catch((e) => { next = jobs.length; throw e; })));

  async function compare(placements: Placement[], room: string, length: number, period: { from: string; to: string; reason: string }) {
    const start = buildState(d, placements, EMPTY);
    const closed = closeRoom(start, room, period);
    const before = addRows(d, placements, EMPTY, closed.rows);
    const options = { seconds: 60, seed: 1 };
    let proven = true;
    let name = '';
    const optimum = async (from: State, criteria: RepairCriterion[], more: { sameHour?: boolean; maxPlaces?: number } = {}) => {
      const r = await runRepair({ ...repairRequest(from, criteria, more.sameHour), ...options, maxPlaces: more.maxPlaces });
      const m = measure(d, placements, from, addRows(d, placements, from.ledger, { changes: repairChanges(from, r) }));
      checkOptimum(r, m);
      proven &&= r.criteria.every((c) => c.optimal);
      name = r.solver;
      return m;
    };
    const heuristic = (together: boolean, threshold?: number) => measure(d, placements, before, placeAll(d, placements, before, { prefer: 'weekdays', together, threshold, sameWeek: true }).state);
    const hour = await optimum(addRows(d, placements, EMPTY, emptyRoom(start, room, period)), ['unplaced', 'moves'], { sameHour: true });
    const methods = { date: heuristic(false), series: heuristic(true), second: heuristic(true, SECOND_PLACE_WINDOWS), places: await optimum(before, PLACES_FIRST), windows: await optimum(before, WINDOWS_FIRST) };
    const tradeoff: number[] = [];
    // ca la „windows”, cu o limită pentru locurile noi
    for (const extra of length === TRADEOFF_WEEKS ? EXTRA : []) {
      const limit = methods.places.places + extra;
      tradeoff.push(limit >= methods.windows.places ? methods.windows.windows : (await optimum(before, WINDOWS_FIRST, { maxPlaces: limit })).windows);
    }
    if (proven)
      for (const m of ['date', 'series', 'second'] as const)
        for (const [best, order] of [[methods.places, PLACES_FIRST], [methods.windows, WINDOWS_FIRST]] as const) {
          const c = order.find((x) => methods[m][x] !== best[x]);
          if (c && methods[m][c] < best[c]) throw new Error(`${room}: metoda „${LABEL[m]}” este mai bună decât optimul la ${c}`);
        }
    const open = before.pairs.filter((p) => !p.spot && p.lost!.cause === 'closed');
    return { solver: name, result: { affected: closed.affected, open: closed.open, others: closed.others, series: new Set(open.map((p) => p.series)).size, hour: { open: hour.unplaced, moves: hour.moves }, methods, tradeoff, proven } };
  }

  // ── Rezultatele, adunate pe duratele închiderii ──
  const sum = (list: Case[], f: (c: Case) => number) => list.reduce((n, c) => n + f(c), 0);
  const sections = weeks.map((w) => {
    const list = cases.filter((c) => c.weeks === w);
    return {
      weeks: w, closures: list.length, proven: list.filter((c) => c.proven).length,
      affected: sum(list, (c) => c.affected), open: sum(list, (c) => c.open), others: sum(list, (c) => c.others), series: sum(list, (c) => c.series),
      hour: { open: sum(list, (c) => c.hour.open), moves: sum(list, (c) => c.hour.moves) },
      methods: Object.fromEntries(METHODS.map((m) => [m, Object.fromEntries(REPAIR_CRITERIA.map((k) => [k, sum(list, (c) => c.methods[m][k])]))])) as Record<Method, Measures>,
      tradeoff: (w === TRADEOFF_WEEKS ? EXTRA : []).map((extra, i) => ({ extra, windows: sum(list, (c) => c.tradeoff[i]!) })),
      byTimetable: timetables.map((t) => {
        const own = list.filter((c) => c.timetable === t.name);
        return { timetable: t.name, methods: Object.fromEntries(METHODS.map((m) => [m, Object.fromEntries(REPAIR_CRITERIA.map((k) => [k, sum(own, (c) => c.methods[m][k])]))])) as Record<Method, Measures> };
      }),
    };
  });
  const head = ['Metoda', 'Fără loc în săptămâna lor', 'Locuri noi diferite', 'Alte perechi mutate', 'Ferestre în plus'];
  const rows = (m: Record<Method, Measures>) => METHODS.map((k) => [LABEL[k], ...REPAIR_CRITERIA.map((c) => m[k][c])]);
  const numeric = [false, true, true, true, true];
  for (const s of sections) {
    console.log(`\n${s.weeks} săptămâni: ${s.closures} închideri (${s.proven} cu optimul dovedit), ${s.affected} perechi afectate, ${s.open} fără sală la ora lor (minimul posibil: ${s.hour.open}), din ${s.series} serii`);
    for (const r of rows(s.methods)) console.log(`  ${String(r[0]).padEnd(36)}${r.slice(1).map((x) => String(x).padStart(8)).join('')}`);
    if (s.tradeoff.length) console.log(`  ferestre, cu locuri noi peste minim: ${s.tradeoff.map((t) => `+${t.extra} → ${t.windows}`).join(', ')}`);
  }
  const reports = reportsDir('synthetic');
  mkdirSync(reports, { recursive: true });
  const body = `<h1>Repararea orarului după închiderea unei săli</h1>
<p class="muted">${timetables.length} orare · ${rooms.length} săli, închise pe rând din ${v.from} · ${solver}</p>
<p>Toate metodele pornesc din aceeași situație: motorul a păstrat la aceeași oră ce s-a putut. Ele aleg locul celorlalte perechi, în săptămâna lor. Cifrele sunt adunate pe toate închiderile.</p>
${sections.map((s) => `<h2>${s.weeks} săptămâni</h2>
<p>${s.closures} închideri, ${s.proven} cu optimul dovedit. ${s.affected} perechi afectate; ${s.open} fără sală la ora lor (minimul posibil: ${s.hour.open}), din ${s.series} serii.</p>
${table(head, rows(s.methods), numeric)}
${s.tradeoff.length ? `<p>Cele mai puține ferestre, dacă la fiecare închidere se permit câteva locuri noi peste minim:</p>
${table(['Locuri peste minim', 'Ferestre în plus'], s.tradeoff.map((t) => [`+${t.extra}`, t.windows]), [false, true])}` : ''}
${s.byTimetable.map((t) => `<h3>${t.timetable}</h3>${table(head, rows(t.methods), numeric)}`).join('\n')}`).join('\n')}`;
  writeFileSync(join(reports, 'compare.html'), page('Compararea metodelor de reparare', body));
  writeFileSync(join(reports, 'compare.json'), `${JSON.stringify({ from: v.from, solver, timetables: timetables.map(({ name, sha256 }) => ({ name, sha256 })), sections, cases }, null, 2)}\n`);
  console.log(`\nRaport: ${join(reports, 'compare.html')}`);
}

try {
  await main();
} catch (e) {
  console.error(`Comparația nu a fost făcută. ${(e as Error).message}`);
  process.exitCode = 1;
}
