// Orarul semestrului ca tabele (zile × perechi) pentru fiecare grupă, profesor și sală. Tabele simple, pentru
// citit: designul aplicației se discută după etapa 4 (D59).

import { WEEKDAYS, type Placement, type SemesterData } from '../src/semester/types.ts';
import { esc } from './report-html.ts';

const ACTIVITY = { lecture: 'curs', seminar: 'seminar', lab: 'laborator', sport: 'sport', event: 'eveniment' } as const;
const PARITY = { all: '', odd: 'impar', even: 'par' } as const;
const STYLE = `<style>
.tt{table-layout:fixed}.tt th:first-child,.tt td:first-child{width:2.2rem}.tt td{border:1px solid var(--line);height:2.4rem}
.tt .cell+.cell{border-top:1px dashed var(--line);margin-top:.3rem;padding-top:.3rem}.tt small{color:var(--muted);display:block}
.odd,.even{font-size:.75rem;font-weight:600;border-radius:3px;padding:0 .3rem;color:var(--bg)}.odd{background:var(--accent)}.even{background:var(--warn)}
nav a{color:var(--accent);margin-right:.5rem;white-space:nowrap}
</style>`;

export function timetableHtml(d: SemesterData, placements: readonly Placement[]): string {
  const assignment = new Map(d.assignments.map((a) => [a.id, a]));
  const series = new Map(d.series.map((s) => [s.id, s]));
  const course = new Map(d.courses.map((c) => [c.id, c.name]));
  const parent = new Map(d.units.map((u) => [u.id, u.parent]));
  const hasChildren = new Set(d.units.map((u) => u.parent));
  const entries = placements.map((p) => ({ p, a: assignment.get(series.get(p.series)!.assignment)!, s: series.get(p.series)! }));
  type Entry = (typeof entries)[number];
  const within = (id: string | undefined, units: string[]): boolean => id !== undefined && (units.includes(id) || within(parent.get(id), units));
  const periods = Array.from({ length: d.options.lastPeriod - d.options.firstPeriod + 1 }, (_, i) => d.options.firstPeriod + i);

  const cell = ({ p, a, s }: Entry, hide: 'units' | 'teachers' | 'room') => {
    const parts = [
      hide === 'units' ? '' : a.units.join(', '), hide === 'teachers' ? '' : a.teachers.join(', '), hide === 'room' ? '' : p.room,
      p.parity === 'all' && s.pairs < a.weeks ? `doar ${s.pairs} perechi` : '',
    ].filter(Boolean);
    const badge = p.parity === 'all' ? '' : ` <span class="${p.parity}">${PARITY[p.parity]}</span>`;
    return `<div class="cell">${esc(course.get(a.course)!)}, ${ACTIVITY[a.activity]}${badge}<small>${esc(parts.join(' · '))}</small></div>`;
  };
  const grid = (list: Entry[], hide: 'units' | 'teachers' | 'room') => `<table class="tt"><thead><tr><th></th>${WEEKDAYS.map((w) => `<th>${w}</th>`).join('')}</tr></thead><tbody>
${periods.map((n) => `<tr><td>${n}</td>${WEEKDAYS.map((_, i) => `<td>${list.filter((e) => e.p.weekday === i + 1 && e.p.period === n).sort((x, y) => Number(x.p.parity === 'even') - Number(y.p.parity === 'even')).map((e) => cell(e, hide)).join('')}</td>`).join('')}</tr>`).join('\n')}
</tbody></table>`;
  const section = (title: string, prefix: string, ids: string[], pick: (id: string) => Entry[], hide: 'units' | 'teachers' | 'room') => {
    const used = ids.map((id) => ({ id, list: pick(id) })).filter((x) => x.list.length);
    return `<h2>${title}</h2>\n<nav>${used.map((x) => `<a href="#${prefix}-${esc(x.id)}">${esc(x.id)}</a>`).join(' ')}</nav>
${used.map((x) => `<h3 id="${prefix}-${esc(x.id)}">${esc(x.id)}</h3>\n${grid(x.list, hide)}`).join('\n')}`;
  };
  return `${STYLE}
${section('Orarul grupelor', 'g', d.units.filter((u) => !hasChildren.has(u.id)).map((u) => u.id), (id) => entries.filter((e) => within(id, e.a.units)), 'units')}
${section('Orarul profesorilor', 'p', d.teachers.map((t) => t.id), (id) => entries.filter((e) => e.a.teachers.includes(id)), 'teachers')}
${section('Orarul sălilor', 's', d.rooms.map((r) => r.id), (id) => entries.filter((e) => e.p.room === id), 'room')}`;
}
