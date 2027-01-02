// Etapa 4, partea B: săli închise, profesori absenți, evenimente, locul comun al unei serii și verificatorul lor.

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { addEvent, closeRoom, teacherAbsent, type EventRequest } from '../../src/semester/adapt.ts';
import { convertFaculty } from '../../src/semester/convert.ts';
import { addRows, buildState, EMPTY, undo, type State } from '../../src/semester/days.ts';
import { importFaculty } from '../../src/semester/import.ts';
import { readWorkbook } from '../../src/semester/io.ts';
import { parseTimetable } from '../../src/semester/read.ts';
import { acceptCommon, acceptOption, placeAll, placesPerSeries, Recoveries } from '../../src/semester/recover.ts';
import type { Ledger, Placement, SemesterData } from '../../src/semester/types.ts';
import { verifyChanges } from '../../src/semester/verify-changes.ts';
import { verifyTimetable } from '../../src/semester/verify.ts';

const dir = join(dirname(fileURLToPath(import.meta.url)), '../fixtures/semester');
const { input } = importFaculty((await readWorkbook(join(dir, 'mini.xlsx'))).sheets);
const data = convertFaculty({ ...input, options: { ...input.options, saturday: 'recuperări' } });
const placements = parseTimetable(readFileSync(join(dir, 'mini-timetable.csv'), 'utf8')).placements;
const start = buildState(data, placements, EMPTY);
const add = (s: State, rows: Partial<Ledger>, d = data, list = placements) => addRows(d, list, s.ledger, rows);
const issues = (s: State, d = data, list: Placement[] = placements) => verifyChanges(d, list, s.ledger).issues;
const MONTH = { from: '2026-09-14', to: '2026-10-09', reason: 'reparații' };
const WEEK = { from: '2026-09-14', to: '2026-09-18', reason: '' };
const TOTAL = data.assignments.reduce((n, a) => n + a.pairs, 0);

describe('închiderea unei săli', () => {
  for (const room of data.rooms.map((r) => r.id))
    for (const [name, period] of [['o săptămână', WEEK], ['patru săptămâni', MONTH]] as const)
      it(`${room}, ${name}: nicio pereche în sala închisă, nicio oră schimbată, nimic pierdut`, () => {
        const inside = start.pairs.filter((p) => p.spot?.room === room && p.date >= period.from && p.date <= period.to);
        const r = closeRoom(start, room, period);
        const s = add(start, r.rows);
        const v = verifyChanges(data, placements, s.ledger);
        expect(v.issues).toEqual([]);
        expect([r.affected, r.kept + r.open]).toEqual([inside.length, inside.length]);
        expect(v.held).toBe(TOTAL - 1 - r.open);
        expect(v.pending).toBe(1 + r.open);
        expect(new Recoveries(s).pending()).toHaveLength(1 + r.open);
        for (const c of r.rows.changes) if (c.to) expect([c.to.date, c.to.period]).toEqual([c.from!.date, c.from!.period]);
        // anularea readuce exact orarul dinainte
        expect(buildState(data, placements, undo(s.ledger, 'C-001'))).toEqual(start);
      });

  it('perechile fără loc au motivul lor', () => {
    const s = add(start, closeRoom(start, 'L-1', WEEK).rows);
    const lost = new Recoveries(s).pending().filter((p) => p.lost!.cause === 'closed');
    expect(lost.length).toBeGreaterThan(0);
    expect(lost[0]!.lost!.reason).toBe('sala L-1 închisă');
  });
  it('două închideri suprapuse: a doua ține cont de prima', () => {
    const one = add(start, closeRoom(start, 'S-1', MONTH).rows);
    const two = add(one, closeRoom(one, 'S-2', MONTH).rows);
    expect(issues(two)).toEqual([]);
    expect(two.pairs.some((p) => p.spot && ['S-1', 'S-2'].includes(p.spot.room) && p.spot.date >= MONTH.from && p.spot.date <= MONTH.to)).toBe(false);
  });
  it('aceeași sală în fiecare săptămână, când se poate', () => {
    // la mijlocul perioadei, sala cea mai potrivită este ocupată o singură dată
    const d = structuredClone(data);
    d.rooms.push({ id: 'S-3', type: 'seminar', capacity: 18, computers: 0, projector: true, board: true });
    const base = buildState(d, placements, EMPTY);
    const event = addEvent(base, { title: 'x', teachers: [], units: [], roomTypes: ['seminar'], students: 18, date: '2026-09-22', period: 2, length: 1, fixed: true });
    if (event.kind !== 'accepted') throw new Error('refuzat');
    expect(event.rows.events[0]!.room).toBe('S-3');
    const busy = add(base, event.rows, d);
    const s = add(busy, closeRoom(busy, 'S-1', MONTH).rows, d);
    expect(issues(s, d)).toEqual([]);
    const rooms = s.pairs.filter((p) => p.series === 'A-002-1' && p.date >= MONTH.from && p.date <= MONTH.to).map((p) => p.spot!.room);
    expect(rooms).toHaveLength(4);
    expect(new Set(rooms)).toEqual(new Set(['S-2']));
  });
  it('sală necunoscută', () => expect(() => closeRoom(start, 'S-9', WEEK)).toThrow(/S-9/));
});

describe('un singur loc pentru toată perioada', () => {
  const s = add(start, closeRoom(start, 'L-1', MONTH).rows);
  const d: SemesterData = structuredClone(data);
  d.rooms.push({ ...d.rooms.find((r) => r.id === 'L-1')!, id: 'L-2', capacity: 12, computers: 12 });
  // L-2 este ocupată la orele laboratoarelor, deci ele nu își pot păstra ora
  let busy = buildState(d, placements, EMPTY);
  for (const p of busy.pairs.filter((x) => x.spot?.room === 'L-1' && x.date >= MONTH.from && x.date <= MONTH.to)) {
    const r = addEvent(busy, { title: 'curs extern', teachers: [], units: [], roomTypes: ['lab'], students: 5, date: p.date, period: p.spot!.period, length: 1, fixed: true });
    if (r.kind === 'accepted') busy = add(busy, r.rows, d);
  }
  const closed = add(busy, closeRoom(busy, 'L-1', MONTH).rows, d);
  const groups = new Recoveries(closed).groups();

  it('fără altă sală potrivită nu se propune nimic', () => {
    expect(new Recoveries(s).groups().every((g) => g.options.length === 0)).toBe(true);
  });
  it('se propune același loc în toate săptămânile', () => {
    expect(groups.length).toBeGreaterThan(1);
    for (const g of groups) {
      const best = g.options[0]!;
      expect(best.spots).toHaveLength(g.pairs.length);
      expect(new Set(best.spots.map((x) => `${new Date(x.to.date).getUTCDay()}/${x.to.period}/${x.to.room}`)).size).toBe(1);
      // fiecare loc propus, acceptat singur, trece verificatorul; ferestrele anunțate sunt cele reale
      const sum = (x: State) => [...verifyChanges(d, placements, x.ledger).windows.values()].reduce((a, b) => a + b, 0);
      for (const o of g.options.slice(0, 8)) {
        const after = add(closed, { changes: acceptCommon(closed.ledger, o) }, d);
        expect(issues(after, d)).toEqual([]);
        expect(sum(after) - sum(closed)).toBe(o.windows);
      }
    }
  });
  it('locurile comune sunt exact cele găsite prin încercarea tuturor', () => {
    const g = groups[0]!;
    const found = new Map(g.options.map((o) => [`${o.weekday}/${o.period}/${o.room}`, o.spots.length]));
    const monday = (date: string) => Date.parse(date) - ((new Date(date).getUTCDay() + 6) % 7) * 864e5;
    const tried = new Map<string, number>();
    for (let weekday = 1; weekday <= 5; weekday++)
      for (let period = 1; period <= d.options.lastPeriod; period++)
        for (const room of d.rooms) {
          const n = g.pairs.filter((pair) => {
            const date = new Date(monday(pair.date) + (weekday - 1) * 864e5).toISOString().slice(0, 10);
            return !verifyChanges(d, placements, { ...closed.ledger, changes: [...closed.ledger.changes, { line: 0, decision: 'C-999', kind: 'place', pair: pair.id, from: null, to: { date, period, room: room.id }, reason: '' }] }).issues.length;
          }).length;
          if (n > 1) tried.set(`${weekday}/${period}/${room.id}`, n);
        }
    expect(found).toEqual(tried);
  });
  it('toate împreună: seriile au mai puține locuri diferite decât dată cu dată', () => {
    const run = (together: boolean) => placeAll(d, placements, closed, { prefer: 'weekdays', together });
    const [whole, single] = [run(true), run(false)];
    for (const r of [whole, single]) expect(issues(r.state, d)).toEqual([]);
    const places = (r: typeof whole) => [...placesPerSeries(r.chosen).values()].reduce((a, b) => a + b, 0);
    expect(whole.stuck.length).toBeLessThanOrEqual(single.stuck.length);
    expect(places(whole)).toBeLessThanOrEqual(places(single));
  });
});

describe('absența unui profesor', () => {
  const rows = teacherAbsent(start, 'P-001', WEEK);
  const s = add(start, rows);
  it('toate perechile lui din perioadă rămân fără loc, și doar ele', () => {
    const his = new Set(data.assignments.filter((a) => a.teachers.includes('P-001')).map((a) => a.id));
    const expected = start.pairs.filter((p) => his.has(p.assignment) && p.date >= WEEK.from && p.date <= WEEK.to).map((p) => p.id);
    expect(rows.changes.map((c) => c.pair).sort()).toEqual(expected.sort());
    expect(expected.length).toBeGreaterThan(3);
    expect(issues(s)).toEqual([]);
  });
  it('se recuperează după absență, niciodată în timpul ei', () => {
    for (const r of new Recoveries(s).list().filter((x) => x.pair.lost!.cause === 'absent'))
      for (const o of [...r.weekdays, ...r.saturdays]) expect(o.spot.date > r.pair.lost!.date && !(o.spot.date >= WEEK.from && o.spot.date <= WEEK.to)).toBe(true);
    const all = placeAll(data, placements, s, { prefer: 'weekdays', together: true });
    expect(all.stuck).toEqual([]);
    expect(verifyChanges(data, placements, all.state.ledger)).toMatchObject({ issues: [], pending: 0, held: TOTAL });
  });
  it('al doilea profesor al unei activități contează la fel', () => {
    expect(teacherAbsent(start, 'P-004', WEEK).changes.map((c) => c.pair)).toEqual(['A-005-1@2026-09-17']);
  });
  it('profesor necunoscut', () => expect(() => teacherAbsent(start, 'P-099', WEEK)).toThrow(/P-099/));
});

describe('evenimentele', () => {
  const event: EventRequest = { title: 'Conferință', teachers: [], units: [], roomTypes: ['auditorium'], students: 40, date: '2026-09-15', period: 1, length: 1, fixed: true };
  const accept = (e: Partial<EventRequest>, from = start) => { const r = addEvent(from, { ...event, ...e }); if (r.kind !== 'accepted') throw new Error(r.explanation.join()); return r; };
  const refuse = (e: Partial<EventRequest>, from = start) => { const r = addEvent(from, { ...event, ...e }); if (r.kind !== 'rejected') throw new Error('acceptat'); return r; };

  it('sala ocupată: refuz cu motiv și alternative corecte, neaplicate', () => {
    const r = refuse({});
    expect(r.explanation[0]).toMatch(/perechea 1: .*A-1/);
    expect(r.alternatives).toHaveLength(3);
    expect(r.alternatives[0]!.date).toBe('2026-09-15');
    for (const a of r.alternatives) expect(issues(add(start, accept({ date: a.date, period: a.period }).rows))).toEqual([]);
  });
  it('cu interval, motorul alege perechea și explică', () => {
    const r = accept({ latest: 4, length: 2 });
    expect(r.rows.events[0]).toMatchObject({ period: 2, length: 2, room: 'A-1' });
    expect(r.explanation[0]).toMatch(/este acceptată: sala A-1, 2026-09-15, perechile 2–3 \(09:40–12:50\)/);
    const s = add(start, r.rows);
    expect(issues(s)).toEqual([]);
    expect(verifyChanges(data, placements, s.ledger).held).toBe(TOTAL - 1);
    expect(buildState(data, placements, undo(s.ledger, 'C-001'))).toEqual(start);
  });
  it('grupele, profesorii și limita pe zi se respectă', () => {
    expect(refuse({ units: ['abc261'], students: 17, period: 2 }).explanation[0]).toMatch(/abc261\/1.*are deja A-002-1/);
    expect(refuse({ teachers: ['P-001'], period: 2 }).explanation[0]).toMatch(/P-001 are deja/);
    expect(refuse({ teachers: ['P-002'], date: '2026-09-18' }).explanation[0]).toMatch(/P-002 este indisponibil/);
    expect(refuse({ units: ['abc261'], students: 17, period: 4, length: 2 }).explanation[0]).toMatch(/peste 4 perechi/);
    expect(refuse({ date: '2026-09-19' }).explanation).toContain('2026-09-19 nu este o zi de studii');
    expect(() => addEvent(start, { ...event, units: ['abc261'] })).toThrow(/doar 17/);
    expect(() => addEvent(start, { ...event, units: ['x'] })).toThrow(/„x” nu există/);
  });
  it('face loc mutând alte perechi, la aceeași oră', () => {
    // joi, perechea 2: S-1 (30 de locuri) este ocupată de o grupă de 10, care încape în S-2
    const r = accept({ roomTypes: ['seminar'], students: 28, date: '2026-09-17', period: 2 });
    expect(r.rows.changes).toMatchObject([{ kind: 'room', pair: 'A-003-1@2026-09-17', to: { room: 'S-2' } }]);
    expect(issues(add(start, r.rows))).toEqual([]);
  });
  it('un eveniment fix nu se mută pentru altul, dar se mută dacă i se închide sala (D19)', () => {
    const at = { roomTypes: ['seminar' as const], students: 10, date: '2026-09-18', period: 1 };
    const fixed = add(start, accept({ ...at, students: 21 }).rows); // doar S-1 încape
    expect(fixed.ledger.events[0]!.room).toBe('S-1');
    expect(refuse({ ...at, students: 25 }, fixed).explanation[0]).toMatch(/nemutabile/);
    const small = add(start, accept(at).rows);
    expect(small.ledger.events[0]!.room).toBe('S-2');
    const s = add(small, closeRoom(small, 'S-2', WEEK).rows);
    expect(s.pairs.find((p) => p.assignment === 'E-001')!.spot!.room).toBe('S-1');
    expect(issues(s)).toEqual([]);
    expect(() => undo(s.ledger, 'C-001')).toThrow(/C-002/);
  });
});

describe('orarele stricate intenționat sunt respinse', () => {
  const closed = add(start, closeRoom(start, 'S-1', WEEK).rows);
  const absent = add(start, teacherAbsent(start, 'P-001', WEEK));
  const codes = (l: Ledger) => verifyChanges(data, placements, l).issues.map((i) => i.code);
  const moved = closed.ledger.changes.find((c) => c.to)!;
  const gone = absent.ledger.changes[0]!;
  const cases: [string, string, Ledger][] = [
    ['pereche rămasă în sala închisă', 'CLOSED', { ...closed.ledger, changes: closed.ledger.changes.slice(1) }],
    ['profesor absent care ține ore', 'ABSENT', { ...absent.ledger, changes: absent.ledger.changes.slice(1) }],
    ['pereche scoasă fără motiv', 'DROPPED', { ...absent.ledger, disruptions: [] }],
    ['pereche scoasă de altă decizie', 'DROPPED', { ...absent.ledger, disruptions: [{ ...absent.ledger.disruptions[0]!, decision: 'C-009' }] }],
    ['pereche ținută de două ori', 'STALE', { ...closed.ledger, changes: [...closed.ledger.changes, moved] }],
    ['loc nou pentru o pereche care are deja unul', 'STALE', { ...EMPTY, changes: [{ ...gone, kind: 'place', from: null, to: gone.from }] }],
    ['loc nou în timpul absenței', 'ABSENT', { ...absent.ledger, changes: [...absent.ledger.changes, { ...gone, kind: 'place', from: null, to: { date: '2026-09-18', period: 1, room: 'S-1' } }] }],
    ['loc nou înaintea absenței', 'BEFORE', { ...absent.ledger, changes: [...absent.ledger.changes, { ...gone, kind: 'place', from: null, to: { date: '2026-09-11', period: 1, room: 'S-1' } }] }],
    ['sală necunoscută închisă', 'TARGET', { ...EMPTY, disruptions: [{ line: 2, decision: 'C-001', kind: 'closure', target: 'S-9', ...WEEK }] }],
    ['perioadă inversată', 'DATES', { ...EMPTY, disruptions: [{ line: 2, decision: 'C-001', kind: 'closure', target: 'S-1', from: '2026-09-18', to: '2026-09-14', reason: '' }] }],
    ['eveniment peste o oră', 'ROOM_CLASH', { ...EMPTY, events: [{ line: 2, decision: 'C-001', title: 'x', teachers: [], units: [], roomTypes: ['auditorium'], students: 10, date: '2026-09-15', period: 1, length: 1, room: 'A-1', fixed: true }] }],
    ['eveniment sâmbăta', 'DAY', { ...EMPTY, events: [{ line: 2, decision: 'C-001', title: 'x', teachers: [], units: [], roomTypes: ['auditorium'], students: 10, date: '2026-09-19', period: 1, length: 1, room: 'A-1', fixed: true }] }],
    ['eveniment într-o sală prea mică', 'CAPACITY', { ...EMPTY, events: [{ line: 2, decision: 'C-001', title: 'x', teachers: [], units: [], roomTypes: ['auditorium'], students: 90, date: '2026-09-15', period: 3, length: 1, room: 'A-1', fixed: true }] }],
  ];
  for (const [name, code, l] of cases) it(name, () => expect(codes(l)).toContain(code));
  it('orarul de bază rămâne corect în toate cazurile', () => expect(verifyTimetable(data, placements).issues).toEqual([]));
  it('o decizie nouă pornește de la cele dinainte', () => {
    const r = new Recoveries(absent).list().find((x) => x.pair.id === gone.pair)!;
    const s = add(absent, { changes: acceptOption(absent.ledger, r.pair, r.weekdays[0]!) });
    expect(s.ledger.changes.at(-1)!.decision).toBe('C-002');
    expect(issues(s)).toEqual([]);
  });
});
