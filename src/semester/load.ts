// Încărcările pe săptămână (perechi), din totalul de ore al semestrului: folosite de verificări și de raport.
// Se calculează pentru primele săptămâni, când au ore toți anii de studii (cazul cel mai încărcat).

import type { AssignmentIn, FacultyInput, GroupIn, RoomKind } from './types.ts';

/** Numărul de studenți al fiecărei unități; subgrupele există pentru orice grupă declarată cu două. */
export function unitSizes(groups: readonly GroupIn[]): Map<string, number> {
  const m = new Map<string, number>();
  for (const g of groups) {
    m.set(g.id, g.students);
    if (g.subgroups === 2) {
      m.set(`${g.id}/1`, Math.ceil(g.students / 2));
      m.set(`${g.id}/2`, Math.floor(g.students / 2));
    }
  }
  return m;
}

/** Activitățile încă active după primele `after` săptămâni. */
const active = (list: readonly AssignmentIn[], after: number) => list.filter((a) => a.weeks > after);
const weekly = (a: AssignmentIn) => a.hours / 2 / a.weeks;

export function weeklyLoads(f: FacultyInput, list: readonly AssignmentIn[] = f.assignments, after = 0): { teachers: Map<string, number>; units: Map<string, number> } {
  const teachers = new Map<string, number>();
  const units = new Map<string, number>();
  const add = (m: Map<string, number>, k: string, x: number) => m.set(k, (m.get(k) ?? 0) + x);
  const split = new Set(f.groups.filter((g) => g.subgroups === 2).map((g) => g.id));
  for (const a of active(list, after)) {
    for (const t of a.teachers) add(teachers, t, weekly(a));
    for (const u of a.units) for (const x of split.has(u) ? [`${u}/1`, `${u}/2`] : [u]) add(units, x, weekly(a));
  }
  return { teachers, units };
}

export interface RoomDemand { label: string; types: RoomKind[]; over: number; rooms: number; pairs: number; slots: number }

const POOLS: { label: string; types: RoomKind[] }[] = [
  { label: 'Curs și seminar', types: ['auditorium', 'seminar'] },
  { label: 'Laborator', types: ['lab'] },
  { label: 'Sport', types: ['sport'] },
  { label: 'Amfiteatre', types: ['auditorium'] },
  { label: 'Săli de seminar', types: ['seminar'] },
];

/**
 * Cererea față de sălile disponibile, pe tipuri și pe praguri de capacitate: activitățile care încap doar în
 * sălile mari pot fi prea multe chiar dacă media tipului este mică.
 */
export function roomDemand(f: FacultyInput, list: readonly AssignmentIn[] = f.assignments, after = 0): RoomDemand[] {
  const periods = f.options.lastPeriod - f.options.firstPeriod + 1;
  return POOLS.flatMap(({ label, types }) => {
    const rooms = f.rooms.filter((r) => types.includes(r.type));
    const caps = [...new Set(rooms.map((r) => r.capacity))].sort((a, b) => a - b);
    return [0, ...caps.slice(0, -1)].map((over) => {
      const big = rooms.filter((r) => r.capacity > over).length;
      const pairs = active(list, after).filter((a) => a.students > over && a.roomTypes.every((t) => types.includes(t))).reduce((s, a) => s + weekly(a), 0);
      return { label, types, over, rooms: big, pairs, slots: big * 5 * periods };
    });
  });
}
