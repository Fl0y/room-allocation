// Recuperarea perechilor pierdute (info_pack/specs/04-adaptarea.md, partea A).
//   <folderul datelor>/synthetic/semester/ (datele, timetable.csv, changes.csv) → propunerile de recuperare
//   raportul: <folderul datelor>/synthetic/reports/recoveries.html și recoveries.json
// Rulare: npm run semester:recover                                       lista și propunerile (nu modifică orarul)
//         npm run semester:recover -- --accept <perechea>=<data>/<nr>    acceptă un loc (oricare din cele posibile)
//         npm run semester:recover -- --undo C-001                       anulează o decizie
//         --from 2026-10-01 = nu se propune și nu se acceptă nimic înaintea acestei date
// timetable.csv nu se modifică niciodată; deciziile se scriu în changes.csv. Codul de ieșire este 1 la eroare.

import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { dataRoot, reportsDir } from '../src/data/io.ts';
import { weekdayOf } from '../src/semester/calendar.ts';
import { applyChanges, basePairs, undo } from '../src/semester/days.ts';
import { CHANGES_FILE, serializeChanges, TIMETABLE_FILE } from '../src/semester/format.ts';
import { readSemester, writeSemester } from '../src/semester/io.ts';
import { parseChanges, parseTimetable } from '../src/semester/read.ts';
import { acceptOption, bestPerDay, Recoveries, recoverAll, type Option, type Recovery } from '../src/semester/recover.ts';
import { WEEKDAYS, type Change, type Pair } from '../src/semester/types.ts';
import { verifyChanges } from '../src/semester/verify-changes.ts';
import { esc, page, table } from './report-html.ts';

const ACTIVITY = { lecture: 'curs', seminar: 'seminar', lab: 'laborator', sport: 'sport' } as const;
const dayName = (date: string) => WEEKDAYS[weekdayOf(date) - 1] ?? 'sâmbătă';
const sum = (m: Map<string, number>) => [...m.values()].reduce((x, y) => x + y, 0);
const signed = (n: number) => (n > 0 ? `+${n}` : String(n));

function main() {
  const { values } = parseArgs({ options: { from: { type: 'string', default: '' }, accept: { type: 'string' }, undo: { type: 'string' } } });
  if (values.from && !/^\d{4}-\d{2}-\d{2}$/.test(values.from)) throw new Error('--from trebuie să fie o dată, de exemplu 2026-10-01');
  if (values.accept && values.undo) throw new Error('--accept și --undo se folosesc pe rând');
  const dir = join(dataRoot(), 'synthetic', 'semester');
  const d = readSemester(dir);
  const path = join(dir, TIMETABLE_FILE);
  if (!existsSync(path)) throw new Error('orarul nu există; îl produce `npm run semester:plan`');
  const text = readFileSync(path, 'utf8');
  const sha = createHash('sha256').update(text).digest('hex');
  const { placements, issues } = parseTimetable(text);
  let changes: Change[] = [];
  if (existsSync(join(dir, CHANGES_FILE))) {
    changes = parseChanges(readFileSync(join(dir, CHANGES_FILE), 'utf8'));
    const made = JSON.parse(readFileSync(join(dir, 'changes.json'), 'utf8')) as { timetableSha256: string };
    if (made.timetableSha256 !== sha)
      throw new Error(`schimbările din ${CHANGES_FILE} au fost făcute pentru alt orar, deci nu se aplică. Puneți la loc orarul vechi sau mutați ${CHANGES_FILE} și changes.json din ${dir}`);
  }
  const verify = (list: readonly Change[]) => {
    const r = verifyChanges(d, placements, list);
    const all = [...issues, ...r.issues];
    if (all.length) throw new Error(`orarul are ${all.length} probleme; prima: ${all[0]!.code} — ${all[0]!.message}`);
    return r;
  };
  verify(changes);
  const base = basePairs(d, placements);
  const course = new Map(d.courses.map((c) => [c.id, c.name]));
  const assignment = new Map(d.assignments.map((a) => [a.id, a]));
  const name = (p: Pair) => { const a = assignment.get(p.assignment)!; return `${course.get(a.course)}, ${ACTIVITY[a.activity]}`; };

  if (values.accept !== undefined) {
    const m = /^(.+)=(\d{4}-\d{2}-\d{2})\/(\d+)$/.exec(values.accept);
    if (!m) throw new Error('--accept are forma <perechea>=<data>/<numărul perechii>, de exemplu A-001-1@2026-08-31=2026-09-12/1');
    const now = applyChanges(base, changes);
    const pair = now.find((p) => p.id === m[1]);
    if (!pair?.lost) throw new Error(`${m[1]} nu este o pereche pierdută`);
    if (pair.spot) throw new Error(`${m[1]} este deja recuperată, pe ${pair.spot.date}`);
    const r = new Recoveries(d, now, values.from).options(pair);
    const option = [...r.weekdays, ...r.saturdays].find((o) => o.spot.date === m[2] && o.spot.period === Number(m[3]));
    if (!option) throw new Error(`${m[1]} nu se poate pune pe ${m[2]}, perechea ${m[3]}: ziua nu este permisă, grupa sau profesorul nu sunt liberi ori nu există sală`);
    changes = [...changes, ...acceptOption(changes, pair, option)];
  }
  if (values.undo !== undefined) changes = undo(base, changes, values.undo);
  const checked = verify(changes);
  if (values.accept !== undefined || values.undo !== undefined) {
    writeSemester(dir, [[CHANGES_FILE, serializeChanges(changes)], ['changes.json', `${JSON.stringify({ timetableSha256: sha }, null, 2)}\n`]]);
    console.log(values.undo ? `Decizia ${values.undo} a fost anulată.` : `Acceptat: ${values.accept} (decizia ${changes.at(-1)!.decision}).`);
  }

  const now = applyChanges(base, changes);
  const open = new Recoveries(d, now, values.from).list();
  const previews = open.length ? (['weekdays', 'saturdays'] as const).map((prefer) => {
    const r = recoverAll(d, now, changes, prefer, values.from);
    return { prefer, ...r, windows: sum(verify([...changes, ...r.added]).windows) };
  }) : [];
  const windows = sum(checked.windows);
  const top = (r: Recovery) => [...bestPerDay(r.weekdays, 3), ...bestPerDay(r.saturdays, 2)];
  const place = (o: Option) => `${dayName(o.spot.date)}, ${o.spot.date}, perechea ${o.spot.period}, sala ${o.spot.room}`;
  const effect = (o: Option) => [
    o.windows ? `ferestre ${signed(o.windows)}` : 'fără ferestre noi',
    o.alone.length ? `singura pereche a zilei pentru ${o.alone.length === 1 ? o.alone[0] : `${o.alone.length} grupe/subgrupe`}` : '',
    o.moves.length ? o.moves.length === 1 ? 'altă pereche își schimbă sala' : `alte ${o.moves.length} perechi își schimbă sala` : '',
  ].filter(Boolean).join('; ');
  const total = d.assignments.reduce((n, a) => n + a.pairs, 0);

  console.log(`Ținute: ${checked.held} din ${total} de perechi; de recuperat: ${open.length}; ferestrele studenților pe semestru: ${windows}.`);
  for (const r of open) {
    console.log(`\n${r.pair.id} — ${name(r.pair)}, ${assignment.get(r.pair.assignment)!.units.join(', ')}; pierdută: ${r.pair.lost}`);
    console.log(`  locuri posibile: ${r.weekdays.length} în zile lucrătoare, ${r.saturdays.length} sâmbăta`);
    if (!r.weekdays.length && !r.saturdays.length) console.log('  ATENȚIE: nu mai are niciun loc posibil');
    for (const o of top(r)) console.log(`  ${o.spot.date}/${o.spot.period}  ${place(o)} — ${effect(o)}`);
  }
  if (open.length) console.log(`\nPentru a accepta: npm run semester:recover -- --accept ${open[0]!.pair.id}=<data>/<perechea>`);

  const decisions = [...Map.groupBy(changes, (c) => c.decision)];
  const body = `<h1>Recuperarea perechilor pierdute</h1>
<p><strong>${checked.held} din ${total} de perechi ținute</strong> · ${open.length} de recuperat · ${windows} ferestre ale studenților pe semestru · orarul cu schimbări este corect</p>
${open.length ? `<h2>Dacă se acceptă mereu prima propunere</h2>
${table(['Se aleg întâi', 'Zile folosite', 'Ferestre pe semestru', 'Rămân nerecuperate'], previews.map((p) => [p.prefer === 'weekdays' ? 'zilele lucrătoare' : 'sâmbetele', [...new Set(p.chosen.map((c) => c.option.spot.date))].sort().map((x) => `${dayName(x)} ${x}`).join('<br>'), p.windows, p.stuck.length]), [false, false, true, true])}
<p class="muted">Doar o previzualizare: nimic nu se scrie până când nu acceptați un loc.</p>` : ''}
<h2>De recuperat</h2>
${open.map((r) => `<h3>${esc(name(r.pair))}</h3>
<p><code>${esc(r.pair.id)}</code> · ${esc(assignment.get(r.pair.assignment)!.units.join(', '))} · ${assignment.get(r.pair.assignment)!.students} studenți · ${esc(assignment.get(r.pair.assignment)!.teachers.join(', '))}<br>Pierdută ${dayName(r.pair.date)}, ${r.pair.date}: ${esc(r.pair.lost!)}. Locuri posibile: ${r.weekdays.length} în zile lucrătoare, ${r.saturdays.length} sâmbăta.</p>
${table(['Data/perechea', 'Ziua', 'Sala', 'Efectul'], top(r).map((o) => [`<code>${o.spot.date}/${o.spot.period}</code>`, dayName(o.spot.date), esc(o.spot.room), esc(effect(o))]))}`).join('\n') || '<p>Nicio pereche: toate au un loc.</p>'}
${open.length ? '<p>Pentru a accepta un loc: <code>npm run semester:recover -- --accept &lt;perechea&gt;=&lt;data&gt;/&lt;perechea zilei&gt;</code></p>' : ''}
<h2>Decizii luate</h2>
${decisions.length ? table(['Decizia', 'Perechea', 'Din', 'În', 'Motivul'], decisions.flatMap(([id, list]) => list.map((c) => [esc(id), esc(`${name(now.find((p) => p.id === c.pair)!)} (${c.pair})`), c.from ? `${c.from.date}/${c.from.period}, ${esc(c.from.room)}` : '—', `${dayName(c.to.date)}, ${c.to.date}/${c.to.period}, ${esc(c.to.room)}`, esc(c.reason)]))) : '<p>Niciuna.</p>'}`;
  const reports = reportsDir('synthetic');
  mkdirSync(reports, { recursive: true });
  writeFileSync(join(reports, 'recoveries.html'), page('Recuperarea perechilor pierdute', body));
  writeFileSync(join(reports, 'recoveries.json'), `${JSON.stringify({
    held: checked.held, pairs: total, toRecover: open.length, windows,
    previews: previews.map((p) => ({ prefer: p.prefer, windows: p.windows, stuck: p.stuck.length, chosen: p.chosen.map((c) => ({ pair: c.pair.id, ...c.option.spot, windows: c.option.windows, alone: c.option.alone.length, moves: c.option.moves.length })) })),
    open: open.map((r) => ({ pair: r.pair.id, weekdays: r.weekdays.length, saturdays: r.saturdays.length })), changes: changes.map(({ line: _, ...c }) => c),
  }, null, 2)}\n`);
  console.log(`Raport: ${join(reports, 'recoveries.html')}`);
}

try {
  main();
} catch (e) {
  console.error(`Recuperările nu s-au schimbat. ${(e as Error).message}`);
  process.exitCode = 1;
}
