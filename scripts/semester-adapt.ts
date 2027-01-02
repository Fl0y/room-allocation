// Adaptarea orarului (info_pack/specs/04-adaptarea.md, partea B). timetable.csv nu se modifică; deciziile se scriu în
// <folderul datelor>/synthetic/semester/: changes.csv, disruptions.csv, events.csv.
// Rulare: npm run semester:adapt -- --close S-1 --from 2026-09-21 --to 2026-10-16 [--reason „reparații”]
//         npm run semester:adapt -- --absent P-001 --from 2026-09-21 --to 2026-09-25
//         npm run semester:adapt -- --event „Conferință” --on 2026-10-20/3-6 --length 2 --rooms auditorium --students 40
//                                   [--units infa261,infa262] [--teachers P-001] [--fixed]
//         --dry arată rezultatul fără să scrie nimic
// Perechile rămase fără loc se pun cu npm run semester:recover; tot acolo se anulează o decizie (--undo C-001).

import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { dataRoot } from '../src/data/io.ts';
import { addEvent, closeRoom, teacherAbsent } from '../src/semester/adapt.ts';
import { addRows } from '../src/semester/days.ts';
import { Semester } from '../src/semester/ledger.ts';
import type { Ledger, RoomKind } from '../src/semester/types.ts';

const KINDS: readonly string[] = ['auditorium', 'seminar', 'lab', 'sport'] satisfies RoomKind[];

function main() {
  const text = { type: 'string' } as const;
  const { values: v } = parseArgs({ options: { close: text, absent: text, event: text, from: text, to: text, reason: text, on: text, length: text, rooms: text, students: text, units: text, teachers: text, fixed: { type: 'boolean', default: false }, dry: { type: 'boolean', default: false } } });
  if ([v.close, v.absent, v.event].filter((x) => x !== undefined).length !== 1) throw new Error('alegeți una dintre --close <sala>, --absent <profesorul> sau --event <titlul>');
  const s = new Semester(join(dataRoot(), 'synthetic', 'semester'));
  const date = (name: 'from' | 'to') => { const x = v[name]; if (!x || !/^\d{4}-\d{2}-\d{2}$/.test(x)) throw new Error(`--${name} trebuie să fie o dată, de exemplu 2026-10-01`); return x; };
  const int = (name: string, x: string | undefined) => { const n = Number(x); if (!Number.isInteger(n) || n < 1) throw new Error(`--${name} trebuie să fie un număr întreg, cel puțin 1`); return n; };
  const list = (x: string | undefined) => x?.split(',').map((y) => y.trim()).filter(Boolean) ?? [];
  const finish = (rows: Partial<Ledger>) => {
    const decision = [...rows.disruptions ?? [], ...rows.events ?? []][0]!.decision;
    if (v.dry) s.verify(addRows(s.data, s.placements, s.state.ledger, rows).ledger);
    else s.add(rows);
    console.log(v.dry ? 'Probă: nimic nu a fost scris.' : `Scris ca decizia ${decision}. Anulare: npm run semester:recover -- --undo ${decision}`);
  };

  if (v.event === undefined) {
    const period = { from: date('from'), to: date('to'), reason: v.reason ?? '' };
    if (period.from > period.to) throw new Error('--from este după --to');
    if (v.close !== undefined) {
      const r = closeRoom(s.state, v.close, period);
      console.log(`Sala ${v.close}, închisă ${period.from} – ${period.to}: ${r.affected} perechi afectate.`);
      console.log(`  la aceeași oră, în altă sală: ${r.kept}${r.others ? ` (pentru ele, alte ${r.others} perechi își schimbă sala)` : ''}`);
      console.log(`  fără sală la ora lor: ${r.open}${r.open ? ' — propunerile: npm run semester:recover' : ''}`);
      finish(r.rows);
    } else {
      const rows = teacherAbsent(s.state, v.absent!, period);
      console.log(`${v.absent}, absent ${period.from} – ${period.to}: ${rows.changes.length} perechi trec la recuperări${rows.changes.length ? ' — propunerile: npm run semester:recover' : ''}.`);
      finish(rows);
    }
    return;
  }
  const on = /^(\d{4}-\d{2}-\d{2})\/(\d+)(?:-(\d+))?$/.exec(v.on ?? '');
  if (!on) throw new Error('--on are forma <data>/<perechea> sau <data>/<prima>-<ultima pereche acceptată>, de exemplu 2026-10-20/3-6');
  const roomTypes = list(v.rooms);
  if (!roomTypes.length || !roomTypes.every((x) => KINDS.includes(x))) throw new Error(`--rooms: unul sau mai multe dintre ${KINDS.join(', ')}`);
  const r = addEvent(s.state, {
    title: v.event, date: on[1]!, period: Number(on[2]), latest: on[3] ? Number(on[3]) : undefined, length: int('length', v.length ?? '1'),
    roomTypes: roomTypes as RoomKind[], students: int('students', v.students), units: list(v.units), teachers: list(v.teachers), fixed: v.fixed,
  });
  for (const line of r.explanation) console.log(line);
  if (r.kind === 'accepted') return finish(r.rows);
  console.log(r.alternatives.length ? `Alternative: ${r.alternatives.map((a) => `${a.date}/${a.period} (${a.room})`).join(', ')}` : 'Fără alternative în următoarele zile.');
  throw new Error('evenimentul este refuzat');
}

try {
  main();
} catch (e) {
  console.error(`Orarul nu s-a schimbat: ${(e as Error).message}`);
  process.exitCode = 1;
}
