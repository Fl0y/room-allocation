# P20 — Încă un loc nou, când scutește multe ferestre

**Statut:** aprobată de autor la 02.01.2027 (D63) și implementată; cifrele finale: `results.md` §14.
**Decizii legate:** D18, D31, D62 (punctul 4, pe care îl precizează), D59. Pornește din `results.md` §13.

## 1. Problema

O sală se închide câteva săptămâni, iar o activitate nu își mai poate păstra ora. Regula de acum (D62): primește **un singur loc nou** (zi, pereche, sală) pentru toată perioada; separat pe săptămâni, doar dacă nu se poate altfel.

Regula ține orarul ușor de reținut, dar acceptă și un loc prost: dacă un loc cuprinde toate săptămânile și lasă ferestre, este preferat unuia fără ferestre care cuprinde doar trei din patru.

## 2. Regula

> Activitatea primește **al doilea loc nou** doar dacă astfel studenții scapă de **cel puțin 4 ferestre** pe toată perioada.

Exemplu inventat, la o închidere de patru săptămâni:

| Propunerea | Locuri noi | Ferestre în plus |
|---|---:|---:|
| Marți, perechea 5, în toate cele patru săptămâni | 1 | 8 |
| Joi, perechea 2, în trei săptămâni; marți, perechea 5, în a patra | 2 | 2 |

Al doilea loc scutește 6 ferestre, deci a doua propunere apare prima. Dacă ar scuti doar 3, ar rămâne prima varianta cu un singur loc.

- Ferestrele se adună pe grupe și subgrupe, ca în restul proiectului: o fereastră la un curs cu șase grupe se numără de șase ori.
- Cel mult **două** locuri pentru a reduce ferestrele. Mai multe apar doar când altfel rămân perechi fără loc, ca acum.
- **Ambele variante se arată mereu**, cu efectul lor. Pragul hotărăște doar care este prima; omul alege (D18).

## 3. Ce au arătat probele

Un script temporar, din afara proiectului, a aplicat regula pe aceleași 150 de închideri ca în `results.md` §13 (5 orare, 10 săli). Sunt probe pentru specificație, **nu rezultate ale proiectului**. Scriptul a permis și al treilea loc, folosit rar, iar când al doilea loc scutea **exact** cât pragul, păstra de obicei un singur loc. De aceea cifrele lui cu pragul 4 au mai puține locuri noi decât regula aprobată („cel puțin 4”); aceasta este mai aproape de coloana „3”. Cifrele sunt sume pe 50 de închideri.

| | Locuri noi | Ferestre în plus | Fără loc în săptămâna lor |
|---|---:|---:|---:|
| **2 săptămâni** — regula de acum | 768 | 910 | 84 |
| … cu pragul 4 | 833 (+8%) | 825 (−9%) | 80 |
| **4 săptămâni** — regula de acum | 837 | 2436 | 205 |
| … cu pragul 4 | 954 (+14%) | 1727 (−29%) | 199 |
| **8 săptămâni** — regula de acum | 876 | 4306 | 355 |
| … cu pragul 4 | 1077 (+23%) | 2522 (−41%) | 324 |

La patru săptămâni, 583 din 764 de activități (76%) primesc în continuare un singur loc.

### Alegerea pragului (patru săptămâni)

| Pragul | 2 | 3 | **4** | 6 | regula de acum |
|---|---:|---:|---:|---:|---:|
| Locuri noi | 1035 | 1002 | **954** | 913 | 837 |
| Ferestre în plus | 1542 | 1591 | **1727** | 1910 | 2436 |

Nu există un prag „corect”: unul mic scutește ferestre, unul mare păstrează orarul mai ușor de reținut. 4 este o valoare de mijloc. Un prag raportat la numărul de grupe ale activității nu a dat rezultate mai bune, deci rămâne varianta simplă.

## 4. Ce se schimbă

1. **Propunerile** (`src/semester/recover.ts`): pentru fiecare activitate cu cel puțin două perechi fără sală, cel mai bun loc unic și cea mai bună pereche de locuri; ordinea după regula din §2. În fiecare săptămână se folosește locul cu mai puține ferestre.
2. **Comanda** `npm run semester:recover`: arată ambele variante. Un loc se acceptă ca acum (`--accept A-002-1=marți/3`); două, cu plus: `--accept A-002-1=joi/2+marți/5`. Este o singură decizie, deci se anulează întreagă. Pragul se poate schimba la rulare (`--threshold 6`).
3. **Previzualizarea** „dacă se acceptă mereu prima propunere” folosește regula nouă.
4. **Comparația** `npm run semester:compare`: un rând nou, pentru regula cu prag; cifrele finale intră în `results.md` §13.

Motorul, solverul, verificatorul, formatul fișierelor și `timetable.csv` nu se schimbă.

## 5. Ce nu intră

- Folosirea solverului pentru propuneri: ar cere Docker la fiecare închidere.
- Perechile pierdute din calendar sau din absențe: acolo regulile rămân cele din D62.
- Paginile web: după discuția despre partea vizuală (D59).

## 6. Criterii de acceptare

1. Pe cazuri mici, varianta cu două locuri este aceeași cu cea găsită prin încercarea tuturor combinațiilor, scrisă separat.
2. Sub prag, prima propunere are un singur loc; la prag sau peste, două. Ambele apar în listă.
3. O decizie cu două locuri trece verificatorul, iar anularea ei readuce exact orarul dinainte.
4. Pe cele 150 de închideri, la fiecare durată: mai puține ferestre decât regula de acum și cel mult la fel de multe perechi fără loc.
5. Nicio metodă nu depășește optimul dovedit; verificările existente trec neschimbate.

## 7. Hotărât de autor (D63)

| # | Întrebarea | Răspunsul |
|---|---|---|
| 1 | Câte ferestre trebuie să scutească al doilea loc? | **4** |
| 2 | Câte locuri noi poate primi o activitate, doar ca să scadă ferestrele? | **Cel mult două** |

## 8. Limite

- Probele sunt pe o singură facultate inventată; cu date reale, pragul s-ar putea schimba.
- Activitățile primesc locurile pe rând, deci rezultatul nu este optimul.
- Pragul este același la orice durată: la o închidere lungă se adună mai multe ferestre, deci al doilea loc apare mai des.
