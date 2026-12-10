# Reguli pentru `src/engine/` — motorul de alocare

Se adaugă la `AGENTS.md` din rădăcină (D50), fără să-l repete. Rolul fiecărui fișier: `info_pack/docs/project-map.md` §2 și §6 (ordinea de citire pentru review); modelul și constrângerile: `concept.md` §3 și §5, cu `decisions.md` prevalând.

## Regulile folderului

- **Independența:** motorul nu importă nimic din `src/db/`, `src/api/`, `app/`, nici `pg`, `next`, `zod` sau `node:*`; primește date (`Instance`, `State`, `Request`) și întoarce decizii. Validarea intrării o face singur (`INVALID_REQUEST`), nu se bazează pe Zod.
- **Determinismul:** aceeași intrare → aceeași decizie și aceeași explicație, indiferent de ordinea sălilor, a rezervărilor sau a zilelor. Fără `Math.random` sau ceasul sistemului, iar rezultatul nu depinde de ordinea în care sosesc datele (de exemplu ordinea de inserare într-un `Map`); la egalitate departajarea e explicită (D18; perechea cea mai devreme, D41).
- **Comportamentul verificat nu se schimbă** fără cererea autorului: cazurile 1–10, oracolul și determinismul (`AGENTS.md`). Dacă o corectură ar schimba rezultatul unui caz, te oprești și întrebi.
- **Verificatorul rămâne independent:** `checker.ts` nu folosește căutarea din `allocate.ts`; o regulă nouă (H…) intră în ambele, pe căi separate.
- Mesajele explicațiilor sunt în română; ele ajung neschimbate în interfață și în rapoarte.

## Verificarea

- `npm test` rulează `tests/engine/`: `cases.test.ts` (cazurile 1–10 și exemplul pentru coordonator), `oracle.test.ts` (motor vs. oracolul exhaustiv din `tests/oracle/`, 2000 de instanțe pentru M = 0, 1, 2), `determinism.test.ts`, `checker.test.ts`, `interval.test.ts`, `units.test.ts`.
- Serviciul din `src/db/` folosește motorul neschimbat: după o modificare aici rulează și `npm run test:db` (aceleași decizii pe baza de date).
- O schimbare care mută cifre (simularea, săptămâna sintetică) se raportează prin `/rezultate`, nu se afirmă.

## Escaladarea

- Orice modificare a algoritmului (`allocate.ts`, `repair.ts`, `score.ts`, `checker.ts`, `units.ts`) cere nivelul greu de model și o verificare făcută de un agent care nu a produs-o (`AGENTS.md`, „Sesiuni și delegare”).
- Te oprești și predai autorului când motorul și oracolul nu se mai potrivesc, când un test devine nedeterminist sau când corectura ar schimba o decizie a unui caz.
