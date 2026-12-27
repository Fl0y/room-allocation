// Etapa 2: citirea semestrului de pe disc și verificatorul orarului (specificația, §4–§5), pe facultatea mică.

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { serializeSemester, serializeTimetable } from '../../src/semester/format.ts';
import { importFaculty } from '../../src/semester/import.ts';
import { readWorkbook } from '../../src/semester/io.ts';
import { parseSemester, parseTimetable, type SemesterFiles } from '../../src/semester/read.ts';
import { buildSeries } from '../../src/semester/series.ts';
import type { Placement, SemesterData } from '../../src/semester/types.ts';
import { verifyTimetable } from '../../src/semester/verify.ts';

const dir = join(dirname(fileURLToPath(import.meta.url)), '../fixtures/semester');
const { sheets, source } = await readWorkbook(join(dir, 'mini.xlsx'));
const data = importFaculty(sheets).data!;
const files = Object.fromEntries(serializeSemester(data, source)) as SemesterFiles;
const csv = readFileSync(join(dir, 'mini-timetable.csv'), 'utf8');
const good = parseTimetable(csv).placements;

type Change = (at: (series: string, change: Partial<Placement>) => void, d: SemesterData, list: Placement[]) => void;
/** Verifică orarul corect după o schimbare a lui sau a datelor. */
function check(change: Change) {
  const d = structuredClone(data);
  const list = structuredClone(good);
  change((series, c) => Object.assign(list.find((p) => p.series === series)!, c), d, list);
  return verifyTimetable(d, list);
}
const codes = (r: ReturnType<typeof check>) => r.issues.map((i) => i.code);
/** Laboratorul A-007 primește două serii săptămânale. */
const twoSeries = (d: SemesterData, list: Placement[], second: Omit<Placement, 'line' | 'series' | 'parity'>) => {
  d.assignments.find((a) => a.id === 'A-007')!.pairs = 30;
  d.series = buildSeries(d.assignments);
  list.push({ line: 14, series: 'A-007-2', parity: 'all', ...second });
};

describe('citirea semestrului', () => {
  it('fișierele scrise se citesc înapoi identic', () => expect(parseSemester(files)).toEqual(data));

  const cases: [string, keyof SemesterFiles, (t: string) => string, RegExp][] = [
    ['versiunea veche', 'semester.json', (t) => t.replace('"version": 2', '"version": 1'), /versiunea 1.*semester:import/],
    ['coloane greșite', 'series.csv', (t) => t.replace('pairs', 'perechi'), /series\.csv: coloanele/],
    ['valoare greșită', 'rooms.csv', (t) => t.replace('auditorium', 'atelier'), /rooms\.csv, linia 2.*atelier/],
    ['trimitere greșită', 'assignments.csv', (t) => t.replace('P-001', 'P-099'), /assignments\.csv, linia 2.*P-099/],
    ['suma seriilor', 'series.csv', (t) => t.replace('A-009-1,A-009,8', 'A-009-1,A-009,7'), /A-009 are 7 perechi în serii, nu 8/],
    ['cod duplicat', 'rooms.csv', (t) => t.replace('S-2', 'S-1'), /rooms\.csv: există coduri duplicate/],
  ];
  for (const [name, file, change, message] of cases)
    it(name, () => expect(() => parseSemester({ ...files, [file]: change(files[file]!) })).toThrow(message));

  it('fișier lipsă', () => expect(() => parseSemester({ ...files, 'series.csv': undefined })).toThrow(/lipsește series\.csv/));
});

describe('citirea orarului', () => {
  it('scris și citit înapoi identic', () => expect(serializeTimetable(good)).toBe(csv));
  it('rândurile greșite sunt raportate cu linia lor', () => {
    const r = parseTimetable('series,weekday,period,parity,room\nA-001-1,marți,1,all,A-1\nA-002-1,2,2,impar,\nA-003-1,4,2,all,S-1\n');
    expect(r.issues.map((i) => [i.line, i.code])).toEqual([[2, 'VALUE'], [3, 'VALUE']]);
    expect(r.placements).toHaveLength(1);
  });
  it('coloană lipsă', () => expect(parseTimetable('series,weekday\n').issues[0]).toMatchObject({ line: 1, code: 'COLUMNS' }));
});

describe('un orar corect', () => {
  const r = check(() => {});
  // A-009 (impar) și A-010 (par) stau în același loc: aceeași zi, pereche, sală, grupă și același profesor
  it('nu are nicio problemă', () => expect(r.issues).toEqual([]));
  it('recuperările: doar seria de miercuri', () => expect(r.recoveries).toEqual([{ series: 'A-006-1', assignment: 'A-006', weekday: 3, pairs: 1 }]));
  it('ferestrele și ocuparea', () => {
    expect(Object.fromEntries(r.windows)).toEqual({ 'abc261/1': 0, 'abc261/2': 15, abc251: 0, xyz261: 0, xyz262: 15 });
    expect(Object.fromEntries(r.roomPairs)).toEqual({ 'A-1': 15, 'S-1': 15 + 8 + 7 + 10 + 14 + 15, 'S-2': 15, 'L-1': 40, SPORT: 15 });
    expect(r.held).toBe(data.assignments.reduce((n, a) => n + a.pairs, 0) - 1);
  });
});

describe('fiecare regulă încălcată este găsită, și doar ea', () => {
  const cases: [string, string, RegExp, Change][] = [
    ['serie nepusă', 'MISSING', /A-004-1/, (_, __, l) => l.splice(l.findIndex((p) => p.series === 'A-004-1'), 1)],
    ['serie pusă de două ori', 'DUPLICATE', /A-004-1.*linia 13/, (_, __, l) => l.push({ ...l.at(-1)!, line: 14, weekday: 5 })],
    ['serie necunoscută', 'SERIES', /A-099-1/, (_, __, l) => l.push({ line: 14, series: 'A-099-1', weekday: 5, period: 1, parity: 'all', room: 'S-1' })],
    ['paritate nepermisă', 'PARITY', /A-009-1.*even/, (at) => at('A-009-1', { parity: 'even', weekday: 5 })],
    ['zi inexistentă', 'WEEKDAY', /A-004-1/, (at) => at('A-004-1', { weekday: 6 })],
    ['pereche în afara intervalului', 'PERIOD', /A-004-1: perechea 8/, (at) => at('A-004-1', { period: 8 })],
    ['sală necunoscută', 'ROOM', /S-9/, (at) => at('A-004-1', { room: 'S-9' })],
    ['tip de sală greșit', 'ROOM_TYPE', /A-004-1.*A-1/, (at) => at('A-004-1', { room: 'A-1' })],
    ['prea puține locuri', 'CAPACITY', /A-001-1.*30 locuri pentru 36/, (_, d) => (d.rooms[0]!.capacity = 30)],
    ['prea puține calculatoare', 'COMPUTERS', /A-012-1.*11 calculatoare pentru 12/, (_, d) => (d.rooms[3]!.computers = 11)],
    ['profesor indisponibil', 'UNAVAILABLE', /P-002.*vineri.*2026-09-04/, (at) => at('A-006-1', { weekday: 5 })],
    // A-012 are 10 săptămâni, deci conflictul ține doar 10 zile
    ['aceeași sală', 'ROOM_CLASH', /S-1: seriile A-012-1 și A-003-1.*2026-09-03.*încă 9 zile/, (at, d) => {
      at('A-012-1', { weekday: 4, room: 'S-1' });
      Object.assign(d.assignments[11]!, { roomTypes: ['seminar'], teachers: ['P-004'], minComputers: null });
    }],
    ['același profesor', 'TEACHER_CLASH', /P-001: seriile A-002-1 și A-004-1.*2026-09-01/, (at) => at('A-004-1', { weekday: 2, period: 2 })],
    ['al doilea profesor', 'TEACHER_CLASH', /P-004/, (at, d) => { d.assignments[11]!.teachers = ['P-004']; at('A-012-1', { weekday: 4, period: 1 }); }],
    ['grupa și subgrupa ei', 'UNIT_CLASH', /abc261\/1: seriile A-002-1 și A-007-1/, (at, d) => { d.assignments[6]!.teachers = ['P-003']; at('A-012-1', { weekday: 5 }); d.teachers[1]!.unavailable = []; at('A-007-1', { weekday: 2 }); }],
  ];
  for (const [name, code, message, change] of cases)
    it(name, () => {
      const r = check(change);
      expect(codes(r)).toEqual([code]);
      expect(r.issues[0]!.message).toMatch(message);
    });

  it('limita de perechi pe zi', () => {
    const r = check((_, d) => (d.options.maxPairsPerDay = 2));
    expect(r.issues.map((i) => [i.code, i.message.slice(0, 14)])).toEqual([['DAY_LIMIT', 'grupa abc261/1'], ['DAY_LIMIT', 'grupa abc261/2']]);
    expect(codes(check((_, d) => (d.options.maxPairsPerDay = 3)))).toEqual([]);
  });
});

describe('săptămânile pare și impare', () => {
  it('o serie săptămânală și una impară în același loc sunt în conflict, doar în săptămânile impare', () => {
    const r = check((at) => at('A-002-1', { period: 3 }));
    expect(new Set(codes(r))).toEqual(new Set(['ROOM_CLASH', 'TEACHER_CLASH', 'UNIT_CLASH']));
    const odd = r.issues.filter((i) => i.message.includes('A-009-1'));
    const even = r.issues.filter((i) => i.message.includes('A-010-1'));
    expect(odd.every((i) => /2026-09-01.*încă 7 zile/.test(i.message))).toBe(true);
    expect(even.every((i) => /2026-09-08.*încă 6 zile/.test(i.message))).toBe(true);
    expect([odd.length, even.length]).toEqual([4, 4]); // sala, profesorul și cele două subgrupe
  });
});

describe('două perechi ale aceleiași activități', () => {
  it('în zile diferite sau una după alta, în aceeași sală: corect', () => {
    expect(codes(check((_, d, l) => twoSeries(d, l, { weekday: 3, period: 2, room: 'L-1' })))).toEqual([]);
    expect(codes(check((at, d, l) => { at('A-008-1', { weekday: 3, period: 2 }); twoSeries(d, l, { weekday: 4, period: 3, room: 'L-1' }); }))).toEqual([]);
  });
  it('în aceeași zi, dar nu consecutive', () => {
    expect(codes(check((_, d, l) => twoSeries(d, l, { weekday: 4, period: 4, room: 'L-1' })))).toEqual(['BLOCK_SPLIT']);
  });
  it('în aceeași zi, consecutive, dar în săli diferite', () => {
    const r = check((at, d, l) => {
      d.rooms.push({ ...d.rooms[3]!, id: 'L-2' });
      at('A-008-1', { weekday: 3, period: 2 });
      twoSeries(d, l, { weekday: 4, period: 3, room: 'L-2' });
    });
    expect(codes(r)).toEqual(['BLOCK_ROOM']);
  });
});
