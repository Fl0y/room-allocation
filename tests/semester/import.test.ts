// Etapa 1 pe facultatea mică din tests/fixtures/semester/mini.xlsx: citirea, conversia și fiecare eroare din
// specificație (§5), cu foaia și rândul ei.

import { existsSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { serializeSemester } from '../../src/semester/format.ts';
import { importFaculty } from '../../src/semester/import.ts';
import { readWorkbook, writeSemester } from '../../src/semester/io.ts';
import type { Cell, Sheets } from '../../src/semester/parse.ts';

const MINI = join(dirname(fileURLToPath(import.meta.url)), '../fixtures/semester/mini.xlsx');
const { sheets: base, source } = await readWorkbook(MINI);

/** Schimbă o copie a foilor: `set(foaie, rând din Excel, coloană, valoare)`. */
function edited(change: (set: (sheet: string, row: number, col: string, v: Cell) => void, s: Sheets) => void): Sheets {
  const s = structuredClone(base);
  change((sheet, row, col, v) => {
    const k = s[sheet]![0]!.indexOf(col);
    if (k < 0) throw new Error(`coloană necunoscută: ${col}`);
    s[sheet]![row - 1]![k] = v;
  }, s);
  return s;
}

const run = (change: Parameters<typeof edited>[0]) => importFaculty(edited(change));
const PLAN = 'Plan de învățământ';

describe('facultatea mică', () => {
  const r = importFaculty(base);

  it('se citește fără probleme', () => {
    expect(r.issues).toEqual([]);
    expect(r.data!.academicYear).toBe('2026-2027');
  });

  it('unitățile: grupa care nu încape la laborator are două subgrupe; mărimea e doar pe unitatea cea mai mică (D21)', () => {
    const u = new Map(r.data!.units.map((x) => [x.id, x]));
    expect(u.get('abc-1')).toMatchObject({ kind: 'flux', name: 'Programul Abc, anul 1' });
    expect(u.get('abc261')!.size).toBeUndefined();
    expect([u.get('abc261/1')!.size, u.get('abc261/2')!.size]).toEqual([9, 8]);
    expect(u.get('xyz262')).toMatchObject({ kind: 'group', parent: 'xyz-1', size: 9 });
    expect(r.data!.units.reduce((s, x) => s + (x.size ?? 0), 0)).toBe(48);
  });

  it('activitățile: curs comun, doi profesori la sport, calculatoare la laborator, totalul de perechi', () => {
    const a = r.data!.assignments;
    expect(a[0]).toMatchObject({ id: 'A-001', activity: 'lecture', units: ['abc261', 'xyz261', 'xyz262'], students: 36, pairs: 15, weeks: 15, minComputers: null });
    expect(a.find((x) => x.activity === 'sport')).toMatchObject({ teachers: ['P-003', 'P-004'], roomTypes: ['sport'] });
    expect(a.filter((x) => x.activity === 'lab').every((x) => x.minComputers === 'students')).toBe(true);
    expect(r.data!.teachers[1]).toEqual({ id: 'P-002', unavailable: [1, 5] });
  });

  it('anii de studii: 15 și 10 săptămâni', () => {
    expect(r.data!.programs).toEqual([
      { unit: 'abc-1', weeks: 15, first: '2026-09-01', last: '2026-12-11', days: 73 },
      { unit: 'abc-2', weeks: 10, first: '2026-09-01', last: '2026-11-06', days: 48 },
      { unit: 'xyz-1', weeks: 15, first: '2026-09-01', last: '2026-12-11', days: 73 },
    ]);
  });
});

describe('erorile: foaia, rândul și codul; datele nu se produc', () => {
  const cases: [name: string, sheet: string, row: number | undefined, code: string, change: Parameters<typeof edited>[0]][] = [
    ['foaie lipsă', 'Săli', undefined, 'SHEET_MISSING', (_, s) => delete s['Săli']],
    ['foaie fără date', 'Profesori', undefined, 'EMPTY', (_, s) => s.Profesori!.splice(1)],
    ['coloană lipsă', 'Grupe', 1, 'COLUMNS', (_, s) => (s.Grupe![0]![6] = 'Stud.')],
    ['opțiune lipsă', 'Opțiuni', undefined, 'MISSING', (_, s) => s['Opțiuni']!.splice(3, 1)],
    ['valoare lipsă', 'Săli', 3, 'MISSING', (set) => set('Săli', 3, 'Locuri', null)],
    ['număr invalid', 'Grupe', 4, 'NUMBER', (set) => set('Grupe', 4, 'Studenți', 'zece')],
    ['valoare necunoscută', 'Săli', 2, 'ENUM', (set) => set('Săli', 2, 'Tip', 'atelier')],
    ['nume moștenit din Object, nu din listă', 'Săli', 2, 'ENUM', (set) => set('Săli', 2, 'Tip', 'constructor')],
    ['zi necunoscută', 'Profesori', 3, 'ENUM', (set) => set('Profesori', 3, 'Zile indisponibile', 'luni; duminică')],
    ['dată scrisă ca text', 'Sărbători', 2, 'DATE', (set) => set('Sărbători', 2, 'Data', '14 octombrie')],
    ['pereche în afara grilei', 'Opțiuni', 7, 'NUMBER', (set) => set('Opțiuni', 7, 'Valoare', 8)],
    ['cod duplicat', 'Profesori', 3, 'DUPLICATE', (set) => set('Profesori', 3, 'Cod', 'P-001')],
    ['același profesor de două ori', 'Repartizare', 6, 'DUPLICATE', (set) => set('Repartizare', 6, 'Al doilea profesor', 'P-003')],
    ['semestrul de primăvară', 'Opțiuni', 3, 'SEMESTER', (set) => set('Opțiuni', 3, 'Valoare', 2)],
    ['semestru din alt an', PLAN, 2, 'SEMESTER', (set) => set(PLAN, 2, 'Semestrul', 3)],
    ['specialitate inexistentă', PLAN, 3, 'REF', (set) => set(PLAN, 3, 'Specialitate', 'zzz')],
    ['profesor inexistent', 'Repartizare', 2, 'REF', (set) => set('Repartizare', 2, 'Profesor', 'P-099')],
    ['grupă inexistentă', 'Repartizare', 3, 'REF', (set) => set('Repartizare', 3, 'Grupe', 'abc999')],
    ['subgrupă inexistentă', 'Repartizare', 9, 'REF', (set) => set('Repartizare', 9, 'Grupe', 'abc261/3')],
    ['număr de grupe diferit', 'Specialități', 3, 'GROUPS', (set) => set('Specialități', 3, 'Grupe pe an', 1)],
    ['formulă nerecalculată: numele grupei', 'Grupe', 2, 'FORMULA', (set) => set('Grupe', 2, 'Grupa', 'abc251x')],
    ['formulă nerecalculată: calendarul', 'Calendar', 3, 'FORMULA', (set) => set('Calendar', 3, 'Studii sem. I', 11)],
    ['formulă nerecalculată: studenții', 'Repartizare', 2, 'FORMULA', (set) => set('Grupe', 4, 'Studenți', 11)],
    ['formulă nerecalculată: perechile', 'Repartizare', 3, 'FORMULA', (set) => set('Repartizare', 3, 'Perechi pe săptămână', 2)],
    ['nicio opțională aleasă', PLAN, 7, 'OPTIONAL', (set) => set(PLAN, 7, 'Aleasă', 'nu')],
    ['două opționale alese', PLAN, 7, 'OPTIONAL', (set) => set(PLAN, 8, 'Aleasă', 'da')],
    ['disciplină obligatorie nealeasă', PLAN, 2, 'OPTIONAL', (set) => set(PLAN, 2, 'Aleasă', 'nu')],
    ['ore diferite de plan', 'Repartizare', 3, 'COVERAGE', (set) => (set('Repartizare', 3, 'Ore pe semestru', 28), set('Repartizare', 3, 'Perechi pe săptămână', 14 / 15))],
    ['activitate din plan nerepartizată', PLAN, 10, 'COVERAGE', (_, s) => s.Repartizare!.splice(12, 1)],
    ['activitate care nu e în plan', 'Repartizare', 11, 'COVERAGE', (set) => set('Repartizare', 11, 'Disciplina', 'Sociologie')],
    ['săptămâni diferite de calendar', 'Repartizare', 12, 'WEEKS', (set) => set('Repartizare', 12, 'Săptămâni', 15)],
    ['număr impar de ore', 'Repartizare', 3, 'ODD_HOURS', (set) => set('Repartizare', 3, 'Ore pe semestru', 29)],
    ['grupă care trebuia împărțită', 'Repartizare', 8, 'SPLIT', (set) => set('Repartizare', 8, 'Grupe', 'abc261')],
    ['grupă împărțită deși încape', 'Repartizare', 13, 'SPLIT', (set) => set('Repartizare', 13, 'Grupe', 'abc251/1')],
    ['subgrupă la seminar', 'Repartizare', 3, 'SPLIT', (set) => set('Repartizare', 3, 'Grupe', 'abc261/1')],
    ['nicio sală destul de mare', 'Repartizare', 2, 'NO_ROOM', (set) => set('Săli', 2, 'Locuri', 30)],
    ['laborator fără destule calculatoare', 'Repartizare', 13, 'NO_ROOM', (set) => set('Săli', 5, 'Calculatoare', 11)],
    ['profesor supraîncărcat (două zile indisponibile)', 'Profesori', 3, 'TEACHER_LOAD', (set) => set('Opțiuni', 7, 'Valoare', 1)],
    ['grupă supraîncărcată', 'Grupe', 2, 'GROUP_LOAD', (set) => set('Opțiuni', 8, 'Valoare', 1)],
    ['săli insuficiente', 'Săli', undefined, 'ROOM_LOAD', (set) => (set('Opțiuni', 7, 'Valoare', 1), set('Repartizare', 9, 'Ore pe semestru', 120), set('Repartizare', 9, 'Perechi pe săptămână', 4))],
  ];

  for (const [name, sheet, row, code, change] of cases)
    it(name, () => {
      const r = run(change);
      expect(r.issues.filter((i) => i.severity === 'error').map((i) => [i.file, i.line, i.code])).toContainEqual([sheet, row, code]);
      expect(r.data).toBeUndefined();
    });
});

describe('avertismentele: datele se produc totuși', () => {
  it('sală și profesor nefolosite, limba străină, sâmbăta', () => {
    const r = run((set, s) => {
      s['Săli']!.push(['L-2', 'laborator', 5, 5, 'da', 'da']);
      s.Profesori!.push(['P-005', 'Economie', null, 'da']);
      set('Profesori', 2, 'Predă la grupele în limba străină', 'nu');
      set('Opțiuni', 4, 'Valoare', 'da');
    });
    expect(r.issues.map((i) => [i.severity, i.file, i.line, i.code])).toEqual([
      ['warning', 'Opțiuni', 4, 'SATURDAY'],
      ['warning', 'Repartizare', 5, 'LANGUAGE'],
      ['warning', 'Profesori', 6, 'UNUSED'],
      ['warning', 'Săli', 7, 'UNUSED'],
    ]);
    expect(r.data).toBeDefined();
  });
});

describe('scrierea', () => {
  const files = serializeSemester(importFaculty(base).data!, source);

  it('două treceri complete dau fișiere identice', async () => {
    const again = await readWorkbook(MINI);
    expect(serializeSemester(importFaculty(again.sheets).data!, again.source)).toEqual(files);
  });

  it('o eroare la scriere păstrează rezultatul anterior și nu lasă fișiere temporare', () => {
    const root = mkdtempSync(join(tmpdir(), 'ra-sem-'));
    const dir = join(root, 'semester');
    writeSemester(dir, files);
    expect(readdirSync(dir).sort()).toEqual(files.map(([n]) => n).sort());
    writeFileSync(join(dir, 'notite.txt'), 'al autorului');
    const before = readFileSync(join(dir, 'rooms.csv'), 'utf8');
    expect(() => writeSemester(dir, [['rooms.csv', 'altceva'], ['lipsa/x.csv', '']])).toThrow();
    expect(readFileSync(join(dir, 'rooms.csv'), 'utf8')).toBe(before);
    expect(readdirSync(root)).toEqual(['semester']);
    writeSemester(dir, files);
    expect(existsSync(join(dir, 'notite.txt'))).toBe(true);
  });
});
