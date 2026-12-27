// Singurul loc din src/semester/ care atinge discul: citirea fișierului Excel și scrierea semestrului.

import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import readXlsx from 'read-excel-file/node';
import type { Cell, Sheets } from './parse.ts';

export async function readWorkbook(path: string): Promise<{ sheets: Sheets; source: { file: string; sha256: string } }> {
  const bytes = readFileSync(path);
  const book = await readXlsx(bytes);
  return {
    sheets: Object.fromEntries(book.map((s) => [s.sheet.normalize('NFC'), s.data as Cell[][]])),
    source: { file: basename(path), sha256: createHash('sha256').update(bytes).digest('hex') },
  };
}

/** Scrie toate fișierele într-un folder temporar alăturat și abia apoi le mută: o eroare nu strică rezultatul anterior. */
export function writeSemester(dir: string, files: readonly (readonly [name: string, content: string])[]): void {
  mkdirSync(dirname(dir), { recursive: true });
  const tmp = mkdtempSync(`${dir}.tmp-`);
  try {
    for (const [name, content] of files) writeFileSync(join(tmp, name), content);
    mkdirSync(dir, { recursive: true });
    for (const [name] of files) renameSync(join(tmp, name), join(dir, name));
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
}
