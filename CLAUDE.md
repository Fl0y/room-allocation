@AGENTS.md

# Claude Code în RoomAllocation

Regulile comune sunt în `AGENTS.md`, importat mai sus (D50); aici e doar ce ține de Claude Code. Răspunde în română.

## Mediul (D44)

- Claude Code rulează direct în acest folder, pe Mac-ul autorului (macOS, Apple Silicon): rulează singur testele, build-ul și Docker (`npm run verify`, `docker compose`). Verifică mediul înainte de a presupune (Node 24, Docker Desktop pornit pentru baza de date).
- La pornirea sesiunii, hook-ul `SessionStart` (`.claude/hooks/session-context.ts`) adaugă în context ramura, modificările necomise, PR-urile și issue-urile deschise și pasul următor din `handoff.md`. Nu înlocuiește citirea documentelor din `docs-guide.md` §1.
- Hook-ul `.claude/hooks/guard.ts` blochează încălcările regulilor Git (D47), accesul la datele reale originale și căile documentelor personale în textele publice (D52). O blocare nu se ocolește: se schimbă abordarea sau se întreabă autorul.
- `Claude outputs/personal/`: documentele de uz personal ale autorului. Claude le citește și creează fișiere acolo doar la cererea autorului; folderul nu intră în Git, iar conținutul lui nu ajunge în issues, PR-uri, commit-uri sau documentele din Git (D53).

## Skill-urile proiectului (`.claude/skills/`)

| Skill | Când |
|---|---|
| `/incepe <#issue sau etapa>` | Începutul unei sarcini: ramura, contextul, confirmat vs. propus, planul; se oprește până la autorizare |
| `/issue <descriere>` | Un issue nou, cu structura și etichetele proiectului |
| `/verifica` | Verificarea completă, înainte de orice PR |
| `/inchide-etapa` | Documentele de încheiere, commit-ul, push-ul și PR-ul |
| `/sesiune-tematica <tema>` | O sesiune tematică (doar la cererea autorului) |
| `/rezultate` | Experimentele și actualizarea `results.md` |

## Modelele și sub-agenții

Regulile folosesc trei niveluri; la apariția modelelor noi se schimbă doar coloana „Model”. Modelul sesiunii îl alege autorul (`/model`); agentul principal alege modelul sub-agenților după tabel.

| Nivel | Model | Când |
|---|---|---|
| **Greu** | Claude Opus 5.5 | Planificarea etapelor și propunerile de decizii; orice modificare a algoritmului (`src/engine/allocate.ts`, `repair.ts`, `score.ts`, `checker.ts`, `units.ts`); back-end-ul cu integritate și concurență, modelul de date; depanarea dificilă (motor vs. oracol, teste nedeterministe); literatura, interpretarea rezultatelor, materialele pentru coordonator; code review pe motor și back-end |
| **Mediu** | Claude Sonnet 5.5 | Sarcinile din `plan.md` cu criterii clare care nu ating motorul (interfață, API, rapoarte, scripturi, generator, simulator); teste pentru cod existent, refactorizări locale; documentele de încheiere; code review pe interfață, scripturi și teste |
| **Ușor** | Claude Haiku 5.5 | Căutări și inventare, rezumate de fișiere, rularea comenzilor și raportarea fără corecturi, formatare, extragerea datelor; **nu ia decizii, nu modifică motorul sau `decisions.md`** |

Escaladarea (regula din `AGENTS.md`) merge de la un nivel la cel superior, apoi la autor.
