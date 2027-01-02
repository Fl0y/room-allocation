# Etapa 4 — Recuperările și adaptarea orarului

**Statut:** aprobată de autor la 02.01.2027 (D62). Părțile A, B și C sunt implementate (cifrele: `results.md` §11–§13; literatura: `literature.md` §4.1).
**Decizii legate:** D06, D18–D20, D29, D31, D54, D56, D60–D62, P19. Contribuie la O24.

## 1. Obiectivul

Orarul generat în etapa 3 este valabil în prima zi a semestrului. Apoi apar schimbări: o pereche cade într-o zi liberă, o sală se închide, un profesor lipsește, apare un eveniment. În această etapă, algoritmul de alocare existent (motorul din `src/engine/`) lucrează peste orarul generat și îl **schimbă cât mai puțin**.

Aici se caută contribuția științifică (D14, D54). Întrebarea de cercetare propusă: **cum se repară un orar care se repetă săptămânal, cu puține schimbări și fără ca o activitate să ajungă în alt loc în fiecare săptămână?** Noutatea nu se afirmă înainte de analiza literaturii; perturbarea minimă, în general, este deja studiată (`literature.md` §4).

## 2. Ce se întâmplă la fiecare schimbare

| Situația | Ce face sistemul singur | Ce propune, iar omul alege |
|---|---|---|
| **Pereche pierdută** (zi liberă, săptămâna 1 incompletă) | O pune în lista de recuperări | Ziua, perechea și sala recuperării |
| **Sală închisă** | Mută perechile în altă sală, **la aceeași oră**, cu cel mult 2 mutări ale altora | Alt loc pentru perechile care nu au sală la ora lor |
| **Profesor absent** | Anulează perechile din acele zile și le trece la recuperări | Ca la perechea pierdută |
| **Eveniment sau altă cerere nouă** | Caută o sală, ca acum | Alternative, dacă cererea este refuzată |

Regula din D18 și D54 rămâne: **ora unei perechi existente nu se schimbă fără acordul omului**. Trecutul nu se modifică: fiecare comandă primește data de la care schimbarea este permisă.

## 3. Ce au arătat probele

Un script temporar, din afara proiectului, a rulat motorul existent peste orarul salvat al facultății fictive. Sunt probe pentru specificație, **nu rezultate ale proiectului**. Cifrele pot diferi la implementare: scriptul a tratat separat perechile consecutive ale aceleiași activități.

### Cele 7 recuperări

Toate au multe locuri libere, și în zilele lucrătoare, și sâmbăta, fără să mute altceva.

| Activitatea pierdută | Locuri libere, luni–vineri | din care fără ferestre noi ¹ |
|---|---:|---:|
| Algebra liniară, curs comun, 98 de studenți | 44 | 0 |
| Programarea calculatoarelor, curs comun, 98 | 44 | 0 |
| Psihologie socială, curs comun, 85 | 51 | 7 |
| Sisteme de operare, curs comun, 77 | 55 | 3 |
| Informatica economică, curs comun, 58 | 65 | 3 |
| Algoritmica grafurilor, laborator, 16 | 98 | 98 |
| Management și guvernanță, curs, 16 | 93 | 93 |

¹ Includ și locurile posibile doar cu mutarea altor perechi (cel mult 11 la o activitate).

Problema nu este deci lipsa locurilor, ci **alegerea**: la două cursuri comune, orice loc din timpul săptămânii creează ferestre pentru unele grupe. Sâmbăta nu creează ferestre, dar studenții vin special.

### Închiderea unei săli

Fiecare dintre cele 10 săli obișnuite, închisă pe rând; cifrele sunt adunate.

| | O săptămână | Patru săptămâni |
|---|---:|---:|
| Perechi afectate | 223 | 833 |
| Păstrate la aceeași oră, în altă sală | 112 (50%) | 377 (45%) |
| Au nevoie de altă oră | 111 | 456 |

Sălile sunt pline la orele bune, așa că **jumătate din perechi nu se pot salva doar prin schimbarea sălii**. Acolo contează cum se aleg orele noi. La închiderile de patru săptămâni, cele 456 de perechi vin din 132 de serii; locul nou s-a căutat în aceeași săptămână:

| Cum se caută locul nou | Locuri noi diferite | Perechi fără loc |
|---|---:|---:|
| Fiecare dată separat (cel mai apropiat loc liber) | 203 | 46 |
| Întâi un singur loc pentru toată seria, apoi pe date | 150 | 48 |

În a doua variantă, 106 din cele 132 de serii primesc un singur loc pentru toată perioada, iar numărul perechilor fără loc aproape că nu crește.

### Absența unui profesor

Pentru absențe de o săptămână (227 de perechi, toți profesorii pe rând), fiecare pereche, luată separat, are cel puțin un loc liber în următoarele două săptămâni. Când toate se recuperează împreună, unele locuri se vor suprapune; asta se măsoară la implementare.

## 4. Ce intră

### Partea A — Recuperările (P19)

1. **Lista recuperărilor**: activitatea, grupele, profesorul, data pierdută și motivul. Pentru orarul actual, 7 perechi.
2. **Propunerile**: pentru fiecare, cele mai bune locuri din timpul săptămânii și cele mai bune sâmbete, cu efectul lor (ferestre noi, studenți care vin pentru o singură pereche, perechi mutate).
3. **Alegerea**: omul acceptă o propunere, iar celelalte se recalculează. La sâmbete, sistemul arată când două recuperări ale acelorași grupe se pot pune una după alta, ca studenții să vină o singură dată.

### Partea B — Adaptarea

4. **Închiderea unei săli**: întâi aceeași oră; pentru restul, un singur loc nou pentru toată perioada, dacă există.
5. **Absența unui profesor**: perechile trec la recuperări.
6. **Evenimente și cereri noi**, cu regulile existente (D19, D31).

### Partea C — Măsurarea

7. **Compararea a trei metode** pe aceleași închideri: fiecare dată separat; întâi seria întreagă; optimul calculat de solver. Se măsoară perechile fără loc, perechile schimbate, locurile noi diferite și ferestrele studenților.

Fiecare parte are PR-ul ei.

## 5. Cum se păstrează schimbările

`timetable.csv` **nu se modifică**. Schimbările se scriu separat, în `synthetic/semester/changes.csv` (sălile închise și absențele în `disruptions.csv`, evenimentele în `events.csv`), câte un rând pentru fiecare pereche: unde era, unde a ajuns, de ce. Orarul real al unei zile este orarul de bază plus schimbările. Astfel se vede oricând ce s-a schimbat și orice schimbare se poate anula.

Dacă orarul de bază se generează din nou, schimbările vechi nu i se mai potrivesc: sistemul observă asta și se oprește, fără să le aplice.

## 6. Cum se leagă motorul de orarul semestrului

Motorul **nu se modifică**. Un strat nou, în `src/semester/`, transformă fiecare zi a orarului în rezervări pentru motor și completează ce motorul nu cunoaște:

| Motorul nu cunoaște | Ce face stratul nou |
|---|---|
| Limita de 4 perechi pe zi, zilele indisponibile ale profesorilor | Elimină dinainte locurile nepermise |
| Activitățile cu doi profesori (educația fizică) | Verifică dacă amândoi sunt liberi |
| Sala de sport | O tratează separat: există una singură, deci nu are ce alege |
| Seria care continuă mai multe săptămâni | Caută un loc comun, apoi verifică fiecare dată |

Perechile consecutive ale aceleiași activități se transmit motorului ca un bloc, deci rămân în aceeași sală (D06).

**Un verificator separat** controlează orarul cu schimbările aplicate: toate regulile etapei 2, plus sâmbetele, sălile închise și absențele; nicio pereche dispărută sau ținută de două ori. O schimbare care nu trece nu se scrie.

## 7. Ce nu intră

- **Baza de date și paginile web.** Se folosesc comenzi, fișiere și un raport HTML. Aplicația primește orarul semestrului după discuția despre partea vizuală (D59), ca paginile să nu se facă de două ori.
- Profesorii înlocuitori: perechea o recuperează același profesor.
- Regenerarea orarului în timpul semestrului.
- Orice modificare în `src/engine/` sau `planner/` pentru orarul de bază.
- Semestrul de primăvară, sesiunea de examene și datele reale (#7).

## 8. Criterii de acceptare

**Partea A**
1. Lista conține exact perechile pierdute găsite de verificatorul etapei 2: 7, pentru orarul actual.
2. Cele 7 se pot recupera toate, una după alta, fără nicio încălcare; la final, toate cele 2797 de perechi sunt ținute.
3. Pe cazuri mici, propunerile sunt aceleași cu cele găsite prin încercarea tuturor locurilor, scrisă separat.

**Partea B**

4. La închiderea fiecărei săli pentru o săptămână și pentru patru: nicio pereche nu rămâne în sala închisă, nicio oră nu se schimbă fără acord, iar perechile fără loc sunt listate cu motivul.
5. Anularea unei schimbări readuce exact orarul dinainte.
6. Orarele stricate intenționat (sală închisă, pereche dispărută, pereche dublată, profesor absent) sunt toate respinse de verificator.
7. Un eveniment se poate adăuga, cu decizia și explicația motorului.

**Partea C**

8. Tabelul celor trei metode, în `results.md`, cu comanda care îl reproduce. Pe cazuri mici, nicio metodă nu dă un rezultat mai bun decât optimul solverului.

**Pentru toate:** aceleași date de intrare dau același rezultat (în afara solverului), iar verificările existente trec neschimbate.

## 9. Confirmat de autor (D62)

| # | Întrebarea | Răspunsul |
|---|---|---|
| 1 | Ce se propune întâi la recuperări: o zi lucrătoare, chiar dacă apare o fereastră, sau sâmbăta? | Întâi zilele lucrătoare, cu cele mai puține ferestre. Sâmbetele se arată mereu alături, iar omul alege. În fișierul Excel, opțiunea „Sâmbăta” trece din „nu” în „recuperări” |
| 2 | Până când se poate recupera o pereche? | După data pierdută și până la sfârșitul semestrului acelor grupe |
| 3 | Când o sală se închide pe mai multe săptămâni, iar ora nu se poate păstra: un singur loc nou pentru toată perioada sau cel mai apropiat loc, separat în fiecare săptămână? | Un singur loc, ca studenții și profesorul să țină minte o singură schimbare; separat doar dacă nu există |
| 4 | Rămân baza de date și paginile web pentru după discuția vizuală? | Da |

## 10. Pașii

1. Partea A: zilele concrete ale orarului, schimbările, verificatorul lor, recuperările. PR.
2. Partea B: închiderile, absențele, evenimentele. PR.
3. Partea C: optimul, comparația, literatura despre continuitatea săptămânală. PR.

## 11. Riscuri

| Riscul | Măsura |
|---|---|
| Contribuția este deja publicată | Căutarea în literatură se face în partea C, înaintea oricărei afirmații |
| Concluziile depind de o singură facultate fictivă | Se spune explicit; comparația se repetă pe mai multe orare generate |
| Solverul nu dovedește optimul la închiderile lungi | Se raportează separat ce este dovedit și ce nu |
| Recuperările alese una câte una ocupă locurile celorlalte | Lista se recalculează după fiecare alegere și avertizează când o pereche rămâne fără locuri |
