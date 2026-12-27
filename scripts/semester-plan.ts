// Planificatorul (info_pack/specs/03-planificatorul.md): datele semestrului → orarul semestrului.
//   <folderul datelor>/synthetic/semester/ → timetable.csv și timetable.json (urma rulării), în același folder
//   raportul: <folderul datelor>/synthetic/reports/plan.html și plan.json
// Rulare: npm run semester:plan   [-- --seconds 60] [--seed 1] [--fluxes infa-1,cie-1]
// Cu --fluxes se planifică doar acele fluxuri; rezultatul apare numai în raport (plan-partial.html).
// Necesită Docker pornit. Codul de ieșire este 1 dacă nu s-a obținut un orar; cel anterior rămâne neschimbat.

import { createHash } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { dataRoot, reportsDir } from '../src/data/io.ts';
import { serializeTimetable, TIMETABLE_FILE } from '../src/semester/format.ts';
import { readSemester, writeSemester } from '../src/semester/io.ts';
import { acceptPlan, CRITERIA, selectFluxes, type Criterion } from '../src/semester/plan.ts';
import { buildSolver, runSolver } from '../src/semester/solver.ts';
import { esc, page, table } from './report-html.ts';
import { timetableHtml } from './timetable-html.ts';

const LABEL: Record<Criterion, string> = {
  recoveries: 'Perechi de recuperat (pe semestru)', studentWindows: 'Ferestrele studenților', singlePairDays: 'Zile cu o singură pereche',
  teacherWindows: 'Ferestrele profesorilor', latePairs: 'Perechi târzii ale studenților (6 și 7)',
};

async function main() {
  const { values } = parseArgs({ options: { seconds: { type: 'string', default: '60' }, seed: { type: 'string', default: '1' }, fluxes: { type: 'string' } } });
  const number = (name: 'seconds' | 'seed') => {
    const n = Number(values[name]);
    if (!Number.isInteger(n) || n < 1) throw new Error(`--${name} trebuie să fie un număr întreg, cel puțin 1`);
    return n;
  };
  // două nuclee rămân libere, ca să se poată lucra în timpul rulării
  const options = { seconds: number('seconds'), seed: number('seed'), workers: Math.max(1, Math.min(8, availableParallelism() - 2)) };
  const fluxes = values.fluxes?.split(',').map((x) => x.trim()).filter(Boolean);
  const dir = join(dataRoot(), 'synthetic', 'semester');
  const all = readSemester(dir);
  const data = fluxes ? selectFluxes(all, fluxes) : all;

  console.log(`Se planifică ${data.series.length} serii (${data.assignments.length} activități), în cel mult ${options.seconds} de secunde…`);
  await buildSolver();
  const response = await runSolver(data, options);
  const plan = acceptPlan(data, response);

  const windows = [...plan.verified.windows.values()].reduce((n, x) => n + x, 0);
  const trace = {
    dataSha256: createHash('sha256').update(JSON.stringify(data)).digest('hex'), fluxes: fluxes ?? null, solver: response.solver, ...options,
    usedSeconds: response.seconds, firstSeconds: response.firstSeconds,
    criteria: CRITERIA.map((name) => ({ name, value: plan.metrics[name], optimal: plan.optimal[name] })), studentWindowsInSemester: windows,
  };
  if (!fluxes) writeSemester(dir, [[TIMETABLE_FILE, serializeTimetable(plan.placements)], ['timetable.json', `${JSON.stringify(trace, null, 2)}\n`]]);

  const name = fluxes ? 'plan-partial' : 'plan';
  const reports = reportsDir('synthetic');
  mkdirSync(reports, { recursive: true });
  const body = `<h1>Orarul semestrului${fluxes ? `: ${esc(fluxes.join(', '))}` : ''}</h1>
<p class="muted">${esc(all.academicYear)}, toamna · ${data.series.length} serii · ${esc(response.solver)} · ${response.seconds} s · seed ${options.seed}</p>
<p>Orarul a trecut verificatorul: nicio problemă.${fluxes ? ' Este doar pentru fluxurile alese; pentru celelalte grupe apar numai activitățile comune.' : ''}</p>
<h2>Calitatea orarului</h2>
${table(['Criteriul, în ordinea importanței', 'Valoarea', 'Statutul'], CRITERIA.map((c) => [LABEL[c], plan.metrics[c], plan.optimal[c] ? 'optim dovedit' : 'cel mai bun găsit']), [false, true])}
<p class="muted">Ferestrele, zilele și perechile târzii sunt adunate pe o săptămână impară și una pară. Pe tot semestrul, cu zilele libere și cu seriile care se termină mai devreme, studenții au ${windows} ferestre. „Optim dovedit” ține cont de valorile criteriilor dinainte.</p>
${timetableHtml(data, plan.placements)}`;
  writeFileSync(join(reports, `${name}.html`), page('Orarul semestrului', body));
  writeFileSync(join(reports, `${name}.json`), `${JSON.stringify({ ...trace, placements: response.placements }, null, 2)}\n`);

  console.log(`Orarul este corect (${response.seconds} s; primul orar corect după ${response.firstSeconds} s).`);
  for (const c of CRITERIA) console.log(`  ${LABEL[c]}: ${plan.metrics[c]}${plan.optimal[c] ? ' (optim dovedit)' : ''}`);
  console.log(`  Ferestrele studenților pe tot semestrul: ${windows}`);
  console.log(fluxes ? 'Orar parțial: timetable.csv nu s-a schimbat.' : `Scris în: ${join(dir, TIMETABLE_FILE)}`);
  console.log(`Raport: ${join(reports, `${name}.html`)}`);
}

try {
  await main();
} catch (e) {
  console.error(`Orarul nu a fost făcut. ${(e as Error).message}`);
  process.exitCode = 1;
}
