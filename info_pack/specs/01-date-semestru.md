# Etapa 1 — De la fișierul Excel la datele semestrului

**Statut:** aprobată de autor și implementată la 27.12.2026 (D59).
**Decizii legate:** D54–D59, D21, D28, D33. Contribuie la O24.

## 1. Obiectivul

O singură comandă citește fișierul Excel al facultății, îl verifică și scrie datele semestrului de toamnă într-un format pe care îl va folosi planificatorul. Dacă fișierul are greșeli, comanda spune exact unde și nu scrie nimic.

Etapa **nu produce orarul**. La final știm ce activități trebuie planificate, cine participă, ce sală cer și în ce zile se pot ține.

## 2. Ce intră

1. **Citirea** foilor de intrare: Opțiuni, Specialități, Grupe, Săli, Profesori, Calendar, Sărbători, Plan de învățământ, Repartizare.
2. **Verificarea** datelor (§5), cu foaia și rândul fiecărei probleme.
3. **Calendarul semestrului:** fiecare zi de studii, cu numărul și paritatea săptămânii; ultima zi a fiecărui an de studii; zilele pierdute, cu motivul.
4. **Conversia** în formatul semestrului (§4).
5. **Raportul** (`.html` și `.json`): problemele, încărcarea sălilor, a profesorilor și a grupelor, zilele pierdute.

## 3. Ce nu intră

- Orarul, solverul și criteriile lui de calitate.
- Împărțirea orelor pe săptămâni pare și impare (etapa 2). Aici se păstrează doar totalul de perechi și numărul de săptămâni.
- Propunerea automată a cursurilor comune (P18): se folosesc cele scrise în Repartizare.
- Alegerea zilelor de recuperare (P19): raportul arată doar zilele pierdute.
- Semestrul de primăvară, datele reale (#7), paginile web și baza de date.
- Orice modificare în `src/engine/` sau în formatul intern existent.

## 4. Rezultatul

Fișierele se scriu în `room-allocation-data/synthetic/semester/`. Setul sintetic actual (`synthetic/canonical/`) rămâne neatins.

Formatul intern actual descrie o săptămână-tip cu ședințe pe săptămână. Pentru semestru se propune un **format separat**, `room-allocation/semester`, versiunea 1:

| Fișier | Conținut |
|---|---|
| `semester.json` | versiunea, anul de învățământ, semestrul, opțiunile, amprenta (SHA-256) fișierului Excel |
| `rooms.csv` | sălile, inclusiv tipul nou „sală de sport” |
| `units.csv` | fluxurile (specialitate + an), grupele, subgrupele, cu numărul de studenți |
| `teachers.csv` | codurile fictive și zilele indisponibile |
| `courses.csv` | disciplinele |
| `assignments.csv` | activitatea, disciplina, unul sau doi profesori, unitățile participante, tipurile de sală, calculatoarele necesare, perechile pe semestru, numărul de săptămâni |
| `programs.csv` | pentru fiecare flux: numărul de săptămâni, prima și ultima zi de studii |
| `calendar.csv` | fiecare zi de luni până vineri: săptămâna, paritatea, dacă e zi de studii, motivul dacă nu e |

Laboratorul cere câte un calculator pentru fiecare student. Subgrupele unei grupe de 21 de studenți au 11 și 10.

## 5. Verificările

**Erori** (nu se scrie nimic):
- foaie sau coloană lipsă, valoare lipsă sau invalidă, cod duplicat, trimitere la ceva inexistent;
- calculul unei formule din Excel diferă de cel al convertorului, de exemplu când fișierul n-a fost recalculat;
- într-un grup de discipline opționale nu este aleasă exact una;
- orele unei grupe din Repartizare nu coincid cu planul ei de învățământ;
- o grupă este împărțită deși încape la laborator, sau nu este împărțită deși nu încape;
- pentru o activitate nu există nicio sală cu tipul, locurile și calculatoarele cerute;
- un profesor sau o grupă are mai multe perechi pe săptămână decât permit zilele disponibile și limita pe zi;
- un număr impar de ore (o pereche are 2 ore);
- *(adăugat la implementare)* sălile unui tip, sau cele peste o anumită capacitate, au mai puține perechi disponibile decât se cer.

**Avertismente** (datele se pot folosi): sală sau tip de sală ocupat peste 85%; profesor cu peste 12 perechi pe săptămână; profesor sau sală nefolosită. Pragurile sunt propuneri. *Adăugate la implementare:* profesor nemarcat pentru grupele în limba străină; sâmbăta aleasă ca zi obișnuită (încă nefolosită).

## 6. Cum se construiește

- Cod nou în `src/semester/`, separat de motor: citirea Excelului, verificarea, calendarul, conversia, scrierea. Doar citirea și scrierea ating discul; restul sunt funcții pure.
- Comanda nouă: `npm run semester:import`.
- Dependență nouă, doar pentru dezvoltare: `read-excel-file` (MIT, fără vulnerabilități raportate de `npm audit` la 27.12.2026). `xlsx` de pe npm și `exceljs` au vulnerabilități raportate.
- Data calculatorului nu se folosește nicăieri: același fișier dă aceleași rezultate.
- Testele din Git folosesc o facultate mică inventată, nu fișierul din folderul extern (D33).

## 7. Criterii de acceptare

1. Pe `facultate-fictiva.xlsx`, comanda se termină fără erori și produce: 10 săli și sala de sport, 13 fluxuri, 16 grupe, 265 de studenți, 6 subgrupe (din 3 grupe), 26 de profesori, 50 de discipline, 187 de activități, 2797 de perechi pe semestru.
2. Calendarul de toamnă 2026: începe marți, 1 septembrie, în săptămâna 1 (impară).
   - Anii obișnuiți: 15 săptămâni, 73 de zile de studii, ultima fiind 11 decembrie.
   - Ultimul an: 10 săptămâni, 48 de zile, ultima fiind 6 noiembrie.
   - Zile pierdute: luni 31 august și miercuri 14 octombrie.
3. Orele din rezultat coincid cu planurile pentru toate cele 224 de combinații grupă–disciplină–activitate.
4. Fiecare tip de eroare din §5 are cel puțin un test în care fișierul greșit este respins, cu foaia și rândul corecte.
5. Calendarul este testat și pe ani în care 1 septembrie cade sâmbăta sau duminica.
6. Două rulări pe același fișier dau fișiere identice.
7. O eroare nu lasă fișiere scrise pe jumătate și nu strică rezultatul anterior.
8. Toate verificările existente trec neschimbate (`npm run verify`).

## 8. Pașii

1. Formatul semestrului, calendarul și testele lui.
2. Citirea Excelului și verificările, cu facultatea mică de test.
3. Conversia, scrierea, comanda și raportul.
4. Rularea pe facultatea fictivă, compararea cu §7, documentația și PR-ul.

## 9. Riscuri

| Riscul | Măsura |
|---|---|
| Excelul modificat de mână își schimbă structura | Eroare clară cu foaia și coloana; nimic nu se ghicește |
| Formatul semestrului nu ajunge pentru planificator | Este versionat; se poate extinde în etapa 2 fără a atinge formatul actual |
| Biblioteca nu citește corect datele calendaristice sau formulele | Se verifică la pasul 2, înainte de restul codului |

## 10. După etapa 1 (propunere, O24)

- **Etapa 2:** semestrul cu săptămâni pare și impare: cum se împart perechile pe săptămâni.
- **Etapa 3:** planificatorul, întâi pe 2–3 fluxuri, apoi pe toată facultatea.
- **Etapa 4:** recuperările și adaptarea online peste orarul generat.

Fiecare etapă are specificația și aprobarea ei.
