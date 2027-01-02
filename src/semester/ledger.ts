// Deciziile pe disc (etapa 4): citirea orarului de bază cu deciziile luate și scrierea unei decizii noi, doar dacă
// orarul rezultat trece verificatorul.

import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { addRows, buildState, type State } from './days.ts';
import { CHANGES_FILE, DISRUPTIONS_FILE, EVENTS_FILE, serializeLedger, TIMETABLE_FILE } from './format.ts';
import { readSemester, writeSemester } from './io.ts';
import { parseLedger, parseTimetable } from './read.ts';
import type { Ledger, Placement, SemesterData } from './types.ts';
import { verifyChanges, type ChangesResult } from './verify-changes.ts';

const FILES = [CHANGES_FILE, DISRUPTIONS_FILE, EVENTS_FILE] as const;
const TRACE = 'changes.json';

export class Semester {
  readonly data: SemesterData;
  readonly placements: Placement[];
  state: State;
  checked: ChangesResult;
  private readonly dir: string;
  private readonly sha: string;

  constructor(dir: string) {
    this.dir = dir;
    this.data = readSemester(dir);
    const path = join(dir, TIMETABLE_FILE);
    if (!existsSync(path)) throw new Error('orarul nu există; îl produce `npm run semester:plan`');
    const text = readFileSync(path, 'utf8');
    this.sha = createHash('sha256').update(text).digest('hex');
    const { placements, issues } = parseTimetable(text);
    if (issues.length) throw new Error(`${TIMETABLE_FILE} nu se poate citi: ${issues[0]!.message}`);
    this.placements = placements;
    const found = FILES.filter((f) => existsSync(join(dir, f)));
    if (found.length) {
      const made = JSON.parse(readFileSync(join(dir, TRACE), 'utf8')) as { timetableSha256: string };
      if (made.timetableSha256 !== this.sha)
        throw new Error(`deciziile din ${found.join(', ')} au fost luate pentru alt orar, deci nu se aplică. Puneți la loc orarul vechi sau mutați ${[...found, TRACE].join(', ')} din ${dir}`);
    }
    const ledger = parseLedger(Object.fromEntries(found.map((f) => [f, readFileSync(join(dir, f), 'utf8')])));
    this.checked = this.verify(ledger);
    this.state = buildState(this.data, placements, ledger);
  }

  verify(ledger: Ledger): ChangesResult {
    const r = verifyChanges(this.data, this.placements, ledger);
    if (r.issues.length) throw new Error(`orarul rezultat ar avea ${r.issues.length} probleme; prima: ${r.issues[0]!.code} — ${r.issues[0]!.message}`);
    return r;
  }

  /** Verifică și scrie; la orice problemă, fișierele și starea rămân cele dinainte. */
  save(ledger: Ledger): void {
    const state = addRows(this.data, this.placements, ledger, {});
    const checked = this.verify(state.ledger);
    writeSemester(this.dir, [...serializeLedger(state.ledger), [TRACE, `${JSON.stringify({ timetableSha256: this.sha }, null, 2)}\n`]]);
    this.state = state;
    this.checked = checked;
  }
  add(more: Partial<Ledger>): void {
    this.save(addRows(this.data, this.placements, this.state.ledger, more).ledger);
  }
}
