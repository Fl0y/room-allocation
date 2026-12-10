// Hook-ul de protecție al Claude Code (`.claude/hooks/guard.ts`, D47, D48, D52): ce blochează și ce lasă să treacă.

import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { bodyFile, check, type HookInput } from '../../.claude/hooks/guard.ts';

const bash = (command: string): HookInput => ({ tool_name: 'Bash', tool_input: { command } });
const BRANCH = 'etapa/test';

describe('hook-ul de protecție — blocări', () => {
  it.each([
    ['gh pr merge 12 --rebase', BRANCH],
    ['git push --force', BRANCH],
    ['git push -f origin etapa/test', BRANCH],
    ['git push origin +etapa/test', BRANCH],
    ['git push --force-with-lease origin etapa/test', BRANCH],
    ['git push origin main', BRANCH],
    ['git push origin HEAD:main', BRANCH],
    ['git -C /x/room-allocation push origin main', BRANCH],
    ['cd /x && git push --force', BRANCH],
    ['git commit -F - <<EOF\nfeat: x\n\nCo-Authored-By: Claude <noreply@anthropic.com>\nEOF', BRANCH],
    ['git push --all', BRANCH],
    ['git push', 'main'],
    ['git commit -m "x"', 'main'],
    ['git add . && git commit -m "x\n\nCo-Authored-By: Claude <noreply@anthropic.com>"', BRANCH],
    ['git commit -m "🤖 Generated with Claude Code"', BRANCH],
    ['cat ../room-allocation-data/real/raw/orar.xlsx', BRANCH],
    ['ls ~/Desktop/academic_project/room-allocation-data/real/pseudonyms.csv', BRANCH],
    ['gh issue delete 4 --yes', BRANCH],
    ['gh issue create --title "x" --body "vezi Claude outputs/personal/descriere-tema.md"', BRANCH],
    ["gh pr create --title x --body-file - <<'EOF'\nDetalii în Claude outputs/personal/decanat.md\nEOF", BRANCH],
    ['gh issue comment 3 --body "fișierul real/raw/orar.xlsx"', BRANCH],
    ['git add -f "Claude outputs/personal/a.md"', BRANCH],
    ['git add --force .env', BRANCH],
    ['git add -Af .', BRANCH],
    ['git switch main && git commit -m "x"', BRANCH],
    ['git checkout main && git push', BRANCH],
  ])('%s (ramura %s)', (command, branch) => {
    expect(check(bash(command), branch)).not.toBeNull();
  });

  it('scrierea în room-allocation-data/real/', () => {
    const input: HookInput = { tool_name: 'Write', tool_input: { file_path: '/x/room-allocation-data/real/canonical/rooms.csv' } };
    expect(check(input, BRANCH)).not.toBeNull();
  });
});

describe('hook-ul de protecție — permise', () => {
  it.each([
    'git push -u origin etapa/test',
    'git push',
    'git commit -m "docs: actualizează CLAUDE.md și regulile Git"',
    'git switch -c docs/main-page',
    'git log --oneline main..HEAD',
    'gh pr create --base main --title "x" --body-file /tmp/body.md',
    'npm test',
    'echo "git push --force origin main"',
    "cat > skill.md <<'EOF'\n1. Fă commit cu git, fără `Co-Authored-By`.\n- git commit pe main e interzis\nEOF",
    'git add a.md && git commit -m "docs: regulile pentru git push pe main"',
    'ls ../room-allocation-data/synthetic/canonical',
    'gh issue create --title "x" --body-file /tmp/b.md --label task,needs-triage',
    'gh issue list --state open',
    'gh pr create --title x --body "documentele personale stau în `Claude outputs/personal/`, în afara Git (D53)"',
    'git add AGENTS.md .github/',
    'git add -A',
  ])('%s', (command) => {
    expect(check(bash(command), BRANCH)).toBeNull();
  });

  it('push-ul după crearea ramurii, în aceeași comandă (ramura se urmărește prin `git switch -c`)', () => {
    expect(check(bash('git switch -c docs/x && git push -u origin docs/x'), 'main')).toBeNull();
    expect(check(bash('git checkout -b fix/12-y && git commit -m "fix: y"'), 'main')).toBeNull();
  });

  it('scrierea în documentele personale (D53)', () => {
    expect(check({ tool_name: 'Write', tool_input: { file_path: '/x/room-allocation/Claude outputs/personal/nota.md' } }, BRANCH)).toBeNull();
  });

  it('scrierea în cod și în setul sintetic', () => {
    expect(check({ tool_name: 'Edit', tool_input: { file_path: '/x/room-allocation/src/engine/score.ts' } }, BRANCH)).toBeNull();
    expect(check({ tool_name: 'Write', tool_input: { file_path: '/x/room-allocation-data/synthetic/canonical/a.csv' } }, BRANCH)).toBeNull();
  });
});

describe('hook-ul de protecție — corpul din --body-file', () => {
  const files: Record<string, string> = {
    '/s/ok.md': 'Closes #2\n\nDocumentele personale rămân în afara Git (D53).',
    '/s/raw.md': 'Am citit real/raw/orar.xlsx',
    '/s/personal.md': 'Rezumatul din Claude outputs/personal/decanat.md',
  };
  const read = (p: string) => files[p] ?? null;
  const gh = (f: string) => bash(`gh pr create --base main --title x --body-file ${f}`);

  it('blochează fișierul cu căi interzise', () => {
    expect(check(gh('/s/raw.md'), BRANCH, read)).not.toBeNull();
    expect(check(gh('/s/personal.md'), BRANCH, read)).not.toBeNull();
    expect(check(bash('gh issue create -t x -F /s/personal.md'), BRANCH, read)).not.toBeNull();
  });

  it('permite fișierul curat sau inexistent', () => {
    expect(check(gh('/s/ok.md'), BRANCH, read)).toBeNull();
    expect(check(gh('/s/lipsa.md'), BRANCH, read)).toBeNull();
  });

  it('găsește calea fișierului (cu ghilimele, cu =, relativă la cwd)', () => {
    expect(bodyFile('gh pr create --body-file "/a b/c.md"')).toBe('/a b/c.md');
    expect(bodyFile('gh issue create --body-file=/a/c.md')).toBe('/a/c.md');
    expect(bodyFile('gh issue create -F c.md', '/r')).toBe('/r/c.md');
    expect(bodyFile('gh issue create -F -')).toBeNull();
  });
});

describe('hook-ul de protecție — rulat ca proces (ca în Claude Code)', () => {
  const script = fileURLToPath(new URL('../../.claude/hooks/guard.ts', import.meta.url));
  const run = (input: HookInput) => spawnSync('node', [script], { input: JSON.stringify(input), encoding: 'utf8' });

  it('codul 2 și motivul în stderr la blocare', () => {
    const r = run(bash('gh pr merge 3'));
    expect(r.status).toBe(2);
    expect(r.stderr).toContain('D47');
  });

  it('codul 0 când acțiunea e permisă', () => {
    expect(run(bash('npm test')).status).toBe(0);
  });
});
