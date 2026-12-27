"""Planificatorul semestrului (info_pack/specs/03-planificatorul.md): alege ziua, perechea, paritatea și sala.

Intrare (stdin, JSON): {"data": datele semestrului, "seconds", "workers", "seed"}.
Ieșire (stdout, JSON): {"status": "ok" | "infeasible" | "timeout", "placements", "criteria", "recoveries", ...}.

Regulile și recuperările sunt calculate aici din datele brute, fără cod comun cu verificatorul
(src/semester/verify.ts), care controlează apoi rezultatul.
"""

import json
import sys
import threading
import time
from collections import defaultdict

import ortools
from ortools.sat.python import cp_model

WEEKS = ("odd", "even")  # cele două săptămâni-tip
LATE = 6  # perechile 6 și 7 sunt târzii
CRITERIA = ("recoveries", "studentWindows", "singlePairDays", "teacherWindows", "latePairs")  # în ordinea importanței
# Partea din timpul rămas pe care o poate folosi fiecare criteriu: la pornire (modelul strict) și apoi (cel complet).
# Alese prin probe pe facultatea fictivă; schimbă doar calitatea, nu și corectitudinea.
WARM = 0.6
WARM_SHARES = (0.3, 0.7, 1.0)
COLD_SHARES = (0.3, 0.4, 0.3, 0.7, 1.0)  # când modelul strict nu are soluție
FULL_SHARES = (0.15, 0.3, 0.3, 0.7, 1.0)


def in_weeks(parity):
    return WEEKS if parity == "all" else (parity,)


class Instance:
    """Datele semestrului, pregătite pentru model."""

    def __init__(self, data):
        o = data["options"]
        self.periods = range(o["firstPeriod"], o["lastPeriod"] + 1)
        self.max_per_day = o["maxPairsPerDay"]
        children = defaultdict(list)
        size = {}
        for u in data["units"]:
            size[u["id"]] = u.get("size") or 0
            if u.get("parent"):
                children[u["parent"]].append(u["id"])

        def atoms(unit):
            return [x for c in children[unit] for x in atoms(c)] if children[unit] else [unit]

        off = {t["id"]: set(t["unavailable"]) for t in data["teachers"]}
        self.assignments = {}
        for a in data["assignments"]:
            on = sorted({x for u in a["units"] for x in atoms(u)})
            students = sum(size[x] for x in on)
            rooms = [
                r["id"]
                for r in data["rooms"]
                if r["type"] in a["roomTypes"] and r["capacity"] >= students and (a["minComputers"] is None or r["computers"] >= students)
            ]
            days = [d for d in range(1, 6) if not any(d in off[t] for t in a["teachers"])]
            self.assignments[a["id"]] = {"atoms": on, "teachers": a["teachers"], "rooms": rooms, "days": days, "weeks": a["weeks"]}
        self.series = data["series"]
        study = defaultdict(int)  # (săptămâni, zi, paritate) → câte zile de studii
        for weeks in {a["weeks"] for a in self.assignments.values()}:
            for c in data["calendar"]:
                if c["study"] and c["week"] <= weeks:
                    for parity in ("all", c["parity"]):
                        study[weeks, c["weekday"], parity] += 1
        self.study = study

        # Sălile potrivite exact pentru aceleași activități sunt interschimbabile: modelul alege grupul de săli.
        used_by = {r["id"]: tuple(i for i, a in self.assignments.items() if r["id"] in a["rooms"]) for r in data["rooms"]}
        pools = defaultdict(list)
        for room, users in used_by.items():
            if users:
                pools[users].append(room)
        self.pools = list(pools.values())
        for i, a in self.assignments.items():
            a["pools"] = [k for k, p in enumerate(self.pools) if p[0] in a["rooms"]]

    def lost(self, series, day, parity):
        weeks = self.assignments[series["assignment"]]["weeks"]
        return max(0, series["pairs"] - self.study[weeks, day, parity])


class Solution:
    """Un orar găsit: locurile (serie, zi, pereche, paritate, grup de săli) și ce rezultă din ele."""

    def __init__(self, inst, places):
        self.places = set(places)
        assignment = {s["id"]: inst.assignments[s["assignment"]] for s in inst.series}
        series = {s["id"]: s for s in inst.series}
        self.when = {c[:4] for c in places}
        self.days = {c[:2] for c in places}  # (serie, zi)
        self.students = defaultdict(set)  # (grupă, zi, săptămână-tip) → perechile
        self.teachers = defaultdict(set)
        for sid, d, p, parity, _ in places:
            for w in in_weeks(parity):
                for g in assignment[sid]["atoms"]:
                    self.students[g, d, w].add(p)
                for t in assignment[sid]["teachers"]:
                    self.teachers[t, d, w].add(p)
        windows = lambda days: sum(max(x) - min(x) + 1 - len(x) for x in days.values())
        self.lost = {c[0]: n for c in places if (n := inst.lost(series[c[0]], c[1], c[3]))}
        self.values = {
            "recoveries": sum(self.lost.values()),
            "studentWindows": windows(self.students),
            "singlePairDays": sum(len(x) == 1 for x in self.students.values()),
            "teacherWindows": windows(self.teachers),
            "latePairs": sum(p >= LATE for x in self.students.values() for p in x),
        }


class Model:
    def __init__(self, inst, blocks):
        self.inst = inst
        self.blocks = blocks  # fals: perechile aceleiași activități stau numai în zile diferite
        m = self.m = cp_model.CpModel()
        self.variables = []  # (variabila, valoarea ei într-o soluție dată), pentru pornirea căutării
        self.x = {}  # (serie, zi, pereche, paritate, grup de săli) → pusă acolo
        self.objective = defaultdict(list)
        pool_use = defaultdict(list)  # (grup, zi, pereche, săptămână-tip)
        teacher_use = defaultdict(list)
        atom_use = defaultdict(list)
        siblings = defaultdict(list)
        slot = {}  # (serie, zi, pereche) → literalii
        for s in inst.series:
            a = inst.assignments[s["assignment"]]
            siblings[s["assignment"]].append(s)
            options = []
            for d in a["days"]:
                for p in inst.periods:
                    here = slot[s["id"], d, p] = []
                    for parity in s["parities"]:
                        # „când” are variabila lui, separată de „unde”: solverul decide întâi locul din orar
                        when = self.var(lambda sol, key=(s["id"], d, p, parity): key in sol.when)
                        for k in a["pools"]:
                            v = self.x[s["id"], d, p, parity, k] = (
                                when if len(a["pools"]) == 1 else self.var(lambda sol, key=(s["id"], d, p, parity, k): key in sol.places)
                            )
                            for w in in_weeks(parity):
                                pool_use[k, d, p, w].append(v)
                        if len(a["pools"]) > 1:
                            m.add(sum(self.x[s["id"], d, p, parity, k] for k in a["pools"]) == when)
                        lost = inst.lost(s, d, parity)
                        if lost:
                            self.objective["recoveries"].append(lost * when)
                        for w in in_weeks(parity):
                            for t in a["teachers"]:
                                teacher_use[t, d, p, w].append(when)
                            for g in a["atoms"]:
                                atom_use[g, d, p, w].append(when)
                        here.append(when)
                    options += here
            m.add_exactly_one(options)
        for (k, *_), lits in pool_use.items():
            if len(lits) > len(inst.pools[k]):
                m.add(sum(lits) <= len(inst.pools[k]))
        self.same_day(siblings, slot)
        self.busy = {}
        for g, d, w in sorted({(g, d, w) for g, d, _, w in atom_use}):
            m.add(sum(v for p in inst.periods for v in atom_use.get((g, d, p, w), [])) <= inst.max_per_day)
            for p in inst.periods:
                m.add_at_most_one(atom_use.get((g, d, p, w), []))
        for t, d, w in sorted({(t, d, w) for t, d, _, w in teacher_use}):
            for p in inst.periods:
                m.add_at_most_one(teacher_use.get((t, d, p, w), []))
        self.atom_use, self.teacher_use = atom_use, teacher_use

    def var(self, value):
        v = self.m.new_bool_var("")
        self.variables.append((v, value))
        return v

    def start_from(self, solution):
        self.m.clear_hints()
        for v, value in self.variables:
            self.m.add_hint(v, bool(value(solution)))

    def occupied(self, use, who, d, w):
        """Perechile ocupate ale unei grupe sau ale unui profesor, într-o zi a unei săptămâni-tip (cel mult o activitate odată)."""
        key = (who, d, w)
        if key not in self.busy:
            days = "students" if use is self.atom_use else "teachers"
            self.busy[key] = {p: self.var(lambda sol, p=p: p in getattr(sol, days).get(key, ())) for p in self.inst.periods}
            for p, v in self.busy[key].items():
                self.m.add(sum(use.get((who, d, p, w), [])) == v)
        return self.busy[key]

    def terms(self, name):
        """Termenii unui criteriu. Variabilele lui se adaugă abia când îi vine rândul: altfel îngreunează căutarea."""
        if name not in self.objective:
            if name == "teacherWindows":
                self.windows(self.teacher_use, name)
            elif name == "studentWindows":
                self.windows(self.atom_use, name)
            elif name != "recoveries":
                self.student_days(name)
        return self.objective[name]

    def same_day(self, siblings, slot):
        """Perechile aceleiași activități, în aceeași zi: consecutive și în aceeași sală (D06, D60)."""
        m, inst = self.m, self.inst
        linked = defaultdict(list)
        for a_id, group in siblings.items():
            if len(group) < 2:
                continue
            a = inst.assignments[a_id]
            full = [s for s in group if s["pairs"] == a["weeks"]]
            # seriile complete ale unei activități sunt identice: ordinea lor se fixează
            places = [(d, p) for d in a["days"] for p in inst.periods]
            for s1, s2 in zip(full, full[1:]):
                for i, place in enumerate(places):
                    m.add_at_most_one([v for x in places[: i + 1] for v in slot[(s2["id"], *x)]] + slot[(s1["id"], *place)])
            for d in a["days"]:
                if not self.blocks:
                    m.add_at_most_one([v for s in group for p in inst.periods for v in slot[s["id"], d, p]])
                    continue
                on = {}  # seria este în ziua d
                for s in group:
                    on[s["id"]] = self.var(lambda sol, key=(s["id"], d): key in sol.days)
                    m.add(sum(v for p in inst.periods for v in slot[s["id"], d, p]) == on[s["id"]])
                # consecutive în fiecare săptămână-tip; seriile complete, și după ce una mai scurtă s-a terminat
                if len(group) == 2:
                    # cazul obișnuit, scris mai strâns: dacă una este la p, cealaltă nu poate fi decât la p ± 1
                    for s1, s2 in (group, group[::-1]):
                        for p in inst.periods:
                            m.add_at_most_one(slot[s1["id"], d, p] + [v for p2 in inst.periods if abs(p - p2) != 1 for v in slot[s2["id"], d, p2]])
                views = [] if len(group) == 2 else [[(s, s["parities"]) for s in full]]
                views += [] if len(group) == 2 else [[(s, [q for q in s["parities"] if w in in_weeks(q)]) for s in group] for w in WEEKS]
                for view in views:
                    busy = {p: sum(self.x[s["id"], d, p, q, k] for s, qs in view for q in qs for k in a["pools"]) for p in inst.periods}
                    for p1 in inst.periods:
                        for p2 in inst.periods:
                            for p3 in range(p2 + 1, inst.periods.stop):
                                if p1 < p2:
                                    m.add(busy[p1] + busy[p3] - 1 <= busy[p2])
                # același grup de săli
                for i, s1 in enumerate(group):
                    for s2 in group[i + 1 :]:
                        for k in a["pools"]:
                            in1, in2 = (sum(self.x[s["id"], d, p, q, k] for p in inst.periods for q in s["parities"]) for s in (s1, s2))
                            m.add(in1 - in2 <= 1 - on[s2["id"]])
                            m.add(in2 - in1 <= 1 - on[s1["id"]])
                for s in group:
                    if s["parities"] == ["all"]:
                        continue
                    for other in group:
                        if other is not s:
                            for p in inst.periods:
                                for q in s["parities"]:
                                    for k in a["pools"]:
                                        if len(inst.pools[k]) > 1:
                                            linked[k, d, p, q].append(((s["id"], d, p, q, k), other["id"], on[other["id"]]))
        # Într-un grup cu mai multe săli, o pereche impară și una pară, ambele legate de alte perechi, nu pot fi
        # în același loc din orar. Astfel, sala concretă se poate alege mereu la final (assign_rooms).
        for k, d, p in {key[:3] for key in linked}:
            flags = [
                self.var(lambda sol, pairs=linked.get((k, d, p, w), []), d=d: any(key in sol.places and (other, d) in sol.days for key, other, _ in pairs))
                for w in WEEKS
            ]
            for w, flag in zip(WEEKS, flags):
                for key, _, together in linked.get((k, d, p, w), []):
                    m.add_bool_or(~self.x[key], ~together, flag)
            m.add_bool_or(~flags[0], ~flags[1])

    def windows(self, use, name):
        """Ferestrele dintre prima și ultima pereche a zilei, în fiecare săptămână-tip."""
        m, periods = self.m, self.inst.periods
        for who, d, w in sorted({(who, d, w) for who, d, _, w in use}):
            busy = self.occupied(use, who, d, w)
            days = "students" if use is self.atom_use else "teachers"
            at = lambda sol, key=(who, d, w), days=days: getattr(sol, days).get(key) or {0}
            # {0} = zi liberă: nimic început, nimic de urmat
            started = {p: self.var(lambda sol, p=p, at=at: p >= min(at(sol)) > 0) for p in periods}
            open_ = {p: self.var(lambda sol, p=p, at=at: p <= max(at(sol))) for p in periods}
            for p in periods:
                m.add_implication(busy[p], started[p])
                m.add_implication(busy[p], open_[p])
                if p > periods.start:
                    m.add_implication(started[p - 1], started[p])
                    m.add_implication(open_[p], open_[p - 1])
            for p in list(periods)[1:-1]:
                gap = self.var(lambda sol, p=p, at=at: min(at(sol)) < p < max(at(sol)) and p not in at(sol) and min(at(sol)) > 0)
                m.add_bool_or(~started[p], ~open_[p], busy[p], gap)
                self.objective[name].append(gap)

    def student_days(self, name):
        """Zilele cu o singură pereche și perechile târzii ale studenților."""
        m, periods = self.m, self.inst.periods
        for g, d, w in sorted({(g, d, w) for g, d, _, w in self.atom_use}):
            busy = self.occupied(self.atom_use, g, d, w)
            if name == "latePairs":
                self.objective[name] += [busy[p] for p in periods if p >= LATE]
                continue
            single = self.var(lambda sol, key=(g, d, w): len(sol.students.get(key, ())) == 1)
            for p in periods:  # o pereche fără nicio alta în aceeași zi
                m.add_bool_or(~busy[p], single, *(busy[q] for q in periods if q != p))
            self.objective[name].append(single)


def assign_rooms(inst, chosen):
    """Alege sala concretă din fiecare grup; perechile aceleiași activități din aceeași zi rămân împreună."""
    series = {s["id"]: s for s in inst.series}
    by_place = defaultdict(list)
    for c in chosen:
        by_place[c[4], c[1]].append(c)
    out = []
    for (k, d), items in sorted(by_place.items()):
        together = defaultdict(int)
        for c in items:
            together[series[c[0]]["assignment"]] += 1
        room_of = {}  # activitatea → sala din această zi
        for p in inst.periods:
            free = {w: list(inst.pools[k]) for w in WEEKS}
            now = [c for c in items if c[2] == p]
            # întâi cele care continuă într-o sală deja aleasă, apoi cele din fiecare săptămână, apoi cele legate de perechi următoare
            rank = lambda c: (series[c[0]]["assignment"] not in room_of, c[3] != "all", together[series[c[0]]["assignment"]] == 1, c[0])
            for c in sorted(now, key=rank):
                a_id = series[c[0]]["assignment"]
                weeks = in_weeks(c[3])
                options = [r for r in inst.pools[k] if all(r in free[w] for w in weeks)]
                room = room_of.get(a_id, options[0] if options else None)
                if room not in options:
                    raise RuntimeError(f"nu s-a putut alege sala pentru {c[0]}")
                room_of[a_id] = room
                for w in weeks:
                    free[w].remove(room)
                out.append({"series": c[0], "weekday": d, "period": p, "parity": c[3], "room": room})
    return sorted(out, key=lambda r: r["series"])


class Stall(cp_model.CpSolverSolutionCallback):
    """Oprește un criteriu care nu s-a mai îmbunătățit de `seconds` secunde, ca timpul să ajungă și la următoarele."""

    def __init__(self, solver, seconds):
        super().__init__()
        self.stop = solver.stop_search
        self.seconds = seconds
        self.timer = None
        self.best = None

    def on_solution_callback(self):
        if self.best is not None and self.objective_value >= self.best:
            return
        self.best = self.objective_value
        self.cancel()
        self.timer = threading.Timer(self.seconds, self.stop)
        self.timer.daemon = True
        self.timer.start()

    def cancel(self):
        if self.timer:
            self.timer.cancel()


class Search:
    """Căutarea pe un model: criteriu cu criteriu, pornind mereu de la cea mai bună soluție găsită."""

    def __init__(self, inst, request, blocks):
        self.inst = inst
        self.model = Model(inst, blocks)
        self.solver = cp_model.CpSolver()
        self.solver.parameters.num_workers = request["workers"]
        self.solver.parameters.random_seed = request["seed"]
        self.stall = max(2.0, request["seconds"] / 12)
        self.best = None
        self.optimal = {}

    def run(self, limit, watch=None):
        """Întoarce starea căutării și soluția găsită, dacă există."""
        self.solver.parameters.max_time_in_seconds = max(0.1, limit)
        try:
            status = self.solver.solve(self.model.m, watch)
        finally:
            if watch:
                watch.cancel()
        if status not in (cp_model.OPTIMAL, cp_model.FEASIBLE):
            return status, None
        return status, Solution(self.inst, [key for key, v in self.model.x.items() if self.solver.value(v)])

    def improve(self, shares, deadline):
        for name, share in zip(CRITERIA, shares):
            total = sum(self.model.terms(name))
            left = deadline - time.monotonic()
            if self.best.values[name] == 0:
                self.optimal[name] = True
            elif left > 0.5:
                self.model.start_from(self.best)
                self.model.m.minimize(total)
                status, found = self.run(left * share, Stall(self.solver, self.stall))
                self.optimal[name] = status == cp_model.OPTIMAL
                # soluția se schimbă doar pentru una mai bună: altfel s-ar strica degeaba criteriile următoare
                if found and found.values[name] < self.best.values[name]:
                    self.best = found
            self.model.m.add(total <= self.best.values[name])


def solve(request):
    began = time.monotonic()
    deadline = began + request["seconds"]
    inst = Instance(request["data"])
    result = {"solver": f"OR-Tools CP-SAT {ortools.__version__}", "placements": [], "criteria": [], "recoveries": {}}
    if any(not a["rooms"] or not a["days"] for a in inst.assignments.values()):
        return {**result, "status": "infeasible"}

    # Întâi un model mai strict, mult mai rapid: perechile aceleiași activități doar în zile diferite. Dacă are
    # soluție, ea este punctul de pornire al modelului complet, care permite și perechile consecutive (D60).
    strict = Search(inst, request, blocks=False)
    status, strict.best = strict.run(request["seconds"] / 3)
    if strict.best:
        result["firstSeconds"] = round(time.monotonic() - began, 1)
        strict.improve(WARM_SHARES, began + request["seconds"] * WARM)
    full = Search(inst, request, blocks=True)
    full.best = strict.best
    if not full.best:
        status, full.best = full.run(deadline - time.monotonic())
        if not full.best:
            return {**result, "status": "infeasible" if status == cp_model.INFEASIBLE else "timeout"}
        result["firstSeconds"] = round(time.monotonic() - began, 1)
    full.improve(FULL_SHARES if strict.best else COLD_SHARES, deadline)
    return {
        **result,
        "status": "ok",
        "seconds": round(time.monotonic() - began, 1),
        "criteria": [{"name": name, "value": full.best.values[name], "optimal": full.optimal.get(name, False)} for name in CRITERIA],
        "recoveries": full.best.lost,
        "placements": assign_rooms(inst, full.best.places),
    }


if __name__ == "__main__":
    json.dump(solve(json.load(sys.stdin)), sys.stdout)
