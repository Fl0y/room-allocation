// Fluxul complet al etapei 1, fără disc: foile Excel → verificare → datele semestrului.

import type { Issue } from '../data/format.ts';
import { checkFaculty } from './check.ts';
import { convertFaculty } from './convert.ts';
import { parseFaculty, type Sheets } from './parse.ts';
import type { FacultyInput, SemesterData } from './types.ts';

export interface ImportResult {
  input: FacultyInput;
  issues: Issue[];
  /** Lipsește dacă există cel puțin o eroare. */
  data?: SemesterData;
}

export function importFaculty(sheets: Sheets): ImportResult {
  const { input, issues } = parseFaculty(sheets);
  const failed = (list: Issue[]) => list.some((i) => i.severity === 'error');
  // cu celule necitite, verificările dintre foi ar raporta doar consecințe
  if (failed(issues)) return { input, issues };
  issues.push(...checkFaculty(input));
  return failed(issues) ? { input, issues } : { input, issues, data: convertFaculty(input) };
}
