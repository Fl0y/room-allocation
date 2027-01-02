# Starea curentă — RoomAllocation

Fișierul descrie doar starea de acum; se rescrie la fiecare etapă încheiată (maximum o pagină). Istoricul este în `journal.md`, ordinea de citire în `docs-guide.md`, sarcinile concrete în GitHub Issues (D51).

## Obiectivul principal (D54, 26.12.2026)

Generarea orarului pentru întregul semestru din datele facultății, apoi adaptarea lui online cu cât mai puține modificări. **Adaptarea există** (motorul V0/V1); din generare există **etapele 1–3**: datele semestrului, împărțirea pe săptămâni, verificatorul și **planificatorul**. Motorul lucrează acum și peste orarul generat, la recuperări, săli închise, absențe și evenimente (etapa 4); aplicația folosește încă orarul setului sintetic (D62).

## Ce există și ce e verificat

- **V0 și V1 încheiate**, cu excepția părții 3B (datele reale), care așteaptă datele de la decanat (#7). Componentele: motorul (`src/engine/`), formatul intern și setul sintetic, cererea cu interval, PostgreSQL 18.7 în Docker cu serviciul tranzacțional, aplicația Next.js (paginile profesorului, studenților, administratorului), exportul .ics. Detaliile: `README.md`, `project-map.md`; rezultatele: `results.md`.
- **Etapa 1 spre orarul semestrului (D59):** `npm run semester:import` citește `room-allocation-data/synthetic/input/facultate-fictiva.xlsx` (toamna 2026, valori confirmate prin D58) și scrie `synthetic/semester/`: 16 grupe, 187 de activități, 2797 de perechi; 0 erori. Codul: `src/semester/`; formatul: `data-format.md` §7.
- **Etapa 2 (D60):** activitățile sunt împărțite în 261 de serii (`series.csv`), iar `npm run semester:check` verifică un orar semestrial (`timetable.csv`) pe date concrete. 
- **Etapa 3 (D61):** `npm run semester:plan` generează în aproximativ un minut orarul facultății fictive (`timetable.csv`) și raportul `reports/plan.html`, cu tabele pe grupe, profesori și săli. Solverul (OR-Tools CP-SAT) stă în `planner/` și rulează în Docker. Cifrele: `results.md` §10.
- **Etapa 4, părțile A și B (D62):** `npm run semester:adapt` înregistrează o sală închisă, un profesor absent sau un eveniment; ce se poate se mută la aceeași oră, restul rămâne fără loc. `npm run semester:recover` arată perechile fără loc (acum 7, pierdute din calendar) și propunerile, acceptă (`--accept`) și anulează (`--undo`). Deciziile stau în `changes.csv`, `disruptions.csv`, `events.csv`; `timetable.csv` nu se modifică. Autorul nu a luat încă nicio decizie pe datele facultății fictive. Cifrele: `results.md` §11–§12.
- **Etapa 4, partea C:** `npm run semester:compare` compară metodele de reparare după o sală închisă cu optimul dovedit de solver (`planner/repair.py`), pe cinci orare. Rezultatele, cu compromisul dintre locuri noi și ferestre: `results.md` §13; lucrările apropiate: `literature.md` §4.1. Noutatea nu se afirmă.
- **P20 (D63):** la o sală închisă, `semester:recover` arată și cea mai bună pereche de locuri; este prima doar dacă scutește cel puțin 4 ferestre (`--threshold`) sau cuprinde mai multe perechi. Se acceptă cu `--accept <seria>=joi/2+marți/5`. Cifrele: `results.md` §14.
- **Verificat pe Mac (02.01.2027, aceleași verificări ca `npm run verify`):** `npm test` 361, `typecheck` fără erori, `test:planner` 50, `test:db` 49, `test:e2e` 5; rulate și de CI pe fiecare PR.
- **Mediul de lucru cu AI, pașii 1–2 (D47–D53):** `AGENTS.md` (regulile comune) + `CLAUDE.md` (doar Claude Code); fluxul Git cu PR-uri, `main` protejat pe GitHub (doar „Rebase and merge”, CI obligatoriu, ramurile șterse automat); hook-urile `guard.ts` (garanții) și `session-context.ts` (starea la pornire); skill-urile `/incepe`, `/issue`, `/verifica`, `/inchide-etapa`, `/sesiune-tematica`, `/rezultate`; issues cu etichete în engleză și două milestone-uri. Regulile pe subfoldere (#2): `AGENTS.md` + `CLAUDE.md` în `src/engine/`, `src/db/`, `app/`.

## Pasul următor

1. Autorul discută noul obiectiv (D54) cu coordonatorul.
2. **Discuția cu autorul despre partea vizuală** (D59): etapa 4 și P20 sunt încheiate; abia apoi specificația interfeței.
3. În paralel sau după: mediul AI (#3–#6; #4, `recenzent-motor`, util înaintea schimbărilor din motor) și 3B, când vin datele reale (#7).

## De știut înainte de lucru

- Commit-urile, push-ul și PR-urile le face agentul, pe ramuri; merge-ul doar autorul (D47). `guard.ts` verifică ramura și din comanda însăși (`git switch -c x && git push` e permis), dar orice comandă shell care conține calea datelor originale e blocată: textele care o menționează se scriu cu editorul de fișiere.
- Problemele din afara sarcinii devin issues `needs-triage` (D51); triajul îl face autorul.
- `npm run dev` și containerul `web` folosesc același port 3000 (`README.md`).
- `test:e2e` cere Chromium 1243 (versiunea lui `@playwright/test` 1.63.0); dacă lipsește: `npx playwright install chromium`.

## Puncte deschise (neblocante)

- #18 — actualizarea lui `vite` (vulnerabilitate raportată de `npm audit`; dependență indirectă a testelor).
- #8 — H4–H7 verificate și de baza de date?
- #9 — trecerea la PostgreSQL 19 (proiectul rămâne pe 18, P07, D27).
- #10 — reformularea prudentă a concept §4.2 (`literature.md` §2).
