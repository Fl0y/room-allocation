// Hook-ul SessionStart (`.claude/hooks/session-context.ts`, D52): ce adaugă în context și că nu pică.

import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { nextStepFrom, render, type SessionState } from '../../.claude/hooks/session-context.ts';

const base: SessionState = {
  source: 'startup',
  branch: 'docs/x',
  dirty: [],
  behindMain: 0,
  branchPr: null,
  openPrs: [],
  issues: [],
  nextStep: null,
};

describe('hook-ul SessionStart — pasul următor din handoff.md', () => {
  it('extrage secțiunea până la titlul următor', () => {
    const h = '# Starea\n\n## Pasul următor\n\n1. Merge.\n2. Restul.\n\n## De știut\n\n- x';
    expect(nextStepFrom(h)).toBe('1. Merge.\n2. Restul.');
  });

  it('secțiunea de la final și lipsa ei', () => {
    expect(nextStepFrom('## Pasul următor\n\nUltimul pas.')).toBe('Ultimul pas.');
    expect(nextStepFrom('# Fără secțiune')).toBeNull();
  });

  it('scurtează o secțiune lungă', () => {
    const text = nextStepFrom(`## Pasul următor\n\n${'a'.repeat(5000)}`)!;
    expect(text.length).toBeLessThan(1300);
    expect(text).toContain('handoff.md');
  });

  it('handoff.md real are secțiunea', () => {
    const real = readFileSync(fileURLToPath(new URL('../../info_pack/docs/handoff.md', import.meta.url)), 'utf8');
    expect(nextStepFrom(real)).not.toBeNull();
  });
});

describe('hook-ul SessionStart — textul', () => {
  it('avertizează pe main', () => {
    expect(render({ ...base, branch: 'main' })).toContain('ATENȚIE: pe main');
  });

  it('avertizează când PR-ul ramurii a intrat deja', () => {
    const t = render({ ...base, branchPr: { number: 1, title: 'x', state: 'MERGED' } });
    expect(t).toContain('(#1) este MERGED');
    expect(render({ ...base, branchPr: { number: 4, title: 'x', state: 'OPEN' } })).toContain('PR #4 deschis');
  });

  it('modificările necomise, ramura în urmă, issues needs-triage', () => {
    const t = render({
      ...base,
      dirty: Array.from({ length: 10 }, (_, i) => `M f${i}`),
      behindMain: 3,
      issues: [
        { number: 2, title: 'a', labels: ['task'] },
        { number: 3, title: 'b', labels: ['bug', 'needs-triage'] },
      ],
    });
    expect(t).toContain('Modificări necomise (10)');
    expect(t).toContain('încă 2');
    expect(t).toContain('În urma lui origin/main cu 3');
    expect(t).toContain('1 needs-triage');
    expect(t).toContain('#3 b [bug, needs-triage]');
  });

  it('spune când GitHub nu a răspuns', () => {
    expect(render({ ...base, openPrs: null, issues: null })).toContain('GitHub indisponibil');
  });

  it('rămâne scurt și cu multe issues', () => {
    const issues = Array.from({ length: 50 }, (_, i) => ({ number: i, title: 'titlu '.repeat(10), labels: ['task'] }));
    const t = render({ ...base, issues, nextStep: 'x'.repeat(1200) });
    expect(t.length).toBeLessThan(4000);
    expect(t).toContain('încă 38');
  });
});

describe('hook-ul SessionStart — rulat ca proces (fără rețea)', () => {
  it('codul 0 și starea pe stdout', () => {
    const script = fileURLToPath(new URL('../../.claude/hooks/session-context.ts', import.meta.url));
    const r = spawnSync('node', [script], {
      input: JSON.stringify({ source: 'startup' }),
      encoding: 'utf8',
      env: { ...process.env, RA_SESSION_OFFLINE: '1' },
    });
    expect(r.status).toBe(0);
    expect(r.stdout).toContain('Ramura:');
    expect(r.stdout).toContain('Pasul următor');
  });
});
