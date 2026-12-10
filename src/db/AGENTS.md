# Reguli pentru `src/db/` — baza de date și serviciul tranzacțional

Se adaugă la `AGENTS.md` din rădăcină (D50), fără să-l repete. Rolul fiecărui fișier: `info_pack/docs/project-map.md` §2; schema: `db/migrations/`; comenzile: `README.md`.

## Regulile folderului

- **O operație = o tranzacție**, în ordinea din `service.ts`: blocarea zilelor → idempotența → citirea stării → decizia motorului → scrierea diferenței → COMMIT. Totul sau nimic; nicio stare intermediară vizibilă.
- **Blocarea pe zi (D41):** `pg_advisory_xact_lock` pe `ra:day:<data>`, luată înainte de citirea stării; o operație pe mai multe zile le blochează în ordine sortată (fără deadlock). O operație nouă folosește aceeași blocare, nu alta.
- **Deciziile rămân în motor:** `src/db/` citește starea, apelează `src/engine/` neschimbat și scrie rezultatul; nu decide singur săli sau perechi. `store.ts` face doar conversia rând ↔ obiect.
- **Constrângerile de excludere** din `001_schema.sql` (sală, profesor, unitate atomică × zi × perechi) sunt a doua linie de apărare: nu se slăbesc și nu se ocolesc. Idempotența: aceeași cheie → aceeași decizie, fără a doua rezervare (D41).
- **Migrațiile:** o migrație aplicată nu se mai modifică; o schimbare de schemă este un fișier nou `db/migrations/NNN_….sql`. O schimbare a modelului de date se discută întâi cu autorul (`AGENTS.md`, escaladarea).
- Datele reale nu se încarcă în baza de test; testele folosesc scenariile și setul sintetic.

## Verificarea

- `npm run test:db` (cere Docker și `npm run db:up`): `tests/db/constraints.dbtest.ts` (baza refuză singură suprapunerile, iar scoaterea fiecărei constrângeri e detectată), `service.dbtest.ts` (aceleași decizii ca motorul, cereri simultane, idempotența, blocarea pe zi), `api.dbtest.ts`.
- Dacă Docker nu rulează, raportul spune explicit că `test:db` nu a rulat.

## Escaladarea

Back-end-ul cu integritate și concurență și modelul de date cer nivelul greu de model și o verificare independentă (`CLAUDE.md`, `AGENTS.md`). Un test de concurență care pică intermitent nu se „repară” prin reluări sau așteptări: te oprești și raportezi.
