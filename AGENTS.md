# Ibis Tutor

Lern-App für Kinder (Levin, 11, baut mit). Sie folgt dem Magpie-Prinzip: Dateien in `~/.ibis-tutor` sind das System of Record, die Bedienung läuft über gezielte Oberflächen, und der Chat ist nur Support. Claude Code (Ibis) begleitet alles wie ein Nachhilfelehrer: Lernziele, Lernplan, Übungen, Arbeitsblätter. Es sitzt in einer Spalte auf jeder Seite und steuert die Oberfläche über den MCP-Server `ibis` im Hauptprozess (`src/main/ibis/`). Die Arbeit ist in kurze Gespräche geschnitten (talk, practice, Jobs); das Gedächtnis liegt in Dateien (Plan, Lernjournal, Ereignisse). Siehe `README.md` und `docs/architektur.md`.

- Stack: Electron + React + TypeScript (strict) + electron-vite + next-yak.
- Architektur: Die Entscheide stehen als ADRs in `docs/adr/`. Sie gelten und werden nicht neu verhandelt; wer etwas ändern will, schreibt ein neues ADR, das das alte ablöst.
  - `src/main` hat vier Schichten als Ordner: `domain` (Aggregate, Regeln, Domain Events, kein IO), `application` (`<aggregat>/commands|queries/<UseCase>`, `abstractions`, `behaviors`), `infrastructure` (Dateien, Claude, PDF, Updates), `presentation` (IPC, MCP, Composition Root). Abhängigkeiten zeigen nur nach innen (ADR 001).
  - IPC-Kanäle und MCP-Tools schicken nur Commands oder Queries an den Mediator; Validierung, Elternrechte, Sperren, Speichern und Events machen die Behaviors (ADR 002, ADR 003).
  - Kein Rust und keine nativen Module ohne neues ADR (ADR 004).
  - Das ist das Zielbild. Bestehender Code zieht schrittweise um (CA 4–8). Sobald Mediator und Schichtordner stehen (CA 4/5), entstehen neue Use Cases nur noch dort. Bis dahin gelten die bestehenden Wege (siehe Claude-Integration).
- Code, Bezeichner, Kommentare, MCP-Tools (Namen, Beschreibungen, Parameter) und Anweisungen an Claude (System-Prompts, Skills) auf Englisch, einfach formuliert (Levin liest mit). Texte in der App und alles, was das Kind von Claude liest, auf Deutsch (Schweizer Schreibweise, ss).
- Claude-Integration:
  - Die Skills liegen im Plugin `claude-plugin/` (`ibis:companion`, `ibis:practice-session`, `ibis:material`, `ibis:worksheet-check`, `ibis:teach`, `ibis:solve-math-rigorously`) und gehen mit `--plugin-dir` an jeden Claude-Aufruf. `teach` und `solve-math-rigorously` sind fremde Skills: Sie kommen mit `npx skills add` nach `.agents/skills/` (Quellen in `skills-lock.json`), werden mit `npx skills update -p -y` aktualisiert und nie von Hand geändert. Was Ibis anders braucht, macht `src/main/plugin.ts` beim Kopieren (siehe `claude-plugin/VENDORED.md`).
  - Jeder Claude-Aufruf läuft mit `--setting-sources project` und `--strict-mcp-config`: keine Skills, Plugins, Hooks, MCP-Server oder `CLAUDE.md` vom Rechner.
  - `Bash` bekommt Claude nur für die Python-Skripte der Skills und nur in der Sandbox von Claude Code (kein Internet, schreiben nur in einem Rechen-Ordner im Temp-Ordner, lesen nur, was auf der Liste steht), siehe `src/main/mathShell.ts`. Nie `Bash` ohne diese Regeln freigeben.
  - Claude bestimmt den Ablauf, aber der Hauptprozess prüft die Antworten (`src/shared/check.ts`), zeigt Lösungen erst nach der Aufgabe und nimmt nur freigegebene Aufgaben oder geprüfte Varianten davon (`cleanTask`).
  - Bis zum Umzug (ADR 002): Neue MCP-Tools gehören in `src/main/ibis/talkTools.ts` oder `practiceTools.ts`, mit einem Test in `test/talk.test.ts` oder `test/practice.test.ts`.
  - Was das Kind von Hand tut, wird ein Ereignis, damit Ibis es erfährt (bis zum Umzug mit `pushEvent`, danach als Domain Event, ADR 003). Pläne von Ibis prüft `src/shared/plan.ts`.
  - Hintergrund-Jobs und laufende Übungen müssen einen Absturz überstehen (Job-Datei vor dem Start, `tutor/current.json`).
  - Live-Test gegen das echte Claude Code: `node scripts/live-ibis.ts` (nicht Teil von `npm test`).
- Datenordner `~/.ibis-tutor` (bis 1.0.0-alpha.2 `~/.ibis-studio`): Jede Änderung an Dateistruktur oder Dateiformaten wird beim App-Start automatisch migriert. Ibis darf nie abstürzen oder Fehler zeigen, weil der Ordner von einer älteren Version stammt.
  - Der Ordner trägt eine Formatversion in `~/.ibis-tutor/version.json`. Die Migrationen liegen in `src/main/migrations/` (Liste `MIGRATIONS`). Jede Migration hebt genau eine Version an (v1 → v2, v2 → v3 …), läuft der Reihe nach vor dem Öffnen des Fensters und darf nie verändert werden, sobald sie ausgeliefert ist.
  - `migrate` wirft nie, Fehler landen im Bericht. Ein neuer Ordner startet im neusten Format (keine Migrationen).
  - Eine Migration macht vorher eine Sicherung und lässt sich gefahrlos zweimal ausführen. Jede bekommt einen Test mit einem Ordner im alten Format.
  - Neue Felder sind optional oder bekommen beim Lesen einen Standardwert. Unbekannte oder kaputte Dateien führen zu einem leeren Standardwert, nie zu einem Absturz.
- Styles stehen in `*.styled.tsx` oder in `styled`-Blöcken, Farben und Abstände nur über die Tokens in `src/renderer/src/theme/tokens.css` (drei Schichten: Primitive, Semantik, Komponenten; siehe `docs/design-system.md`).
- Keine Emojis als Icons: Icons nur aus `lucide-react` über `src/renderer/src/components/Icon.tsx`. Emojis sind nur als Inhalt erlaubt (z.B. Profilbild).
- Kein vorbefüllter Inhalt und keine Lehrmittel im Code (keine Wörter, Aufgaben, Buchnamen oder Figuren). Inhalte kommen nur über Material-Upload → Claude → Freigabe durch die Eltern.
- Sicherheit:
  - Die Oberfläche darf nur über `window.ibis` (preload) mit dem Hauptprozess reden.
  - Der Hauptprozess prüft alle Eingaben (IDs, Dateinamen, Avatare, SVG von Claude).
  - Eltern-Aktionen (Kind anlegen, Freigabe, Einstellungen) laufen nur nach dem Passwort (`parentsOnly`). Ausnahme: Modus «Erwachsene» in `settings.json`, dort ist alles offen.
  - Keine Geheimnisse ins Repository, keine privaten Angaben aus Heften in Code oder Tests.
- Version: Semver in `package.json` (`app.getVersion()`, in der Oberfläche `__APP_VERSION__`).
- Prüfen vor jedem Commit: `npm run typecheck`, `npm test` und `npm run build`. Der UI-Selbsttest mit `IBIS_SMOKE=bild.png IBIS_HOME=/tmp/x npx electron .` macht nach `npm run build` ein Bildschirmfoto (optional `IBIS_THEME=light|dark`, `IBIS_SMOKE_SIZE=1600x1000`, `IBIS_VIEW=plan`, `IBIS_SMOKE_JS=<skript>`, `IBIS_UPDATE_FAKE=9.9.0` für das Update-Fenster, `IBIS_CONFIG_DIR=/tmp/y`). Alle Umgebungsvariablen: README, «Updates».
- Commit-Nachrichten: ein Satz, klein geschrieben.
- Pull Requests nie im Teams-Kanal «Pull Requests» von Team 007 ankündigen: Ibis Tutor ist ein privates Projekt.
