# Etapa 2 — Semestrul cu săptămâni pare și impare

**Statut:** propusă la 27.12.2026, neaprobată. Implementarea începe doar după aprobarea explicită a autorului (D48, D54).
**Decizii legate:** D06, D16, D21, D54–D59, P19. Contribuie la O24.

## 1. Obiectivul

Etapa 1 spune câte perechi are fiecare activitate pe semestru. Etapa 2 stabilește **cum se repetă ele pe săptămâni** și ce înseamnă un loc din orar („marți, perechea 3, săptămânile impare”) în date concrete.

Etapa **nu alege** ziua, perechea sau sala: asta face planificatorul, în etapa 3. Pregătește însă tot ce îi trebuie, inclusiv un verificator independent al orarului.

## 2. Seria

O **serie** este o pereche care se repetă în același loc din orar: aceeași zi, aceeași pereche, aceeași sală. Fiecare activitate se împarte în una sau mai multe serii.

### Regula de împărțire

Pentru o activitate cu `P` perechi în `S` săptămâni:

1. Câte serii săptămânale complete încap: partea întreagă din `P / S`.
2. Dacă rămân perechi, se adaugă încă o serie:
   - **la două săptămâni**, dacă restul încape în săptămânile impare (cel mult 8 din 15 sau 5 din 10);
   - altfel **săptămânală, dar mai scurtă**: se termină după ce s-au ținut toate perechile.

| Ore | Perechi, săptămâni | Seriile |
|---|---|---|
| 30 | 15 în 15 | una în fiecare săptămână |
| 16 | 8 în 15 | una în săptămânile impare |
| 14 | 7 în 15 | una la două săptămâni |
| 44 | 22 în 15 | una în fiecare săptămână + una la două săptămâni (7 perechi) |
| 60 | 30 în 15 | două în fiecare săptămână |
| 20 | 10 în 15 | una săptămânală, primele 10 săptămâni |
| 30 | 15 în 10 (ultimul an) | una în fiecare săptămână + una la două săptămâni (5 perechi) |

### Paritatea

O serie la două săptămâni poate sta în săptămânile impare sau pare, dacă sunt destule. Cu 8 perechi din 15 săptămâni merg doar cele impare; cu 7 merg oricare, iar planificatorul alege. Așa, un curs de 16 ore și un seminar de 14 ore pot folosi pe rând același loc din orar.

## 3. De la locul din orar la date

O serie pusă într-un loc din orar primește **primele zile de studii potrivite** din calendar, în ordine, până își consumă perechile. Zilele libere se sar. Dacă semestrul se termină înainte, perechile rămase sunt **de recuperat**.

Toamna 2026 are 15 zile de marți, joi și vineri, dar 14 de luni și de miercuri (31 august și 14 octombrie). Pe datele facultății fictive:

- **165 din 261 de serii** pierd o pereche dacă sunt puse lunea sau miercurea: 155 săptămânale complete și 10 care cer toate săptămânile impare;
- **96 de serii** au rezervă și nu pierd nimic în nicio zi, cu paritatea potrivită.

Planificatorul va putea folosi această diferență ca să aibă cât mai puține recuperări.

## 4. Ce intră

1. **Împărțirea în serii** a tuturor activităților; rezultatul în `synthetic/semester/series.csv`, scris de aceeași comandă, `npm run semester:import`.
2. **Datele concrete** ale unei serii pentru o zi și o paritate, plus numărul de perechi de recuperat.
3. **Formatul orarului semestrial**, `timetable.csv`: seria, ziua, perechea, paritatea, sala.
4. **Verificatorul orarului semestrial** (§5), cu comanda `npm run semester:check`. Citește fișierele semestrului și arată conflictele, recuperările și ocuparea.
5. **Raportul** etapei 1, completat cu seriile și cu încărcarea pe săptămâni impare și pare.

Formatul `room-allocation/semester` trece la versiunea 2, pentru că primește fișiere noi.

## 5. Verificatorul

Scris separat de planificator și înaintea lui, ca să nu repete aceleași greșeli. Lucrează pe **date concrete**, nu pe tipare. Un orar este corect dacă:

- fiecare serie este pusă exact o dată, cu o paritate permisă și într-o pereche din intervalul ales;
- într-o zi și la o pereche, nicio sală, niciun profesor (nici al doilea) și nicio grupă sau subgrupă nu apare de două ori;
- sala are tipul, locurile și calculatoarele cerute;
- niciun profesor nu are ore într-o zi în care este indisponibil;
- nicio grupă sau subgrupă nu are mai mult de 4 perechi într-o zi (valoarea din Excel);
- două perechi ale aceleiași activități, pentru aceeași grupă, în aceeași zi, sunt consecutive și în aceeași sală (D06).

Separat, fără să respingă orarul: perechile de recuperat și ferestrele grupelor.

## 6. Ce nu intră

- Alegerea zilelor, a perechilor și a sălilor; solverul; criteriile de calitate (etapa 3).
- Alegerea zilelor de recuperare și adaptarea online (etapa 4, P19).
- Semestrul de primăvară, baza de date, paginile web și orice modificare în `src/engine/`.

## 7. Criterii de acceptare

1. Pe facultatea fictivă: 187 de activități dau **261 de serii**, cu 2797 de perechi în total: 173 săptămânale (18 dintre ele mai scurte) și 88 la două săptămâni.
2. Pentru fiecare activitate, suma perechilor din serii este egală cu totalul ei.
3. Toate cele șapte exemple din §2 sunt teste, la fel și cazurile de margine: o singură pereche, mai puține perechi decât săptămâni, perechi care se împart exact.
4. O serie completă pusă marți are 15 date și nicio recuperare; luni sau miercuri are 14 date și o recuperare. Cifrele din §3 (165 și 96) sunt reproduse de cod.
5. Un orar corect al facultății mici de test trece verificatorul; câte un orar greșit pentru fiecare regulă din §5 este respins, cu seria și data.
6. Două activități în același loc, una în săptămânile impare și una în cele pare, **nu** sunt conflict; una săptămânală și una impară **sunt**.
7. Două rulări dau fișiere identice.
8. Toate verificările existente trec neschimbate (`npm run verify`).

## 8. Pașii

1. Împărțirea în serii și datele concrete, cu testele lor.
2. Formatul versiunii 2 și citirea lui de pe disc.
3. Verificatorul și comanda lui.
4. Raportul, rularea pe facultatea fictivă, documentația și PR-ul.

## 9. De confirmat de autor

| # | Întrebarea | Propunerea |
|---|---|---|
| 1 | O disciplină cu mai puține perechi decât săptămâni (de exemplu 10 în 15) se termină mai devreme sau are pauze pe parcurs? | Se termină mai devreme |
| 2 | Cele 14 ore stau obligatoriu în săptămânile pare? | Nu: pare sau impare, cum iese orarul mai bun |
| 3 | Un laborator cu două perechi pe săptămână se ține în bloc sau în zile diferite? | Ambele sunt permise; în aceeași zi, doar consecutive și în aceeași sală |

## 10. Riscuri

| Riscul | Măsura |
|---|---|
| Verificatorul repetă o greșeală a planificatorului | Nu folosește cod comun cu planificatorul; lucrează pe date concrete |
| Regula de împărțire nu se potrivește cu practica facultății | Este într-o singură funcție, cu exemplele din §2 ca teste |
| Seriile mai scurte lasă locuri goale la sfârșitul semestrului | Sunt doar 18; locurile rămân utile pentru recuperări |
