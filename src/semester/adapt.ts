// Adaptarea orarului (specificația etapei 4, partea B; D62): o sală se închide, un profesor lipsește, apare un
// eveniment. Ce se poate face fără acordul omului se face aici: altă sală la aceeași oră. Restul rămâne fără loc și
// trece la propuneri (recover.ts). Alegerea sălilor o face motorul (src/engine/, neschimbat).

import { allocate } from '../engine/allocate.ts';
import { repairClosure } from '../engine/repair.ts';
import { compareKeys } from '../engine/score.ts';
import { buildUnitIndex, sizeOf } from '../engine/units.ts';
import { eventAssignment, nextDecision, type State } from './days.ts';
import { MAX_MOVES, Places, type Option } from './places.ts';
import type { Change, Disruption, EventRow, Ledger, Spot } from './types.ts';

export interface ClosureResult {
  rows: Pick<Ledger, 'changes' | 'disruptions'>;
  affected: number;
  /** Perechile din sala închisă care și-au păstrat ora, în altă sală. */
  kept: number;
  /** Alte perechi care și-au schimbat sala ca să facă loc. */
  others: number;
  /** Perechile rămase fără sală la ora lor. */
  open: number;
}

type Period = { from: string; to: string; reason: string };

export function closeRoom(state: State, room: string, p: Period): ClosureResult {
  const places = new Places(state);
  if (!state.d.rooms.some((r) => r.id === room)) throw new Error(`sala „${room}” nu există`);
  const decision = nextDecision(state.ledger);
  const before = new Map(state.pairs.filter((x) => x.spot && x.spot.date >= p.from && x.spot.date <= p.to).map((x) => [x.id, x.spot!]));
  const inside = [...before].filter(([, s]) => s.room === room).map(([id]) => id);
  const after = new Map<string, Spot | null>(before);

  // zi cu zi, motorul caută altă sală la aceeași oră, cu cel mult două mutări
  for (const date of new Set(inside.map((id) => before.get(id)!.date))) {
    const day = { bookings: places.bookings(date), closures: places.closures };
    const r = repairClosure({ ...places.instance }, day, { roomId: room, from: p.from, to: p.to, reason: 'other' }, { maxMoves: MAX_MOVES, alternatives: 0, split: false, verify: false });
    if (r.violations.length) throw new Error(`eroare internă: ${r.violations[0]!.message}`);
    for (const b of r.state.bookings) for (const id of b.id.split('+')) after.set(id, { ...before.get(id)!, room: b.roomId });
    for (const u of r.unresolved) for (const id of u.booking.id.split('+')) after.set(id, null);
  }
  sameRoomEveryWeek(places, inside, before, after, { roomId: room, ...p });

  const changes = [...before].flatMap(([pair, from]): Change[] => {
    const to = after.get(pair)!;
    if (to?.room === from.room) return [];
    const own = from.room === room;
    return [{ line: 0, decision, kind: to ? 'room' : 'closed', pair, from, to, reason: own ? `sala ${room} închisă${p.reason ? `: ${p.reason}` : ''}` : `face loc (sala ${room} închisă)` }];
  });
  const kept = inside.filter((id) => after.get(id)).length;
  return {
    rows: { changes, disruptions: [{ line: 0, decision, kind: 'closure', target: room, ...p }] },
    affected: inside.length, kept, others: changes.filter((c) => c.from!.room !== room).length, open: inside.length - kept,
  };
}

/** Motorul alege sala zi cu zi; dacă o serie a primit săli diferite și una singură este liberă mereu, o primește pe aceea. */
function sameRoomEveryWeek(places: Places, inside: string[], before: Map<string, Spot>, after: Map<string, Spot | null>, closure: { roomId: string; from: string; to: string }): void {
  const pair = new Map(places.pairs.map((p) => [p.id, p]));
  const taken = new Map<string, string>();
  for (const [id, s] of after) if (s) taken.set(`${s.date}|${s.period}|${s.room}`, id);
  // perechile aceleiași activități din aceeași zi se mută împreună
  const key = (id: string) => inside.filter((x) => pair.get(x)!.assignment === pair.get(id)!.assignment && before.get(x)!.date === before.get(id)!.date).map((x) => pair.get(x)!.series).sort().join('+');
  for (const list of Map.groupBy(inside.filter((id) => after.get(id)), key).values()) {
    if (new Set(list.map((id) => after.get(id)!.room)).size < 2) continue;
    const own = new Set(list);
    const a = places.assignment(pair.get(list[0]!)!.assignment);
    // ordinea potrivirii nu depinde de zi; o dată fără rezervări dă toate sălile potrivite
    const room = places.freeRooms(a, '', 0).find((r) => r.id !== closure.roomId && list.every((id) => {
      const s = after.get(id)!;
      const other = taken.get(`${s.date}|${s.period}|${r.id}`);
      return (!other || own.has(other)) && !places.closures.some((c) => c.roomId === r.id && c.from <= s.date && s.date <= c.to);
    }));
    if (!room) continue;
    for (const id of list) { const s = after.get(id)!; taken.delete(`${s.date}|${s.period}|${s.room}`); }
    for (const id of list) { const s = { ...after.get(id)!, room: room.id }; after.set(id, s); taken.set(`${s.date}|${s.period}|${s.room}`, id); }
  }
}

/** Perechile profesorului din perioada absenței rămân fără loc și trec la recuperări. */
export function teacherAbsent(state: State, teacher: string, p: Period): Pick<Ledger, 'changes' | 'disruptions'> {
  if (!state.d.teachers.some((t) => t.id === teacher)) throw new Error(`profesorul „${teacher}” nu există`);
  const decision = nextDecision(state.ledger);
  const teaches = new Set(state.d.assignments.filter((a) => a.teachers.includes(teacher)).map((a) => a.id));
  const disruption: Disruption = { line: 0, decision, kind: 'absence', target: teacher, ...p };
  return {
    disruptions: [disruption],
    changes: state.pairs.filter((x) => x.spot && teaches.has(x.assignment) && x.spot.date >= p.from && x.spot.date <= p.to)
      .map((x) => ({ line: 0, decision, kind: 'absent', pair: x.id, from: x.spot, to: null, reason: `${teacher} absent${p.reason ? `: ${p.reason}` : ''}` })),
  };
}

export type EventRequest = Omit<EventRow, 'line' | 'decision' | 'room'> & { /** Ultima pereche acceptată; motorul alege ora din interval (D29). */ latest?: number };
export type EventResult =
  | { kind: 'accepted'; rows: Pick<Ledger, 'changes' | 'events'>; explanation: string[] }
  | { kind: 'rejected'; explanation: string[]; alternatives: Spot[] };

/** Un eveniment nou: se acceptă sau se refuză cu motive și cu alternative, care nu se aplică singure (D18). */
export function addEvent(state: State, e: EventRequest): EventResult {
  const { d } = state;
  for (const u of e.units) if (!d.units.some((x) => x.id === u)) throw new Error(`grupa „${u}” nu există`);
  for (const t of e.teachers) if (!d.teachers.some((x) => x.id === t)) throw new Error(`profesorul „${t}” nu există`);
  const size = sizeOf(buildUnitIndex(d.units), e.units);
  if (e.units.length && e.students > size) throw new Error(`${e.students} studenți, dar grupele alese au doar ${size}`);
  const decision = nextDecision(state.ledger);
  const row: EventRow = { line: 0, decision, title: e.title, teachers: e.teachers, units: e.units, roomTypes: e.roomTypes, students: e.students, date: e.date, period: e.period, length: e.length, room: '', fixed: e.fixed };
  const a = eventAssignment(d, row);
  const places = new Places({ ...state, d: { ...d, assignments: [...d.assignments, a] } });
  const study = d.calendar.filter((c) => c.study).map((c) => c.date);
  const last = e.latest ?? e.period + e.length - 1;
  const why: string[] = [];
  const options = (date: string, starts: number[], note = false): Option[] => starts.flatMap((period) => {
    const o = places.at(a, a.id, date, period, e.length);
    if (typeof o === 'object' && !Array.isArray(o)) return [o];
    if (note) why.push(`perechea ${period}: ${typeof o === 'string' ? o : o.map((r) => r.message).join('; ')}`);
    return [];
  }).sort((x, y) => compareKeys(x.key, y.key));

  const starts = places.periods().filter((p) => p >= e.period && p + e.length - 1 <= last);
  if (!starts.length) why.push(`intervalul cerut nu cuprinde ${e.length} perechi din program`);
  if (!study.includes(e.date)) why.push(`${e.date} nu este o zi de studii`);
  const best = study.includes(e.date) ? options(e.date, starts, true)[0] : undefined;
  if (best) {
    const request = places.request(a, a.id, best.spot.date, best.spot.period, e.length);
    const engine = allocate(places.instance, { bookings: places.bookings(e.date), closures: places.closures }, request, { maxMoves: MAX_MOVES, verify: false });
    return {
      kind: 'accepted', explanation: engine.explanation,
      rows: {
        events: [{ ...row, period: best.spot.period, room: best.spot.room }],
        changes: best.moves.map((m) => ({ line: 0, decision, kind: 'room', pair: m.pair, from: m.from, to: m.to, reason: `face loc pentru ${e.title}` })),
      },
    };
  }
  // alternative: întâi aceeași zi, apoi următoarele zile de studii; cel mai bun loc din fiecare zi
  const alternatives: Spot[] = [];
  const sameDay = study.includes(e.date) ? [e.date] : [];
  for (const date of [...sameDay, ...study.filter((x) => x > e.date).slice(0, 10)]) {
    const o = options(date, places.periods().filter((p) => date !== e.date || !starts.includes(p)))[0];
    if (o && alternatives.push(o.spot) === 3) break;
  }
  return { kind: 'rejected', explanation: why, alternatives };
}
