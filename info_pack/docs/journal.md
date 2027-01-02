# Jurnalul proiectului — RoomAllocation

Singura evidență cronologică a proiectului: ce s-a decis, ce s-a implementat, ce s-a verificat. **Cele mai noi intrări sunt sus.** Pentru intrarea în context ajung primele 2–3 intrări; starea curentă rezumată este în `handoff.md`.

Reguli (detalii în `docs-guide.md`):
- O intrare nouă la fiecare etapă încheiată sau grup de decizii; se adaugă **deasupra** celor existente.
- Intrările vechi nu se rescriu. O corectură este o intrare nouă care o menționează pe cea veche.
- Rezultatele științifice (cifre, tabele) se trec în `results.md`; jurnalul doar trimite la ele.
- Deciziile se trec cu ID-ul lor; textul complet al deciziei rămâne în `decisions.md`.

Șablon:

```
## AAAA-LL-ZZ — <etapa sau subiectul>
- Context / autorizare: …
- Decizii: D.. / P.. / O.. (doar ID-uri și o frază)
- Implementat: … (fișiere)
- Verificat: … (ce, unde: mediul lui Claude / Mac, de cine)
- Limite: …
- Commit: <hash> (dacă există)
- Pasul următor: …
```

---

## 2027-01-02 — P20 implementată: al doilea loc nou (D63)

- Context / autorizare: autorul a făcut merge specificației (PR #29) și a cerut continuarea, după întrebarea despre cele două propuneri (pragul 4, cel mult două locuri).
- Decizii: D63; P20 confirmată.
- Implementat: `recover.ts` (perechea de locuri, ordinea propunerilor), `scripts/semester-recover.ts` (ambele variante, `--accept` cu două locuri, `--threshold`), un rând nou în `scripts/semester-compare.ts`, `tests/semester/two-places.test.ts`. Motorul, solverul, verificatorul și formatul fișierelor sunt neschimbate.
- Rezultate: `results.md` §14.
- Verificat (Mac, Claude Code): `npm test` 361, `typecheck` fără erori, `test:planner` 50, `test:db` 49, `test:e2e` 5; comparația pe 150 de închideri; comanda, încercată pe o copie a datelor.
- Limite: pragul a fost ales pe aceleași orare pe care este măsurat; o singură facultate inventată.
- Commit: pe ramura `etapa/p20-locuri-noi`.
- Pasul următor: discuția despre partea vizuală (D59).

---

## 2027-01-02 — Specificația P20, propusă: al doilea loc nou

- Context / autorizare: autorul a făcut merge etapei 4, partea C (PR #28), și a cerut specificația pentru P20.
- Decizii: niciuna; P20 rămâne propunere până la aprobare.
- Implementat: nimic în cod. `info_pack/specs/05-locuri-noi.md`, cu cifre dintr-un script temporar, marcate ca probe.
- Verificat: testele documentelor.
- Limite: pragul propus se bazează pe o singură facultate inventată.
- Commit: pe ramura `docs/p20-locuri-noi`.
- Pasul următor: aprobarea autorului (§7 din specificație), apoi implementarea.

---

## 2027-01-02 — Etapa 4, partea C: metodele față de optim, literatura (D62)

- Context / autorizare: partea C din specificația aprobată prin D62, după merge-ul părții B (PR #27). Etapa 4 este încheiată.
- Decizii: niciuna nouă; propunerea P20, din rezultate.
- Implementat: `planner/repair.py` (optimul reparării), `src/semester/optimum.ts` (cererea, aplicarea, măsurile), `scripts/semester-compare.ts`; în `recover.ts`, opțiunea `sameWeek`, folosită doar la comparație. Motorul, planificatorul orarului de bază, baza de date și interfața sunt neschimbate.
- Rezultate: `results.md` §13. Literatura: `literature.md` §4.1.
- Verificat (Mac, Claude Code): optimul față de o căutare exhaustivă pe 24 de cazuri; 150 de închideri, 149 cu optimul dovedit, niciun orar respins. `npm test` 354, `typecheck` fără erori, `test:planner` 50, `test:db` 49, `test:e2e` 5.
- Limite: o singură facultate inventată; o singură sală închisă odată; trei lucrări apropiate nu sunt citite integral.
- Commit: pe ramura `etapa/4c-masurare`.
- Pasul următor: discuția despre partea vizuală (D59).

---

## 2027-01-02 — Etapa 4, partea B: săli închise, absențe, evenimente (D62)

- Context / autorizare: partea B din specificația aprobată prin D62, după merge-ul părții A (PR #26).
- Decizii: niciuna nouă.
- Implementat: `src/semester/adapt.ts` (închiderea, absența, evenimentul), `places.ts` (locurile posibile și legătura cu motorul, scoase din `recover.ts`), locul comun al unei serii în `recover.ts`, `ledger.ts` (deciziile pe disc), `scripts/semester-adapt.ts`; verificatorul schimbărilor, extins. `changes.csv` are alte feluri de rânduri decât în partea A (`place`, `room`, `absent`, `closed`); nu existau decizii salvate. Motorul, planificatorul, baza de date și interfața sunt neschimbate.
- Verificat (Mac, Claude Code): închiderea fiecărei săli și absența fiecărui profesor, pe facultatea mică (test automat) și o dată pe facultatea fictivă: nicio încălcare; locurile comune coincid cu încercarea tuturor locurilor. `npm test` 354, `typecheck` fără erori, `test:planner` 21, `test:db` 49, `test:e2e` 5.
- Limite: locul comun se caută fără a muta alte perechi; seriile primesc locurile pe rând, deci rezultatul nu este optim; un eveniment se pune doar în zile de studii și într-o singură sală.
- Commit: pe ramura `etapa/4b-adaptarea`.
- Pasul următor: partea C (compararea metodelor, literatura).

---

## 2027-01-02 — Etapa 4, partea A: recuperările (D62)

- Context / autorizare: autorul a aprobat specificația etapei 4, cele patru propuneri din §9 și întrebarea de cercetare.
- Decizii: D62; P19 confirmată.
- Implementat: `src/semester/days.ts` (perechile pe zile, schimbările, anularea), `recover.ts` (propunerile, cu motorul existent), `verify-changes.ts` (verificatorul separat), `scripts/semester-recover.ts`; formatul semestrului, versiunea 3 (sâmbetele de recuperare, `changes.csv`). În `verify.ts`, regulile unei săli și ale unei zile au devenit funcții folosite de ambele verificatoare. Opțiunea „Sâmbăta” din fișierul Excel este acum „recuperări”; orarul generat nu s-a schimbat. Motorul, planificatorul, baza de date și interfața sunt neschimbate.
- Verificat (Mac, Claude Code): propunerile coincid cu încercarea tuturor locurilor, pe variante ale facultății mici (test automat) și, o singură dată, pe facultatea fictivă; cele 7 recuperări acceptate pe rând, apoi anulate, pe o copie a datelor. `npm test` 311, `typecheck` fără erori, `test:planner` 21, `test:db` 49, `test:e2e` 5.
- Limite: propunerile se fac pentru câte o pereche, nu pentru toate împreună; zilele indisponibile ale profesorilor nu cuprind sâmbăta; autorul nu a ales încă nicio recuperare.
- Commit: pe ramura `etapa/4a-recuperari`.
- Pasul următor: partea B (săli închise, profesori absenți, evenimente).

---

## 2027-01-02 — Specificația etapei 4: recuperările și adaptarea

- Context / autorizare: autorul a făcut merge etapei 3 (PR #24) și a cerut continuarea cu etapa 4.
- Decizii: niciuna nouă; patru întrebări pentru autor în §9 al specificației.
- Implementat (doar documentație): `info_pack/specs/04-adaptarea.md`; `decisions.md` (O24), `plan.md`, `handoff.md`.
- Verificat: cifrele din §3 provin din rulări ale unui script temporar, din afara proiectului, cu motorul existent peste orarul salvat. Nu sunt rezultate ale proiectului și nu intră în `results.md`.
- Limite: specificația nu este aprobată; scriptul a tratat separat perechile consecutive ale aceleiași activități.
- Commit: pe ramura `docs/specificatie-etapa-4`.
- Pasul următor: aprobarea specificației.

---

## 2026-12-27 — Etapa 3: primul orar al semestrului (D61)

- Context / autorizare: autorul a aprobat specificația etapei 3 și cele patru propuneri din §9.
- Decizii: D61.
- Implementat: `planner/` (modelul CP-SAT, în container), `src/semester/plan.ts`, `solver.ts`, `scripts/semester-plan.ts`, `timetable-html.ts`; comenzile `npm run semester:plan` și `npm run test:planner` (și în `verify` și CI). Motorul, baza de date și interfața sunt neschimbate.
- Verificat (Mac, Claude Code): pe toată facultatea, 7 perechi de recuperat și nicio fereastră a studenților în săptămânile-tip, cu 0 probleme la verificator; optimul coincide cu o căutare exhaustivă pe date mici (`results.md` §10). `npm test` 277, `typecheck` fără erori, `test:planner` 21, `test:db` 49, `test:e2e` 5.
- Limite: două rulări pot da orare diferite, de calitate apropiată; optimul celor 7 recuperări nu este dovedit; o singură facultate, fictivă; orarul nu este încă legat de baza de date și de aplicație. Într-un grup de săli identice, o combinație rară de perechi legate, una impară și una pară în același loc, este exclusă, ca sala să se poată alege mereu.
- Commit: pe ramura `etapa/3-planificatorul`.
- Pasul următor: specificația etapei 4 (recuperările și adaptarea online).

---

## 2026-12-27 — Specificația etapei 3: planificatorul

- Context / autorizare: autorul a făcut merge etapei 2 și a cerut specificația etapei 3.
- Decizii: niciuna nouă; patru întrebări pentru autor în §9 al specificației.
- Implementat (doar documentație): `info_pack/specs/03-planificatorul.md`; `decisions.md` (O24), `plan.md`, `handoff.md`.
- Verificat: cifrele din §3 provin din rulări ale unui prototip temporar, din afara proiectului; orarele lui pe toată facultatea au trecut `npm run semester:check`. Nu sunt rezultate ale proiectului și nu intră în `results.md`. Proiectul (Mac, Claude Code): `npm test` 277, `typecheck` fără erori, `test:db` 49, `test:e2e` 5.
- Limite: specificația nu este aprobată; prototipul nu a folosit perechi consecutive ale aceleiași activități, permise de D60.
- Commit: pe ramura `docs/specificatie-etapa-3`.
- Pasul următor: aprobarea specificației.

---

## 2026-12-27 — Etapa 2: seriile și verificatorul orarului (D60)

- Context / autorizare: autorul a aprobat specificația etapei 2 și cele trei propuneri din §9.
- Decizii: D60.
- Implementat: `src/semester/series.ts`, `read.ts`, `verify.ts`; formatul semestrului, versiunea 2 (`series.csv`, `timetable.csv`); `scripts/semester-check.ts` (`npm run semester:check`); seriile în raportul importului; testele și `tests/fixtures/semester/mini-timetable.csv`. Motorul, baza de date și interfața sunt neschimbate.
- Verificat (Mac, Claude Code): pe facultatea fictivă, 261 de serii și 2797 de perechi (173 săptămânale, dintre care 18 mai scurte, și 88 la două săptămâni); 165 pierd o pereche lunea sau miercurea, 96 nu; recalculate separat din fișierele scrise. Un orar complet, făcut cu un solver temporar din afara proiectului, trece verificatorul; pe 1500 de variante ale lui, cele mai multe stricate aleatoriu, un al doilea verificator, scris separat, a dat aceleași probleme, perechi ținute și ferestre. `npm test` 277, `typecheck` fără erori, `test:db` 49, `test:e2e` 5.
- Limite: orarul nu este încă generat de proiect, deci `semester:check` are nevoie de un fișier până la etapa 3.
- Commit: pe ramura `etapa/2-saptamani-pare-impare`.
- Pasul următor: specificația etapei 3 (planificatorul).

---

## 2026-12-27 — Specificația etapei 2: săptămânile pare și impare

- Context / autorizare: autorul a făcut merge etapei 1 și a cerut specificația etapei 2.
- Decizii: niciuna nouă; trei întrebări pentru autor în §9 al specificației.
- Implementat (doar documentație): `info_pack/specs/02-saptamani-pare-impare.md`; `decisions.md` (O24), `plan.md`, `handoff.md`.
- Verificat: cifrele din specificație sunt calculate din datele semestrului produse de etapa 1. Proiectul (Mac, Claude Code): `npm test` 225, `typecheck` fără erori, `test:db` 49, `test:e2e` 5.
- Limite: specificația nu este aprobată.
- Commit: pe ramura `docs/specificatie-etapa-2`.
- Pasul următor: aprobarea specificației.

---

## 2026-12-27 — Etapa 1: de la Excel la datele semestrului (D59)

- Context / autorizare: autorul a aprobat specificația etapei 1, formatul separat și biblioteca; a cerut o discuție despre partea vizuală după etapa 4.
- Decizii: D59.
- Implementat: `src/semester/` (citirea, calendarul, verificările, conversia, scrierea), `scripts/semester-import.ts` (`npm run semester:import`), testele și facultatea mică `tests/fixtures/semester/mini.xlsx`; dependența de dezvoltare `read-excel-file` 9.3.32. Motorul, baza de date și interfața sunt neschimbate.
- Verificat (Mac, Claude Code): pe facultatea fictivă, 0 erori și exact cifrele din criteriile de acceptare; cele 224 de combinații grupă–disciplină–activitate, recalculate separat din fișierele scrise, coincid cu planurile; două rulări dau fișiere identice; un Excel greșit lasă neschimbat rezultatul anterior. `npm test` 225 (51 noi), `typecheck` fără erori, `test:db` 49, `test:e2e` 5.
- Limite: doar toamna; sâmbăta ca zi obișnuită nu este folosită; Excelul trebuie salvat dintr-un program care calculează formulele. Datele semestrului nu sunt încă citite de nimic: planificatorul nu există.
- Probleme din afara sarcinii: #18 (`vite`).
- Commit: pe ramura `etapa/1-date-semestru`.
- Pasul următor: specificația etapei 2.

---

## 2026-12-27 — Valorile facultății confirmate (D58) și specificația etapei 1

- Context / autorizare: autorul a confirmat valorile propuse, a exclus disciplinele pentru alolingvi și a cerut specificația primei etape.
- Decizii: D58; O23 restrâns la primăvară; O24 are o propunere pentru etapa 1.
- Implementat (doar documentație): `info_pack/specs/01-date-semestru.md`; `decisions.md`, `plan.md`, `docs-guide.md`, `handoff.md`; în Excel, valorile propuse sunt marcate drept confirmate.
- Verificat: cifrele din criteriile de acceptare sunt calculate din fișierul Excel și din planuri. Proiectul (Mac, Claude Code): `npm test` 174, `typecheck` fără erori, `test:db` 49, `test:e2e` 5.
- Limite: specificația nu este aprobată; biblioteca de citire a Excelului n-a fost încă încercată pe fișier.
- Commit: pe ramura `docs/specificatie-etapa-1`.
- Pasul următor: aprobarea specificației.

---

## 2026-12-27 — Facultatea fictivă: sălile, profesorii și repartizarea de toamnă (D57)

- Context / autorizare: răspunsurile autorului la runda 3 de întrebări.
- Decizii: D57 (închide o parte din O23).
- Implementat: fișierul Excel (în afara Git): foile Săli (10 săli și sala de sport), Profesori (26 de coduri fictive), Repartizare (187 de activități, toamna) și Încărcare săli; `decisions.md`, `data-format.md` §6, `plan.md`, `handoff.md`.
- Verificat: orele din Repartizare coincid cu planurile pentru toate cele 224 de combinații grupă–disciplină–activitate; cele 1041 de formule, recalculate cu o bibliotecă independentă, dau aceleași valori; un solver temporar (în afara repo-ului) a găsit un orar fără conflicte pentru săptămânile 1–10, verificat separat, iar cu 2 laboratoare sau fără amfiteatrul mare a arătat corect că nu există soluție. Proiectul (Mac, Claude Code): `npm test` 174, `typecheck` fără erori, `test:db` 49, `test:e2e` 5.
- Limite: solverul temporar a verificat doar că datele au soluție, nu și calitatea orarului; n-a inclus recuperările. Repartizările de primăvară lipsesc; valorile concrete sunt propuneri; convertorul nu există.
- Commit: pe ramura `docs/facultate-sali-profesori`.
- Pasul următor: confirmarea valorilor propuse, apoi specificația primei etape (O24).

---

## 2026-12-27 — Facultatea fictivă: grupele, calendarul și planurile de învățământ (D56)

- Context / autorizare: răspunsurile autorului la rundele 1 și 2 de întrebări, cu planurile celor patru specialități.
- Decizii: D56; ideile autorului P18 (cursuri comune) și P19 (recuperarea perechilor pierdute), cu regulile încă propuse.
- Implementat: fișierul Excel din `room-allocation-data/synthetic/input/` (în afara Git) cu specialitățile, grupele, calendarul, sărbătorile, opțiunile și planurile pentru toate cele 26 de semestre; `decisions.md`, `data-format.md` §6, `plan.md`, `glossary.md`, `handoff.md`.
- Verificat: orele transcrise, comparate cu totalurile tipărite: 24 din 26 de semestre coincid; diferențele rămase sunt în planuri (`infa` semestrul 5: 4 ore între curs și seminar; `ti` semestrul 2: totalul laboratoarelor include practica). Proiectul (Mac, Claude Code): `npm test` 174, `typecheck` fără erori, `test:db` 49, `test:e2e` 5.
- Limite: mărimile grupelor și alegerea disciplinelor opționale sunt propuneri; formulele din Excel n-au fost recalculate într-un program de calcul tabelar; convertorul nu există.
- Commit: pe ramura `docs/facultate-fictiva-date`.
- Pasul următor: runda 3 (sălile, profesorii, repartizările).

---

## 2026-12-26 — Facultatea fictivă: fișierul Excel și regulile calendarului (D55)

- Context / autorizare: autorul a acceptat structura propusă pentru fișierul de intrare, a adăugat regulile calendarului și a cerut actualizarea documentației, apoi întrebările pentru crearea datelor.
- Decizii: D55 (închide parțial O23).
- Implementat (doar documentație): `decisions.md`, `data-format.md` §6, `plan.md`, `glossary.md`, `handoff.md`.
- Verificat (Mac, Claude Code): testele, tipurile, testele pe PostgreSQL și Playwright — 174, fără erori, 49, 5.
- Limite: fișierul Excel și convertorul nu există încă; coloanele sunt o propunere.
- Commit: pe ramura `docs/format-facultate-fictiva`.
- Pasul următor: răspunsurile autorului despre facultate, apoi completarea treptată a fișierului.

---

## 2026-12-26 — Obiectivul principal: orarul semestrului și adaptarea lui online (D54)

- Context / autorizare: la reluarea lucrului, autorul a propus o facultate fictivă și un proces complet, de la datele facultății la orarul semestrului, și a întrebat care e obiectivul principal. Documentele arătau rezervările online (P01, D29), cu planificarea semestrului ca versiune ulterioară. Din trei opțiuni (doar online; doar generarea orarului; generare + adaptare), autorul a confirmat-o pe a treia și a cerut înregistrarea ei.
- Decizii: D54 (precizează P01, D16, D29). Deschise: O23 (facultatea fictivă și formatul de intrare), O24 (etapele spre orarul semestrului).
- Implementat (doar documentație): `decisions.md`, `plan.md` (2.2), `concept.md` (1.4), `glossary.md`, `handoff.md`, `README.md`, `AGENTS.md` (secțiunea „Proiectul”).
- Verificat (Mac, Claude Code): `npm run verify` — `npm test` 174, `typecheck` fără erori, `test:db` 49, `test:e2e` 5.
- Limite: generarea orarului nu este începută, iar implementarea nu este autorizată; noul obiectiv nu a fost discutat încă cu coordonatorul.
- Commit: pe ramura `docs/obiectiv-orar-semestrial`.
- Pasul următor: merge-ul PR-ului de către autor; clarificarea O23 și O24, apoi specificația primei etape.

---

## 2026-12-10 — Regulile pe subfoldere (#2)

- Context / autorizare: issue #2 (D48, D50), pornit cu `/incepe #2`; autorul a autorizat planul.
- Decizii: niciuna nouă; aplică D48 și D50.
- Implementat: `src/engine/AGENTS.md` (independența, determinismul, comportamentul verificat, verificatorul separat, testele, escaladarea), `src/db/AGENTS.md` (o operație = o tranzacție, blocarea pe zi, constrângerile de excludere, migrațiile, `test:db`), `app/AGENTS.md` (rutele subțiri spre `src/api/`, D42, româna, CSS Modules, Playwright, D49), fiecare cu `CLAUDE.md` = `@AGENTS.md`; `tests/docs/docs-coherence.test.ts` include aceste `AGENTS.md` în documentele active (ID-urile Dnn și numărul cazurilor verificate și acolo); `project-map.md`, `docs-guide.md` (nivelul 2 și §3), `README.md`.
- Verificat (Mac, Claude Code): `npm run verify` — `npm test` 174, `typecheck` fără erori, `test:db` 49, `test:e2e` 5. Testul de coerență verificat prin mutație: pică fără `@AGENTS.md` în `src/db/CLAUDE.md`, cu un ID inexistent și cu „cazurile 1–9” în `src/engine/AGENTS.md`. În sesiune, Claude Code a încărcat `src/engine/CLAUDE.md` la lucrul în folder.
- Limite: testele verifică forma și ID-urile, nu corectitudinea regulilor față de cod (aceea la recitire, `docs-guide.md` §4); alte foldere (`src/api/`, `src/sim/`, `scripts/`) nu au reguli proprii.
- Commit: `0561197` și commit-ul documentelor de încheiere, pe `docs/2-agents-subfoldere`.
- Pasul următor: merge-ul PR-ului de către autor; apoi #3–#6, cu `/incepe <#n>`.

---

## 2026-12-10 — Mediul de lucru cu AI, pasul 2: AGENTS.md, GitHub Issues, hook-ul SessionStart

- Context / autorizare: autorul a cerut o analiză (skill-uri și hook-uri, issues pentru sarcini, mutarea regulilor pentru agenți lângă `CLAUDE.md`), cu research: AGENTS.md e formatul deschis al Agentic AI Foundation, citit nativ de Claude Code de la v2.1.277 doar în lipsa unui `CLAUDE.md`, de unde importul `@AGENTS.md`. Autorul a acceptat propunerile, a cerut etichetele în engleză și a autorizat setările GitHub și PR-ul.
- Decizii: D50 (AGENTS.md + CLAUDE.md, `agent-rules.md` eliminat), D51 (issues), D52 (hook-ul SessionStart, `guard.ts` extins, `/incepe`, `/issue`), D53 (Claude are acces la documentele personale, la cerere).
- Implementat: setările GitHub — doar „Rebase and merge”, ștergerea automată a ramurilor, `main` protejat (PR, CI-ul `teste` și `bd-interfata`, istoric liniar, regulile valabile și pentru administrator); ramura veche `docs/mediu-ai-1` ștearsă. `AGENTS.md`, `CLAUDE.md` rescris, `agent-rules.md` șters, trimiterile actualizate; testul de coerență verifică importul și include `AGENTS.md` și skill-urile. Etichetele în engleză, milestone-urile „Mediul de lucru cu AI” și „3B — datele reale”, formularele `.github/ISSUE_TEMPLATE/`, șablonul PR; skill-urile `/issue`, `/incepe`, `/inchide-etapa` actualizat; permisiunile `gh issue`. Primele issues: #2–#6 (restul D48), #7 (3B), #8–#10 (punctele deschise din handoff). `.claude/hooks/session-context.ts` + teste; `guard.ts`: căile datelor reale și ale documentelor personale în issues și PR-uri (inclusiv `--body-file`), `git add -f`, `gh issue delete`, iar ramura se urmărește prin `git switch -c` în aceeași comandă.
- Verificat (Mac, Claude Code): `npm run verify` — `npm test` 174 (145 + 29 pentru hook-uri), `typecheck` fără erori; `test:db` și `test:e2e` nerulate local (Docker Desktop oprit; codul bazei de date și al interfeței neschimbat), rulate de CI pe PR. Hook-ul SessionStart rulat manual pe repository (≈ 0,7 s, issues citite din GitHub); testul nou de coerență verificat prin mutație (pică fără `@AGENTS.md`); hook-ul de protecție a blocat corect două comenzi ale agentului care conțineau calea datelor originale.
- Limite: PR #1 intrase cu un commit de merge (înainte de restricția „Rebase and merge”); hook-ul SessionStart se verifică în Claude Code abia la sesiunea următoare; verificarea textelor publice prinde doar căile cunoscute, nu conținutul personal reformulat; blocarea căii datelor originale se aplică oricărei comenzi shell, deci textele care o conțin se scriu cu editorul de fișiere.
- Commit: `6c93fdc`, `208983e`, `614c82f` pe `docs/mediu-ai-2`.
- Pasul următor: merge-ul PR-ului de către autor; apoi issues din milestone-ul „Mediul de lucru cu AI” (#2–#6), cu `/incepe <#n>`.

---

## 2026-11-25 — Mediul de lucru cu AI, pasul 1; prima verificare completă în Claude Code

- Context / autorizare: prima sesiune Claude Code a verificat mediul și documentele; autorul a cerut o analiză a lucrului cu AI (păstrată în documentele lui personale), a acceptat propunerile cu precizări și a autorizat implementarea.
- Decizii: D47 (ramuri, commit-uri și PR-uri făcute de agent; merge doar autorul, „Rebase and merge”; `main` protejat), D48 (lista măsurilor pentru mediul AI), D49 (verificarea vizuală de rutină o face agentul).
- Implementat: corecturile documentelor rămase în urmă față de D45 și V1 (handoff, plan, project-map, README, decisions, package.json; `agent-rules.md`: cazurile 1–10); `.claude/hooks/guard.ts` + `tests/tools/guard.test.ts`; `.claude/settings.json` (permisiunile pentru baza de date, Git și `gh`, hook-ul); `tests/docs/docs-coherence.test.ts`; `scripts/verify.ts` (`npm run verify`); `.github/workflows/ci.yml`; skill-urile `/verifica`, `/inchide-etapa`, `/sesiune-tematica`, `/rezultate`; regulile Git în `CLAUDE.md`, `agent-rules.md`, `docs-guide.md` §4; `glossary.md`, `topic-discussions.md`, `handoff.md` rescris pe scurt.
- Verificat (Mac, Claude Code): `npm run verify` — `npm test` 144 (108 + 32 hook + 4 coerență), `typecheck` fără erori, `test:db` 49, `test:e2e` 5. Înainte, `test:e2e` nu rula pe Mac: Chromium instalat era 1255, iar `@playwright/test` 1.63.0 cere 1243 (rezolvat de autor cu `npx playwright install chromium`); D45 e acum confirmată efectiv.
- Limite: CI-ul și protecția lui `main` se verifică abia pe GitHub, după primul PR; hook-ul recunoaște comenzile Git doar la începutul unei comenzi simple (textul care doar menționează Git nu e blocat, intenționat).
- Commit: corecturile `77b1821` pe `docs/mediu-ai-1`; commit-ul 6c, rămas „de făcut” în intrarea din 21.11.2026, este `a6c5d36`.
- Pasul următor: merge-ul PR-ului de către autor, protecția lui `main`, apoi restul D48 (`handoff.md`).

---

## 2026-11-24 — Trecerea în Claude Code

- Context / autorizare: autorul a decis continuarea în Claude Code (VS Code, pe Mac) și a scos `CLAUDE.md` din `.gitignore`; a cerut verificarea și actualizarea documentelor.
- Decizii: D44 (Claude Code pe Mac; commit-urile le face autorul; setările proiectului și cele locale; sesiuni tematice în loc de discuții).
- Verificat înainte: `main` = `origin/main` (`a6c5d36`), fără modificări necomise; V1 încheiat (fără 3B).
- Implementat: `CLAUDE.md` rescris (starea V1, mediul Claude Code, regulile Git și ale datelor, sesiuni); `.claude/settings.json` (atribuire goală, comenzi de test permise, push și `reset --hard` interzise, `.env` și documentele personale interzise la citire); `.claude/settings.local.json` (local: acces la `room-allocation-data/`, interdicție pentru `real/raw/` și pseudonime); `.gitignore` (setările locale); `agent-rules.md`, `docs-guide.md`, `topic-discussions.md` (sesiuni, șablonul primei sesiuni), `decisions.md` (D44), `project-map.md`, `plan.md` (o notă), `playwright.config.ts` (comentariu), `handoff.md`. `tableflow-legacy.md` (arhivă) nu s-a modificat.
- Limite: setările Claude Code nu au fost încă încărcate de Claude Code; atribuirea goală trebuie verificată la primul commit cerut.
- Completare (aceeași zi, la cererea autorului): Chromium pentru Playwright e instalat pe Mac (D45, înlocuiește D43); TableFlow nu mai este referință (D46): `tableflow-legacy.md` șters, mențiunile scoase din `CLAUDE.md`, `docs-guide.md`, `project-map.md`; istoricul din `concept.md`, `decisions.md`, `journal.md` rămâne neschimbat.
- Pasul următor: commit-ul autorului; prima sesiune Claude Code cu șablonul din `topic-discussions.md`.

---

## 2026-11-21 — Lotul 6c încheiat; V1 încheiat (fără 3B)

- Verificat (autorul): testele pe Mac și importul fișierelor .ics în Google Calendar — evenimentele apar corect. Bifa 6c în `plan.md`.
- Stare: Loturile 3A, 4, 5, 6 încheiate; 3B așteaptă datele reale.
- Commit: de făcut de autor.
- Pasul următor: 3B sau etapele de după V1, cu discuție și autorizare separată.

---

## 2026-11-21 — Lotul 6c: exportul .ics

- Context / autorizare: autorul a autorizat 6c (D39).
- Implementat: `src/api/ics.ts` (RFC 5545, Europe/Chisinau, rânduri împărțite la 75 de octeți), `calendar` în `src/api/handlers.ts`, ruta `app/api/calendar/route.ts`, linkurile de descărcare în `app/studenti/` și `app/profesor/`; testele `tests/api/ics.test.ts`, un test în `tests/db/api.dbtest.ts`, unul în `tests/e2e/flows.e2e.ts`. Documentele: `README.md`, `project-map.md`, `results.md` §9, `plan.md`, `handoff.md`.
- Verificat (mediul lui Claude): `npm test` 108; `npm run test:db` 49; `npm run test:e2e` 5; fișierul citit corect de biblioteca Python `icalendar` (inclusiv ora de vară).
- Limite: importul în Google Calendar, de verificat de autor; neverificat pe Mac.
- Pasul următor: verificarea pe Mac și în Google Calendar.

---

## 2026-11-21 — Lotul 6b încheiat

- Verificat (autorul, Mac): testele și paginile în browser; commit făcut de autor. Bifa 6b în `plan.md`.
- Pasul următor: autorizarea 6c (export .ics).

---

## 2026-11-21 — Lotul 6b: paginile

- Context / autorizare: autorul a autorizat 6b (D41–D43).
- Implementat: `app/` (layout cu rolurile, `page.tsx`, `profesor/`, `studenti/`, `admin/`, `components/DecisionView.tsx`, `lib/client.ts`, `globals.css`, `ui.module.css`); istoricul mutărilor în `src/api/handlers.ts` (`movesHistory`); mesajele Zod în română (`src/api/schemas.ts`); `playwright.config.ts`, `scripts/e2e-server.ts`, `tests/e2e/flows.e2e.ts`; dependența `@playwright/test` 1.63.0 (aceeași versiune de Chromium ca mediul lui Claude); comanda `test:e2e`; `.gitignore` (`test-results/`, `playwright-report/`). Linkurile din antet sunt simple (`<a>`), pentru că `next/link` nu se tipizează cu `moduleResolution: nodenext`. Documentele: `README.md`, `project-map.md` (§2bis), `results.md` §8, `plan.md`, `handoff.md`.
- Verificat (mediul lui Claude): `npm test` 103; `npm run test:db` 48; `npm run test:e2e` 4; capturi de ecran fără erori în consolă.
- Limite: neverificat pe Mac; testele de interfață doar în mediul lui Claude (D43); fără .ics (6c).
- Pasul următor: verificarea pe Mac, apoi 6c.

---

## 2026-11-21 — Deciziile pentru 6b

- Context: Lotul 6a comis de autor (`5b6e4bd`). Înaintea lui 6b, Claude a listat propunerile rămase neconfirmate și întrebările noi.
- Decizii: D41 (propunerile din 3A–6a confirmate), D42 (detaliile paginilor), D43 (Playwright doar în mediul lui Claude deocamdată).
- Implementat: `decisions.md`, `plan.md`, `handoff.md`.
- Pasul următor: autorizarea 6b.

---

## 2026-11-21 — Lotul 6a încheiat

- Verificat (autorul, Mac): comenzile din `handoff.md`, inclusiv `npm run app:up` (containerele `db` și `web` sănătoase). O problemă întâlnită: `npm run dev` suspendat cu Ctrl+Z ținea portul 3000, iar `localhost` nu mai răspundea; rezolvată prin oprirea procesului; nota e în `README.md`.
- Bifa 6a în `plan.md`. Commit: de făcut de autor.
- Pasul următor: autorizarea 6b.

---

## 2026-11-21 — Lotul 6a: aplicația Next.js și API-ul

- Context / autorizare: autorul a autorizat 6a (D36–D40).
- Implementat: Next.js 16.4.6, React 19.3.1, Zod 4.6.7 (versiuni fixate); `app/` (pagina de start provizorie, rutele `app/api/*`), `src/api/` (`schemas.ts`, `handlers.ts`, `server.ts`), `src/db/operations.ts` (alternative, ruperea blocului, anularea, închiderea cu repararea, scrierea diferenței), `db/migrations/002_operations.sql`, `Dockerfile`, `.dockerignore`, serviciul `web` în `docker-compose.yml`, comenzile `dev`, `build`, `start`, `app:up`; `tsconfig.json` completat de Next.js; `.gitignore` (`.next/`, `next-env.d.ts`). Motorul nu s-a schimbat. Documentele: `README.md` (comenzile, tabelul API), `project-map.md`, `glossary.md`, `results.md` §7, `plan.md`, `handoff.md`.
- Verificat (mediul lui Claude): `npm test` 103; `npm run test:db` 45 (11 noi); `next build`; verificare HTTP cu `next start` pe setul sintetic.
- Limite: neverificat pe Mac și în containerul `web` (Docker nu rulează în mediul lui Claude); fără pagini (6b).
- Pasul următor: verificarea pe Mac, apoi autorizarea 6b.

---

## 2026-11-21 — Deciziile pentru Lotul 6

- Context: Lotul 5 comis de autor (`7297086`). Înaintea Lotului 6, autorul a confirmat cele 12 puncte propuse, cu recomandările lui Claude.
- Decizii: D36 (Next.js, React, Zod, CSS Modules, același repository, `npm run dev` + serviciul `web` în Docker), D37 (roluri fără autentificare, fără aprobarea rezervărilor; închide întrebarea din P09), D38 (funcțiile: anularea, închiderea cu repararea tranzacțională, cele trei pagini), D39 (.ics pe grupă / subgrupă / profesor; importul rămâne comandă), D40 (teste API pe baza de date, Playwright pentru fluxurile principale).
- Implementat: `decisions.md`, `plan.md` (sub-pașii 6a–6c precizați), `handoff.md`.
- Pasul următor: autorizarea pentru 6a.

---

## 2026-11-21 — Lotul 5 încheiat

- Verificat (autorul, Mac): `npm ci`, `npm test` (103), `db:up` (PostgreSQL 18.7 în Docker), `db:migrate`, `db:load -- synthetic`, `test:db` (34) — toate au trecut. Bifele 5a–5c în `plan.md`.
- Commit: de făcut de autor.
- Pasul următor: discuția despre continuare (Lotul 6 sau 3B).

---

## 2026-11-21 — Lotul 5: baza de date, serviciul tranzacțional, concurența

- Context / autorizare: autorul a autorizat Lotul 5 și a fost de acord ca API-ul HTTP să intre în Lotul 6, ca testele pe baza de date să ruleze pe Mac dacă mediul lui Claude nu are Docker, și ca versiunile să se fixeze la instalare.
- Implementat: `docker-compose.yml` (postgres:18.7), `db/migrations/001_schema.sql`, `src/db/` (`pool.ts`, `migrate.ts`, `store.ts`, `service.ts`), `scripts/db-migrate.ts`, `scripts/db-load.ts`, `vitest.db.config.ts`, `tests/db/` (`support.ts`, `constraints.dbtest.ts`, `service.dbtest.ts`); comenzile `db:up`, `db:down`, `db:migrate`, `db:load`, `test:db`; dependența `pg` 8.23.1. Motorul nu s-a schimbat. Documentele: `results.md` §6, `glossary.md` §4bis, `project-map.md`, `README.md`, `plan.md` (statut), `handoff.md`.
- Verificat (mediul lui Claude; Docker nu rulează aici, deci PostgreSQL 16.15 instalat local): `npm run test:db` 34 de teste; `npm test` 103; setul sintetic încărcat fără încălcări; mutanții serviciului (fără blocare, blocare comună tuturor zilelor) sunt detectați.
- Limite: neverificat pe Mac și pe PostgreSQL 18.7; H4–H7 nu sunt în baza de date; fără API.
- Note: PostgreSQL 19 a apărut la 19.11.2026; rămânem pe 18 (P07). Containerul Node 24 din planul inițial al lui 5a se mută în Lotul 6, odată cu serverul.
- Pasul următor: verificarea pe Mac (`handoff.md`), apoi Lotul 6 sau 3B.

---

## 2026-11-18 — Lotul 4 încheiat

- Verificat (autorul, Mac): `npm test` — 103 teste trec, inclusiv cazurile 6–10. Bifa 4b în `plan.md`; Lotul 4 încheiat.
- Pasul următor: autorizarea Lotului 5 (back-end) sau 3B, dacă vin datele reale.

---

## 2026-11-18 — Lotul 4: cazurile 6–10 aprobate, verificarea pe Mac

- Context: autorul a aprobat cazurile 6–10 (intrarea de mai jos) și a verificat pe Mac: `npm test` (97 de teste) și raportul `npm run interval -- synthetic`.
- Implementat: cazurile 6–10 ca scenarii (`src/scenarios/cases.ts`, `request` acceptă `latest` în `build.ts`) și teste (`tests/engine/cases.test.ts`); raportul cazurilor afișează intervalul. Bifele 4a, 4c în `plan.md`; `results.md` §2 completat.
- Verificat (mediul lui Claude): 103 teste trec; rezultatele motorului pe cazurile 6–10 sunt exact cele aprobate; raportul cazurilor și demo-ul se construiesc.
- Pasul următor: `npm test` pe Mac, bifa 4b, commit-ul.

---

## 2026-11-18 — Lotul 4: cererea cu interval și ferestrele studenților

- Context / autorizare: autorul a autorizat Lotul 4; datele reale încă lipsesc, deci totul pe setul sintetic.
- Implementat: `src/engine/types.ts` (`latest`), `src/engine/windows.ts` (nou), `src/engine/score.ts` (ferestrele în cheia scorului, D31), `src/engine/allocate.ts` (căutarea pe toate începuturile intervalului, motivele de refuz pe pereche, alternativele în afara intervalului, explicația), `src/engine/occupancy.ts` (`isolatedGaps`), `src/demo/controller.ts` (alternativele aplicate fără interval), `src/sim/simulate.ts` (opțiunea ferestrelor, `roomGaps`), `src/sim/week.ts` (intervalele cererilor suplimentare, generator separat), `scripts/interval.ts` (nou), `tests/engine/interval.test.ts` (nou), oracolul și generatorul de instanțe extinse. Documentele: `results.md` §5, `glossary.md`, `project-map.md`, `README.md`, `data-format.md`, `plan.md` (statut), `handoff.md`.
- Verificat (mediul lui Claude): 97 de teste trec; motorul ⇔ oracolul pe 600 de instanțe cu interval × 4 configurații; fără interval, decizii identice (300 de instanțe direct; simularea V0 și săptămâna 3A cu aceleași valori înainte și după); mutanții „fără criteriul ferestrelor” și „departajare inversă după pereche” sunt detectați.
- Cazuri noi propuse (4b), **în așteptarea aprobării autorului**. Toate: 17.11.2026, grila obișnuită, cereri de seminar de o pereche, profesor nou T9 (liber), cu excepția cazului 10.
  - **Caz 6 — interval după activitățile grupei.** Grupa G (25) are seminare la perechile 1 și 2 în S-1. Săli: S-1 (30), S-2 (40). Cerere pentru G, interval 3–5. Așteptat: **perechea 3, S-1** (fără fereastră; S-1 are mai puține locuri goale).
  - **Caz 7 — fereastra contează mai mult decât locurile goale.** G are o activitate la perechea 1 în S-1. Săli: S-1 (40), S-2 (26), S-2 ocupată la perechile 2 și 3 de grupa H (înghețat). Cerere pentru G, interval 2–4. Așteptat: **perechea 2, S-1** (0 ferestre, 15 locuri goale). Fără criteriul ferestrelor: perechea 4, S-2 (1 loc gol, dar 2 ferestre).
  - **Caz 8 — sala rară contează mai mult decât fereastra.** G are o activitate la perechea 1 în S-1; S-1 (30) e ocupată la perechea 2 de H (înghețat); laboratorul L-1 (30 de calculatoare) e liber. Cerere de seminar pentru G, interval 2–3. Așteptat: **perechea 3, S-1, cu o fereastră** (la perechea 2 ar fi fost liber doar laboratorul).
  - **Caz 9 — subgrupe cu laboratoare la ore diferite.** Grupa K are subgrupele K/1 (12) și K/2 (12); K/1 are laborator la perechea 1, K/2 la perechea 2. Cerere de seminar pentru toată grupa K, interval 1–3. Așteptat: perechile 1 și 2 sunt excluse (grupă ocupată); **perechea 3, S-1, cu o fereastră** (pentru K/1, la perechea 2).
  - **Caz 10 — refuz pe tot intervalul.** Profesorul T9 are seminare la perechile 3 și 4. Cerere a lui T9 pentru G, interval 3–4. Așteptat: **refuz**, cu motivul `TEACHER_BUSY` pentru fiecare pereche; alternative în aceeași zi, cele mai apropiate de interval: perechile 2, 5, 1, 6, 7.
  - Notă: rezultatele au fost scrise înaintea testelor, dar după implementarea motorului; o rulare de control dă exact rezultatele de mai sus.
- Limite: neverificat pe Mac; rezultatele 4c sunt preliminare, pe un set inventat; săptămâna reală după 3B.
- Pasul următor: aprobarea cazurilor 6–10 și verificarea pe Mac.

---

## 2026-11-18 — Lotul 3A verificat pe Mac

- Verificat (autorul, Mac): `npm test`, `data:synthetic`, `data:check -- synthetic`, `week -- synthetic` — toate au funcționat. Bifele 3a.1–3a.3 în `plan.md`.
- Commit: `a813fcb`.
- Decizii: datele reale încă lipsesc; lucrul continuă pe setul sintetic.
- Pasul următor: autorizarea Lotului 4.

---

## 2026-11-18 — Lotul 3A: formatul intern, setul sintetic, săptămâna în simulator

- Context / autorizare: autorul a autorizat partea 3A și a creat `room-allocation-data/`.
- Decizii: D35 (demo-ul static pe GitHub Pages; sistemul V1 local, prin Docker; găzduirea online abia pentru produsul final).
- Implementat: `src/data/` (CSV, formatul intern cu validare pe fișier și linie, folderul datelor `RA_DATA_DIR`, rezumatul); `src/sim/faculty.ts` (setul sintetic), `src/sim/week.ts` (cereri suplimentare peste orar), `src/sim/metrics.ts` (ocupare, săli rare, ferestrele studenților); `simulate.ts` poate porni de la rezervări existente și măsoară ferestrele; indicatorul „locuri neocupate” se raportează la perechile ocupate final (identic cu V0 când nu există rezervări inițiale). Scripturile `data:synthetic`, `data:check`, `week`. Exemplul mic `tests/fixtures/mini/`. Documentele: `data-format.md` (nou), `results.md` §4, `project-map.md`, `glossary.md`, `docs-guide.md`, `README.md`, `plan.md` (statut), `handoff.md`.
- Verificat (mediul lui Claude, Node 22): 90 de teste trec; `tsc` fără erori; simularea V0 rulată înainte și după modificări dă aceleași valori; setul sintetic (seed 1–10) fără erori de validare; săptămâna: 0 încălcări în 360 de rulări.
- Limite: setul și cererile suplimentare sunt inventate (propuneri de parametri); un singur set în `results.md` §4; neverificat încă pe Mac.
- Commit: — (de făcut de autor după verificarea pe Mac).
- Pasul următor: verificarea pe Mac; apoi datele reale (3B) sau, cu autorizare, Lotul 4 pe setul sintetic.

---

## 2026-11-18 — Locul datelor și vizibilitatea repository-ului

- Context / autorizare: discuție cu autorul; documentele actualizate la cererea lui.
- Decizii: D33 (datele în `room-allocation-data/`, secțiunile `real/` și `synthetic/` cu același format intern; în Git doar codul, exemplul mic și scriptul cu seed; închide O21, O22); D34 (repository-ul e public; înlocuiește regula „repository privat”).
- Implementat: `decisions.md`, `CLAUDE.md`, `plan.md` (versiunea 2.1: Lotul 3 împărțit în 3A sintetic și 3B real), `handoff.md`.
- Verificat: istoricul Git (ambele branch-uri) nu conține documentele personale sau fișiere `.env`.
- Pasul următor: autorizarea părții 3A; obținerea datelor reale.

---

## 2026-11-15 — Folderul pentru documente personale

- Context / autorizare: cerut de autor.
- Implementat: `Claude outputs/personal/`, cu `descriere-tema.md`, `coordinator-next-steps.md`, `dean-office-data-request.md` mutate acolo; folderul adăugat în `.gitignore` (verificat cu `git check-ignore`). Trimiterile actualizate în `coordinator-feedback.md`, `docs-guide.md`, `project-map.md`. Textul pentru coordonator oferit și ca email.

---

## 2026-11-15 — Materiale pentru decanat și coordonator

- Context / autorizare: cerute de autor, pentru uz personal în discuțiile reale; nu se actualizează ulterior.
- Implementat: `Claude outputs/dean-office-data-request.md` (descrierea proiectului pentru decanat, inclusiv variantele a și b; lista datelor necesare; întrebări despre nevoile decanatului) și `Claude outputs/coordinator-next-steps.md` (ce s-a făcut după V0, pașii V1, întrebări pentru coordonator).
- Pasul următor: autorul obține datele și revine cu răspunsurile decanatului și ale coordonatorului; răspunsurile utile se trec în `coordinator-feedback.md` și `decisions.md`.

---

## 2026-11-15 — Planul V1 aprobat ca ordine (versiunea 2 a planului)

- Context: autorul a cerut documentarea celor stabilite, fără începerea implementării.
- Decizii: D30 (ordinea loturilor 3 → 4 → 5 → 6, fără autorizarea implementării), D31 (ordinea de alegere cu interval), D32 (o singură facultate întâi; permisiunea confirmată; datele în curs de solicitare). Deschise: O21 (structura pseudonimizată în repository?), O22 (locul datelor originale).
- Implementat (documentație): `plan.md` versiunea 2.0 — loturile V1 cu sub-pași și modelul recomandat, criterii de acceptare propuse (§4ter); `decisions.md`; `handoff.md`. Termeni aliniați cu `glossary.md` în documentele active: „goluri izolate” pentru programul sălilor (fragmentare), „ferestre” doar pentru orarul studenților; codul folosește încă „ferestre izolate” pentru fragmentare — de aliniat în Lotul 4.
- Pasul următor: autorul obține datele reale și revine cu întrebări despre locul lor și despre O21; implementarea începe doar după autorizare.

---

## 2026-11-15 — Testul hărții verificat pe Mac

- Verificat: autorul a rulat `npm test` pe Mac: 63 de teste trec; commit și push.
- Pasul următor: descrierea detaliată a V1, pentru aprobare.

---

## 2026-11-15 — Testul automat pentru harta proiectului

- Context / autorizare: autorizat de autor.
- Implementat: `tests/docs/project-map.test.ts` — citește `project-map.md` pe secțiuni și compară căile complete cu fișierele din `src/`, `tests/`, `scripts/`, iar lista din §5 cu documentele din `info_pack/docs/`; conține și o verificare a propriului cititor de hartă. `project-map.md`: rândul pentru noul test și formatul cerut de test.
- Verificat (copie a folderului, mediul lui Claude, Node 22): `tsc` fără erori; 63 de teste trec (59 anterioare + 4 noi). Verificări negative: un fișier nou nedeclarat, un rând șters din hartă și un document nou nelistat fac testul să pice, cu mesaj care numește fișierul. Prima rulare a găsit o problemă reală de format în hartă (lista documentelor nu era pe un rând propriu), corectată.
- Limite: testul verifică doar prezența fișierelor, nu corectitudinea descrierilor. Nerulat încă pe Mac.
- Pasul următor: autorul rulează `npm test` pe Mac și face commit; apoi discuția despre ordinea V1.

---

## 2026-11-15 — Dicționarul, harta proiectului, experimentul cu M = 0–4

- Context / autorizare: cerute de autor.
- Implementat: `glossary.md` (termenii proiectului, pe cinci grupe: domeniu, algoritm, testare, simulare, proces); `project-map.md` (rolul fiecărui fișier de cod, test și script; ordinea de citire a codului pentru code review); `results.md` §3.5 (câte mutări merită: M = 0–4). `docs-guide.md`: cele două documente noi la nivelul 2 de citire, în tabelele de responsabilități și în lista de verificare de la încheierea etapelor. `README.md`: trimiteri.
- Rezultat (preliminar, `results.md` §3.5): peste M = 2 câștigul este neglijabil (+0,07 p.p. pentru M = 3–4 la încărcarea 0,95), iar timpul crește de ~7 ori pe fiecare mutare în plus.
- Discutat, nedecis: un test automat care compară harta cu fișierele existente (explicat autorului, neimplementat).
- Pasul următor: discuția despre ordinea V1.

---

## 2026-11-14 — Răspunsurile la O14–O20: D28 (date reale), D29 (ferestre)

- Context: răspunsurile autorului la întrebările deschise.
- Decizii: **D28** — structura reală (săli, echipamente, grupe și mărimi, profesori și repartizarea lor, orarul real ca rezervări existente), profesori cu nume fictive, cereri suplimentare sintetice, ITC 2019 ca validare; modifică D08 și regula „date fictive” din `CLAUDE.md`. **D29** — fereastra pe subgrupă și zi (perechile libere dintre prima și ultima activitate), fără excepție pentru masă; ferestrele profesorilor ignorate; ferestrele contează mai puțin decât mutările și protejarea sălilor rare; varianta online (a) principală, planificarea semestrului (b) într-o versiune ulterioară. P16 și P17 confirmate; O14–O20 închise; nicio întrebare deschisă.
- Implementat: `decisions.md`, `CLAUDE.md` (regula datelor), `coordinator-feedback.md` (statut), `handoff.md`, `plan.md` (notă V1).
- Pasul următor: propunerea planului V1 (`plan.md` versiunea 2), pentru aprobarea autorului.

---

## 2026-11-14 — V0 prezentat; analiza literaturii (P14); ideile noi ale coordonatorului

- Context / autorizare: autorul a făcut commit-ul restructurării; a autorizat analiza literaturii. Autorul a prezentat coordonatorului demo-ul V0 și materialele; **proiectul a fost acceptat**. Din discuție: date reale despre structura universității și reducerea ferestrelor din orarul studenților. Decizia despre V1: mai târziu, după clarificarea obiectivelor.
- Implementat: `literature.md` (versiunea 1: clasificarea problemei, complexitate, UniTime și ITC 2019, perturbarea minimă, analogii, compactarea orarului, utilizarea spațiului, date reale și protecția datelor, poziționare, 26 de surse); `coordinator-feedback.md` §4 (analiza celor două idei); `decisions.md`: propuneri P16, P17 și întrebări O14–O20.
- Constatări principale din literatură: alocarea sălilor pe o perioadă este polinomială (potrivire bipartită), legăturile între perioade (stabilitatea sălii) o îngreunează, dar stabilitatea pe perioade contigue poate rămâne tratabilă — afirmația din concept §4.2 despre H7 trebuie formulată prudent; perturbarea minimă și compactarea sunt teme cunoscute; analogul cel mai apropiat al mutărilor este *room committing* din hoteluri (RoomTetris); contribuția plauzibilă rămâne combinația online + explicații + bloc + raritate + mutări limitate, evaluată reproductibil.
- Verificat: fiecare sursă din `literature.md` provine din rezultatele căutării (lucrările necitite integral sunt marcate ◐); detaliile bibliografice neconfirmate au fost eliminate.
- Limite: prima trecere, pe rezumate și fragmente; lista de citit integral în `literature.md` §9.
- Pasul următor: răspunsurile autorului la O14–O20; apoi decizia despre V1.

---

## 2026-11-14 — Denumiri în engleză pentru documentele rămase

- Context / autorizare: cerută de autor.
- Implementat: redenumiri în `info_pack/docs/`: `mostenire-tableflow.md` → `tableflow-legacy.md`, `feedback-coordonator.md` → `coordinator-feedback.md`, `discutii-tematice.md` → `topic-discussions.md`. Trimiterile actualizate în toate documentele active și în două comentarii din cod (`src/scenarios/cases.ts`, `tests/engine/cases.test.ts`). Conținutul fișierelor nu s-a schimbat.
- Notă: intrările mai vechi ale jurnalului folosesc numele vechi; corespondența este cea de mai sus.
- Pasul următor: analiza literaturii (P14, `literature.md`).

## 2026-11-14 — Restructurarea documentației

- Context / autorizare: cerută de autor.
- Implementat: `journal.md` (acest fișier; jurnalul mutat din `handoff.md`, împreună cu „Istoric” din `decisions.md` și „Evidență” din `plan.md` §9), `docs-guide.md` (ordinea de citire și regulile de modificare), `agent-rules.md` (reguli pentru agenți, sub-agenți și alegerea modelului), `results.md` (rezultatele științifice, mutate din jurnal). `handoff.md` rescris ca stare curentă de o pagină. `CLAUDE.md` și `discutii-tematice.md` aliniate. În `plan.md`: Lotul 2 bifat; fișierul analizei literaturii redenumit `literature.md` (denumiri noi în engleză).
- Decizii: denumirile fișierelor noi sunt în engleză; folderul `Claude outputs` se păstrează.
- Verificat: nicio informație eliminată la mutare (conținutul jurnalului vechi este integral mai jos).
- Pasul următor: analiza literaturii (P14, `literature.md`), apoi prezentarea V0 pentru coordonator.

## 2026-11-14 — Lotul 2 confirmat pe Mac

- Context: autorul a confirmat că Lotul 2 a fost rulat pe Mac și funcționează (commit `0ce3c53` din 2026-11-11; ulterior `d6dbd24` README, `506cd94` demo și analiza simulării).
- Verificat: pe Mac, de autor.
- Pasul următor: analiza literaturii (P14).

## 2026-11-08 — Lotul 2 (simulare și demo)

- Context / autorizare: autorizat de autor. D19 precizat: rezervarea fixată, realocată după închiderea sălii, rămâne fixată în sala nouă.
- Implementat:
  - generatorul de date sintetice cu seed (`src/sim/generator.ts`): facultate fictivă cu 4 auditorii, 10 săli de seminar, 8 laboratoare, 10 fluxuri; o săptămână; cereri până la o încărcare țintă;
  - simulatorul cu 6 strategii (A prima sală liberă, B best-fit, C scor V0, B+M2, C+M1, C+M2), indicatorii din `plan.md` §5 și diferențe pereche cu IC 95% (`src/sim/simulate.ts`); `npm run simulate` → `out/simulation.html` + `.json`;
  - demo-ul static `npm run demo` → `out/demo.html` (pas cu pas, cerere nouă, alternative aplicabile, ruperea blocului cu acord, închiderea unei săli, compararea strategiilor, scenariu generat); logica separată în `src/demo/controller.ts`;
  - opțiunea `verify` în `allocate` (implicit activă; simulatorul verifică doar starea finală).
- Alegeri ale generatorului (propuse, neconfirmate explicit): șirul de cereri nu are suprapuneri de profesori/grupe și fiecare cerere are cel puțin o sală compatibilă, ca refuzurile să măsoare doar ocuparea sălilor; ponderile tipurilor de activitate (curs 0,27, seminar 0,45, laborator 0,28) fac cererea pe tip aproximativ proporțională cu oferta; toate rezervările sunt mutabile; ordinea de sosire aleatoare.
- Verificat (mediul lui Claude și o copie a folderului): `tsc` fără erori; 59 de teste trec (cele 42 anterioare + generator, simulator, logica demo-ului); simularea completă (30 de seed-uri × 4 încărcări × 6 strategii = 720 de rulări) fără încălcări în stările finale; demo-ul testat în browser (Chromium) fără erori în consolă.
- Rezultate: preliminare, în `results.md` §3.
- Limite: rezultatele depind de profilul generatorului; A depinde de ordinea sălilor (auditoriile listate primele o dezavantajează la cursuri); fragmentarea V0 influențează rar decizia; fără orizont înghețat și fără recurență în simulare; nu s-au calibrat ponderi (scor lexicografic); demo-ul nu are bază de date și nu păstrează starea.
- Pasul următor (atunci): verificarea pe Mac; apoi analiza literaturii (P14) și prezentarea V0 pentru coordonator.

## 2026-11-08 — Lotul 1 verificat pe Mac; repository creat

- Verificat: autorul a rulat pe Mac `npm ci`, `npm test`, `npm run typecheck`, `npm run report`; toate trec; raportul `out/cases.html` coincide cu cel generat de Claude.
- Implementat: repository Git privat, primul commit și push.
- Commit: `340e49f`.
- Rămas atunci de confirmat: examenul realocat rămâne fixat în sala nouă (interpretare D19) — confirmat ulterior.

## 2026-11-08 — Lotul 1 (motorul de alocare)

- Context / autorizare: autorizat de autor. Decizii: D25 (scor lexicografic în V0), D26 (demo static), D27 (mediul pe Mac: Node 24.22.1, Docker 29.9.2, Git 2.51.0; V0 fără containere).
- Implementat: modelul (`src/engine/types.ts`), unitățile atomice (D21), verificatorul independent H1–H7 și verificarea tranzițiilor H8/D19 (`checker.ts`), alocarea online cu scor lexicografic, repararea prin căutarea exhaustivă a planurilor cu ≤ M mutări (doar sala, la aceeași oră, blocul întreg), refuzul cu motive și alternative propuse, inclusiv ruperea blocului ca ultimă opțiune (`allocate.ts`), repararea după închiderea unei săli (`repair.ts`), strategiile first-fit / best-fit / score; scenariile: cazurile 1–5 și exemplul pentru coordonator (`src/scenarios/`); raportul vizual static `npm run report` → `out/cases.html`. Versiuni fixate: TypeScript 7.0.2, Vitest 5.1.0, @types/node 24.19.2.
- Verificat (mediul lui Claude, Linux, Node 22.23; și pe o copie a fișierelor din folder): `tsc` fără erori; 42 de teste trec — verificatorul (câte un test negativ pentru H1–H7, plus H8), cazurile 1–5 conform conceptului, exemplul pentru coordonator identic cu calculul de mână, oracolul exhaustiv pe 2000 de instanțe aleatoare × M = 0, 1, 2 (motor ⇔ oracol, număr minim de mutări), determinismul la amestecarea sălilor, rezervărilor și datelor. Teste de mutație manuale: mutarea rezervărilor înghețate și alegerea celui mai prost plan sunt detectate; o a treia mutație (pruning slăbit) e echivalentă semantic. Rezultatele pe cazuri: `results.md` §2.
- Limite: raritatea V0 e binară (laborator/auditoriu folosit inutil), fragmentarea numără doar ferestrele izolate; repararea tratează rezervările afectate secvențial (cele mai constrânse întâi), nu caută optimul global; alternativele nerezolvatelor sunt independente între ele; recurența nu e modelată (cazul 5 folosește două rezervări separate); oracolul acoperă instanțe mici (o zi, 2 perechi, 3–5 săli).

## 2026-11-08 — `plan.md` creat (versiunea 1)

- Implementat: `plan.md`. V0: Etapa 0 (documente, verificarea mediului, repository), Lotul 1 (motor, verificator, oracol, cazurile 1–5, raport vizual static), Lotul 2 (generator, simulator A/B/C/C+M, demo fără BD), analiza literaturii în paralel. V1: back-end, dashboard, panou + .ics + CSV, extensii, experimente, validare ITC 2019.
- Propus atunci, confirmat ulterior (D25, D26): scorul lexicografic în V0; demo static (esbuild + HTML).

## 2026-11-08 — Feedback-ul coordonatorului; P11–P15; O13 închisă

- Context: întrebările coordonatorului (implementarea și simulări „palpabile”, integrarea în ASEM) și ideile lui (intervale libere ale profesorilor, Google Calendar, echipamente, research). Analiză și răspunsuri în `feedback-coordonator.md` (inclusiv un exemplu calculat de mână, nu rezultat experimental).
- Decizii: D23 (V0 întâi); P11–P15 propuse, apoi confirmate; O13 deschisă, apoi închisă prin D24 (sintetice în V0, ITC 2019 ca validare ulterioară).
- Constatare din literatură: UniTime are deja perturbare minimă cu limită de două activități afectate; contribuția se formulează ca adaptare și evaluare.

## 2026-11-08 — O06 și O10 închise

- Decizii: D21 (flux → grupă → subgrupă, o singură împărțire pe grupă, studenți declarați doar pe unitatea cea mai mică, numărul cererii dedus din unități, H3 prin unități atomice în motor și în BD; împărțiri multiple, opționale și grupe mixte în afara primei versiuni); D22 (modul lot: întâi perechile satisfăcute, apoi cererile).
- Implementat: actualizări în `decisions.md`, `concept.md` (§3.2, H3). Nu au mai rămas întrebări deschise.

## 2026-11-08 — „Cea mai bună variantă”, fixarea, blocurile

- Decizii: D18 (ierarhia lexicografică a „celei mai bune variante”, închide O09); D19 (fixarea doar pentru evenimente/examene, anulată la închiderea sălii pentru reparații, închide O11); D20 (blocul se rupe doar ca opțiune cu acordul profesorului, prioritară fiind soluția prin mutări, închide O12).
- Implementat: `decisions.md`, `concept.md` v1.3 (H7, H8, cazurile 1, 2, 5). Analiza O06 prezentată în discuția generală.

## 2026-11-08 — Primele decizii ale autorului

- Decizii: nume RoomAllocation, folder `room-allocation/` (D10); excluse deplasarea între clădiri (D11, S4) și preferințele personale ale profesorilor (D12, S5), scorul rămâne excedent + raritate + fragmentare; lucrarea principală (D13); prioritatea științifică (D14); grila din concept §3.1 (D15); recurența ca opțiune ulterioară (D16); disponibilitate instabilă, plan pe etape mici (D17). Confirmate P01–P10 (P02 fără S4, S5). Închise O01–O05, O07, O08. Adăugate O09–O12 din analiza sesiunii din 06.11.
- Implementat: `CLAUDE.md`, `decisions.md`, `concept.md` (v1.2), `discutii-tematice.md` (prefix `RA ·`).

## 2026-11-06 — Prima sesiune de preluare

- Prezentate în discuția generală: înțelegerea proiectului, statutul D/P/O, analiza critică (definiția „celei mai bune variante”, utilitatea mutărilor, contradicțiile H6/H8 și D06/H7), o ordine de dezvoltare și primul lot propus.
- Instrucțiunile primei sesiuni (arhivă): citirea documentelor; rezumatul ideii și al componentelor; separarea D01–D09 / P01–P10 / O01–O08; analiza critică (în special P04 și definiția „celei mai bune variante”); doar întrebările blocante; structura planului și primul lot; fără cod, pachete sau containere înaintea autorizării.
- Direcția tehnică propusă atunci (arhivă, ulterior P10 confirmat): o primă „felie verticală” cu motorul independent de interfață și BD, constrângerile obligatorii, best-fit și scorul, cazurile 1–5 ca teste și o vizualizare simplă a grilei săli × perechi; back-end-ul imediat după, refolosind motorul neschimbat.
- Implementat: nimic.

## 2026-11-06 — Pachetul de pornire

- Context: ideea a apărut în discuția generală TableFlow (5–6.11.2026), după pregătirea unui material despre algoritmul de alocare pentru coordonator; studiul algoritmului s-a mutat într-un mediu mai ușor de explicat, rezervarea sălilor universitare.
- Implementat: `CLAUDE.md`, `handoff.md`, `decisions.md`, `concept.md` (v1.1), `mostenire-tableflow.md`, `discutii-tematice.md`.
- Decizii: ordinea de dezvoltare nu este impusă; vizualizarea timpurie a algoritmului și acoperirea back-end-ului (D09, P10).
