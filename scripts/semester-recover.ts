// Perechile fără loc (info_pack/specs/04-adaptarea.md): pierdute din calendar, din absențe sau din săli închise.
//   <folderul datelor>/synthetic/semester/ (datele, orarul, deciziile) → propunerile
//   raportul: <folderul datelor>/synthetic/reports/recoveries.html și recoveries.json
// Rulare: npm run semester:recover                                       lista și propunerile (nu modifică orarul)
//         npm run semester:recover -- --accept <perechea>=<data>/<nr>    acceptă un loc (oricare din cele posibile)
//         npm run semester:recover -- --accept <seria>=<ziua>/<nr>       același loc pentru perechile rămase fără sală,
//                                                                        de exemplu A-002-1=marți/3
//         npm run semester:recover -- --accept <seria>=<ziua>/<nr>+<ziua>/<nr>   două locuri, ca o singură decizie;
//                                                                        în fiecare săptămână, cel cu mai puține ferestre
//         npm run semester:recover -- --undo C-001                       anulează o decizie
//         --threshold 6 = două locuri sunt propuse primele doar dacă scutesc cel puțin 6 ferestre (implicit 4, D63)
//         --from 2026-10-01 = nu se propune și nu se acceptă nimic înaintea acestei date
// timetable.csv nu se modifică niciodată; deciziile se scriu în changes.csv. Codul de ieșire este 1 la eroare.

import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { dataRoot, reportsDir } from '../src/data/io.ts';
import { weekdayOf } from '../src/semester/calendar.ts';
import { undo } from '../src/semester/days.ts';
import { Semester } from '../src/semester/ledger.ts';
import type { Option } from '../src/semester/places.ts';
import { acceptCommon, acceptOption, bestPerDay, placeAll, Recoveries, SECOND_PLACE_WINDOWS, type Recovery, type SeriesOption, type TwoPlaces, type WeekPlace } from '../src/semester/recover.ts';
import { WEEKDAYS, type Pair, type Spot } from '../src/semester/types.ts';
import { esc, page, table } from './report-html.ts';

const ACTIVITY = { lecture: 'curs', seminar: 'seminar', lab: 'laborator', sport: 'sport', event: 'eveniment' } as const;
const dayName = (date: string) => WEEKDAYS[weekdayOf(date) - 1] ?? 'sâmbătă';
const sum = (m: Map<string, number>) => [...m.values()].reduce((x, y) => x + y, 0);
const signed = (n: number) => (n > 0 ? `+${n}` : String(n));

function main() {
  const { values } = parseArgs({ options: { from: { type: 'string', default: '' }, threshold: { type: 'string', default: String(SECOND_PLACE_WINDOWS) }, accept: { type: 'string' }, undo: { type: 'string' } } });
  if (values.from && !/^\d{4}-\d{2}-\d{2}$/.test(values.from)) throw new Error('--from trebuie să fie o dată, de exemplu 2026-10-01');
  if (!/^[1-9]\d*$/.test(values.threshold)) throw new Error('--threshold trebuie să fie un număr întreg, cel puțin 1');
  const threshold = Number(values.threshold);
  if (values.accept && values.undo) throw new Error('--accept și --undo se folosesc pe rând');
  const s = new Semester(join(dataRoot(), 'synthetic', 'semester'));
  const names = () => {
    const course = new Map(s.state.d.courses.map((c) => [c.id, c.name]));
    const assignment = new Map(s.state.d.assignments.map((a) => [a.id, a]));
    return { assignment, name: (p: Pair) => { const a = assignment.get(p.assignment)!; return `${course.get(a.course)}, ${ACTIVITY[a.activity]}`; } };
  };

  if (values.accept !== undefined) {
    const [, id, first = '', second] = /^(.+)=([^=/+]+\/\d+)(?:\+([^=/+]+\/\d+))?$/.exec(values.accept) ?? [];
    const hour = (text: string) => {
      const [name = '', period] = text.split('/');
      return { weekday: WEEKDAYS.findIndex((w) => w === name.toLowerCase()) + 1, period: Number(period) };
    };
    const now = new Recoveries(s.state, values.from);
    const [day = ''] = first.split('/');
    const one = hour(first);
    const two = second === undefined ? undefined : hour(second);
    if (id && one.weekday && (!two || two.weekday)) {
      const group = now.groups().find((g) => g.series === id);
      if (!group) throw new Error(`seria ${id} nu are cel puțin două perechi rămase fără sală`);
      const option: SeriesOption | undefined = two ? now.twoPlaces(group.pairs, [one, two]) : group.options.find((o) => o.weekday === one.weekday && o.period === one.period);
      if (!option) throw new Error(two ? `seria ${id}: ${first} și ${second} nu sunt două locuri folosite amândouă; încercați unul singur` : `seria ${id} nu încape ${day}, perechea ${one.period}, în cel puțin două săptămâni`);
      s.add({ changes: acceptCommon(s.state.ledger, option) });
      if (option.spots.length < group.pairs.length) console.log(`Atenție: ${two ? 'locurile cuprind' : 'locul cuprinde'} ${option.spots.length} din ${group.pairs.length} perechi; celelalte rămân fără loc.`);
    } else if (id && !two && /^\d{4}-\d{2}-\d{2}$/.test(day)) {
      const pair = s.state.pairs.find((p) => p.id === id);
      if (!pair) throw new Error(`perechea ${id} nu există`);
      if (pair.spot) throw new Error(`${id} are deja un loc, pe ${pair.spot.date}`);
      const r = now.options(pair);
      const option = [...r.weekdays, ...r.saturdays].find((o) => o.spot.date === day && o.spot.period === one.period);
      if (!option) throw new Error(`${id} nu se poate pune pe ${day}, perechea ${one.period}: ziua nu este permisă, grupa sau profesorul nu sunt liberi ori nu există sală`);
      s.add({ changes: acceptOption(s.state.ledger, pair, option) });
    } else throw new Error('--accept are forma <perechea>=<data>/<numărul perechii>, de exemplu A-001-1@2026-08-31=2026-09-12/1, sau <seria>=<ziua>/<numărul perechii>, de exemplu A-002-1=marți/3 sau, cu două locuri, A-002-1=joi/2+marți/5');
    console.log(`Acceptat: ${values.accept} (decizia ${s.state.ledger.changes.at(-1)!.decision}).`);
  }
  if (values.undo !== undefined) {
    s.save(undo(s.state.ledger, values.undo));
    console.log(`Decizia ${values.undo} a fost anulată.`);
  }

  const { d, ledger, pairs } = s.state;
  const { assignment, name } = names();
  const now = new Recoveries(s.state, values.from);
  const groups = now.groups();
  const grouped = new Set(groups.filter((g) => g.options.length).flatMap((g) => g.pairs.map((p) => p.id)));
  const pending = now.pending();
  const open = pending.filter((p) => !grouped.has(p.id)).map((p) => now.options(p));
  const previews = pending.length ? (['weekdays', 'saturdays'] as const).map((prefer) => {
    const r = placeAll(s.data, s.placements, s.state, { prefer, together: true, threshold, from: values.from });
    return { prefer, chosen: r.chosen, stuck: r.stuck, windows: sum(s.verify(r.state.ledger).windows) };
  }) : [];
  const checked = s.checked;
  const windows = sum(checked.windows);
  const top = (r: Recovery) => [...bestPerDay(r.weekdays, 3), ...bestPerDay(r.saturdays, 2)];
  const place = (o: Option) => `${dayName(o.spot.date)}, ${o.spot.date}, perechea ${o.spot.period}, sala ${o.spot.room}`;
  const effect = (o: Option) => [
    o.windows ? `ferestre ${signed(o.windows)}` : 'fără ferestre noi',
    o.alone.length ? `singura pereche a zilei pentru ${o.alone.length === 1 ? o.alone[0] : `${o.alone.length} grupe/subgrupe`}` : '',
    o.moves.length ? o.moves.length === 1 ? 'altă pereche își schimbă sala' : `alte ${o.moves.length} perechi își schimbă sala` : '',
  ].filter(Boolean).join('; ');
  /** Propunerile unei serii: întâi cele ale regulii D63, apoi celelalte locuri unice. */
  const proposals = new Map(groups.map((g) => {
    const best = now.proposals(g, threshold);
    return [g.series, [...best, ...g.options.slice(1, 5 - best.length)]];
  }));
  const placesOf = (o: WeekPlace | TwoPlaces) => ('places' in o ? o.places : [o]);
  const code = (o: WeekPlace | TwoPlaces) => placesOf(o).map((p) => `${WEEKDAYS[p.weekday - 1]}/${p.period}`).join('+');
  const roomsOf = (o: WeekPlace | TwoPlaces) => ('places' in o ? o.places.map((p) => `${p.room} (${p.pairs} ${p.pairs === 1 ? 'pereche' : 'perechi'})`).join(' + ') : o.room);
  const common = (o: SeriesOption, g: { pairs: Pair[] }) => [
    `${o.spots.length} din ${g.pairs.length} perechi`, o.windows ? `ferestre ${signed(o.windows)}` : 'fără ferestre noi', o.alone ? `singura pereche a zilei de ${o.alone} ori` : '',
  ].filter(Boolean).join('; ');
  /** Zilele, pe nume dacă sunt puține; altfel, câte sunt. */
  const days = (list: string[]) => {
    const all = [...new Set(list)].sort();
    return all.length <= 8 ? all.map((x) => `${dayName(x)} ${x}`).join('<br>') : `${all.length} zile, din care ${all.filter((x) => weekdayOf(x) === 6).length} sâmbete`;
  };
  const total = s.data.assignments.reduce((n, a) => n + a.pairs, 0);

  console.log(`Ținute: ${checked.held} din ${total} de perechi; fără loc: ${pending.length}; ferestrele studenților pe semestru: ${windows}.`);
  for (const g of groups.filter((x) => x.options.length)) {
    console.log(`\n${g.series} — ${name(g.pairs[0]!)}, ${assignment.get(g.pairs[0]!.assignment)!.units.join(', ')}; ${g.pairs.length} perechi: ${g.pairs[0]!.lost!.reason}`);
    for (const o of proposals.get(g.series)!) console.log(`  ${code(o)}  sala ${roomsOf(o)} — ${common(o, g)}`);
  }
  for (const r of open) {
    console.log(`\n${r.pair.id} — ${name(r.pair)}, ${assignment.get(r.pair.assignment)!.units.join(', ')}; ${r.pair.lost!.date}: ${r.pair.lost!.reason}`);
    console.log(`  locuri posibile: ${r.weekdays.length} în zile lucrătoare, ${r.saturdays.length} sâmbăta`);
    if (!r.weekdays.length && !r.saturdays.length) console.log('  ATENȚIE: nu mai are niciun loc posibil');
    for (const o of top(r)) console.log(`  ${o.spot.date}/${o.spot.period}  ${place(o)} — ${effect(o)}`);
  }
  if (pending.length) console.log(`\nPentru a accepta: npm run semester:recover -- --accept ${grouped.size ? `${groups.find((g) => g.options.length)!.series}=<ziua>` : `${open[0]!.pair.id}=<data>`}/<perechea>`);

  const spot = (x: Spot | null) => (x ? `${dayName(x.date)}, ${x.date}/${x.period}, ${esc(x.room)}` : 'fără loc');
  const byId = new Map(pairs.map((p) => [p.id, p]));
  const body = `<h1>Perechile fără loc</h1>
<p><strong>${checked.held} din ${total} de perechi ținute</strong> · ${pending.length} fără loc · ${windows} ferestre ale studenților pe semestru · orarul cu deciziile luate este corect</p>
${pending.length ? `<h2>Dacă se acceptă mereu prima propunere</h2>
${table(['Se aleg întâi', 'Zile folosite', 'Ferestre pe semestru', 'Rămân fără loc'], previews.map((p) => [p.prefer === 'weekdays' ? 'zilele lucrătoare' : 'sâmbetele', days(p.chosen.map((c) => c.to.date)), p.windows, p.stuck.length]), [false, false, true, true])}
<p class="muted">Doar o previzualizare: nimic nu se scrie până când nu acceptați un loc.</p>` : ''}
${grouped.size ? `<h2>Un loc nou pentru toată perioada sau două</h2>
<p class="muted">Activitățile rămase fără sală mai multe săptămâni. Un singur loc este mai ușor de reținut. Două locuri apar primele doar dacă scutesc destule ferestre (pragul: ${threshold}) sau cuprind mai multe perechi; în fiecare săptămână se folosește unul dintre ele.</p>
${groups.filter((g) => g.options.length).map((g) => `<h3>${esc(name(g.pairs[0]!))}</h3>
<p><code>${esc(g.series)}</code> · ${esc(assignment.get(g.pairs[0]!.assignment)!.units.join(', '))} · ${g.pairs.length} perechi, ${g.pairs[0]!.date} – ${g.pairs.at(-1)!.date}: ${esc(g.pairs[0]!.lost!.reason)}</p>
${table(['Ziua/perechea', 'Sala', 'Efectul'], proposals.get(g.series)!.map((o) => [`<code>${code(o)}</code>`, esc(roomsOf(o)), esc(common(o, g))]))}`).join('\n')}` : ''}
<h2>${grouped.size ? 'Celelalte perechi' : 'Perechile și propunerile'}</h2>
${open.map((r) => `<h3>${esc(name(r.pair))}</h3>
<p><code>${esc(r.pair.id)}</code> · ${esc(assignment.get(r.pair.assignment)!.units.join(', '))} · ${assignment.get(r.pair.assignment)!.students} studenți · ${esc(assignment.get(r.pair.assignment)!.teachers.join(', '))}<br>Fără loc din ${dayName(r.pair.lost!.date)}, ${r.pair.lost!.date}: ${esc(r.pair.lost!.reason)}. Locuri posibile: ${r.weekdays.length} în zile lucrătoare, ${r.saturdays.length} sâmbăta.</p>
${table(['Data/perechea', 'Ziua', 'Sala', 'Efectul'], top(r).map((o) => [`<code>${o.spot.date}/${o.spot.period}</code>`, dayName(o.spot.date), esc(o.spot.room), esc(effect(o))]))}`).join('\n') || '<p>Nicio pereche.</p>'}
${pending.length ? '<p>Pentru a accepta un loc: <code>npm run semester:recover -- --accept &lt;perechea&gt;=&lt;data&gt;/&lt;perechea zilei&gt;</code>; pentru o serie întreagă: <code>--accept &lt;seria&gt;=&lt;ziua&gt;/&lt;perechea zilei&gt;</code>, cu două locuri: <code>--accept &lt;seria&gt;=joi/2+marți/5</code></p>' : ''}
<h2>Decizii luate</h2>
${ledger.disruptions.length ? table(['Decizia', 'Ce s-a întâmplat', 'Perioada', 'Motivul'], ledger.disruptions.map((x) => [esc(x.decision), `${x.kind === 'closure' ? 'sală închisă' : 'profesor absent'}: ${esc(x.target)}`, `${x.from} – ${x.to}`, esc(x.reason)])) : ''}
${ledger.events.length ? table(['Decizia', 'Evenimentul', 'Când', 'Sala', 'Participanți'], ledger.events.map((e) => [esc(e.decision), esc(e.title), `${e.date}, perechea ${e.period}${e.length > 1 ? `–${e.period + e.length - 1}` : ''}`, esc(e.room), e.students])) : ''}
${ledger.changes.length ? table(['Decizia', 'Perechea', 'Din', 'În', 'Motivul'], ledger.changes.map((c) => [esc(c.decision), esc(`${name(byId.get(c.pair)!)} (${c.pair})`), spot(c.from), spot(c.to), esc(c.reason)])) : ''}
${ledger.disruptions.length + ledger.events.length + ledger.changes.length ? '' : '<p>Niciuna.</p>'}`;
  const reports = reportsDir('synthetic');
  mkdirSync(reports, { recursive: true });
  writeFileSync(join(reports, 'recoveries.html'), page('Perechile fără loc', body));
  writeFileSync(join(reports, 'recoveries.json'), `${JSON.stringify({
    threshold, held: checked.held, pairs: total, pending: pending.length, windows,
    previews: previews.map((p) => ({ prefer: p.prefer, windows: p.windows, stuck: p.stuck.length, chosen: p.chosen.map((c) => ({ pair: c.pair.id, ...c.to, moves: c.moves })) })),
    open: open.map((r) => ({ pair: r.pair.id, weekdays: r.weekdays.length, saturdays: r.saturdays.length })), groups: groups.map((g) => ({ series: g.series, pairs: g.pairs.length, best: g.options[0]?.spots.length ?? 0, proposals: proposals.get(g.series)!.map((o) => ({ places: code(o), pairs: o.spots.length, windows: o.windows })) })),
  }, null, 2)}\n`);
  console.log(`Raport: ${join(reports, 'recoveries.html')}`);
}

try {
  main();
} catch (e) {
  console.error(`Orarul nu s-a schimbat: ${(e as Error).message}`);
  process.exitCode = 1;
}
