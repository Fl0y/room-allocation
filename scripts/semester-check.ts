// Verificarea orarului semestrial (info_pack/specs/02-saptamani-pare-impare.md, §5).
//   <folderul datelor>/synthetic/semester/ (datele și timetable.csv) → conflictele, recuperările, ocuparea
//   raportul: <folderul datelor>/synthetic/reports/timetable.html și timetable.json
// Rulare: npm run semester:check            (sau, cu alt orar: npm run semester:check -- <cale.csv>)
// Codul de ieșire este 1 dacă orarul are cel puțin o problemă sau lipsește.

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { dataRoot, reportsDir } from '../src/data/io.ts';
import { TIMETABLE_FILE } from '../src/semester/format.ts';
import { readSemester } from '../src/semester/io.ts';
import { parseTimetable } from '../src/semester/read.ts';
import { WEEKDAYS } from '../src/semester/types.ts';
import { verifyTimetable } from '../src/semester/verify.ts';
import { bar, esc, page, table } from './report-html.ts';

const dir = join(dataRoot(), 'synthetic', 'semester');
const path = process.argv[2] ? resolve(process.argv[2]) : join(dir, TIMETABLE_FILE);
const stop = (message: string): never => {
  console.error(message);
  process.exit(1);
};
if (!existsSync(path)) stop(`Orarul nu există: ${path}\nÎl va produce planificatorul (etapa 3); un alt orar se dă ca argument.`);
const data = (() => {
  try {
    return readSemester(dir);
  } catch (e) {
    return stop(`Datele semestrului nu se pot citi (${dir}): ${(e as Error).message}`);
  }
})();

const { placements, issues: unread } = parseTimetable(readFileSync(path, 'utf8'));
const r = verifyTimetable(data, placements);
const issues = [...unread, ...r.issues];
const total = data.assignments.reduce((n, a) => n + a.pairs, 0);
const lost = r.recoveries.reduce((n, x) => n + x.pairs, 0);
const windows = [...r.windows.values()].reduce((n, x) => n + x, 0);
const summary = { series: data.series.length, placed: placements.length, pairs: total, held: r.held, toRecover: lost, windows, issues: issues.length };
const slots = data.calendar.filter((d) => d.study).length * (data.options.lastPeriod - data.options.firstPeriod + 1);
const course = new Map(data.courses.map((c) => [c.id, c.name]));
const assignment = new Map(data.assignments.map((a) => [a.id, a]));

const body = `<h1>Orarul semestrului: verificarea</h1>
<p><strong class="${issues.length ? 'error' : ''}">${issues.length ? `${issues.length} probleme` : 'Orarul este corect'}</strong> · ${placements.length} din ${data.series.length} serii citite · ${r.held} din ${total} perechi ținute · ${lost} de recuperat</p>
<h2>Probleme</h2>
${issues.length ? table(['Linia', 'Cod', 'Descriere'], issues.map((i) => [i.line ?? '—', esc(i.code), esc(i.message)]), [true]) : '<p>Nicio problemă.</p>'}
<h2>Perechi de recuperat</h2>
${r.recoveries.length ? table(['Seria', 'Disciplina', 'Grupele', 'Ziua', 'Perechi'], r.recoveries.map((x) => {
    const a = assignment.get(x.assignment)!;
    return [esc(x.series), esc(course.get(a.course)!), esc(a.units.join(', ')), WEEKDAYS[x.weekday - 1]!, x.pairs];
  }), [false, false, false, false, true]) : '<p>Niciuna.</p>'}
<h2>Ocuparea sălilor pe semestru</h2>
${table(['Sala', 'Perechi', 'Ocupare'], [...r.roomPairs].map(([id, n]) => [esc(id), n, bar(n / slots)]), [false, true])}
<h2>Ferestrele grupelor pe semestru</h2>
${table(['Grupa sau subgrupa', 'Ferestre'], [...r.windows].map(([id, n]) => [esc(id), n]), [false, true])}`;

const reports = reportsDir('synthetic');
mkdirSync(reports, { recursive: true });
writeFileSync(join(reports, 'timetable.html'), page('Orarul semestrului: verificarea', body));
writeFileSync(join(reports, 'timetable.json'), `${JSON.stringify({ summary, issues, recoveries: r.recoveries }, null, 2)}\n`);
console.log(`Orarul: ${path}`);
console.log(issues.length ? `Probleme: ${issues.length}` : 'Orarul este corect.');
for (const i of issues.slice(0, 20)) console.log(`  ${i.line ? `linia ${i.line} ` : ''}${i.code} — ${i.message}`);
if (issues.length > 20) console.log(`  … încă ${issues.length - 20}, în raport`);
console.log(`Rezultat: ${JSON.stringify(summary)}`);
console.log(`Raport: ${join(reports, 'timetable.html')}`);
if (issues.length) process.exitCode = 1;
