# Rezultate — RoomAllocation

Rezultatele științifice și de verificare ale proiectului, cu sursa fiecăruia. Jurnalul (`journal.md`) trimite aici; cifrele nu se copiază în alte documente.

Reguli:
- Fiecare rezultat indică: data, comanda și configurația (seed-uri, încărcări, strategii), commit-ul sau versiunea codului, mediul.
- Statutul este explicit: **verificat** (test automat, determinist), **preliminar** (simulare pe date sintetice, un singur profil) sau **final** (protocolul complet din V1).
- Nu se formulează concluzii generale din rezultatele preliminare și nu se afirmă noutatea înainte de analiza literaturii (P14).
- O rulare nouă care schimbă cifrele **înlocuiește** secțiunea respectivă și se notează în jurnal; versiunile vechi rămân în istoricul Git.

---

## 1. Rezumat (la 2026-11-14)

| Întrebare (concept §7) | Stare |
|---|---|
| Motorul respectă constrângerile H1–H8 și găsește numărul minim de mutări | **Verificat** (teste automate, oracol exhaustiv pe instanțe mici) — §2 |
| Î1. Cât contează scorul cu raritate față de first-fit / best-fit | **Preliminar** — §3 |
| Î2. Valoarea mutărilor | **Preliminar** — §3; câte mutări merită (M = 0–4): §3.5 |
| Î3. Decizia online față de optimul global | Nestudiat (V1, solver exact P08) |
| Î4. Costul în timp | **Preliminar** (timpi pe o singură mașină) — §3 |
| Săptămâna sintetică: orarul + cereri suplimentare (Lotul 3A) | **Preliminar**, set inventat — §4 |
| Cererea cu interval: motorul alege și perechea după D31 (Lotul 4) | **Verificat** (oracol exhaustiv, 600 de instanțe × 4 configurații) — §5.1 |
| Cererea cu interval: efectul asupra ferestrelor studenților (Lotul 4c) | **Preliminar**, set inventat — §5.2 |
| Integritatea și concurența pe baza de date (Lotul 5) | **Verificat** (teste pe PostgreSQL real) — §6 |
| API-ul și operațiile tranzacționale (Lotul 6a) | **Verificat** (teste pe PostgreSQL real, verificare HTTP) — §7 |
| Paginile (Lotul 6b) | **Verificat** (Playwright, Chromium) — §8 |
| Exportul .ics (Lotul 6c) | **Verificat** în mediul lui Claude, pe Mac și în Google Calendar (de autor) — §9 |
| Recuperarea perechilor pierdute (etapa 4, partea A) | Corectitudinea **verificată**, cifrele **preliminare**, facultate inventată — §11 |
| Săli închise și profesori absenți (etapa 4, partea B) | Corectitudinea **verificată**, cifrele **preliminare**, facultate inventată — §12 |
| Metodele de reparare față de optim; continuitatea săptămânală (etapa 4, partea C) | Optimul **verificat** (căutare exhaustivă pe cazuri mici), cifrele **preliminare**, facultate inventată — §13 |
| Validarea pe date reale (ITC 2019, D24; facultatea, 3B) | Nestudiat (V1) |

## 2. Verificarea motorului pe cazurile conflictuale (verificat)

Sursa: `npm test` (`tests/engine/cases.test.ts`) și `npm run report` (`out/cases.html`). Cod: commit `340e49f` (Lotul 1), neschimbat în comportament de Lotul 2. Mediu: mediul lui Claude (Node 22) și Mac-ul autorului (Node 24). Strategia implicită: scor V0, M = 2.

| Caz (concept §6) | Rezultatul motorului | Concordă cu rezultatul așteptat |
|---|---|---|
| 1. Ultimul laborator | Refuz cu M = 0 și M = 1; cu M = 2: C → S-12, B → L-105, A primește L-201 (2 mutări). Preventiv: un seminar sosit cu S-12 liberă nu ocupă laboratorul (best-fit l-ar pune în L-105) | Da |
| 2. Bloc rupt de o pereche izolată | Refuz cu M = 0; cu M = 2: E → L-105, blocul 2–4 întreg în L-201 (1 mutare) | Da |
| 3. Auditoriul ocupat de o grupă mică | Seminarul → S-12, fluxul (110) în A-1 (1 mutare); locuri neocupate 95 → 15 | Da |
| 4. Conflict de persoane | `GROUP_BUSY`, cu cele două laboratoare ale subgrupelor; 5 alternative valide în aceeași zi (perechile 1, 4–7) | Da |
| 5. Sală închisă (date sintetice construite pentru caz) | 9 rezervări afectate: 7 la aceeași oră fără alte mutări, 1 (examenul, fixare anulată D19) cu o mutare, 1 (blocul b4) nerezolvată cu 5 alternative propuse; 0 încălcări | Da (rezultatul așteptat era calitativ) |
| Exemplul pentru coordonator (`coordinator-feedback.md` §2.1) | A 4/5 (r4 refuzat), B 4/5 (r2 refuzat), C 5/5, B + M = 1 5/5 cu o mutare | Identic cu calculul de mână |

| 6–10. Cererea cu interval (Lotul 4; rezultatele aprobate de autor la 18.11.2026) | 6: perechea 3, S-1. 7: perechea 2, S-1 (fără criteriul ferestrelor: perechea 4, S-2, 2 ferestre). 8: perechea 3, S-1, o fereastră (laboratorul ocolit). 9: perechea 3, S-1, o fereastră pentru K/1. 10: refuz, `TEACHER_BUSY` la ambele perechi, alternative 2, 5, 1, 6, 7 | Da |

Proprietăți verificate: motorul ⇔ oracolul exhaustiv pe 2000 de instanțe aleatoare mici × M = 0, 1, 2 (existența planului și numărul minim de mutări); determinism la amestecarea sălilor, rezervărilor și datelor.

## 3. Simularea V0 (preliminar)

**Sursa:** `npm run simulate` (configurația implicită), `out/simulation.json` / `out/simulation.html`. Cod: commit `0ce3c53` (2026-11-11). Rulare: 2026-11-08, mediul lui Claude; rezultatele sunt deterministe pentru același seed, cu excepția timpilor.

**Configurația:** facultate sintetică (`src/sim/generator.ts`, profilul implicit): 4 auditorii, 10 săli de seminar, 8 laboratoare, 10 fluxuri (2–4 grupe de 18–30 de studenți, 60% împărțite în subgrupe), o săptămână × 7 perechi; seed-uri 1001–1030; încărcări 0,5 / 0,7 / 0,85 / 0,95 (perechi-sală cerute / disponibile, aproximativ echilibrate pe tipuri); 720 de rulări; 0 încălcări în stările finale. Comparație pereche: toate strategiile primesc același șir de cereri; IC 95% t-Student pe 30 de seed-uri.

**Strategiile:** A — prima sală compatibilă; B — best-fit (cele mai puține locuri goale); C — scorul V0 (raritate → excedent → fragmentare); B+M2, C+M1, C+M2 — cu cel mult 1 sau 2 mutări de sală la aceeași oră.

### 3.1 Perechi acceptate (%)

| Încărcare | A | B | C | B+M2 | C+M1 | C+M2 |
|---|---|---|---|---|---|---|
| 0,50 | 91,3 | 96,0 | 98,7 | 98,8 | 98,8 | 98,8 |
| 0,70 | 89,3 | 91,3 | 96,8 | 97,3 | 97,4 | 97,4 |
| 0,85 | 86,4 | 86,9 | 93,4 | 94,4 | 94,3 | 94,5 |
| 0,95 | 84,0 | 83,6 | 90,0 | 91,4 | 91,1 | 91,4 |

Diferențe pereche, în puncte procentuale (media [IC 95%]):

| Încărcare | B − A | C − A | C+M2 − A | C+M2 − C |
|---|---|---|---|---|
| 0,50 | +4,8 [4,0; 5,6] | +7,4 [6,7; 8,1] | +7,6 [6,9; 8,2] | +0,16 ± 0,12 |
| 0,70 | +2,0 [1,1; 3,0] | +7,5 [6,9; 8,2] | +8,2 [7,6; 8,7] | +0,62 ± 0,17 |
| 0,85 | +0,5 [−0,5; 1,5] | +7,0 [6,4; 7,6] | +8,1 [7,5; 8,7] | +1,12 ± 0,21 |
| 0,95 | −0,4 [−1,4; 0,6] | +6,0 [5,4; 6,7] | +7,4 [6,7; 8,1] | +1,38 ± 0,21 |

C+M2 − C: niciun seed (din 30, la fiecare încărcare) cu pierdere.

### 3.2 Alți indicatori (media pe 30 de seed-uri)

| Indicator | Încărcare | A | B | C | B+M2 | C+M2 |
|---|---|---|---|---|---|---|
| Laboratoare acceptate (%) | 0,50 / 0,95 | 94,2 / 81,2 | 91,1 / 60,2 | 98,3 / 80,2 | 98,6 / 83,2 | 98,6 / 83,2 |
| Cursuri pe flux acceptate (%) | 0,50 / 0,95 | 65,4 / 51,5 | 96,9 / 94,7 | 96,9 / 94,4 | 97,0 / 94,8 | 97,0 / 94,8 |
| Rezervări mutate cel puțin o dată (%) | 0,50 / 0,95 | 0 / 0 | 0 / 0 | 0 / 0 | 2,7 / 10,7 | 0,1 / 2,6 |
| Perechi de săli rare folosite inutil | 0,50 / 0,95 | 90,5 / 100,4 | 84,0 / 121,7 | 3,7 / 55,6 | 74,0 / 75,8 | 3,7 / 53,9 |
| Locuri neocupate / pereche acceptată | 0,50 / 0,95 | 37,8 / 24,9 | 10,9 / 12,1 | 11,4 / 14,9 | 11,0 / 15,4 | 11,5 / 15,6 |
| Goluri izolate în programul sălilor (final) | 0,50 / 0,95 | 53,5 / 57,4 | 80,7 / 64,1 | 81,7 / 66,9 | 83,2 / 59,1 | 81,6 / 63,2 |
| Timp / cerere, p95 (ms) | 0,50 / 0,95 | 0,08 / 0,12 | 0,09 / 0,13 | 0,08 / 0,13 | 0,77 / 1,33 | 0,70 / 1,40 |

Valorile pentru 0,7 și 0,85, C+M1 și intervalele de încredere: `out/simulation.html`.

### 3.3 Observații (preliminare, pe acest generator)

1. **Raritatea (C)** acceptă cu 6–7,5 p.p. mai multe perechi decât A la toate încărcările; avantajul provine în principal din păstrarea laboratoarelor și auditoriilor pentru activitățile care au nevoie de ele (perechi de săli rare folosite inutil: 3,7–55,6 față de 84–122 la B).
2. **Best-fit (B)** ajută la încărcare mică, dar avantajul dispare la 0,85–0,95: pune seminare în laboratoare (laboratoare acceptate 60% la 0,95).
3. **Mutările** adaugă peste C +0,2…+1,4 p.p., crescând cu încărcarea, fără pierderi pe seed-uri, cu cel mult 2,6% rezervări mutate. B+M2 atinge aproximativ același nivel de acceptare, dar mută de 4–20 de ori mai multe rezervări. Pe aceste date, prevenirea (raritatea) reduce nevoia de reparare (mutări) — relevant pentru Î2 și P04.
4. **Costurile lui C:** mai multe goluri izolate în programul sălilor (fragmentare) și 2–3 locuri neocupate în plus pe pereche față de B.
5. **Timpul** rămâne sub 1,5 ms per cerere (p95) chiar cu M = 2, la scara unei facultăți.

### 3.4 Limite

- Un singur profil de facultate; rezultatele depind de generator (ponderile tipurilor, mărimile sălilor și grupelor).
- Șirul de cereri nu are conflicte de persoane și fiecare cerere are o sală compatibilă (refuzurile măsoară doar ocuparea sălilor).
- A depinde de ordinea listei de săli; generatorul listează întâi auditoriile, ceea ce o dezavantajează la cursuri.
- Fragmentarea este al treilea criteriu lexicografic și influențează rar decizia.
- Fără orizont înghețat (toate rezervările mutabile) și fără recurență; ordinea de sosire aleatoare.
- Fără calibrare pe seed-uri separate (scorul V0 nu are ponderi) și fără comparație cu optimul exact.
- Timpii depind de mașină.

### 3.5 Explorare: câte mutări merită (M = 0–4) — preliminar

**Întrebarea:** merită permise mai mult de 2 mutări per cerere (căutare mai adâncă)? Legată de Î2.

**Sursa:** rulare exploratorie în mediul lui Claude, la 2026-11-14, cu codul din commit-ul `0ce3c53`, prin `runOnce` din `src/sim/simulate.ts`, strategia C (scor V0) cu M = 0…4; seed-uri 1001–1015 (15); încărcări 0,85 și 0,95; profilul implicit al generatorului. Scriptul nu este în repository; codul lui:

```ts
import { generateWorkload } from './src/sim/generator.ts';
import { runOnce } from './src/sim/simulate.ts';
for (const load of [0.85, 0.95])
  for (let seed = 1001; seed <= 1015; seed++) {
    const w = generateWorkload(seed, load);
    for (const M of [0, 1, 2, 3, 4])
      runOnce(w, { id: `C+M${M}`, label: `C+M${M}`, strategy: 'score', maxMoves: M }); // se fac mediile pe seed-uri
  }
```

**Rezultate** (medii pe 15 seed-uri; fără intervale de încredere):

| M | Perechi acceptate, încărcare 0,85 | Perechi acceptate, încărcare 0,95 | Rezervări mutate (0,95) | Timp / cerere, p95 (0,95) |
|---|---|---|---|---|
| 0 | 93,38% | 90,14% | 0% | 0,14 ms |
| 1 | 94,15% | 91,11% | 1,60% | 0,35 ms |
| 2 | 94,41% | 91,55% | 2,65% | 1,59 ms |
| 3 | 94,48% | 91,61% | 2,97% | 10,77 ms |
| 4 | 94,49% | 91,62% | 3,01% | 78,55 ms |

**Observații (preliminare):**
- Câștigul scade foarte repede: la 0,95, prima mutare aduce +0,97 p.p., a doua +0,44, a treia +0,06, a patra +0,01.
- Timpul crește de aproximativ 7 ori cu fiecare mutare permisă în plus (creștere exponențială a numărului de variante).
- Pe acest generator, M = 2 este un compromis bun; M ≥ 3 nu se justifică pentru modul online. Concordă cu limita de două activități afectate din UniTime (`literature.md` §3) și cu rezultatul teoretic despre numărul mic de înlocuiri necesare în medie (`literature.md` §2).
- Limita principală a modului online este necunoașterea cererilor viitoare, nu adâncimea căutării; câștiguri mai mari se așteaptă de la prevenire (scorul) și de la reoptimizarea periodică (de testat în V1).

## 4. Săptămâna sintetică (Lotul 3A, preliminar)

**Statut:** preliminar, pe un set **inventat** (`data-format.md` §4). Cifrele descriu setul generat, nu o facultate reală; servesc la verificarea metodei și, după 3B, la comparația cu datele reale. Ferestrele studenților sunt doar măsurate: motorul V0 nu le folosește la alegere.

**Sursa:** 18.11.2026, mediul lui Claude (Node 22), codul de după commit-ul `4348da1` (Lotul 3A, încă necomis la data rulării). Comenzi: `npm run data:synthetic` (seed 1), `npm run week -- synthetic` (seed-urile cererilor suplimentare 1–20; încărcări 0,25 / 0,5 / 0,75 din perechile-sală libere după orar; strategiile din `src/sim/simulate.ts`). Raportul complet, cu intervalele de încredere: `room-allocation-data/synthetic/reports/week.html` (în afara repository-ului; se regenerează identic).

### 4.1 Orarul, fără cereri suplimentare

Setul: 19 săli (4 auditorii, 7 seminar, 8 laboratoare), 12 fluxuri, 72 de unități, 56 de profesori, 246 de repartizări, 299 de ședințe (307 perechi-sală). Validarea: 0 erori, 0 avertismente.

| Măsură | Valoare |
|---|---|
| Ocuparea totală | 46% (307 / 665) |
| Pe tipuri: auditorii / seminar / laboratoare | 54% / 29% / 57% |
| Pe perechi 1…7 (toate sălile, toate zilele) | 64%, 85%, 78%, 62%, 28%, 5%, 0% |
| Locuri ocupate din locurile sălilor folosite | 58% |
| Perechi de săli rare folosite inutil | 1 |
| Ferestrele studenților | 9 perechi; 8 din 210 zile-unitate cu activitate (4%) |

### 4.2 Cereri suplimentare peste orar (medii pe 20 de seed-uri)

| Strategia | Acceptate, 0,25 | Acceptate, 0,5 | Acceptate, 0,75 | Săli rare folosite inutil (final), 0,5 | Ferestrele studenților (final), 0,5 |
|---|---|---|---|---|---|
| A · prima sală liberă | 86,5% | 80,3% | 76,8% | 39,0 | 244,8 |
| B · best-fit | 89,5% | 86,3% | 82,5% | 17,9 | 262,1 |
| C · scor V0 | 89,5% | 86,7% | 83,5% | 6,7 | 262,2 |
| C + M = 2 | 89,8% | 86,8% | 83,8% | 6,7 | 261,9 |

Diferențele față de A pentru B, C și C + M = 2 au intervalele de încredere de 95% (comparație pe perechi) peste zero la toate cele trei încărcări (de exemplu C la 0,75: +6,7 p.p. [6,0; 7,4]). Mutări: sub 0,02 pe cerere acceptată. Timp per cerere, p95: sub 1 ms. Încălcări în stările finale: 0.

**Observații (preliminare):**
- Refuzurile sunt concentrate pe auditorii: la 0,75, strategia A acceptă 43% din cursurile recuperate și 40% din evenimente, strategia C 69% și 71%; seminarele și consultațiile trec aproape toate. Auditoriul este resursa rară a acestui set.
- Scorul (C) face diferența mai ales prin protejarea sălilor rare (39 → 6,7 perechi folosite inutil la 0,5), în concordanță cu §3.
- Mutările aduc puțin aici (+0,1–0,3 p.p.), mai puțin decât în §3: orarul lasă destule săli libere, iar conflictele sunt mai ales pe auditorii, unde nu există săli de rezervă.
- Ferestrele studenților cresc de la 9 la ≈ 245–265 după cererile suplimentare, pentru că acestea se pun la ore alese uniform. Este punctul de plecare pentru Lotul 4 (cererea cu interval, D29, D31). Best-fit și scorul au ceva mai multe ferestre decât A doar pentru că acceptă mai multe cereri.
- Limite: un singur set (seed 1), structură inventată, cereri suplimentare fără conflicte de persoane și uniforme în timp; orarul generat este foarte compact (4% zile cu ferestre), probabil mai compact decât unul real.

## 5. Cererea cu interval și ferestrele studenților (Lotul 4)

### 5.1 Verificarea motorului (verificat)

Sursa: `npm test` (`tests/engine/interval.test.ts`), 18.11.2026, mediul lui Claude. Pe 600 de instanțe mici aleatoare cu interval (o zi, perechile 1–4, 3–4 săli, 4–8 rezervări, 2–3 începuturi posibile), pentru M = 0, 1, 2 cu criteriul ferestrelor și M = 1 fără el: motorul acceptă dacă și numai dacă oracolul exhaustiv găsește o variantă; numărul de mutări este minim; varianta aleasă este minimă după D31 (raritate → ferestre → excedent → fragmentare; fără mutări, și perechea: cea mai devreme la egalitate); ferestrele raportate în explicație sunt egale cu cele calculate independent. Fără interval, decizia este identică cu V0: 300 de instanțe comparate direct, iar simularea V0 și săptămâna 3A dau aceleași valori înainte și după Lotul 4. Testele de mutație: dezactivarea criteriului ferestrelor și inversarea departajării după pereche sunt detectate.

### 5.2 Simularea pe setul sintetic (preliminar)

Sursa: 18.11.2026, mediul lui Claude, `npm run interval -- synthetic` (setul seed 1, seed-urile cererilor 1–20, încărcări 0,25 / 0,5 / 0,75, strategia scor, M = 2). Aceleași cereri suplimentare în cele trei variante; cu interval, 73% dintre cereri acceptă 1–3 perechi în plus după prima. Raportul complet, cu intervalele de încredere: `room-allocation-data/synthetic/reports/interval.html`.

| Varianta | Acceptate 0,25 / 0,5 / 0,75 | Ferestrele studenților (final) 0,25 / 0,5 / 0,75 | Ferestre adăugate / cerere acceptată 0,25 / 0,5 / 0,75 |
|---|---|---|---|
| Ora fixă | 89,8% / 86,8% / 83,8% | 195,3 / 261,9 / 266,1 | 2,39 / 1,68 / 1,17 |
| Interval, fără criteriul ferestrelor | 90,0% / 85,8% / 81,6% | 225,0 / 294,4 / 298,7 | 2,77 / 1,91 / 1,35 |
| Interval, cu criteriul ferestrelor (D31) | 93,0% / 89,3% / 85,3% | 193,7 / 258,5 / 263,1 | 2,29 / 1,61 / 1,13 |

Ferestrele în orarul inițial: 9. Diferențe pe perechi față de ora fixă (interval de încredere 95%): cu criteriul, acceptate +3,1 [2,3; 4,0], +2,5 [2,0; 3,0], +1,5 [0,9; 2,1] p.p.; fără criteriu, ferestrele finale +29,7 / +32,4 / +32,5. Cu M = 3 rezultatele sunt identice, doar mai lente (p95 ≈ 2–4 ms față de ≈ 1 ms).

**Observații (preliminare):**
- Libertatea de a alege perechea, **fără** criteriul ferestrelor, strică orarul studenților: cu aproximativ 12–15% mai multe ferestre. Motorul alege atunci perechea doar după sală (raritate, locuri goale, goluri), deci adesea una depărtată de celelalte activități ale grupei.
- **Cu** criteriul ferestrelor, ferestrele sunt la nivelul orei fixe sau puțin sub el (−3,5 [−6,5; −0,4] la 0,5), deși se acceptă mai multe cereri; pe cerere acceptată, cu 3–4% mai puține decât la ora fixă. Câștigul este mic, pentru că ferestrele vin după mutări și sălile rare (D31) și pentru că cererile suplimentare au intervale scurte.
- Acceptările nu se compară curat între variante: generatorul garantează că persoanele sunt libere doar la prima pereche a fiecărei cereri. Când o cerere se mută mai târziu, poate ocupa grupa sau profesorul unei cereri care vine după (refuzuri de tip „persoane ocupate”, inexistente la ora fixă). Varianta fără criteriu mută mai des și pierde mai mult din acest motiv. Câștigul de acceptare al variantei cu criteriu e deci o observație despre acest generator, nu un rezultat general.
- Limite: un singur set inventat, cu un orar inițial foarte compact; distribuția intervalelor (1–3 perechi în plus) e o propunere.

## 6. Baza de date și concurența (Lotul 5, verificat)

Sursa: `npm run test:db` (`tests/db/`), 21.11.2026, mediul lui Claude, PostgreSQL 16.15 local; confirmat de autor pe Mac, cu PostgreSQL 18.7 în Docker (21.11.2026). 34 de teste trec; fiecare test lucrează pe o bază de date nouă, creată și ștearsă de test.

| Criteriu (`plan.md` §4ter, Lotul 5) | Ce s-a verificat |
|---|---|
| 1. Baza de date refuză singură suprapunerile | SQL direct, fără motor: sală (H1), profesor (H2), grupă vs. subgrupă și flux vs. subgrupă (H3), unitate necunoscută, schimbarea orei și mutarea unei rezervări înghețate (H8) — toate refuzate; perechile alăturate, altă zi, grupele diferite și subgrupele surori sunt permise; un schimb de săli între două rezervări e valid la COMMIT |
| 2. Cereri simultane pentru ultima sală | 12 cereri simultane pentru singurul laborator potrivit: exact una acceptată, 11 refuzate cu `ROOM_UNAVAILABLE`; o singură rezervare în baza de date. O altă conexiune nu vede nimic din mutări și din rezervarea nouă până la COMMIT. Cererile pentru aceeași zi așteaptă; cele pentru alte zile trec în paralel. Fără blocarea serviciului, a doua dintre două tranzacții suprapuse eșuează la COMMIT (constrângerea) |
| 3. Mutările: toate sau niciuna | Întreruperea după mutări (înaintea rezervării noi): baza de date rămâne exact ca înainte, iar cererea se poate retrimite și reușește |
| 4. Scoaterea oricărei constrângeri e detectată | Pentru fiecare constrângere și trigger scoase pe rând, încălcarea corespunzătoare trece (7 teste de mutație). Și în serviciu: fără blocarea zilei, testele de concurență și de idempotență pică; cu o blocare comună tuturor zilelor, pică testul zilelor în paralel |
| Echivalența cu motorul | Scenariile 1–4, 6–10 și exemplul coordonatorului, prin serviciu: aceleași decizii, explicații și stare finală ca motorul în memorie |
| Idempotența | Aceeași cerere de două ori sau de 6 ori simultan: o singură rezervare, aceeași decizie; aceeași cheie pentru o cerere diferită: eroare, nimic scris |

Setul sintetic (299 de rezervări) se încarcă în baza de date fără nicio încălcare a constrângerilor (`npm run db:load -- synthetic`).

## 7. API-ul și operațiile tranzacționale (Lotul 6a, verificat)

Sursa: `npm run test:db` (`tests/db/api.dbtest.ts`, 11 teste noi; 45 în total), 21.11.2026, mediul lui Claude, PostgreSQL 16.15 local; plus o verificare HTTP cu `next build` și `next start` pe setul sintetic încărcat (rutele `health`, `meta`, `bookings`, `requests`, `bookings/{id}`, `closures` răspund cu statuturile așteptate). Confirmat de autor pe Mac, inclusiv sistemul complet în Docker (`npm run app:up`: containerele `db` și `web` sănătoase), 21.11.2026.

| Funcția (D38) | Ce s-a verificat |
|---|---|
| Citirea | `meta` (săli, unități cu numărul de studenți, profesori, zile, grila); filtrele rezervărilor după zi, sală, profesor și unitate (o subgrupă vede și cursul fluxului) |
| Cererile | Validarea formei (400, cu lista problemelor); acceptare (201), repetare (200), aceeași cheie cu alt conținut (409); cererea cu interval și refuzul motorului ajung ca decizii |
| Alternativele | Altă pereche: aplicată o dată, repetarea nu mai scrie nimic. Ruperea blocului: două rezervări cu același bloc și acordul marcat, în aceeași tranzacție; dacă între timp nu mai e posibilă: refuz motivat, nimic scris |
| Anularea | Doar profesorul rezervării (altfel 403) sau administratorul; inexistentă → 404; repetarea nu mai șterge nimic; sala devine liberă |
| Închiderea cu repararea | Cazul 5 prin API: același raport și aceeași stare finală ca motorul în memorie; examenul fixat e mutat și își păstrează statutul (D19); sala închisă nu mai are rezervări; o cerere simultană pentru o zi din închidere așteaptă și nu primește sala închisă |

## 8. Paginile (Lotul 6b, verificat)

Sursa: `npm run test:e2e` (`tests/e2e/flows.e2e.ts`, 4 teste, Chromium 153), 21.11.2026, mediul lui Claude, PostgreSQL 16.15 local, pe datele cazului 5; plus `npm run test:db` (48, cu 3 teste noi: istoricul mutărilor, mesajele în română). Pe Mac, autorul a verificat paginile manual în browser (21.11.2026); testele Playwright nu se rulează acolo deocamdată (D43).

| Fluxul (D40) | Ce s-a verificat în browser |
|---|---|
| Cerere acceptată | Formularul (zi, pereche, grupă) → decizia „Acceptată” cu explicația; rezervarea apare în lista profesorului; o a doua trimitere identică întoarce aceeași decizie, fără a doua rezervare (D42); anularea cu confirmare golește lista |
| Cerere refuzată, alternativă aplicată | Grupa ocupată → „Refuzată” cu `GROUP_BUSY` și alternativele; „Aplică” → rezervarea la perechea propusă apare în listă |
| Orarul studenților | Subgrupa G2/1: laboratorul ei, sala și profesorul în tabelul săptămânii |
| Închiderea sălii | L-201 închisă 16–24.11: raportul (9 rezervări afectate, fixarea examenului anulată, b4-bloc nerezolvată); în grilă sala apare „închisă”, fără rezervări; alternativa pentru nerezolvată aplicată „în numele profesorului” |

Verificare vizuală (capturi de ecran în Chromium, fără erori în consolă) pe setul sintetic: paginile la 1300 px și orarul studenților la 390 px (listă pe zile).

## 9. Exportul .ics (Lotul 6c)

Sursa: 21.11.2026, mediul lui Claude: `npm test` (`tests/api/ics.test.ts`, 5 teste), `npm run test:db` (1 test nou, 49 în total), `npm run test:e2e` (1 test nou, 5 în total); plus o verificare independentă cu biblioteca Python `icalendar` 7.3.2 (citește fișierul fără erori; orele ies corect în fusul Europe/Chisinau, inclusiv după trecerea la ora de vară din 29.03.2026: 08:00 → +03:00, iar în noiembrie +02:00).

| Ce s-a verificat | Rezultat |
|---|---|
| Formatul (RFC 5545) | rânduri CRLF de cel mult 75 de octeți, fără ruperea caracterelor românești; virgula, punctul și virgula, backslash-ul și rândurile noi protejate; un `VTIMEZONE` pentru Europe/Chisinau |
| Conținutul | un eveniment pe rezervare, cu UID stabil (`<id>@room-allocation`), orele din grila perechilor, titlul „Tipul · grupele”, sala, profesorul, numărul de studenți |
| API-ul | `?unit=` include activitățile fluxului și ale grupei; `?teacher=`; antetele de fișier; 400 fără parametru sau cu amândoi, 404 pentru o unitate inexistentă |
| Interfața | descărcarea din pagina studenților (`orar-G2_1.ics`) și din pagina profesorului (`orar-T9.ics`) |
| Importul în Google Calendar (criteriul 2 al Lotului 6) | confirmat de autor la 21.11.2026: evenimentele apar corect, la orele perechilor |


## 10. Planificatorul semestrului (etapa 3, D61)

Sursa: 27.12.2026, Mac (Apple Silicon, 10 nuclee, solverul în Docker cu 8 fire), OR-Tools CP-SAT 9.15.6755, `npm run semester:plan -- --seed <n>` (60 de secunde), pe facultatea fictivă (D58): 187 de activități, 261 de serii, 2797 de perechi. Ramura `etapa/3-planificatorul`. **Preliminar:** o singură facultate, cu date inventate. Rezultatul depinde de calculator, din cauza limitei de timp.

| Criteriul (în ordinea importanței) | Seed 1 | Seed 2 | Seed 3 |
|---|---:|---:|---:|
| Perechi de recuperat, pe semestru | 7 | 7 | 7 |
| Ferestrele studenților ¹ | 0 | 0 | 0 |
| Zile cu o singură pereche ¹ | 0 | 0 | 0 |
| Ferestrele profesorilor ¹ | 4 | 22 | 15 |
| Perechi târzii ale studenților, 6 și 7 ¹ | 102 | 134 | 92 |
| *Ferestrele studenților pe tot semestrul* ² | 16 | 8 | 11 |

¹ Adunate pe o săptămână impară și una pară. ² Pe date concrete: cele rămase apar în zilele libere și după ce unele serii se termină.

- Primul orar corect apare după 2,2 secunde; verificatorul nu a găsit nicio problemă în niciun orar.
- Ferestrele de 0 și zilele de 0 nu se pot îmbunătăți. Pentru cele 7 recuperări, optimul nu este dovedit.
- Pe trei fluxuri de anul I (`infa-1`, `cie-1`, `ti-1`; 66 de serii): 4 recuperări și 0 la toate celelalte criterii, **optim dovedit** în 8,6 secunde.

**Corectitudinea optimului (verificat):** `npm run test:planner` compară planificatorul cu o căutare exhaustivă scrisă separat, pe 8 cazuri foarte mici (toate cele cinci criterii) și pe facultatea mică (primele două). În plus, o probă unică pe 81 de cazuri aleatoare: 74 cu exact aceleași valori la toate criteriile, 7 fără soluție după ambele, nicio diferență.

## 11. Recuperarea perechilor pierdute (etapa 4, partea A, D62)

Sursa: 02.01.2027, Mac, `npm run semester:recover`, pe orarul salvat al facultății fictive (`npm run semester:plan`, seed 1). Ramura `etapa/4a-recuperari`. **Preliminar:** un singur orar, al unei singure facultăți inventate. Comanda este deterministă pentru același orar.

| Perechea pierdută | Locuri posibile, zile lucrătoare | Locuri posibile, sâmbăta | Ferestre la cel mai bun loc din timpul săptămânii |
|---|---:|---:|---:|
| Algebra liniară, curs comun | 28 | 63 | +4 |
| Programarea calculatoarelor, curs comun | 28 | 63 | +4 |
| Psihologie socială, curs comun | 34 | 63 | 0 |
| Sisteme de operare, curs comun | 66 | 105 | 0 |
| Informatica economică, curs comun | 73 | 105 | 0 |
| Algoritmica grafurilor, laborator | 56 | 63 | 0 |
| Management și guvernanță, curs | 60 | 63 | 0 |

Locurile sunt numărate separat pentru fiecare pereche, doar după data pierdută. Dacă se acceptă mereu prima propunere:

| Se aleg întâi | Perechi recuperate | Zile folosite | Ferestrele studenților pe semestru (înainte: 16) |
|---|---:|---:|---:|
| Zilele lucrătoare | 7 din 7 | 5 | 22 |
| Sâmbetele | 7 din 7 | 2 | 16 |

Nicio altă pereche nu a trebuit mutată în aceste două variante. Ele nu sunt optime: perechile se aleg una câte una.

**Corectitudinea (verificat):** în `tests/semester/recover.test.ts`, pe variante ale facultății mici, locurile fără mutări și ferestrele lor coincid cu încercarea fiecărei zile, perechi și săli. O probă unică pe facultatea fictivă: toate cele 870 de propuneri sunt corecte, iar pe o treime din zile încercarea tuturor locurilor nu a găsit nicio diferență.

## 12. Săli închise și profesori absenți (etapa 4, partea B, D62)

Sursa: 02.01.2027, Mac, pe orarul salvat al facultății fictive (seed 1), ramura `etapa/4b-adaptarea`; fiecare sală obișnuită (10) închisă pe rând, apoi fiecare profesor (26) absent pe rând, din 21.09.2026. O rulare se reproduce cu `npm run semester:adapt -- --dry --close <sala> --from 2026-09-21 --to <data>`; sumele provin dintr-un script temporar. **Preliminar:** un singur orar, al unei singure facultăți inventate. Comparația metodelor urmează în partea C.

| Închiderea unei săli, adunat pe cele 10 | O săptămână | Patru săptămâni |
|---|---:|---:|
| Perechi afectate | 223 | 833 |
| Păstrate la aceeași oră, în altă sală | 108 (48%) | 365 (44%) |
| Alte perechi mutate ca să facă loc | 14 | 49 |
| Rămase fără sală la ora lor | 115 | 468 |
| Serii cu cel puțin două perechi fără sală | — | 135 |
| … din care încap toate într-un singur loc ¹ | — | 120 (89%) |
| Fără loc după acceptarea primelor propuneri ² | 0 | 0 |

¹ Fiecare serie luată separat, în săptămâna pierdută a fiecărei perechi. ² Pe rând, întâi locurile comune; unele perechi ajung în altă săptămână. Împreună cu cele 7 recuperări din calendar.

Absența unui profesor o săptămână, adunat pe cei 26: 227 de perechi, toate recuperate după acceptarea primelor propuneri.

**Corectitudinea (verificat):** verificatorul separat nu a găsit nicio problemă în niciunul dintre orarele rezultate, iar anularea unei închideri readuce exact orarul dinainte. În `tests/semester/adapt.test.ts`, locurile comune ale unei serii coincid cu încercarea tuturor locurilor, iar 13 feluri de orare stricate intenționat sunt respinse.

## 13. Metodele de reparare față de optim (etapa 4, partea C, D62)

Sursa: 02.01.2027, Mac, ramura `etapa/4c-masurare`, OR-Tools CP-SAT 9.15.6755. Cinci orare ale facultății fictive: cel salvat (seed 1) și patru generate cu `npm run semester:compare -- --generate 2,3,4,5`; apoi `npm run semester:compare` (circa 9 minute). Fiecare dintre cele 10 săli obișnuite, închisă pe rând din 21.09.2026, 2, 4 și 8 săptămâni: 150 de închideri. Toate cifrele sunt sume. **Preliminar:** cinci orare, dar ale aceleiași facultăți inventate. Orarele generate depind de calculator; SHA-256 al fiecăruia este în `reports/compare.json`, iar fișierele, în `synthetic/semester-variants/`.

**La aceeași oră, motorul este optim.** În toate cele 150 de închideri, motorul (cel mult două mutări pentru o pereche) a păstrat exact câte perechi se pot păstra în total, cu același număr de mutări ca optimul. Limita de două mutări nu a costat nimic aici.

**Locul nou al celorlalte perechi**, în săptămâna lor, luni–vineri. Toate metodele pornesc din aceeași situație.

| | Fără loc ¹ | Locuri noi diferite ² | Alte perechi mutate | Ferestre în plus ³ |
|---|---:|---:|---:|---:|
| ***2 săptămâni*** (2147 afectate, 1280 fără sală la ora lor) | | | | |
| Fiecare dată separat | 78 | 1159 | 15 | 652 |
| Întâi seria întreagă (metoda actuală) | 84 | 768 | 17 | 910 |
| Optimul, cu cât mai puține locuri noi | 77 | 761 | 26 | 845 |
| Optimul, cu cât mai puține ferestre | 77 | 942 | 11 | 437 |
| ***4 săptămâni*** (4186 afectate, 2526 fără sală la ora lor) | | | | |
| Fiecare dată separat | 182 | 1584 | 53 | 1505 |
| Întâi seria întreagă (metoda actuală) | 205 | 837 | 48 | 2436 |
| Optimul, cu cât mai puține locuri noi | 177 | 786 | 129 | 2278 |
| Optimul, cu cât mai puține ferestre | 177 | 1140 | 48 | 1092 |
| ***8 săptămâni*** ⁴ (8032 afectate, 4456 fără sală la ora lor) | | | | |
| Fiecare dată separat | 307 | 2218 | 69 | 2188 |
| Întâi seria întreagă (metoda actuală) | 355 | 876 | 64 | 4306 |
| Optimul, cu cât mai puține locuri noi | 300 | 802 | 833 | 4124 |
| Optimul, cu cât mai puține ferestre | 300 | 1316 | 60 | 1557 |

¹ În săptămâna lor; în aplicație, aceste perechi se pot pune și mai târziu sau sâmbăta. ² Zi, pereche și sală, adunate pe cele 796 de serii afectate. ³ Adunate pe toate grupele și subgrupele. ⁴ La o închidere din 50 (seed 2, sala L-2), optimul „cu cât mai puține locuri noi” nu este dovedit: din cele 833 de mutări ale rândului, 624 vin de la ea și nu sunt minime.

Ordinea criteriilor: „locuri noi” = fără loc → locuri → mutări → ferestre; „ferestre” = fără loc → mutări → ferestre → locuri.

**Compromisul** (4 săptămâni): cele mai puține ferestre, dacă la fiecare închidere se permit câteva locuri noi peste minim.

| Locuri noi peste minim, la o închidere | 0 | 1 | 2 | 3 | 5 | fără limită |
|---|---:|---:|---:|---:|---:|---:|
| Ferestre în plus, în total | 2278 | 1945 | 1679 | 1482 | 1249 | 1092 |

Observații, doar pentru aceste date:
- Metoda „întâi seria întreagă” înjumătățește locurile noi față de „fiecare dată separat” (4 săptămâni: 837 față de 1584) și are cu 6% mai multe decât minimul (837 față de 786). Prețul: cu 62% mai multe ferestre și cu 28 de perechi fără loc mai mult decât minimul posibil.
- Ferestrele vin mai ales din continuitatea cerută strict: chiar optimul cu cele mai puține locuri noi are 2278.
- **Cea mai mare parte a prețului dispare cu puține locuri în plus:** cu cel mult 3 locuri noi peste minim la o închidere (cel mult 936 în total), optimul are 1482 de ferestre, sub „fiecare dată separat”, care folosește 1584 de locuri.
- Tendința este aceeași în toate cele cinci orare (tabelele pe orare: `reports/compare.html`).

**Corectitudinea (verificat):** în `tests/planner/repair.plantest.ts`, solverul dă exact valorile unei căutări exhaustive scrise separat, pe 24 de cazuri aleatoare foarte mici. În toate rulările, fiecare orar rezultat a trecut verificatorul etapei 4, valorile solverului au coincis cu cele măsurate din orar și nicio metodă nu a fost mai bună decât optimul dovedit.

**Limite:** o singură facultate; o singură sală închisă odată, mereu de la aceeași dată; optimul poate face oricâte mutări, metodele cel mult două la o pereche; metodele nu au fost reglate după aceste rezultate.

## 14. Al doilea loc nou, când scutește multe ferestre (P20, D63)

Sursa: 02.01.2027, Mac, ramura `etapa/p20-locuri-noi`, `npm run semester:compare` (circa 8 minute), pe aceleași 150 de închideri și aceleași orare ca în §13. Regula: al doilea loc nou este propus primul doar dacă scutește cel puțin 4 ferestre sau cuprinde mai multe perechi; se acceptă mereu prima propunere. **Preliminar:** o singură facultate inventată.

| | Fără loc | Locuri noi diferite | Alte perechi mutate | Ferestre în plus |
|---|---:|---:|---:|---:|
| **2 săptămâni** — un singur loc | 84 | 768 | 17 | 910 |
| … cu al doilea loc | 83 | 807 (+5%) | 15 | 793 (−13%) |
| **4 săptămâni** — un singur loc | 205 | 837 | 48 | 2436 |
| … cu al doilea loc | 199 | 993 (+19%) | 47 | 1600 (−34%) |
| **8 săptămâni** — un singur loc | 355 | 876 | 64 | 4306 |
| … cu al doilea loc | 346 | 1087 (+24%) | 66 | 2474 (−43%) |

Coloanele au înțelesul din §13; rândurile „un singur loc” sunt metoda „întâi seria întreagă” de acolo, cu aceleași cifre.

Observații, doar pentru aceste date:
- Ferestrele scad în total la fiecare dintre cele cinci orare și la fiecare durată. La închideri separate, nu mereu: din 150, scad la 120, rămân la fel la 24 și cresc la 6, cu cel mult 9. Activitățile primesc locurile pe rând, deci o alegere bună pentru una poate strica locul alteia.
- Perechile fără loc scad în total, dar la 5 închideri din 150 sunt mai multe decât înainte.
- La patru săptămâni, regula are 993 de locuri noi și 1600 de ferestre. Optimul cu cel mult 3 locuri peste minim la o închidere (cel mult 936 în total) are 1482, deci rămâne loc de mai bine.

**Corectitudinea (verificat):** în `tests/semester/two-places.test.ts`, pe cazuri mici, propunerile coincid cu încercarea tuturor perechilor de locuri, prin verificatorul separat. În comparație, toate orarele au trecut verificatorul și nicio metodă nu a depășit optimul dovedit (149 de închideri din 150). La închiderea nedovedită (§13, nota 4), solverul s-a oprit de data aceasta la alte valori: totalul ferestrelor pentru „cât mai puține locuri noi”, 8 săptămâni, este 4099, nu 4124.

**Limite:** pragul 4 a fost ales după probe pe aceleași orare, deci câștigul nu este o măsurătoare independentă; pragul este același la orice durată.
