# Etapa 3 — Planificatorul: primul orar al semestrului

**Statut:** aprobată de autor și implementată la 27.12.2026 (D61). Cifrele obținute: `results.md` §10.
**Decizii legate:** D06, D21, D29, D54, D59–D61, P08, P18. Contribuie la O24.

## 1. Obiectivul

Din datele semestrului (etapele 1–2), sistemul alege singur **ziua, perechea, paritatea și sala** pentru fiecare serie și scrie orarul în `timetable.csv`. Orarul respectă toate regulile și este cât mai bun după criteriile din §3.

Contribuția științifică se caută în adaptare, nu aici (D54): pentru generare se folosește un solver existent, fără pretenția unui algoritm nou.

## 2. Regulile obligatorii

Sunt cele ale verificatorului din etapa 2 (`02-saptamani-pare-impare.md`, §5): fiecare serie pusă o dată; nicio suprapunere de sală, profesor sau grupă; sala potrivită; zilele indisponibile ale profesorilor; cel mult 4 perechi pe zi pentru o grupă; perechile aceleiași activități din aceeași zi, consecutive și în aceeași sală.

Cursurile comune (P18) sunt deja stabilite în fișierul Excel; planificatorul nu propune altele.

## 3. Ce înseamnă un orar bun

Criteriile se aplică **pe rând**: al doilea se îmbunătățește fără să se strice primul, și așa mai departe (ca în D18 și D31).

| Ordinea | Criteriul | De ce |
|---|---|---|
| 1 | Cât mai puține perechi de recuperat | O recuperare încarcă sâmbetele și cere o sală, un profesor și o grupă liberi |
| 2 | Cât mai puține ferestre ale studenților | D29: pe subgrupă și zi, fără excepție pentru pauza de masă |
| 3 | Cât mai puține zile cu o singură pereche | Studentul nu vine pentru o singură pereche |
| 4 | Cât mai puține ferestre ale profesorilor | Nou față de D29, care le ignoră; vezi §9 |
| 5 | Cât mai puține perechi târzii (6 și 7) | Doar dacă nu strică nimic din cele de mai sus |

Ferestrele se numără pe săptămâna impară și pe cea pară. Verificatorul le numără apoi pe date concrete, unde apar câteva în plus: în zilele libere și după ce o serie mai scurtă se termină.

### Ce s-a obținut în probe

Un prototip temporar, din afara proiectului, a rulat pe facultatea fictivă (261 de serii). Orarele finale pe toată facultatea au trecut verificatorul etapei 2. Sunt probe pentru specificație, **nu rezultate ale proiectului**.

| Orarul | Perechi de recuperat | Ferestrele studenților pe semestru |
|---|---|---|
| Primul orar corect, după 2 secunde | 78 | — |
| Criteriile 1, 2, 3, 5 (45 s) | 7 | 12 |
| Aceleași, dar cu ferestrele înaintea recuperărilor (40 s) | 10 | 11 |
| Criteriile 1–4 (56 s) | 7 | 53 |

Ce arată probele:

- **Recuperările și ferestrele nu se bat între ele** pe aceste date: ambele ajung aproape de zero, în orice ordine. Ordinea va conta pe date mai strânse.
- **Ferestrele profesorilor se pot reduce foarte mult**: de la 921 la 5, adunate pe cele două săptămâni-tip, față de primul orar corect. Prețul în probă a fost de 41 de ferestre ale studenților în plus pe semestru, cel puțin în parte din cauza timpului limitat.
- Pe trei fluxuri de anul I (`infa-1`, `cie-1`, `ti-1`; 66 de serii), soluția **optimă** se găsește în 5 secunde: 4 recuperări și nicio fereastră în săptămânile-tip.

## 4. Ce intră

1. **Planificatorul**, cu solverul OR-Tools CP-SAT (P08), și comanda `npm run semester:plan`.
2. **Rularea pe câteva fluxuri**: `npm run semester:plan -- --fluxes infa-1,cie-1,ti-1`. Întâi se construiește și se verifică aici, apoi pe toată facultatea. Rezultatul parțial apare doar în raport, nu în `timetable.csv`.
3. **Verificarea obligatorie**: orarul trece prin verificatorul etapei 2 înainte de scriere. Un orar greșit nu se scrie, iar cel anterior rămâne neschimbat.
4. **Raportul**: valoarea fiecărui criteriu, dacă este optimă sau doar cea mai bună găsită, și **orarul ca tabel** (zile × perechi) pentru fiecare grupă, profesor și sală.
5. **Urma rulării**, în `synthetic/semester/timetable.json`, lângă orar: datele folosite (SHA-256), criteriile, timpul, seed-ul și versiunea solverului.

Tabelele din raport sunt simple, pentru citit. Designul aplicației se discută după etapa 4 (D59).

## 5. Unde rulează solverul

CP-SAT nu are o versiune oficială pentru Node.js.

| Varianta | Pentru | Împotrivă |
|---|---|---|
| **Python într-un container Docker** *(propusă)* | Versiunea oficială; nimic de instalat pe Mac; la fel pe Mac și în CI; Docker este deja folosit | Un al doilea limbaj în proiect; cere Docker pornit |
| Python instalat local | Pornește mai repede | Fiecare calculator trebuie pregătit separat |
| `or-tools-wasm`, direct din Node | Un singur limbaj | Pachet neoficial, cu un singur autor; viteza nu e verificată |

Partea în Python rămâne mică: primește datele, construiește modelul, întoarce locurile. Citirea, verificarea, scrierea și raportul rămân în TypeScript.

Planificatorul **nu folosește cod comun cu verificatorul**; calculează separat perechile de recuperat. Cele două numere trebuie să coincidă, altfel rularea se oprește cu eroare.

## 6. Cum lucrează

- Se caută întâi un orar corect, apoi se îmbunătățește criteriu cu criteriu, pornind mereu de la cel mai bun găsit.
- Sălile cu exact aceleași posibilități se tratează ca un grup, iar sala concretă se alege la final. În probe, asta a făcut diferența dintre un rezultat slab și unul aproape optim.
- Se pornește de la un model mai strict și mai rapid, cu perechile aceleiași activități numai în zile diferite; modelul complet, care permite și perechile consecutive (D60), continuă de la soluția lui.
- Timpul implicit este de aproximativ un minut și se poate schimba.
- **Dacă nu există orar**, comanda spune asta. Dacă doar nu l-a găsit la timp, spune și asta, separat.

**Reproducerea.** Cu mai multe fire de execuție și limită de timp, două rulări pot da orare diferite, de calitate apropiată. Modul strict reproductibil a dat rezultate identice, dar mult mai slabe: 605 în loc de 7 la suma primelor două criterii. Propunerea: orarul ales se păstrează împreună cu urma rulării, iar testele automate folosesc o facultate mică, unde soluția optimă este dovedită.

## 7. Ce nu intră

- Alegerea datelor de recuperare, orele fixate de om, păstrarea unui orar anterior și adaptarea online (etapa 4, P19).
- Explicarea cauzei când nu există niciun orar.
- Semestrul de primăvară, baza de date, paginile web și orice modificare în `src/engine/`.

## 8. Criterii de acceptare

1. Pe cele trei fluxuri de anul I: soluție optimă dovedită la primele două criterii, cu cel mult 4 recuperări și nicio fereastră în săptămânile-tip.
2. Pe toată facultatea, cu timpul implicit, pe Mac-ul autorului: 261 de serii puse, **0 probleme** la verificator, cel mult 12 perechi de recuperat și cel mult 100 de ferestre ale studenților pe semestru.
3. Recuperările calculate de planificator și de verificator coincid.
4. Pe facultatea mică de test: valoarea optimă a primelor două criterii este aceeași cu cea găsită prin căutare exhaustivă, scrisă separat.
5. Pentru fiecare criteriu există un test mic în care orarul mai bun este cunoscut dinainte.
6. Date fără soluție: mesaj clar, cod de ieșire 1, orarul anterior neschimbat.
7. Raportul arată orarul fiecărei grupe, al fiecărui profesor și al fiecărei săli, cu paritatea vizibilă.
8. Testele planificatorului rulează în `npm run verify` și în CI. Verificările existente trec neschimbate.

## 9. Confirmat de autor (D61)

| # | Întrebarea | Răspunsul |
|---|---|---|
| 1 | Este bună ordinea criteriilor din §3? | Da: recuperări, ferestrele studenților, zile cu o singură pereche, ferestrele profesorilor, perechi târzii |
| 2 | Contează ferestrele profesorilor? D29 le ignoră | Da, dar numai la generarea orarului și numai după criteriile studenților; adaptarea online rămâne ca în D29 |
| 3 | Preferăm zile egale (câte 3 perechi) sau zile pline și uneori o zi liberă? | Fără preferință: limita de 4 perechi pe zi ajunge |
| 4 | Solverul rulează în Python, într-un container Docker? | Da |

## 10. Pașii

1. Containerul, schimbul de date și modelul cu regulile obligatorii, pe facultatea mică.
2. Criteriile, cu testele lor și comparația cu căutarea exhaustivă.
3. Cele trei fluxuri, apoi toată facultatea.
4. Raportul cu tabelele, documentația și PR-ul.

## 11. Riscuri

| Riscul | Măsura |
|---|---|
| Rezultatul depinde de calculator, din cauza limitei de timp | Pragurile din §8 au rezervă față de probe; în CI se verifică doar facultatea mică |
| Datele fictive sunt mai ușoare decât cele reale | Calitatea se raportează doar pentru facultatea fictivă; datele reale rămân la #7 |
| Al doilea limbaj îngreunează întreținerea | Partea în Python face un singur lucru și are versiunile fixate |
| Mai multe criterii cer mai mult timp | Se aplică pe rând: dacă timpul se termină, primele sunt deja îmbunătățite |
