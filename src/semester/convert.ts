// Conversia în formatul semestrului (specificația etapei 1, §4). Presupune date verificate (check.ts).

import { buildCalendar, buildSaturdays, firstStudyDay } from './calendar.ts';
import { unitSizes } from './load.ts';
import { buildSeries } from './series.ts';
import type { FacultyInput, ProgramSpan, SemesterAssignment, SemesterData, SemesterUnit } from './types.ts';

const code = (prefix: string, n: number) => `${prefix}-${String(n).padStart(3, '0')}`;

export function convertFaculty(f: FacultyInput): SemesterData {
  const holidays = new Map(f.holidays.map((h) => [h.date, h.name]));
  const sizes = unitSizes(f.groups);
  const units: SemesterUnit[] = [];
  const programs: ProgramSpan[] = [];
  const weeksMax = Math.max(...f.calendar.map((c) => c.weeks));
  const calendar = buildCalendar(f.options.start, weeksMax, holidays);
  const first = firstStudyDay(f.options.start, holidays);
  for (const p of f.programs)
    for (let y = 1; y <= p.years; y++) {
      const flux = `${p.id}-${y}`;
      units.push({ id: flux, kind: 'flux', name: `${p.name}, anul ${y}` });
      for (const g of f.groups.filter((x) => x.program === p.id && x.year === y)) {
        const split = g.subgroups === 2;
        units.push({ id: g.id, kind: 'group', parent: flux, size: split ? undefined : g.students, name: g.id });
        if (split) for (const n of [1, 2]) units.push({ id: `${g.id}/${n}`, kind: 'subgroup', parent: g.id, size: sizes.get(`${g.id}/${n}`), name: `${g.id}, subgrupa ${n}` });
      }
      const weeks = f.calendar.find((c) => c.program === p.id && c.year === y)!.weeks;
      const study = calendar.filter((d) => d.study && d.week <= weeks);
      programs.push({ unit: flux, weeks, first, last: study.at(-1)!.date, days: study.length });
    }

  const courses = new Map<string, string>();
  for (const a of f.assignments) if (!courses.has(a.course)) courses.set(a.course, code('D', courses.size + 1));
  const assignments = f.assignments.map((a, i): SemesterAssignment => ({
    id: code('A', i + 1), course: courses.get(a.course)!, activity: a.activity, teachers: a.teachers, units: a.units, roomTypes: a.roomTypes,
    minComputers: a.activity === 'lab' ? 'students' : null, pairs: a.hours / 2, weeks: a.weeks, students: a.students,
  }));
  const year = Number(f.options.start.slice(0, 4));
  return {
    academicYear: `${year}-${year + 1}`,
    options: f.options,
    rooms: f.rooms.map(({ row: _, ...r }) => r),
    units,
    teachers: f.teachers.map((t) => ({ id: t.id, unavailable: t.unavailable })),
    courses: [...courses].map(([name, id]) => ({ id, name })),
    assignments,
    series: buildSeries(assignments),
    programs,
    calendar,
    saturdays: f.options.saturday === 'nu' ? [] : buildSaturdays(f.options.start, weeksMax, holidays),
  };
}
