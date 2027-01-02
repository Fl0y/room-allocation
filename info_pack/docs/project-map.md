# Harta proiectului — RoomAllocation

Ce conține fiecare folder și fișier, pe scurt. Pentru documentele din `info_pack/docs/` (rol, ordine de citire, cine le modifică) vezi **`docs-guide.md`**; aici sunt doar enumerate. Termenii: `glossary.md`.

Reguli: harta descrie **rolul** fișierelor, nu detalii de implementare (fără numere de linie, fără liste de funcții), ca să nu se învechească. Când apar, se mută sau dispar fișiere, harta se actualizează în aceeași etapă (`docs-guide.md` §4). Testul `tests/docs/project-map.test.ts` (rulat cu `npm test`) pică dacă harta nu mai corespunde fișierelor; descrierile le verifică omul. Format cerut de test: fișierele din `src/`, `tests/` și `scripts/` apar în prima coloană a tabelelor, sub un titlu care conține folderul între backtick-uri; documentele, în rândul „Lista:” din §5.

Actualizat: 10.12.2026.

## 1. Rădăcina

| Fișier / folder | Rol |
|---|---|
| `AGENTS.md` | Regulile permanente de lucru pentru orice agent AI și contribuitor (formatul deschis AGENTS.md, D50): proiectul, modul de lucru, issues, Git, datele, sub-agenții |
| `CLAUDE.md` | Ce ține doar de Claude Code: importă `AGENTS.md` (`@AGENTS.md`), apoi mediul, hook-urile, skill-urile, modelele (citit automat de Claude Code) |
| `.claude/settings.json` | Setările Claude Code ale proiectului (D44, D47, D52): fără atribuire în commit-uri, comenzile de test, ale bazei de date, Git și `gh issue` permise (merge, push forțat și ștergerea issue-urilor interzise), cele două hook-uri |
| `.claude/hooks/guard.ts` | Hook-ul de protecție (D47, D52): blochează merge-ul PR-urilor, commit-ul și push-ul pe `main`, push-ul forțat, semnăturile lui Claude, accesul la datele reale originale, căile datelor reale și ale documentelor personale în issues și PR-uri, `git add -f`, ștergerea issue-urilor |
| `.claude/hooks/session-context.ts` | Hook-ul `SessionStart` (D52): adaugă în context ramura (cu avertisment pe `main` sau pe o ramură deja intrată), modificările necomise, PR-urile și issue-urile deschise, pasul următor din `handoff.md` |
| `.claude/skills/` | Skill-urile proiectului (D48, D52): `/incepe`, `/issue`, `/verifica`, `/inchide-etapa`, `/sesiune-tematica`, `/rezultate` |
| `.github/workflows/ci.yml` | CI pe GitHub Actions (D48): testele, tipurile, testele pe PostgreSQL 18.7 și cele de interfață, la fiecare PR și push pe `main` |
| `.github/ISSUE_TEMPLATE/` | Formularele issue-urilor (D51): sarcină, bug, idee; fiecare cere confirmarea că textul nu conține date reale sau personale |
| `.github/pull_request_template.md` | Șablonul PR-urilor (D47, D51): `Closes #n`, ce s-a implementat, ce s-a verificat, limitele, ce verifică autorul |
| `.claude/settings.local.json` | Setările locale Claude Code (accesul la `room-allocation-data/`, interdicții de citire); nu intră în Git |
| `README.md` | Prezentarea scurtă și comenzile |
| `package.json`, `package-lock.json` | Dependențele (versiuni fixate) și comenzile `npm` |
| `tsconfig.json` | Configurația TypeScript (verificarea tipurilor) |
| `vitest.config.ts` | Configurația testelor (`npm test`, fără bază de date) |
| `vitest.planner.config.ts` | Configurația testelor planificatorului (`npm run test:planner`, D61) |
| `vitest.db.config.ts` | Configurația testelor pe baza de date (`npm run test:db`, Lotul 5) |
| `docker-compose.yml` | Sistemul local (D35): baza de date PostgreSQL 18.7 (127.0.0.1:54320) și aplicația web (127.0.0.1:3000) |
| `Dockerfile`, `.dockerignore` | Imaginea aplicației web (Node 24.22.1, Next.js); migrațiile se aplică la pornire |
| `next.config.ts` | Configurația Next.js |
| `app/` | Aplicația Next.js (D36); detaliile în §2bis |
| `playwright.config.ts` | Testele de interfață (`npm run test:e2e`, D40, D45) |
| `test-results/`, `playwright-report/` | Generate de Playwright; nu intră în Git |
| `next-env.d.ts`, `.next/` | Generate de Next.js; nu intră în Git |
| `db/migrations/` | Schema bazei de date, ca migrații SQL numerotate; `001_schema.sql`: tabelele și constrângerile H1–H3, H8; `002_operations.sql`: anularea și închiderea, raportul reparării |
| `.node-version` | Versiunea Node pentru Mac (24.22.1) |
| `.gitignore` | Ce nu intră în Git (`node_modules/`, `out/`, `.env*`, `.next/`, documentele personale, setările locale Claude Code) |
| `.env` (opțional, local) | Calea folderului de date (`RA_DATA_DIR=…`), adresa bazei de date (`RA_DATABASE_URL=…`), parola containerului (`RA_DB_PASSWORD=…`); nu intră în Git |
| `info_pack/docs/` | Documentația proiectului (vezi §5) |
| `info_pack/references/` | Loc pentru materiale de referință (gol) |
| `out/` | Rezultatele generate de comenzi (rapoarte, demo); nu intră în Git |
| `Claude outputs/` | Copii ale rapoartelor HTML livrate; nu se actualizează automat |
| `Claude outputs/personal/` | Documente de uz personal (descrierea temei, materialele pentru decanat și coordonator); în `.gitignore`, nu intră în Git; Claude scrie aici doar la cererea autorului (D53) |

## 2. Codul aplicației — `src/`

### `src/engine/` — motorul de alocare (fără interfață, HTTP sau bază de date)

| Fișier | Rol |
|---|---|
| `types.ts` | Definițiile datelor: sală, unitate (flux/grupă/subgrupă), cerere, rezervare, închidere, stare |
| `grid.ts` | Grila celor 7 perechi; verificarea suprapunerii a două intervale |
| `units.ts` | Ierarhia flux → grupă → subgrupă: unitățile atomice, numărul de studenți, validarea |
| `compat.ts` | Dacă o sală corespunde unei cereri (tip, capacitate, echipamente) și dacă e închisă |
| `occupancy.ts` | Harta ocupării (sală, zi, pereche → cine o ocupă); numărarea golurilor izolate din programul sălii |
| `score.ts` | Strategiile (first-fit, best-fit, scor), raritatea, compararea lexicografică |
| `allocate.ts` | **Algoritmul principal**: validarea cererii, verificarea persoanelor, căutarea planurilor cu mutări, alegerea, refuzul cu alternative, explicațiile |
| `repair.ts` | Repararea după închiderea unei săli |
| `checker.ts` | Verificatorul independent al regulilor H1–H8 |
| `windows.ts` | Ferestrele din orarul studenților (D29): calculul pe subgrupă și zi și variația lor pentru o pereche propusă |
| `index.ts` | Exportul comun al modulelor motorului |
| `AGENTS.md`, `CLAUDE.md` | Regulile pentru cine lucrează în motor (independența, determinismul, verificarea, escaladarea); `CLAUDE.md` doar îl importă (D50) |

### `src/data/` — datele în formatul intern (Lotul 3, D33)

| Fișier | Rol |
|---|---|
| `csv.ts` | Citirea și scrierea fișierelor CSV, cu numărul liniei pentru raport |
| `format.ts` | **Formatul intern** (specificația: `info_pack/docs/data-format.md`): citirea și validarea fișierelor, construirea instanței motorului și a orarului ca rezervări existente, cu problemele raportate pe fișier și linie |
| `io.ts` | Folderul datelor din afara repository-ului (`RA_DATA_DIR`, implicit `../room-allocation-data`); citirea și scrierea unui set |
| `summary.ts` | Rezumatul unui set de date pentru raportul de validare |

### `planner/` — solverul planificatorului (etapa 3, D61)

| Fișier | Rol |
|---|---|
| `planner.py` | **Modelul** OR-Tools CP-SAT: regulile, criteriile pe rând, alegerea sălii concrete; JSON la intrare și la ieșire |
| `repair.py` | Etapa 4, partea C: **optimul reparării** după o sală închisă; criteriile pe rând, în ordinea cerută |
| `Dockerfile`, `requirements.txt` | Imaginea solverului, cu versiunea fixată |

### `src/semester/` — datele semestrului, planificarea și adaptarea orarului (etapele 1–4, D59–D62)

| Fișier | Rol |
|---|---|
| `types.ts` | Tipurile: ce se citește din Excel, formatul semestrului, orarul |
| `parse.ts` | Citirea foilor și a coloanelor, cu problemele raportate pe foaie și rând |
| `calendar.ts` | Prima zi de studii, săptămânile, paritatea, zilele pierdute |
| `check.ts` | Verificările dintre foi: planul față de repartizări, subgrupele, sălile, încărcările, formulele nerecalculate |
| `load.ts` | Perechile pe săptămână ale profesorilor, grupelor și sălilor |
| `convert.ts` | Conversia în formatul semestrului |
| `series.ts` | **Seriile**: împărțirea perechilor pe săptămâni și datele concrete ale unei serii |
| `format.ts` | Scrierea formatului `room-allocation/semester` și a orarului |
| `read.ts` | Citirea lor înapoi, cu verificarea trimiterilor și a sumelor |
| `plan.ts` | Planificatorul, partea fără Docker: fluxurile alese, măsurarea criteriilor, acceptarea rezultatului doar după verificare |
| `solver.ts` | Construirea imaginii și pornirea solverului din `planner/`, fără rețea |
| `verify.ts` | **Verificatorul orarului semestrial**, pe date concrete; independent de planificator |
| `days.ts` | Etapa 4: fiecare pereche pe ziua ei concretă, evenimentele, aplicarea și anularea deciziilor |
| `places.ts` | Etapa 4: **locurile posibile pentru o pereche**: legătura cu motorul din `src/engine/` și regulile pe care el nu le cunoaște |
| `recover.ts` | Etapa 4: propunerile pentru perechile fără loc; același loc pentru o serie întreagă; al doilea loc, când scutește destule ferestre (D63) |
| `adapt.ts` | Etapa 4: sală închisă, profesor absent, eveniment nou |
| `optimum.ts` | Etapa 4, partea C: cererea către solverul reparării, aplicarea răspunsului, măsurile comune ale metodelor |
| `ledger.ts` | Etapa 4: deciziile pe disc; o decizie se scrie doar dacă orarul rezultat trece verificatorul |
| `verify-changes.ts` | Etapa 4: verificatorul orarului cu schimbările aplicate; nu folosește restul etapei 4 sau motorul |
| `import.ts` | Fluxul complet, fără disc: foi → verificare → date |
| `io.ts` | Citirea fișierului Excel, citirea semestrului și scrierea lui fără a strica versiunea anterioară |

### `src/db/` — baza de date și serviciul tranzacțional (Lotul 5)

| Fișier | Rol |
|---|---|
| `pool.ts` | Conexiunea la PostgreSQL (`RA_DATABASE_URL`, implicit containerul local) |
| `migrate.ts` | Aplicarea migrațiilor din `db/migrations/`, fiecare într-o tranzacție |
| `store.ts` | Conversia între rândurile din baza de date și modelul motorului; încărcarea unei instanțe cu starea ei |
| `service.ts` | **Serviciul tranzacțional**: blocarea zilei → idempotența → citirea stării → decizia motorului → scrierea mutărilor și a rezervării, totul într-o singură tranzacție |
| `operations.ts` | Celelalte operații tranzacționale (Lotul 6a): aplicarea unei alternative (inclusiv ruperea blocului), anularea, închiderea sălii cu repararea automată; scrierea diferenței dintre două stări |
| `AGENTS.md`, `CLAUDE.md` | Regulile pentru cine lucrează în baza de date (tranzacțiile, blocarea pe zi, constrângerile, migrațiile, `test:db`); `CLAUDE.md` doar îl importă (D50) |

### `src/api/` — API-ul HTTP (Lotul 6a, D38)

| Fișier | Rol |
|---|---|
| `schemas.ts` | Validarea datelor primite (Zod) |
| `handlers.ts` | Logica fiecărei rute, independentă de Next.js: primește conexiunea și datele, întoarce statutul HTTP și răspunsul |
| `server.ts` | Legătura cu Next.js: conexiunea unică pe proces, conversia în `Response` |
| `ics.ts` | Exportul iCalendar (Lotul 6c, D39): fișierul .ics cu fusul orar Europe/Chisinau (RFC 5545) |

### `src/scenarios/` — scenariile demonstrative

| Fișier | Rol |
|---|---|
| `build.ts` | Funcții ajutătoare pentru construirea sălilor, cererilor și rezervărilor sintetice |
| `cases.ts` | Cazurile 1–5 din concept, cazurile 6–10 cu interval (Lotul 4) și exemplul pentru coordonator |
| `run.ts` | Rularea unui scenariu pas cu pas |

### `src/sim/` — simularea

| Fișier | Rol |
|---|---|
| `rng.ts` | Generatorul pseudo-aleator cu seed |
| `generator.ts` | Facultatea sintetică și șirul de cereri până la o încărcare țintă |
| `simulate.ts` | Rularea strategiilor, indicatorii, mediile și intervalele de încredere; poate porni de la rezervări existente |
| `faculty.ts` | Setul sintetic al facultății în formatul intern: săli, fluxuri/grupe/subgrupe, profesori pseudonimizați, repartizări și un orar fără conflicte, făcut „ca de om” |
| `metrics.ts` | Măsurătorile unei săptămâni: ocuparea sălilor, săli rare folosite inutil, ferestrele studenților, golurile din programul sălilor |
| `week.ts` | Săptămâna în simulator: orarul ca rezervări existente + cereri suplimentare (recuperări, consultații, evenimente) |

### `src/demo/` — demo-ul static

| Fișier | Rol |
|---|---|
| `controller.ts` | Logica demo-ului (pași, cereri, alternative, închideri, înapoi), testabilă fără browser |
| `main.ts` | Interfața din pagină (afișare și evenimente) |

## 2bis. Aplicația web — `app/` (Lotul 6, D36–D38, D42)

| Fișier / folder | Rol |
|---|---|
| `layout.tsx`, `globals.css`, `ui.module.css` | Antetul cu rolurile, aspectul comun (temă deschisă și întunecată) |
| `page.tsx` | Alegerea rolului (fără autentificare, D37) |
| `profesor/` | Dashboard-ul profesorului: cererea (pereche sau interval), decizia cu explicația și alternativele, rezervările proprii cu istoricul mutărilor și anularea |
| `studenti/` | Orarul săptămânii pentru un flux, o grupă sau o subgrupă (tabel; listă pe ecrane mici) |
| `admin/` | Grila săli × perechi pe zi, închiderea sălilor cu raportul reparării și alternativele aplicabile în numele profesorului |
| `components/DecisionView.tsx` | Decizia motorului: rezultatul, explicația, alternativele cu butonul de aplicare (ruperea blocului doar cu acordul bifat, D20) |
| `lib/client.ts` | Apelurile API din pagini și etichetele în română |
| `api/` | Rutele API (Lotul 6a); doar apelează `src/api/handlers.ts` |
| `env.d.ts` | Tipurile Next.js (inclusiv modulele CSS) |
| `AGENTS.md`, `CLAUDE.md` | Regulile pentru cine lucrează în aplicație (rutele subțiri, paginile, româna, Playwright, verificarea vizuală); `CLAUDE.md` doar îl importă (D50) |

## 3. Testele — `tests/`

| Fișier | Ce verifică |
|---|---|
| `engine/checker.test.ts` | Fiecare regulă H1–H8, cu exemple care o încalcă |
| `engine/units.test.ts` | Ierarhia grupelor și validarea ei |
| `engine/cases.test.ts` | Cazurile 1–10 și exemplul pentru coordonator |
| `engine/oracle.test.ts` | Motorul față de oracolul exhaustiv, pe 2000 de instanțe aleatoare |
| `engine/determinism.test.ts` | Același rezultat cu sălile și rezervările în altă ordine |
| `engine/interval.test.ts` | Cererile cu interval (Lotul 4): motorul față de oracol după ordinea D31, compatibilitatea cu ora fixă, validarea, determinismul |
| `sim/generator.test.ts` | Generatorul: reproductibil, fără suprapuneri de persoane, încărcarea corectă |
| `sim/simulate.test.ts` | Simulatorul: stări valide, comparație pe perechi, statistica |
| `sim/faculty.test.ts` | Setul sintetic: același seed dă aceleași fișiere, orarul trece validarea, doar pseudonime |
| `sim/metrics.test.ts` | Ferestrele studenților pe subgrupe și ocuparea sălilor |
| `sim/week.test.ts` | Cererile suplimentare (fără conflicte de persoane) și rularea săptămânii fără încălcări |
| `data/csv.test.ts` | Citirea CSV: ghilimele, virgule, rânduri noi, numerele liniilor |
| `data/format.test.ts` | Formatul intern pe exemplul mic; fiecare tip de greșeală raportat cu fișierul și linia |
| `data/io.test.ts` | Calea folderului de date, scrierea și recitirea unui set |
| `fixtures/mini/dataset.json`, `fixtures/mini/rooms.csv`, `fixtures/mini/units.csv`, `fixtures/mini/teachers.csv`, `fixtures/mini/courses.csv`, `fixtures/mini/assignments.csv`, `fixtures/mini/timetable.csv` | **Exemplul mic fictiv** în formatul intern: datele pe care rulează testele fără folderul extern; servește și ca model al formatului |
| `semester/calendar.test.ts` | Calendarul toamnei 2026; anii în care 1 septembrie cade în weekend |
| `planner/planner.plantest.ts` | Etapa 3, cu solverul real (`npm run test:planner`): fiecare criteriu, optimul, datele fără soluție, comanda |
| `planner/repair.plantest.ts` | Etapa 4, partea C: optimul reparării față de căutarea exhaustivă și de euristici, comanda de comparație |
| `planner/exhaustive-repair.ts` | Căutarea exhaustivă a celei mai bune reparări pe date foarte mici, referință independentă |
| `planner/exhaustive.ts` | Căutarea exhaustivă a optimului pe date foarte mici, referință independentă |
| `semester/series.test.ts` | Etapa 2: împărțirea în serii și datele concrete din toamna 2026 |
| `semester/verify.test.ts` | Etapa 2: citirea formatului și fiecare regulă a verificatorului |
| `semester/recover.test.ts` | Etapa 4, partea A: propunerile față de încercarea tuturor locurilor, schimbările, anularea, fiecare regulă a verificatorului |
| `semester/adapt.test.ts` | Etapa 4, partea B: închiderea fiecărei săli, absențele, evenimentele, locul comun, orarele stricate intenționat |
| `semester/two-places.test.ts` | P20 (D63): propunerile cu două locuri față de încercarea tuturor combinațiilor, pragul, acceptarea și anularea |
| `semester/import.test.ts` | Etapa 1 pe facultatea mică: conversia, fiecare tip de eroare cu foaia și rândul, scrierea sigură |
| `fixtures/semester/mini.xlsx` | Facultatea mică inventată (4 grupe), ca fișier Excel, pentru testele etapei 1 |
| `fixtures/semester/mini-timetable.csv` | Un orar corect al facultății mici, pentru testele verificatorului |
| `support/mini.ts` | Citirea exemplului mic pentru teste |
| `db/support.ts` | Baza de date de test (creată și ștearsă la fiecare test), o lume mică, inserări SQL directe |
| `db/constraints.dbtest.ts` | Baza de date refuză singură suprapunerile (SQL direct, fără motor) și testele de mutație ale constrângerilor (`npm run test:db`) |
| `db/api.dbtest.ts` | API-ul (Lotul 6a): citirea și filtrele, validarea, cererile, alternativele (inclusiv ruperea blocului), anularea, închiderea cu repararea (cazul 5) și blocarea zilelor închiderii (`npm run test:db`) |
| `api/ics.test.ts` | Formatul fișierului .ics: structura, orele din grilă, protejarea textului, rândurile de cel mult 75 de octeți |
| `e2e/flows.e2e.ts` | Fluxurile interfeței în Chromium (Lotul 6b): cererea acceptată și anularea, cererea refuzată cu alternativă aplicată, orarul unei subgrupe, închiderea unei săli (`npm run test:e2e`) |
| `db/service.dbtest.ts` | Serviciul: aceleași decizii ca motorul în memorie, cereri simultane pentru ultima sală, nicio stare intermediară vizibilă, atomicitatea, idempotența, blocarea pe zi (`npm run test:db`) |
| `demo/controller.test.ts` | Logica demo-ului |
| `docs/project-map.test.ts` | Că această hartă este la zi: fiecare fișier din `src/`, `tests/`, `scripts/` și din `info_pack/docs/` apare aici, iar fiecare fișier numit aici există |
| `docs/docs-coherence.test.ts` | Coerența documentației (D48): deciziile citate există, deciziile înlocuite nu sunt citate ca valabile, „cazurile 1–N” din reguli corespunde cazurilor din `src/scenarios/` |
| `tools/guard.test.ts` | Hook-ul de protecție `.claude/hooks/guard.ts` (D47, D52): ce blochează (merge, push pe `main` sau forțat, semnăturile lui Claude, datele reale, textele publice, `git add -f`) și ce permite |
| `tools/session-context.test.ts` | Hook-ul `SessionStart` (D52): pasul următor din `handoff.md`, avertismentele, limitarea textului, rularea ca proces fără rețea |
| `oracle/bruteforce.ts` | Oracolul (căutarea exhaustivă), folosit de teste; și pentru cererile cu interval, cu ferestrele calculate independent |
| `support/random.ts` | Generatorul de instanțe mici aleatoare pentru oracol (cu oră fixă și cu interval) |

## 4. Scripturile — `scripts/`

| Fișier | Comandă | Rezultat |
|---|---|---|
| `verify.ts` | `npm run verify` (`-- --no-db`, `-- --no-e2e`) | Verificarea completă (skill-ul `/verifica`, D48): testele, tipurile, baza de date, interfața; tabel compact, finalul ieșirii la eșec |
| `render-cases.ts` | `npm run report` | `out/cases.html`: cazurile 1–5, înainte și după |
| `simulate.ts` | `npm run simulate` | `out/simulation.html` și `out/simulation.json` |
| `build-demo.ts` | `npm run demo` | `out/demo.html`: demo-ul într-o singură pagină |
| `data-synthetic.ts` | `npm run data:synthetic` | Setul sintetic în `room-allocation-data/synthetic/canonical/` (în afara repository-ului) |
| `data-check.ts` | `npm run data:check -- synthetic` (sau `real`) | Raportul de validare în `room-allocation-data/<secțiune>/reports/` |
| `semester-import.ts` | `npm run semester:import` (sau `-- <cale.xlsx>`) | Excelul facultății → `room-allocation-data/synthetic/semester/` și raportul `reports/semester.html` |
| `semester-plan.ts` | `npm run semester:plan` (sau `-- --fluxes infa-1,cie-1`, `--seconds`, `--seed`) | Orarul semestrului: `timetable.csv`, `timetable.json` și raportul `reports/plan.html` |
| `timetable-html.ts` | (folosit de `semester-plan.ts`) | Tabelele orarului pe grupe, profesori și săli |
| `semester-check.ts` | `npm run semester:check` (sau `-- <cale.csv>`) | `timetable.csv` → conflictele, recuperările și ocuparea; raportul `reports/timetable.html` |
| `semester-recover.ts` | `npm run semester:recover` (sau `-- --accept <perechea>=<data>/<nr>`, `--accept <seria>=joi/2+marți/5`, `--threshold 6`, `--undo C-001`, `--from <data>`) | Perechile fără loc și propunerile; acceptarea și anularea deciziilor; raportul `reports/recoveries.html` |
| `semester-adapt.ts` | `npm run semester:adapt -- --close <sala>`, `--absent <profesorul>` (cu `--from`, `--to`) sau `--event <titlul>`; `--dry` = probă | Schimbarea și urmările ei, în `changes.csv`, `disruptions.csv`, `events.csv` |
| `semester-compare.ts` | `npm run semester:compare` (opțional `--generate 2,3`, `--weeks`, `--rooms`, `--from`) | Comparația metodelor de reparare cu optimul: `reports/compare.html` și `.json`; orarele generate, în `synthetic/semester-variants/` |
| `week.ts` | `npm run week -- synthetic` (sau `real`) | Măsurătorile de bază și comparația strategiilor, în `room-allocation-data/<secțiune>/reports/` |
| `interval.ts` | `npm run interval -- synthetic` (sau `real`) | Lotul 4c: ora fixă vs. interval fără / cu criteriul ferestrelor, în `room-allocation-data/<secțiune>/reports/` |
| `db-migrate.ts` | `npm run db:migrate` | Aplică migrațiile pe baza de date |
| `db-load.ts` | `npm run db:load -- synthetic` (sau `real`) | Încarcă o secțiune de date în baza de date (șterge datele existente, nu și schema) |
| `e2e-server.ts` | — (pornit de `playwright.config.ts`) | Baza de date de test cu datele cazului 5 și `next start` pentru testele de interfață |
| `report-html.ts` | — | Elemente comune pentru rapoartele de date |

## 5. Documentația — `info_pack/docs/`

Rolul fiecărui document și regulile de modificare: `docs-guide.md`.

Lista: `docs-guide.md`, `handoff.md`, `decisions.md`, `journal.md`, `plan.md`, `results.md`, `literature.md`, `glossary.md`, `project-map.md`, `concept.md`, `coordinator-feedback.md`, `topic-discussions.md`, `data-format.md`.

## 6. Ordinea de citire a codului pentru code review

1. `src/engine/types.ts` — ce înseamnă fiecare câmp.
2. `src/engine/grid.ts`, `units.ts`, `compat.ts`, `occupancy.ts` — funcțiile mici folosite de algoritm.
3. `src/engine/allocate.ts`, funcția `tryPlace`: pașii marcați în comentarii (1. validare, 2. persoane, 3. săli candidate, 4. căutarea planurilor) și funcția internă `dfs` (mutările). Urmărește cazul 1 din `src/scenarios/cases.ts`.
4. `src/engine/score.ts` — cum se compară variantele.
5. `src/engine/repair.ts` — repararea, care refolosește `allocate`.
6. `src/engine/checker.ts` și `tests/engine/cases.test.ts` — ce se verifică și ce trebuie să iasă în fiecare caz.
