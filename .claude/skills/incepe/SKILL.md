---
name: incepe
description: Începutul unei sarcini sau etape în RoomAllocation — pornind de la un issue (#n) sau de la o etapă din plan.md, pregătește ramura din main actualizat, adună contextul, separă confirmatul de propus, pune doar întrebările care blochează și propune planul, apoi se oprește până la autorizarea autorului. Folosește-l când autorul cere „începe / lucrează la #n / pornește etapa X”.
argument-hint: "<#issue | etapa din plan.md>"
---

# /incepe — începutul unei sarcini (AGENTS.md, D47, D51)

Sarcina: $ARGUMENTS

## 1. Contextul
- Dacă nu s-a citit deja în sesiune: nivelul 1 din `info_pack/docs/docs-guide.md` (`handoff.md`, `decisions.md`, primele 2–3 intrări din `journal.md`).
- **Issue:** `gh issue view <n> --comments`. Criteriile de acceptare din corp sunt specificația pentru o sarcină mică (D51).
- **Etapă:** secțiunea din `plan.md` și specificația din `info_pack/specs/`, dacă există; issue-ul care o urmărește, dacă există (`gh issue list --search "<etapa>"`).
- Apoi doar documentele și codul legate de sarcină (tabelul „nivelul 2” din `docs-guide.md`; `project-map.md` pentru fișiere).

## 2. Starea Git
- Nicio modificare necomisă străină de sarcină (`git status --short`); dacă există, întreabă autorul ce se face cu ea, nu o șterge.
- `git switch main && git pull --ff-only`, apoi **o comandă separată** `git switch -c <tip>/<n>-<scurt>` (`etapa/…`, `docs/…`, `fix/…`; numărul issue-ului, dacă există). Hook-ul verifică ramura înaintea comenzii, deci `switch` și `push` nu se pun în aceeași comandă.
- Dacă ramura există deja (sarcină reluată), treci pe ea și verifică dacă e în urma lui `main`.

## 3. Ce scrii autorului (scurt)
1. **Sarcina**, în 2–3 rânduri, și ce nu intră.
2. **Confirmat** (ID-uri din `decisions.md`, criteriile din issue sau plan) vs. **propus** de tine.
3. **Întrebările care blochează** — doar acelea; restul se decid pe parcurs, cu alegeri rezonabile spuse în raport.
4. **Planul**: pașii verificabili, fiecare cu verificarea lui (testul sau comanda); modelul recomandat pentru sub-agenți, dacă e cazul (`CLAUDE.md`).
5. Ce atinge motorul sau modelul de date, dacă atinge (necesită nivelul greu și verificare independentă).

## 4. Oprește-te
Nu modifica fișiere de cod sau documente până la autorizarea explicită a autorului (`AGENTS.md`). Excepție: ramura de la pasul 2. După autorizare: pași verificabili, commit la fiecare pas verificat, la final `/verifica` și `/inchide-etapa`.
