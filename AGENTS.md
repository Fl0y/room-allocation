# RoomAllocation — reguli pentru agenți AI și contribuitori

Regulile permanente de lucru, valabile pentru orice agent AI (Claude Code, Codex, Copilot, Cursor etc.) și pentru orice contribuitor (formatul deschis AGENTS.md, D50). Claude Code le încarcă prin `CLAUDE.md`, care adaugă doar ce e specific lui Claude. Se răspunde și se scrie în română.

## Proiectul

Proiect academic. **Obiectivul principal (D54):** generarea orarului pentru întregul semestru din datele facultății și **adaptarea lui online**, cu cât mai puține modificări. Generarea nu este încă implementată; există partea de adaptare, **algoritmul de alocare a sălilor**, descris mai jos.

Profesorii cer săli (dată, pereche sau interval de perechi, grupe, tip de sală, echipamente); algoritmul alege sala (și, la interval, perechea), păstrează blocurile de perechi în aceeași sală, poate muta câteva rezervări existente și, când nu există o variantă fără conflicte, refuză motivat și propune alternative. Un panou afișează orarul (grupă, sală, dată, pereche, oră, profesor). Prioritatea este valoarea științifică a algoritmului (D14), căutată în primul rând în adaptare (D54). Nu intră în scop deplasarea între clădiri și preferințele personale ale profesorilor (D11, D12).

Sistemul V1 din jurul motorului: date în format intern, PostgreSQL în Docker, API și pagini Next.js, export .ics. Starea exactă: `info_pack/docs/handoff.md`.

Datele: setul sintetic se generează cu seed; datele reale ale facultății (partea 3B, D28, D32) stau doar în folderul extern `../room-allocation-data/` (D33), cu profesorii pseudonimizați.

## Citește înainte de lucru

Ordinea de citire, ce document se modifică și cum: **`info_pack/docs/docs-guide.md`** (singura sursă pentru aceste reguli). Minimul la începutul fiecărei sesiuni: `docs-guide.md` → `handoff.md` → `decisions.md` → primele 2–3 intrări din `journal.md`; restul doar după sarcină și doar secțiunile necesare. Comenzile: `README.md`; rolul fiecărui fișier: `info_pack/docs/project-map.md`.

## Mod de lucru

- Respectă instrucțiunile curente ale autorului. Distinge deciziile confirmate de propuneri; statutul fiecărei afirmații este în `decisions.md`, care prevalează asupra oricărui alt document. `concept.md` este o bază de discuție, nu un set de decizii.
- **Nu începe implementarea fără autorizarea explicită a autorului.** O sarcină nouă începe cu: înțelegerea sarcinii, confirmat vs. propus, doar întrebările care blochează, planul pe scurt. După autorizare, lucrează în pași verificabili, fără confirmare pentru fiecare alegere minoră; cere clarificări când se schimbă scopul, regulile importante sau sunt necesare costuri/publicare.
- Păstrează motorul de alocare (`src/engine/`) independent de interfață, HTTP și baza de date; o schimbare a lui nu trebuie să modifice deciziile verificate (cazurile 1–10, oracolul, determinismul) decât dacă autorul o cere.
- Integritatea înaintea interfeței: nicio suprapunere de sală, profesor, unitate atomică; tranzacții și blocarea pe zi (D41).
- Nu declara o funcție funcțională doar pentru că există o pagină sau un endpoint. Raportează separat ce s-a implementat, ce s-a verificat (cu ce comenzi) și ce limite rămân.
- Nu inventa rezultate experimentale și nu promite îmbunătățiri fără măsurători; orice cifră nouă provine dintr-o rulare reală și intră în `results.md` cu sursa. Nu afirma noutatea științifică înainte de analiza literaturii.
- Persoanele sunt fictive (pseudonime, D28). Datele reale, corespondența pseudonimelor și secretele nu intră în Git, în documente, în issues, în PR-uri sau în mesaje de commit. Repository-ul GitHub `Fl0y/room-allocation` este **public** (D34).

## Sarcinile: GitHub Issues (D51)

- **Issues** conțin sarcinile concrete, bug-urile, ideile și problemele apărute în timpul lucrului. Etapele și criteriile lor rămân în `plan.md`, deciziile și întrebările deschise în `decisions.md` (un issue nu decide nimic), starea curentă în `handoff.md`, care trimite la issues (`#n`) în loc să le copieze.
- Etichetele (în engleză): tipul — `bug`, `task`, `idea`, `docs`, `research`; zona — `engine`, `db`, `ui`, `data`, `ai-workflow`; triajul — `needs-triage`; la închiderea fără rezolvare — `duplicate`, `wontfix`. Etapele mari au câte un milestone.
- O problemă din afara sarcinii curente nu se rezolvă pe loc: în timpul unei sarcini autorizate, agentul deschide un issue cu eticheta `needs-triage` și îl listează în raportul final; în afara unei sarcini autorizate, issue-ul se deschide doar cu acordul autorului. Triajul (etichetele, prioritatea, închiderea fără rezolvare) îl face autorul.
- Pentru o sarcină mică, corpul issue-ului ține loc de specificație (context, criterii de acceptare, decizii legate); o etapă mare are specificația în `info_pack/specs/` și un issue care o urmărește.
- Ramura poartă numărul issue-ului (`fix/12-capacitate-bd`), iar descrierea PR-ului conține `Closes #12`, ca issue-ul să se închidă la merge.
- Issues, PR-urile și comentariile sunt **publice**: fără date reale, pseudonime, conținutul documentelor personale sau căi către ele.

## Git și PR-uri (D47)

- Fiecare sarcină pe o ramură proprie (`etapa/…`, `docs/…`, `fix/…`), creată din `main` actualizat; commit la fiecare pas verificat, push pe ramură, apoi PR după verificarea completă, cu: ce s-a implementat, ce s-a verificat (cu ce comenzi), ce limite rămân (șablonul din `.github/pull_request_template.md`).
- Merge-ul îl face doar autorul, prin „Rebase and merge” (singura variantă permisă pe GitHub). Agenții nu fac merge, commit sau push pe `main`, nu folosesc `push --force` și nu rescriu istoricul publicat. `main` e protejat: doar prin PR, cu CI-ul trecut.
- Mesajele de commit: tip scurt (`feat`, `fix`, `docs`, `test`, `chore`) și ce s-a schimbat, în română, fără semnături ale agentului (`Co-Authored-By`, „Generated with”).
- Când lucrează mai multe ramuri în paralel, doar ramura etapei principale modifică `handoff.md` și `journal.md`.

## Mediul și verificarea

- Node 24 (`.node-version`), Docker pentru PostgreSQL 18.7 (`npm run db:up`, 127.0.0.1:54320). Portul 3000 e folosit fie de `npm run dev`, fie de containerul `web`, nu de amândouă (`README.md`). Procesele pornite de agent se opresc la final.
- Verificarea completă: `npm run verify` (testele, tipurile, testele pe PostgreSQL, testele Playwright). Nicio sarcină nu se raportează ca verificată dacă o parte n-a putut rula; se spune explicit ce n-a rulat.
- Folderul de date `../room-allocation-data/` se folosește doar pentru `synthetic/` și `real/canonical/`; fișierele originale (`real/raw/`) și corespondența pseudonimelor nu se citesc.

## Sesiuni și delegare

- O sesiune coordonează o etapă sau o temă. Sesiunile nu își văd reciproc istoria: sursa unică de adevăr sunt documentele din `info_pack/docs/`. Deciziile noi se trec în `decisions.md`, progresul în `journal.md` și `handoff.md`, înainte de încheierea sesiunii.
- O sesiune tematică lucrează doar în tema ei; o decizie din afara temei sau o contradicție cu `decisions.md` se semnalează, nu se schimbă (`info_pack/docs/topic-discussions.md`).
- La un moment dat, un singur agent modifică același fișier. Sesiunile doar pentru întrebări nu modifică fișiere.
- **Sub-agenții** se folosesc doar când aduc un câștig real (căutări largi, verificări independente, sarcini paralele fără dependențe). Implicit doar citesc; scriu numai în fișierele indicate explicit. Primesc o sarcină completă (obiectivul, fișierele, criteriile de acceptare, ce nu au voie să facă). Nu modifică documentele de coordonare (`decisions.md`, `journal.md`, `handoff.md`, `plan.md`, `results.md`, `AGENTS.md`, `CLAUDE.md`, `docs-guide.md`) și nu fac commit, push, PR sau issues; acestea le face agentul principal, după ce verifică rezultatul lor.
- Lucrările critice (motorul, back-end-ul, rezultatele pentru lucrare) se verifică de un agent care nu le-a produs.
- **Escaladarea:** agentul se oprește și predă autorului (sau unui model mai puternic) când cerința e ambiguă sau contrazice `decisions.md`, când sarcina ajunge să atingă motorul sau modelul de date fără să fi fost prevăzut, când testele pică după 2 încercări de corectare sau când o soluție ar schimba un comportament verificat.

## Încheierea unei sarcini

Lista din `docs-guide.md` §4: intrare nouă în `journal.md` (sus), `handoff.md` rescris, `decisions.md` pentru schimbări de direcție, bife în `plan.md` doar pentru sarcinile verificate, cifrele noi în `results.md`, `project-map.md` și `README.md` dacă s-au schimbat fișierele sau comenzile; apoi commit, push și PR (D47).
