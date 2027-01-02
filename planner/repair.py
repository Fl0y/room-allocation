"""Optimul reparării după închiderea unei săli (info_pack/specs/04-adaptarea.md, partea C).

Intrare (stdin, JSON): {"data": datele semestrului, "open": perechile fără sală [{id, series, assignment, date, period}],
"held": perechile care au loc [{id, assignment, date, period, room}], "closures": [{room, from, to}],
"sameHour": perechile din "open" pot primi doar altă sală la ora lor, "criteria": ordinea criteriilor,
"maxPlaces": cel mult atâtea locuri noi diferite (opțional), "seconds", "seed"}.
Ieșire (stdout, JSON): {"solver", "seconds", "criteria": [{name, value, optimal}], "placed": [...], "moved": [...]}.

O pereche fără sală se poate pune doar în săptămâna ei, luni–vineri. Perechile din "held" își păstrează ora; sala lor
se poate schimba oricât (euristica are voie cel mult două mutări), deci optimul nu poate fi mai slab decât euristica.
Regulile sunt scrise aici din nou, fără cod comun cu euristica.
"""

import json
import sys
import time
from collections import defaultdict

import ortools
from ortools.sat.python import cp_model

from planner import Instance


def gaps(periods):
    return max(periods) - min(periods) + 1 - len(periods) if periods else 0


class Repair:
    def __init__(self, request):
        data = request["data"]
        self.inst = Instance(data)
        self.open = request["open"]
        self.same_hour = request["sameHour"]
        self.closures = request["closures"]
        self.calendar = {c["date"]: c for c in data["calendar"] if c["study"]}
        week_of = {c["date"]: c["week"] for c in data["calendar"]}
        weeks = {week_of[p["date"]] for p in self.open}
        self.held = [p for p in request["held"] if p["date"] in self.calendar and week_of[p["date"]] in weeks]
        self.week_of = week_of
        self.m = cp_model.CpModel()
        self.terms = {}
        self.build()

    def rooms(self, assignment, date):
        shut = {c["room"] for c in self.closures if c["from"] <= date <= c["to"]}
        return [r for r in self.inst.assignments[assignment]["rooms"] if r not in shut]

    def build(self):
        m, inst = self.m, self.inst
        busy_atoms = defaultdict(set)  # (grupă, dată) → perechile ocupate de cele care au loc
        busy_teachers = defaultdict(set)
        blocks = defaultdict(list)  # (activitate, dată) → perechile care au loc
        for p in self.held:
            a = inst.assignments[p["assignment"]]
            blocks[p["assignment"], p["date"]].append(p)
            for g in a["atoms"]:
                busy_atoms[g, p["date"]].add(p["period"])
            for t in a["teachers"]:
                busy_teachers[t, p["date"]].add(p["period"])

        # ── Unde poate ajunge fiecare pereche fără sală ──
        self.x = {}  # (pereche, dată, ora, sala)
        at = defaultdict(list)  # (activitate, dată, ora) → perechile fără sală puse acolo
        self.none = {}
        unplaced, same = [], defaultdict(list)
        for q in self.open:
            a = inst.assignments[q["assignment"]]
            options = []
            for date, c in self.calendar.items():
                if c["week"] != self.week_of[q["date"]] or c["week"] > a["weeks"] or c["weekday"] not in a["days"]:
                    continue
                for period in inst.periods:
                    if self.same_hour and (date, period) != (q["date"], q["period"]):
                        continue
                    if any(period in busy_atoms[g, date] for g in a["atoms"]) or any(period in busy_teachers[t, date] for t in a["teachers"]):
                        continue
                    for room in self.rooms(q["assignment"], date):
                        v = self.x[q["id"], date, period, room] = m.new_bool_var("")
                        options.append(v)
                        at[q["assignment"], date, period].append(v)
            none = m.new_bool_var("")
            m.add_exactly_one([*options, none])
            unplaced.append(none)
            self.none[q["id"]] = none
            same[q["assignment"], q["date"]].append(none)
        if self.same_hour:  # perechile consecutive ale aceleiași activități rămân împreună (D06)
            for first, *rest in same.values():
                for v in rest:
                    m.add(v == first)
        self.terms["unplaced"] = unplaced

        # ── Sala: una pentru toate perechile unei activități într-o zi ──
        taken = defaultdict(list)  # (dată, ora, sala)
        moves = []
        self.room = {}
        by_day = defaultdict(list)
        info = {q["id"]: q for q in self.open}
        for (pid, date, period, room), v in self.x.items():
            by_day[info[pid]["assignment"], date].append((period, room, v))
            taken[date, period, room].append(v)
        for key in {**blocks, **by_day}:
            assignment, date = key
            here = {r: m.new_bool_var("") for r in self.rooms(assignment, date)}
            if key in blocks:
                m.add_exactly_one(here.values())
                for p in blocks[key]:
                    self.room[p["id"]] = (p, here)
                    for r, v in here.items():
                        taken[date, p["period"], r].append(v)
                    moves.append(1 - here[p["room"]])
            else:
                m.add_at_most_one(here.values())
            for _, r, v in by_day.get(key, []):
                m.add_implication(v, here[r])
            # perechile activității din acea zi sunt consecutive (D60)
            if key in by_day:
                fixed = {p["period"] for p in blocks.get(key, [])}
                on = {p: 1 if p in fixed else sum(at.get((assignment, date, p), [])) for p in inst.periods}
                ps = list(inst.periods)
                for i in range(len(ps)):
                    for k in range(i + 2, len(ps)):
                        for j in range(i + 1, k):
                            m.add(on[ps[i]] + on[ps[k]] - 1 <= on[ps[j]])
        for lits in taken.values():
            m.add_at_most_one(lits)
        self.terms["moves"] = moves

        # ── Oamenii: o singură activitate odată, cel mult `max_per_day` perechi pe zi ──
        groups, teachers = defaultdict(list), defaultdict(list)
        for (assignment, date, period), lits in at.items():
            a = inst.assignments[assignment]
            m.add_at_most_one(lits)
            for g in a["atoms"]:
                groups[g, date, period] += lits
            for t in a["teachers"]:
                teachers[t, date, period] += lits
        for lits in [*groups.values(), *teachers.values()]:
            m.add_at_most_one(lits)
        # grupele cu același program și aceleași posibilități într-o zi se numără împreună
        alike = {}
        for g, date in sorted({(g, date) for g, date, _ in groups}):
            held = busy_atoms[g, date]
            new = {p: groups.get((g, date, p), []) for p in inst.periods}
            key = (date, frozenset(held), *(tuple(v.index for v in new[p]) for p in inst.periods))
            if key in alike:
                alike[key][2] += 1
                continue
            alike[key] = [held, new, 1]
            m.add(sum(v for lits in new.values() for v in lits) <= inst.max_per_day - len(held))
        self.days = list(alike.values())

        # ── Locurile diferite din săptămână ale fiecărei serii ──
        place = defaultdict(list)
        reach = defaultdict(set)  # pereche → locurile din săptămână în care poate ajunge
        for (pid, date, period, room), v in self.x.items():
            key = (info[pid]["series"], self.calendar[date]["weekday"], period, room)
            place[key].append(v)
            reach[pid].add(key)
        used = {key: m.new_bool_var("") for key in place}
        for key, lits in place.items():
            for v in lits:
                m.add(v <= used[key])
            m.add(used[key] <= sum(lits))  # un loc este folosit doar dacă o pereche chiar ajunge în el
        # Nu schimbă soluțiile, dar arată solverului că fiecare pereche pusă are nevoie de un loc folosit.
        for pid, keys in reach.items():
            m.add(sum(used[k] for k in keys) + self.none[pid] >= 1)
        places = list(used.values())
        self.terms["places"] = places

    def criterion(self, name):
        """Ferestrele își primesc variabilele abia când le vine rândul: altfel îngreunează căutarea."""
        if name == "windows" and name not in self.terms:
            m, out = self.m, []
            ps = list(self.inst.periods)
            for held, new, weight in self.days:
                on = {p: 1 if p in held else sum(new[p]) for p in ps}
                before, after = {ps[0]: 0}, {ps[-1]: 0}
                for p, q in zip(ps, ps[1:]):
                    before[q] = v = m.new_bool_var("")
                    m.add(v >= before[p])
                    m.add(v >= on[p])
                for p, q in zip(ps[::-1], ps[-2::-1]):
                    after[q] = v = m.new_bool_var("")
                    m.add(v >= after[p])
                    m.add(v >= on[p])
                for p in ps[1:-1]:
                    if p not in held:
                        gap = m.new_bool_var("")
                        m.add(gap >= before[p] + after[p] - 1 - on[p])
                        out.append(weight * gap)
            self.terms["windows"] = out
        return sum(self.terms[name])

    @property
    def base(self):
        return sum(w * gaps(held) for held, _, w in self.days)

    def value(self, name, value):
        """Valoarea unui criteriu într-o soluție. La ferestre: cele adăugate, fiindcă variabilele lor sunt exacte doar la optim."""
        if name != "windows":
            return value(sum(self.terms[name]))
        return sum(w * gaps(held | {p for p, lits in new.items() if any(value(v) for v in lits)}) for held, new, w in self.days) - self.base


def solve(request):
    began = time.monotonic()
    result = {"solver": f"OR-Tools CP-SAT {ortools.__version__}", "criteria": [], "placed": [], "moved": []}
    if not request["open"]:
        return {**result, "seconds": 0, "criteria": [{"name": c, "value": 0, "optimal": True} for c in request["criteria"]]}
    r = Repair(request)
    if request.get("maxPlaces") is not None:
        r.m.add(sum(r.terms["places"]) <= request["maxPlaces"])
    solver = cp_model.CpSolver()
    # Un singur fir, cu relaxarea liniară completă: în probe, doar așa se dovedește repede numărul minim de locuri.
    # În plus, același fir dă mereu același rezultat.
    solver.parameters.num_workers = 1
    solver.parameters.random_seed = request["seed"]
    solver.parameters.linearization_level = 2
    deadline = began + request["seconds"]
    left = len(request["criteria"])
    best = None
    optimal = {}
    for name in request["criteria"]:
        total = r.criterion(name)
        share = time.monotonic() + max(1.0, (deadline - time.monotonic()) / left)
        left -= 1

        def run(model):
            solver.parameters.max_time_in_seconds = max(0.5, share - time.monotonic())
            return solver.solve(model)

        if name == "moves":
            # De obicei ajung foarte puține mutări, dar căutarea ar porni de la sute: întâi se încearcă limite mici.
            for limit in (0, 5, 20, 80):
                few = r.m.clone()
                few.clear_objective()
                few.add(total <= limit)
                if run(few) in (cp_model.OPTIMAL, cp_model.FEASIBLE):
                    best = list(solver.response_proto.solution)
                    r.m.add(total <= limit)
                    break
        if best:
            r.m.clear_hints()
            for i, v in enumerate(best):
                r.m.add_hint(r.m.get_bool_var_from_proto_index(i), bool(v))
        r.m.minimize(total)
        status = run(r.m)
        if status not in (cp_model.OPTIMAL, cp_model.FEASIBLE):
            # nu se poate întâmpla la primul criteriu decât din lipsă de timp: „nimic pus” este mereu o soluție
            return {**result, "seconds": round(time.monotonic() - began, 1), "status": solver.status_name(status)}
        best = list(solver.response_proto.solution)
        optimal[name] = status == cp_model.OPTIMAL
        # la ferestre, limita numără și ferestrele care există deja în zilele din model
        r.m.add(total <= r.value(name, solver.value) + (r.base if name == "windows" else 0))
    # Valorile se citesc din soluția finală: un criteriu nedovedit se poate îmbunătăți la pașii următori.
    result["criteria"] = [{"name": name, "value": r.value(name, solver.value), "optimal": optimal[name]} for name in request["criteria"]]
    result["placed"] = [{"pair": k[0], "date": k[1], "period": k[2], "room": k[3]} for k, v in r.x.items() if solver.value(v)]
    for pid, (p, here) in r.room.items():
        room = next(x for x, v in here.items() if solver.value(v))
        if room != p["room"]:
            result["moved"].append({"pair": pid, "room": room})
    return {**result, "seconds": round(time.monotonic() - began, 1)}


if __name__ == "__main__":
    json.dump(solve(json.load(sys.stdin)), sys.stdout)
