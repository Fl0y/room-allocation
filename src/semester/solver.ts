// Pornirea solverului (planner/) într-un container Docker, fără rețea: problema intră prin stdin, orarul iese
// prin stdout.

import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import type { PlanOptions, PlanResponse } from './plan.ts';
import type { RepairRequest, RepairResponse } from './optimum.ts';
import type { SemesterData } from './types.ts';

const IMAGE = 'room-allocation-planner';
const CONTEXT = fileURLToPath(new URL('../../planner', import.meta.url));

function docker(args: string[], input = ''): Promise<string> {
  return new Promise((resolve, reject) => {
    const child = spawn('docker', args, { stdio: ['pipe', 'pipe', 'pipe'] });
    let out = '';
    let err = '';
    child.stdout.setEncoding('utf8').on('data', (x: string) => (out += x));
    child.stderr.setEncoding('utf8').on('data', (x: string) => (err += x));
    child.on('error', () => reject(new Error('Docker nu poate fi pornit; porniți Docker Desktop')));
    child.on('close', (code) => (code === 0 ? resolve(out) : reject(new Error(`docker ${args[0]} a eșuat (cod ${code}): ${err.trim().slice(-1500)}`))));
    child.stdin.on('error', () => {}); // procesul s-a închis mai devreme; eroarea vine prin „close”
    child.stdin.end(input);
  });
}

/** Construiește imaginea; dacă nimic nu s-a schimbat, Docker o ia din cache. */
export const buildSolver = (): Promise<string> => docker(['build', '-q', '-t', IMAGE, CONTEXT]);

export async function runSolver(data: SemesterData, options: PlanOptions): Promise<PlanResponse> {
  return JSON.parse(await docker(['run', '--rm', '-i', '--network', 'none', IMAGE], JSON.stringify({ data, ...options }))) as PlanResponse;
}

/** Optimul reparării după o închidere (planner/repair.py). */
export async function runRepair(request: RepairRequest & Omit<PlanOptions, 'workers'>): Promise<RepairResponse> {
  return JSON.parse(await docker(['run', '--rm', '-i', '--network', 'none', IMAGE, 'python', 'repair.py'], JSON.stringify(request))) as RepairResponse;
}
