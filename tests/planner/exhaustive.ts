// Căutarea exhaustivă a celui mai bun orar pe date foarte mici, scrisă separat de planificator și de verificator:
// încearcă fiecare loc pentru fiecare serie. Referință pentru optimul planificatorului.

import type { SemesterData } from '../../src/semester/types.ts';

interface Spot { d: number; p: number; q: string; room: string; lost: number }
const overlap = (a: string, b: string) => a === 'all' || b === 'all' || a === b;

/**
 * Valorile primelor `depth` criterii, în ordinea lor, pentru cel mai bun orar; `undefined` dacă nu există niciunul.
 * O ramură se abandonează doar când sigur nu poate da ceva mai bun.
 */
export function bestByExhaustion(data: SemesterData, depth = 5): number[] | undefined {
  const { firstPeriod, lastPeriod, maxPairsPerDay } = data.options;
  const kids = (u: string): string[] => { const c = data.units.filter((x) => x.parent === u); return c.length ? c.flatMap((x) => kids(x.id)) : [u]; };
  const items = data.series.map((s) => {
    const a = data.assignments.find((x) => x.id === s.assignment)!;
    const groups = [...new Set(a.units.flatMap(kids))];
    const n = groups.reduce((sum, g) => sum + data.units.find((u) => u.id === g)!.size!, 0);
    const spots: Spot[] = [];
    for (let d = 1; d <= 5; d++) {
      if (a.teachers.some((t) => (data.teachers.find((x) => x.id === t)!.unavailable as number[]).includes(d))) continue;
      for (const q of s.parities) {
        const days = data.calendar.filter((c) => c.weekday === d && c.study && c.week <= a.weeks && overlap(q, c.parity)).length;
        for (let p = firstPeriod; p <= lastPeriod; p++)
          for (const r of data.rooms)
            if (a.roomTypes.includes(r.type) && r.capacity >= n && (!a.minComputers || r.computers >= n)) spots.push({ d, p, q, room: r.id, lost: Math.max(0, s.pairs - days) });
      }
    }
    return { a, groups, spots };
  });
  // seriile cu cele mai puține locuri, întâi
  items.sort((x, y) => x.spots.length - y.spots.length);

  /** Cât se pierde cel puțin cu seriile de la `i` încolo. */
  const rest = [...items.map((_, i) => items.slice(i).reduce((n, x) => n + Math.min(...x.spots.map((c) => c.lost)), 0)), 0];
  let best: number[] | undefined;
  const chosen: Spot[] = [];
  const less = (x: number[], y: number[]) => { const i = x.findIndex((v, k) => v !== y[k]); return i >= 0 && x[i]! < y[i]!; };
  const score = (lost: number): number[] | undefined => {
    let windows = 0, single = 0, teacher = 0, late = 0;
    const periodsOf = (has: (i: number) => boolean, d: number, w: string) => chosen.flatMap((c, i) => (c.d === d && overlap(c.q, w) && has(i) ? [c.p] : [])).sort((x, y) => x - y);
    const gaps = (l: number[]) => (l.length ? l.at(-1)! - l[0]! + 1 - l.length : 0);
    for (const w of ['odd', 'even'])
      for (let d = 1; d <= 5; d++) {
        for (const g of new Set(items.flatMap((x) => x.groups))) {
          const l = periodsOf((i) => items[i]!.groups.includes(g), d, w);
          if (l.length > maxPairsPerDay) return undefined;
          windows += gaps(l);
          single += Number(l.length === 1);
          late += l.filter((p) => p >= 6).length;
        }
        for (const t of new Set(items.flatMap((x) => x.a.teachers))) teacher += gaps(periodsOf((i) => items[i]!.a.teachers.includes(t), d, w));
        for (const a of new Set(items.map((x) => x.a))) if (gaps(periodsOf((i) => items[i]!.a === a, d, w))) return undefined;
      }
    return [lost, windows, single, teacher, late].slice(0, depth);
  };
  const visit = (i: number, lost: number) => {
    const atLeast = lost + rest[i]!;
    if (best && (atLeast > best[0]! || (atLeast === best[0]! && best.slice(1).every((v) => v === 0)))) return;
    if (i === items.length) {
      const s = score(lost);
      if (s && (!best || less(s, best))) best = s;
      return;
    }
    const x = items[i]!;
    for (const c of x.spots) {
      const clash = chosen.some((o, k) => {
        const y = items[k]!;
        if (o.d !== c.d || !overlap(o.q, c.q)) return false;
        if (x.a === y.a && o.room !== c.room) return true;
        return o.p === c.p && (o.room === c.room || x.a.teachers.some((t) => y.a.teachers.includes(t)) || x.groups.some((g) => y.groups.includes(g)));
      });
      if (clash) continue;
      chosen.push(c);
      visit(i + 1, lost + c.lost);
      chosen.pop();
    }
  };
  visit(0, 0);
  return best;
}
