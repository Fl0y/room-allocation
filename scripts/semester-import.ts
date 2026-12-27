// Etapa 1 (info_pack/specs/01-date-semestru.md): fișierul Excel al facultății → datele semestrului.
//   <folderul datelor>/synthetic/input/facultate-fictiva.xlsx → <folderul datelor>/synthetic/semester/
//   raportul: <folderul datelor>/synthetic/reports/semester.html și semester.json
// Rulare: npm run semester:import            (sau, cu alt fișier: npm run semester:import -- <cale.xlsx>)
// Codul de ieșire este 1 dacă există erori; atunci datele semestrului nu se scriu.

import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import type { Issue } from '../src/data/format.ts';
import { dataRoot, reportsDir } from '../src/data/io.ts';
import { lostDays } from '../src/semester/check.ts';
import { serializeSemester } from '../src/semester/format.ts';
import { importFaculty } from '../src/semester/import.ts';
import { readWorkbook, writeSemester } from '../src/semester/io.ts';
import { roomDemand, weeklyLoads } from '../src/semester/load.ts';
import { WEEKDAYS } from '../src/semester/types.ts';
import { bar, esc, fmt, page, table } from './report-html.ts';

const path = process.argv[2] ? resolve(process.argv[2]) : join(dataRoot(), 'synthetic', 'input', 'facultate-fictiva.xlsx');
const out = join(dataRoot(), 'synthetic', 'semester');
const { sheets, source } = await readWorkbook(path);
const { input, issues, data } = importFaculty(sheets);
const errors = issues.filter((i) => i.severity === 'error').length;
const sorted = [...issues].sort((a, b) => Number(a.severity === 'warning') - Number(b.severity === 'warning'));
const where = (i: Issue) => `${i.file}${i.line ? `, rândul ${i.line}` : ''}`;

let body = `<h1>Datele semestrului</h1>
<p class="muted">${esc(source.file)}${data ? ` · anul de învățământ ${esc(data.academicYear)}, toamna` : ''}</p>
<p><strong>${errors} erori</strong>, ${issues.length - errors} avertismente. ${data ? 'Datele semestrului au fost scrise.' : 'Datele semestrului nu au fost scrise; rezultatul anterior, dacă există, a rămas neschimbat.'}</p>
<h2>Probleme găsite</h2>
${sorted.length ? table(['Gravitate', 'Unde', 'Cod', 'Descriere'], sorted.map((i) => [`<span class="${i.severity}">${i.severity === 'error' ? 'eroare' : 'avertisment'}</span>`, esc(where(i)), esc(i.code), esc(i.message)])) : '<p>Nicio problemă.</p>'}`;
let summary: Record<string, unknown> | undefined;

if (data) {
  const count = (kind: string) => data.units.filter((u) => u.kind === kind).length;
  summary = {
    rooms: data.rooms.length, fluxes: count('flux'), groups: count('group'), subgroups: count('subgroup'),
    students: data.units.reduce((s, u) => s + (u.size ?? 0), 0), teachers: data.teachers.length, courses: data.courses.length,
    assignments: data.assignments.length, pairs: data.assignments.reduce((s, a) => s + a.pairs, 0),
  };
  const LABEL: Record<string, string> = { rooms: 'săli (cu sala de sport)', fluxes: 'fluxuri', groups: 'grupe', subgroups: 'subgrupe', students: 'studenți', teachers: 'profesori', courses: 'discipline', assignments: 'activități', pairs: 'perechi pe semestru' };
  // perioadele în care încărcarea e constantă: se schimbă când un an de studii termină semestrul
  const ends = [...new Set(data.programs.map((p) => p.weeks))].sort((a, b) => a - b);
  const spans = ends.map((end, i) => ({ after: ends[i - 1] ?? 0, label: `săpt. ${(ends[i - 1] ?? 0) + 1}–${end}` }));
  const demand = spans.map((s) => roomDemand(input, input.assignments, s.after).filter((d) => d.over === 0));
  const loads = spans.map((s) => weeklyLoads(input, input.assignments, s.after));
  const loadRows = (keys: string[], pick: 'teachers' | 'units') => keys.map((k) => [esc(k), ...loads.map((l) => fmt(l[pick].get(k) ?? 0))]);
  const atoms = data.units.filter((u) => u.size !== undefined).map((u) => u.id);
  const heads = spans.map((s) => s.label);
  body += `
<h2>Cuprins</h2>
${table(['Element', 'Număr'], Object.entries(summary).map(([k, v]) => [LABEL[k]!, v as number]), [false, true])}
<h2>Săli: perechi cerute pe săptămână</h2>
${table(['Tip', 'Săli', 'Perechi disponibile', ...heads], demand[0]!.map((d, i) => [d.label, d.rooms, d.slots, ...demand.map((x) => `${bar(x[i]!.pairs / x[i]!.slots)} (${fmt(x[i]!.pairs)})`)]), [false, true, true])}
<p class="muted">„Amfiteatre” și „Săli de seminar” numără doar activitățile care nu acceptă alt tip de sală.</p>
<h2>Calendarul</h2>
${table(['An de studii', 'Săptămâni', 'Prima zi', 'Ultima zi', 'Zile de studii'], data.programs.map((p) => [esc(p.unit), p.weeks, p.first, p.last, p.days]), [false, true, false, false, true])}
<h2>Zile pierdute</h2>
${table(['Data', 'Ziua', 'Săptămâna', 'Motivul'], lostDays(input).map((d) => [d.date, WEEKDAYS[d.weekday - 1]!, d.week, esc(d.reason)]), [false, false, true])}
<h2>Profesori: perechi pe săptămână</h2>
${table(['Profesor', ...heads], loadRows(data.teachers.map((t) => t.id), 'teachers'), [false, ...heads.map(() => true)])}
<h2>Grupe: perechi pe săptămână</h2>
${table(['Grupa sau subgrupa', ...heads], loadRows(atoms, 'units'), [false, ...heads.map(() => true)])}`;
  writeSemester(out, serializeSemester(data, source));
}

const reports = reportsDir('synthetic');
mkdirSync(reports, { recursive: true });
writeFileSync(join(reports, 'semester.html'), page('Datele semestrului', body));
writeFileSync(join(reports, 'semester.json'), `${JSON.stringify({ source, summary, issues }, null, 2)}\n`);
console.log(`Fișierul: ${path}`);
console.log(`Erori: ${errors}, avertismente: ${issues.length - errors}`);
for (const i of sorted.slice(0, 20)) console.log(`  [${i.severity === 'error' ? 'eroare' : 'avertisment'}] ${where(i)} ${i.code} — ${i.message}`);
if (sorted.length > 20) console.log(`  … încă ${sorted.length - 20}, în raport`);
if (summary) console.log(`Rezultat: ${JSON.stringify(summary)}`);
console.log(data ? `Scris în: ${out}` : 'Datele semestrului nu au fost scrise.');
console.log(`Raport: ${join(reports, 'semester.html')}`);
if (errors) process.exitCode = 1;
