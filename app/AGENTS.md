# Reguli pentru `app/` — aplicația Next.js

Se adaugă la `AGENTS.md` din rădăcină (D50), fără să-l repete. Rolul fiecărui fișier: `info_pack/docs/project-map.md` §2bis; tehnologia: D36; funcțiile: D38; paginile: D42.

## Regulile folderului

- **Rutele din `app/api/` sunt subțiri:** citesc cererea și apelează `src/api/handlers.ts`, care face validarea (Zod, `src/api/schemas.ts`) și apelează serviciul din `src/db/`. Logica nouă de API intră în `src/api/`, nu în rute; nicio pagină nu decide alocarea și nu scrie direct în baza de date.
- **Paginile (D42):** identificatorul cererii se generează la deschiderea formularului (dublul clic nu creează a doua rezervare); ruperea blocului doar cu acordul bifat (D20); strategia fixă, scor cu M = 2; roluri fără autentificare (D37).
- **Textele în română:** etichetele, mesajele de eroare (inclusiv cele Zod) și explicațiile motorului, afișate neschimbat. Etichetele comune sunt în `lib/client.ts`.
- **Aspectul:** CSS Modules (`ui.module.css`, `globals.css`), fără Tailwind și fără biblioteci de componente (D36); desktop, orarul studenților lizibil și pe telefon, accesibilitate de bază (etichete pentru câmpuri, roluri pe grupuri), de care depind și testele Playwright.
- Portul 3000 e folosit fie de `npm run dev`, fie de containerul `web` (`README.md`); procesele pornite se opresc la final.

## Verificarea

- `npm run test:e2e` (construiește aplicația și rulează `tests/e2e/flows.e2e.ts` în Chromium, pe o bază de test; cere Docker): fluxurile principale din D40. Un flux nou sau schimbat primește un test aici.
- API-ul se verifică în `tests/db/api.dbtest.ts` (`npm run test:db`), prin apelul direct al funcțiilor din `src/api/handlers.ts`.
- **Verificarea vizuală (D49)** o face agentul: capturi de ecran Playwright, analizate; autorul confirmă în browser doar schimbările importante de interfață și importurile externe (de exemplu .ics în Google Calendar).

## Escaladarea

O schimbare care cere o funcție nouă în motor sau o coloană nouă în baza de date iese din interfață: te oprești și o propui autorului (`AGENTS.md`).
