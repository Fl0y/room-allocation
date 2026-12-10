# Starea curentă — RoomAllocation

Fișierul descrie doar starea de acum; se rescrie la fiecare etapă încheiată (maximum o pagină). Istoricul este în `journal.md`, ordinea de citire în `docs-guide.md`, sarcinile concrete în GitHub Issues (D51).

## Ce există și ce e verificat

- **V0 și V1 încheiate**, cu excepția părții 3B (datele reale), care așteaptă datele de la decanat (#7). Componentele: motorul (`src/engine/`), formatul intern și setul sintetic, cererea cu interval, PostgreSQL 18.7 în Docker cu serviciul tranzacțional, aplicația Next.js (paginile profesorului, studenților, administratorului), exportul .ics. Detaliile: `README.md`, `project-map.md`; rezultatele: `results.md`.
- **Verificat pe Mac (10.12.2026, `npm run verify`):** `npm test` 174, `typecheck` fără erori, `test:db` 49, `test:e2e` 5; rulate și de CI pe fiecare PR.
- **Mediul de lucru cu AI, pașii 1–2 (D47–D53):** `AGENTS.md` (regulile comune) + `CLAUDE.md` (doar Claude Code); fluxul Git cu PR-uri, `main` protejat pe GitHub (doar „Rebase and merge”, CI obligatoriu, ramurile șterse automat); hook-urile `guard.ts` (garanții) și `session-context.ts` (starea la pornire); skill-urile `/incepe`, `/issue`, `/verifica`, `/inchide-etapa`, `/sesiune-tematica`, `/rezultate`; issues cu etichete în engleză și două milestone-uri. Regulile pe subfoldere (#2): `AGENTS.md` + `CLAUDE.md` în `src/engine/`, `src/db/`, `app/`, pe ramura `docs/2-agents-subfoldere`, în PR.

## Pasul următor

1. Autorul face merge PR-ului `docs/2-agents-subfoldere` („Rebase and merge”), după ce CI-ul trece.
2. Restul D48, din milestone-ul „Mediul de lucru cu AI”, fiecare pornit cu `/incepe <#n>`: #3 (rezumatul deciziilor active), #4 (`recenzent-motor`), #5 (specificațiile și ADR-urile), #6 (documente mai ușoare).
3. Apoi: 3B, când vin datele reale (#7), sau etapele de după V1 din `plan.md`, fiecare autorizată separat.

## De știut înainte de lucru

- Commit-urile, push-ul și PR-urile le face agentul, pe ramuri; merge-ul doar autorul (D47). `guard.ts` verifică ramura și din comanda însăși (`git switch -c x && git push` e permis), dar orice comandă shell care conține calea datelor originale e blocată: textele care o menționează se scriu cu editorul de fișiere.
- Problemele din afara sarcinii devin issues `needs-triage` (D51); triajul îl face autorul.
- `npm run dev` și containerul `web` folosesc același port 3000 (`README.md`).
- `test:e2e` cere Chromium 1243 (versiunea lui `@playwright/test` 1.63.0); dacă lipsește: `npx playwright install chromium`.

## Puncte deschise (neblocante)

- #8 — H4–H7 verificate și de baza de date?
- #9 — trecerea la PostgreSQL 19 (proiectul rămâne pe 18, P07, D27).
- #10 — reformularea prudentă a concept §4.2 (`literature.md` §2).
