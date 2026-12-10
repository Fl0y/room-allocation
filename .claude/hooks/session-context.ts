// Hook SessionStart pentru Claude Code (D52): la pornirea, reluarea sau compactarea sesiunii adaugă în
// context starea care altfel se descoperă abia mai târziu: ramura (cu avertisment dacă e `main` sau dacă
// PR-ul ei a intrat deja), cât e în urma lui `origin/main`, modificările necomise, PR-urile și issue-urile
// deschise, pasul următor din `handoff.md`. Nu blochează nimic și nu înlocuiește citirea din docs-guide.md §1.
// Ce scrie pe stdout ajunge în contextul agentului. Fără rețea (teste, CI): RA_SESSION_OFFLINE=1.
// Testat în `tests/tools/session-context.test.ts`.

import { execFile } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

export interface Pr {
  number: number;
  title: string;
  state?: string;
  headRefName?: string;
}
export interface Issue {
  number: number;
  title: string;
  labels: string[];
}
export interface SessionState {
  source: string;
  branch: string;
  dirty: string[];
  /** Commit-urile din `origin/main` care lipsesc din ramură; `null` dacă nu s-a putut afla. */
  behindMain: number | null;
  /** Ultimul PR al ramurii curente (orice stare); `null` dacă nu există sau GitHub n-a răspuns. */
  branchPr: Pr | null;
  /** `null` = GitHub indisponibil (fără rețea sau `gh` neautentificat). */
  openPrs: Pr[] | null;
  issues: Issue[] | null;
  nextStep: string | null;
}

const MAX_DIRTY = 8;
const MAX_ISSUES = 12;
const MAX_NEXT_STEP = 1200;

/** Secțiunea „## Pasul următor” din handoff.md, fără titlu, scurtată la nevoie. */
export function nextStepFrom(handoff: string): string | null {
  const m = /^## Pasul următor\s*\n([\s\S]*?)(?=^## |(?![\s\S]))/m.exec(handoff);
  if (!m) return null;
  const text = m[1]!.trim();
  if (!text) return null;
  return text.length > MAX_NEXT_STEP ? `${text.slice(0, MAX_NEXT_STEP).trimEnd()} … (continuarea în handoff.md)` : text;
}

/** Textul adăugat în context. */
export function render(s: SessionState): string {
  const out: string[] = [];
  const when = s.source === 'compact' ? 'după compactare' : s.source === 'resume' ? 'la reluare' : 'la pornire';
  out.push(`Starea proiectului ${when} (hook SessionStart, D52; nu înlocuiește citirea din docs-guide.md §1):`);

  let branchLine = `- Ramura: ${s.branch || '(necunoscută)'}`;
  if (s.branch === 'main') branchLine += ' — ATENȚIE: pe main nu se fac commit-uri; creează o ramură pentru sarcină (D47, /incepe).';
  else if (s.branchPr && s.branchPr.state && s.branchPr.state !== 'OPEN')
    branchLine += ` — ATENȚIE: PR-ul ramurii (#${s.branchPr.number}) este ${s.branchPr.state}; lucrul nou începe pe o ramură nouă din main actualizat.`;
  else if (s.branchPr) branchLine += ` (PR #${s.branchPr.number} deschis)`;
  out.push(branchLine);

  if (s.behindMain) out.push(`- În urma lui origin/main cu ${s.behindMain} commit-uri.`);
  if (s.dirty.length) {
    const shown = s.dirty.slice(0, MAX_DIRTY).join('; ');
    const more = s.dirty.length > MAX_DIRTY ? `; … încă ${s.dirty.length - MAX_DIRTY}` : '';
    out.push(`- Modificări necomise (${s.dirty.length}): ${shown}${more}. Nu le șterge; întreabă autorul dacă nu țin de sarcină.`);
  }

  if (s.openPrs === null || s.issues === null) out.push('- GitHub indisponibil: PR-urile și issue-urile nu au fost citite (`gh pr list`, `gh issue list`).');
  if (s.openPrs?.length) out.push(`- PR-uri deschise: ${s.openPrs.map((p) => `#${p.number} ${p.title} (${p.headRefName ?? '?'})`).join('; ')}.`);
  if (s.issues) {
    const triage = s.issues.filter((i) => i.labels.includes('needs-triage')).length;
    out.push(`- Issues deschise: ${s.issues.length}${triage ? `, dintre care ${triage} needs-triage (triajul îl face autorul)` : ''}.`);
    for (const i of s.issues.slice(0, MAX_ISSUES)) out.push(`  - #${i.number} ${i.title}${i.labels.length ? ` [${i.labels.join(', ')}]` : ''}`);
    if (s.issues.length > MAX_ISSUES) out.push(`  - … încă ${s.issues.length - MAX_ISSUES} (\`gh issue list\`)`);
  }

  if (s.nextStep) out.push('', 'Pasul următor (din handoff.md):', s.nextStep);
  return out.join('\n');
}

// ---- culegerea stării (git, gh); fiecare pas eșuat devine `null`, hook-ul nu pică niciodată ----

function run(cmd: string, args: string[], cwd: string, timeout = 8000): Promise<string | null> {
  return new Promise((done) => {
    execFile(cmd, args, { cwd, timeout, encoding: 'utf8' }, (err, stdout) => done(err ? null : stdout));
  });
}

async function json<T>(cmd: string, args: string[], cwd: string): Promise<T | null> {
  const out = await run(cmd, args, cwd);
  if (out === null) return null;
  try {
    return JSON.parse(out) as T;
  } catch {
    return null;
  }
}

export async function collect(cwd: string, source: string, offline: boolean): Promise<SessionState> {
  const branch = (await run('git', ['branch', '--show-current'], cwd))?.trim() ?? '';
  const status = (await run('git', ['status', '--short'], cwd)) ?? '';
  const dirty = status.split('\n').map((l) => l.trim()).filter(Boolean);

  let behindMain: number | null = null;
  let branchPr: Pr | null = null;
  let openPrs: Pr[] | null = null;
  let issues: Issue[] | null = null;

  if (!offline) {
    const [, prOfBranch, prs, iss] = await Promise.all([
      run('git', ['fetch', '--quiet', 'origin', 'main'], cwd),
      branch && branch !== 'main'
        ? json<Pr[]>('gh', ['pr', 'list', '--state', 'all', '--head', branch, '--json', 'number,title,state', '--limit', '1'], cwd)
        : Promise.resolve([] as Pr[]),
      json<Pr[]>('gh', ['pr', 'list', '--state', 'open', '--json', 'number,title,headRefName', '--limit', '10'], cwd),
      json<{ number: number; title: string; labels: { name: string }[] }[]>(
        'gh',
        ['issue', 'list', '--state', 'open', '--json', 'number,title,labels', '--limit', '50'],
        cwd,
      ),
    ]);
    branchPr = prOfBranch?.[0] ?? null;
    openPrs = prs;
    issues = iss?.map((i) => ({ number: i.number, title: i.title, labels: i.labels.map((l) => l.name) })) ?? null;
  }
  const behind = await run('git', ['rev-list', '--count', 'HEAD..origin/main'], cwd);
  if (behind !== null) behindMain = Number(behind.trim()) || 0;

  let nextStep: string | null = null;
  try {
    nextStep = nextStepFrom(readFileSync(join(cwd, 'info_pack/docs/handoff.md'), 'utf8'));
  } catch {
    nextStep = null;
  }
  return { source, branch, dirty, behindMain, branchPr, openPrs, issues, nextStep };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  let input: { source?: string; cwd?: string } = {};
  try {
    input = JSON.parse(readFileSync(0, 'utf8') || '{}');
  } catch {
    input = {};
  }
  const cwd = process.env.CLAUDE_PROJECT_DIR || input.cwd || process.cwd();
  const offline = process.env.RA_SESSION_OFFLINE === '1';
  collect(cwd, input.source ?? 'startup', offline)
    .then((s) => process.stdout.write(`${render(s)}\n`))
    .catch(() => process.stdout.write('Hook SessionStart: starea proiectului nu a putut fi citită.\n'));
}
