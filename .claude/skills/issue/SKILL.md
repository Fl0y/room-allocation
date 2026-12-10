---
name: issue
description: Deschide un GitHub Issue în RoomAllocation (sarcină, bug sau idee) cu structura și etichetele proiectului (D51). Folosește-l când autorul cere un issue nou sau când, în timpul unei sarcini autorizate, apare o problemă din afara ei care nu se rezolvă pe loc.
argument-hint: "<descrierea pe scurt>"
---

# /issue — un issue nou (D51)

Cerere: $ARGUMENTS

## 1. Când se deschide
- La cererea autorului; sau, în timpul unei sarcini autorizate, pentru o problemă din afara ei (nu se rezolvă pe loc). În afara unei sarcini autorizate, fără cererea autorului: propune textul și întreabă.
- Verifică să nu existe deja: `gh issue list --state open --search "<cuvinte cheie>"`. Dacă există, propune un comentariu pe cel existent, nu un duplicat.
- Nu e un issue: o decizie (se propune autorului pentru `decisions.md`), o etapă întreagă (în `plan.md`, cu specificația în `info_pack/specs/`).

## 2. Textul
- Titlul: scurt, în română, ce trebuie făcut sau ce e greșit („Capacitatea sălii verificată și de baza de date”).
- Corpul urmează formularul din `.github/ISSUE_TEMPLATE/` (`task.yml`, `bug.yml` sau `idea.yml`):
  - **sarcină:** Context · Ce se face și ce nu intră · Criterii de acceptare (listă `- [ ]`, verificabile) · Decizii legate;
  - **bug:** Ce se întâmplă și ce era de așteptat · Pașii de reproducere (comanda, seed-ul, commit-ul) · Ieșirea;
  - **idee:** Ideea · De ce ar conta (fără cifre nemăsurate).
- Trimite la fișiere și decizii (`src/db/…`, D41), nu copia conținutul lor.
- **Repository public (D34):** fără date reale, pseudonime, conținut sau căi din `Claude outputs/personal/`, nume de persoane reale. Hook-ul blochează căile cunoscute, dar verificarea e a ta.

## 3. Etichetele (în engleză)
- un tip: `task`, `bug`, `idea`, `docs` sau `research`;
- o zonă, dacă e clară: `engine`, `db`, `ui`, `data`, `ai-workflow`;
- întotdeauna `needs-triage` când issue-ul îl deschide agentul; triajul îl face autorul.
- Milestone doar dacă issue-ul ține evident de o etapă existentă (`gh api repos/{owner}/{repo}/milestones --jq '.[].title'`).

## 4. Crearea
1. Scrie corpul într-un fișier din scratchpad.
2. `gh issue create --title "…" --body-file <fișier> --label task,engine,needs-triage [--milestone "…"]`.
3. Raportează numărul și linkul; în raportul final al sarcinii, listează toate issue-urile deschise în sesiune.

Nu închide, nu șterge și nu reetichetează issue-uri fără cererea autorului.
