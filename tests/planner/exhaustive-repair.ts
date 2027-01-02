// Căutarea exhaustivă a celei mai bune reparări pe date foarte mici, scrisă separat de solver și de euristică:
// încearcă fiecare loc pentru fiecare pereche fără sală și fiecare împărțire a sălilor pentru celelalte perechi.

import type { RepairCriterion, RepairRequest } from '../../src/semester/optimum.ts';

/** Cea mai mică listă de valori, în ordinea criteriilor cerute. */
export function bestRepair(q: RepairRequest): number[] {
  const d = q.data;
  const kids = (u: string): string[] => { const c = d.units.filter((x) => x.parent === u); return c.length ? c.flatMap((x) => kids(x.id)) : [u]; };
  const act = new Map(d.assignments.map((a) => [a.id, { ...a, groups: [...new Set(a.units.flatMap(kids))] }]));
  const sizeOf = (g: string) => d.units.find((u) => u.id === g)!.size!;
  const suits = (id: string, date: string, room: string) => {
    const a = act.get(id)!;
    const r = d.rooms.find((x) => x.id === room)!;
    const n = a.groups.reduce((s, g) => s + sizeOf(g), 0);
    return a.roomTypes.includes(r.type) && r.capacity >= n && (!a.minComputers || r.computers >= n) && !q.closures.some((c) => c.room === room && c.from <= date && date <= c.to);
  };
  const day = new Map(d.calendar.map((c) => [c.date, c]));
  const spots = q.open.map((p) => {
    const a = act.get(p.assignment)!;
    const out: { date: string; period: number; room: string }[] = [];
    for (const c of d.calendar) {
      if (!c.study || c.week !== day.get(p.date)!.week || c.week > a.weeks) continue;
      if (a.teachers.some((t) => (d.teachers.find((x) => x.id === t)!.unavailable as number[]).includes(c.weekday))) continue;
      for (let period = d.options.firstPeriod; period <= d.options.lastPeriod; period++)
        for (const r of d.rooms)
          if (suits(a.id, c.date, r.id) && (!q.sameHour || (c.date === p.date && period === p.period))) out.push({ date: c.date, period, room: r.id });
    }
    return out;
  });

  type Meeting = { assignment: string; date: string; period: number; room?: string; was?: string };
  const chosen: (Meeting & { series: string } | null)[] = [];
  const gaps = (list: Meeting[]) => {
    let n = 0;
    for (const g of new Set([...act.values()].flatMap((a) => a.groups)))
      for (const same of Map.groupBy(list.filter((m) => act.get(m.assignment)!.groups.includes(g)), (m) => m.date).values()) {
        const at = same.map((m) => m.period);
        n += Math.max(...at) - Math.min(...at) + 1 - at.length;
      }
    return n;
  };
  const before = gaps(q.held);
  /** Cele mai puține perechi mutate într-o zi; Infinity dacă sălile nu ajung sau o regulă nu este respectată. */
  const roomsOf = (date: string): number => {
    const all: Meeting[] = [...q.held.filter((h) => h.date === date).map((h) => ({ ...h, room: undefined, was: h.room })), ...chosen.filter((c) => c?.date === date).map((c) => c!)];
    for (const [i, x] of all.entries())
      for (const y of all.slice(i + 1)) {
        const [a, b] = [act.get(x.assignment)!, act.get(y.assignment)!];
        if (x.period === y.period && (a.groups.some((g) => b.groups.includes(g)) || a.teachers.some((t) => b.teachers.includes(t)))) return Infinity;
      }
    for (const g of new Set(all.flatMap((m) => act.get(m.assignment)!.groups))) if (all.filter((m) => act.get(m.assignment)!.groups.includes(g)).length > d.options.maxPairsPerDay) return Infinity;
    const blocks = [...Map.groupBy(all, (m) => m.assignment).values()];
    for (const b of blocks) {
      const at = b.map((m) => m.period).sort((x, y) => x - y);
      if (at.at(-1)! - at[0]! + 1 !== at.length) return Infinity; // aceeași activitate: perechi consecutive
    }
    let best = Infinity;
    const used = new Set<string>();
    const go = (i: number, moved: number) => {
      if (moved >= best) return;
      if (i === blocks.length) { best = moved; return; }
      const b = blocks[i]!;
      for (const r of d.rooms) {
        if (!suits(b[0]!.assignment, date, r.id) || b.some((m) => (m.room && m.room !== r.id) || used.has(`${m.period}|${r.id}`))) continue;
        for (const m of b) used.add(`${m.period}|${r.id}`);
        go(i + 1, moved + b.filter((m) => m.was && m.was !== r.id).length);
        for (const m of b) used.delete(`${m.period}|${r.id}`);
      }
    };
    go(0, 0);
    return best;
  };

  let best: number[] | undefined;
  const score = () => {
    const dates = new Set([...q.held.map((h) => h.date), ...chosen.flatMap((c) => (c ? [c.date] : []))]);
    const weeks = new Set(q.open.map((p) => day.get(p.date)!.week));
    let moves = 0;
    for (const x of dates) if (weeks.has(day.get(x)!.week)) moves += roomsOf(x);
    if (moves === Infinity) return;
    const placed = chosen.flatMap((c) => (c ? [c] : []));
    const v: Record<RepairCriterion, number> = {
      unplaced: chosen.length - placed.length, moves, windows: gaps([...q.held, ...placed]) - before,
      places: new Set(placed.map((c) => `${c.series}|${day.get(c.date)!.weekday}|${c.period}|${c.room}`)).size,
    };
    if (q.maxPlaces !== undefined && v.places > q.maxPlaces) return;
    const list = q.criteria.map((c) => v[c]);
    const i = best ? list.findIndex((x, k) => x !== best![k]) : 0;
    if (!best || (i >= 0 && list[i]! < best[i]!)) best = list;
  };
  const go = (i: number) => {
    if (i === q.open.length) return score();
    const { assignment, series } = q.open[i]!;
    for (const s of [null, ...spots[i]!]) {
      chosen.push(s && { assignment, series, ...s });
      go(i + 1);
      chosen.pop();
    }
  };
  go(0);
  return best!;
}
