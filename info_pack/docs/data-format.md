# Formatul intern al datelor — RoomAllocation

**Versiunea formatului:** 1 (18.11.2026). Bazat pe D21, D28, D33. Codul: `src/data/format.ts`. Exemplul complet, fictiv: `tests/fixtures/mini/`.

Același format pentru datele sintetice și pentru cele reale. Codul citește doar formatul intern; datele reale primite de la universitate ajung aici printr-un convertor scris după formatul lor efectiv (plan.md, 3b.1).

## 1. Unde stau datele (D33)

Datele **nu intră în Git**. Folderul stă lângă repository:

```
academic_project/
  room-allocation/                  ← repository-ul (public, D34)
  room-allocation-data/             ← datele (în afara Git)
    synthetic/
      canonical/                    ← setul sintetic (npm run data:synthetic)
      reports/                      ← rapoartele pe setul sintetic
    real/
      raw/                          ← fișierele originale de la universitate, neatinse
      canonical/                    ← datele reale în formatul intern, profesori pseudonimizați
      pseudonyms                    ← corespondența nume real → pseudonim (doar aici)
      reports/                      ← rapoartele pe datele reale
```

Calea implicită este `../room-allocation-data` față de repository. Altă cale se dă în variabila `RA_DATA_DIR` sau într-un fișier `.env` în rădăcina repository-ului (ignorat de Git):

```
RA_DATA_DIR=../room-allocation-data
```

Claude lucrează doar pe `synthetic/` și pe `real/canonical/`; `real/raw/` și corespondența pseudonimelor nu sunt necesare pentru lucru.

**Ce rămâne în Git:** codul, specificația de față, exemplul mic din `tests/fixtures/mini/` și scriptul care produce setul sintetic cu seed (același seed → aceleași fișiere). Testele și demo-ul public nu depind de folderul extern.

## 2. Fișierele

Un set de date = un folder cu 7 fișiere. CSV: UTF-8, separator virgulă, primul rând = antetul; câmpurile cu virgule se pun între ghilimele (`"Sala 202, etajul 2"`); listele din aceeași celulă se separă cu `;`. Valorile logice: `1`/`0` (se acceptă și `da`/`nu`, `true`/`false`).

### `dataset.json` — descrierea setului

| Câmp | Valoare |
|---|---|
| `format` | `room-allocation/canonical` |
| `version` | `1` |
| `source` | `synthetic` sau `real` |
| `name` | denumirea setului |
| `week` | 5 date ISO, luni–vineri: săptămâna-tip în care se pune orarul |
| `seed` | doar pentru setul sintetic |
| `notes` | opțional |

### `rooms.csv` — sălile

| Coloană | Valoare |
|---|---|
| `id` | identificator unic (de exemplu `LAB-01`) |
| `name` | denumirea afișată |
| `type` | `auditorium`, `seminar` sau `lab` |
| `capacity` | locuri (pentru laborator: locuri de lucru) |
| `computers` | numărul de calculatoare (0 dacă nu are) |
| `projector`, `board` | `1` / `0` |

### `units.csv` — fluxuri, grupe, subgrupe (D21)

| Coloană | Valoare |
|---|---|
| `id` | identificator unic (de exemplu `A1`, `A1-1`, `A1-1/1`) |
| `kind` | `flux`, `group` sau `subgroup` |
| `parent` | unitatea de deasupra (gol pentru flux) |
| `size` | numărul de studenți — **doar pe unitatea cea mai mică** (fără copii) |
| `name` | denumirea afișată |

Numărul de studenți ai unei unități = suma unităților atomice de sub ea.

### `teachers.csv` — profesorii

| Coloană | Valoare |
|---|---|
| `id` | pseudonimul (`P-001` …) |
| `name` | nume fictiv; **niciodată numele real** (D28) |

### `courses.csv` — disciplinele

`id`, `name`.

### `assignments.csv` — repartizările (cine predă ce, la cine)

| Coloană | Valoare |
|---|---|
| `id` | identificator unic |
| `course` | disciplina |
| `teacher` | profesorul |
| `activity` | `lecture`, `seminar`, `lab`, `event`, `exam` sau `other` |
| `units` | unitățile participante, separate cu `;` |
| `room_types` | tipurile de sală acceptabile, separate cu `;`, în ordinea preferinței |
| `min_computers` | gol, un număr, sau `students` = câte un calculator pentru fiecare student |
| `projector` | `1` dacă e nevoie de proiector |
| `length` | durata unei ședințe, în perechi |
| `per_week` | câte ședințe pe săptămână |

### `timetable.csv` — orarul existent

| Coloană | Valoare |
|---|---|
| `id` | identificator unic |
| `assignment` | repartizarea |
| `day` | 1 = luni … 5 = vineri |
| `start` | prima pereche (1–7) |
| `length` | numărul de perechi |
| `room` | sala |
| `status` | `movable` (implicit, dacă e gol), `frozen` sau `fixed` (doar evenimente și examene, D19) |

Recurența nu este încă modelată: orarul descrie o săptămână-tip. Săptămânile pare/impare, dacă există în datele reale, se tratează la 3b.

## 3. Validarea (`npm run data:check -- <synthetic|real>`)

Raportul (`reports/validation.html` și `.json`) listează fiecare problemă cu fișierul și linia.

**Erori** (datele nu pot fi folosite până nu se corectează): fișier sau coloană lipsă; valoare invalidă (`ENUM`, `NUMBER`, `BOOLEAN`, `DAY`); identificator duplicat; referință către ceva inexistent (`REF`); ierarhie de unități greșită (`UNITS`); conflict în orar găsit de verificatorul independent (`CONFLICT_H1` sală, `CONFLICT_H2` profesor, `CONFLICT_H3` grupă, `CONFLICT_H4`/`H5` capacitate, tip, echipamente, `CONFLICT_INVALID` de exemplu fixare nepermisă).

**Avertismente** (datele se pot folosi, dar merită verificate): ședințe în orar diferite de `per_week`; durată diferită de cea din repartizare; repartizare pentru care nicio sală nu corespunde (`NO_ROOM`); laborator fără calculatoare; ierarhie cu tipuri neobișnuite.

Pe datele reale, conflictele din orar nu se corectează automat: raportul le arată, autorul decide.

## 4. Setul sintetic (`npm run data:synthetic`)

Generatorul (`src/sim/faculty.ts`) produce o facultate inventată, cu structură aproximativă. Valorile implicite sunt **propuneri** (neconfirmate), de recalibrat după datele reale (3b.2):

- 4 programe × 3 ani = 12 fluxuri; 1–3 grupe pe flux, 16–30 de studenți; grupele de cel puțin 20 se împart în două subgrupe pentru laborator;
- 5–6 discipline pe flux; fiecare are curs pe flux și, în jumătate din cazuri, laborator pe subgrupă, altfel seminar pe grupă; 1–2 ședințe pe săptămână;
- 4 auditorii (60–140 de locuri), 7 săli de seminar (24–36), 8 laboratoare (14–26 de calculatoare);
- profesori cu cel mult 6–12 perechi pe săptămână;
- orarul este făcut „ca de om”: compact pentru grupe, cu preferință pentru dimineață și cu zgomot; sala se alege la întâmplare dintre sălile libere de tipul principal. Scorul motorului **nu** se folosește, ca măsurătorile de bază să nu fie favorabile artificial algoritmului.

## 5. Săptămâna în simulator (`npm run week -- <synthetic|real>`)

Orarul devine rezervări existente; peste el se generează cereri suplimentare cu seed (recuperări, consultații, evenimente fixe) până la o fracțiune din perechile-sală libere. Fiecare strategie primește aceleași cereri, în aceeași ordine. Raportul (`reports/week.html` și `.json`) conține măsurătorile de bază ale orarului și comparația strategiilor. Alegerile generatorului de cereri (fără conflicte de persoane, zi și pereche uniforme, orarul mutabil) sunt propuneri, de revăzut cu datele reale.

Lotul 4 (`npm run interval -- <secțiune>`): aceleași cereri, dar fiecare acceptă și 1–3 perechi după prima (40% / 40% / 20%, propunere; un generator separat, ca cererile să rămână aceleași). Persoanele sunt garantate libere doar la prima pereche.

## 6. Fișierul de intrare al facultății (D55)

Un fișier Excel, `room-allocation-data/synthetic/input/facultate-fictiva.xlsx`, completat treptat (D56, D57), din care `npm run semester:import` produce datele semestrului (§7). Formatul de la §2 rămâne neschimbat și este cel citit de motor, simulator și baza de date.

| Foaia | Coloanele |
|---|---|
| Săli | denumire, tip (amfiteatru, seminar, laborator, sală de sport), locuri, calculatoare, proiector, tablă |
| Specialități | abreviere, denumire, durata, grupe pe an |
| Grupe | grupa, specialitate, an, anul de început, limba, număr de studenți, subgrupe |
| Profesori | cod fictiv, catedră, zile indisponibile (indisponibilitate, nu preferință: D12), dacă predă la grupele în limba străină; încărcarea pe săptămână se calculează |
| Plan de învățământ | specialitate, an, semestru, disciplină, tip, grup opțional, aleasă, ore de curs, de seminar, de laborator și de practică pe semestru, evaluare |
| Repartizare | disciplină, tipul activității, profesor, al doilea profesor (doar la educația fizică), grupele, tipul de sală acceptat, orele pe semestru, numărul de săptămâni |
| Calendar | anul de învățământ, sărbătorile și zilele libere; pe specialitate, an și semestru: numărul de săptămâni de studii, sesiunea, practica, vacanțele. Sărbătorile au foaia lor |
| Opțiuni | data de început, semestrul, sâmbăta, prima și ultima pereche, limita pe zi, ferestrele, recuperările, cursurile comune |

Foile „Încărcare”, „Cursuri comune” și „Încărcare săli” sunt calcule de control, nu date de intrare.

Coloanele se caută după antet, deci ordinea lor nu contează; un antet redenumit este o eroare. Formulele nu se evaluează: se citește valoarea salvată de Excel și se compară cu cea calculată de convertor.

Regulile calendarului:

- **Începutul:** 1 septembrie; dacă e weekend sau sărbătoare, prima zi lucrătoare de după. Pentru 2026, 1 septembrie este marți.
- **Zilele fără activități:** weekendurile și sărbătorile din foaia Calendar.
- **Paritatea:** săptămâna 1 este impară, săptămâna 2 pară și așa mai departe.
- **Orele inegale:** planurile folosesc des 16 și 14 ore: la 15 săptămâni sunt 8 săptămâni impare și 7 pare, deci 16 ore = o pereche în săptămânile impare, 14 ore = una în cele pare. Ultimul an are 10 săptămâni de studii toamna.
- **Orele:** planul dă ore academice pe semestru; o pereche are 2 ore academice (90 de minute, D04). De exemplu, la 15 săptămâni: 30 de ore = o pereche pe săptămână; 15 ore ≈ o pereche la două săptămâni; 45 de ore ≈ ambele împreună.

Anul de învățământ este o valoare din fișier, nu data calculatorului, iar zilele de studii se calculează înaintea motorului. Astfel motorul rămâne determinist: același fișier dă același orar.

## 7. Formatul semestrului (`npm run semester:import`, D59, D60)

`room-allocation/semester`, versiunea 3 (2 = seriile și orarul; 3 = sâmbetele de recuperare), în `room-allocation-data/synthetic/semester/`. Codul: `src/semester/`; specificațiile: `info_pack/specs/01-date-semestru.md` și `02-saptamani-pare-impare.md`. Fișierele se generează din Excel și nu se modifică de mână. Listele se separă cu `;`.

| Fișier | Coloane |
|---|---|
| `semester.json` | `format`, `version`, `academicYear`, `semester`, `options`, `saturdays` (sâmbetele permise pentru recuperări, goală dacă opțiunea „Sâmbăta” este „nu”), `source` (numele și SHA-256 ale fișierului Excel) |
| `rooms.csv` | `id`, `type` (`auditorium`, `seminar`, `lab`, `sport`), `capacity`, `computers`, `projector`, `board` |
| `units.csv` | `id`, `kind` (`flux`, `group`, `subgroup`), `parent`, `size` (doar pe unitatea cea mai mică, D21), `name` |
| `teachers.csv` | `id`, `unavailable_days` (1 = luni … 5 = vineri) |
| `courses.csv` | `id`, `name` |
| `assignments.csv` | `id`, `course`, `activity` (`lecture`, `seminar`, `lab`, `sport`), `teachers`, `units`, `room_types`, `min_computers` (`students` la laborator), `pairs` (pe semestru), `weeks` |
| `series.csv` | `id`, `assignment`, `pairs`, `parities` (paritățile permise: `all`, `odd` sau `odd;even`) |
| `programs.csv` | `unit` (fluxul), `weeks`, `first_day`, `last_day`, `study_days` |
| `calendar.csv` | `date`, `week`, `parity` (`odd`, `even`), `weekday`, `study`, `reason` (motivul, dacă nu e zi de studii) |

**Orarul**, `timetable.csv`, stă în același folder, dar nu se scrie la import: îl produce planificatorul (`npm run semester:plan`, D61), împreună cu `timetable.json`, urma rulării (datele folosite, solverul, timpul, seed-ul, valorile criteriilor). Coloanele: `series`, `weekday` (1–5), `period`, `parity` (`all`, `odd`, `even`), `room`; fiecare serie apare o singură dată. O serie primește primele zile de studii potrivite din calendar; ce nu mai încape este de recuperat.

**Deciziile** luate peste orarul de bază (etapa 4, D62) sunt scrise de `npm run semester:adapt` și `npm run semester:recover`, împreună cu `changes.json` (SHA-256 al orarului pentru care au fost luate; pentru alt orar nu se aplică). Rândurile cu același `decision` (`C-001`) se aplică și se anulează împreună.

| Fișier | Coloane |
|---|---|
| `changes.csv` | `decision`, `kind` (`place` = o pereche fără loc primește unul; `room` = altă sală, la aceeași oră; `absent`, `closed` = perechea rămâne fără loc), `pair` (`<seria>@<data din orarul de bază>`), `from_date`, `from_period`, `from_room` (goale la `place`), `to_date`, `to_period`, `to_room` (goale la `absent` și `closed`), `reason`. Se aplică în ordine |
| `disruptions.csv` | `decision`, `kind` (`closure`, `absence`), `target` (sala sau profesorul), `from`, `to` (inclusiv), `reason` |
| `events.csv` | `decision`, `title`, `teachers`, `units`, `room_types`, `students`, `date`, `period`, `length`, `room`, `fixed` (1 = nu se mută, decât dacă i se închide sala, D19). Evenimentul deciziei `C-005` are codul `E-005` |

`npm run semester:check` verifică orarul (sau alt fișier, dat ca argument) față de datele semestrului și scrie `reports/timetable.html` și `.json`. Codurile problemelor: `MISSING`, `DUPLICATE`, `SERIES`, `PARITY`, `WEEKDAY`, `PERIOD`, `ROOM`, `ROOM_TYPE`, `CAPACITY`, `COMPUTERS`, `UNAVAILABLE`, `ROOM_CLASH`, `TEACHER_CLASH`, `UNIT_CLASH`, `DAY_LIMIT`, `BLOCK_SPLIT`, `BLOCK_ROOM`, plus `COLUMNS` și `VALUE` la citire.

Raportul importului (`reports/semester.html` și `.json`) se scrie la fiecare rulare; datele semestrului, doar dacă nu există nicio eroare.
