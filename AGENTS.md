# Ibis Studio

Lern-App für Kinder (Levin, 11, baut mit). Sie folgt dem Magpie-Prinzip: Dateien in `~/.ibis-studio` sind das System of Record, die Bedienung läuft über gezielte Oberflächen, Claude Code erledigt im Hintergrund Jobs mit festem Auftrag, und der Chat ist nur Support. Siehe `README.md` und `docs/architektur.md`.

- Stack: Electron + React + TypeScript (strict) + electron-vite + next-yak. Den Aufbau gleich halten wie im DM-Tool (`~/Data/Repositories/DM-Tool/src/studio`).
- Code, Bezeichner und Kommentare auf Englisch, einfach formuliert (Levin liest mit). Texte in der App auf Deutsch (Schweizer Schreibweise, ss).
- Styles stehen in `*.styled.tsx` oder in `styled`-Blöcken, Farben und Abstände nur über die Tokens in `src/renderer/src/theme/tokens.css`.
- Kein vorbefüllter Inhalt und keine Lehrmittel im Code (keine Wörter, Aufgaben, Buchnamen oder Figuren). Inhalte kommen nur über Material-Upload → Claude → Freigabe durch die Eltern.
- Sicherheit:
  - Die Oberfläche darf nur über `window.ibis` (preload) mit dem Hauptprozess reden.
  - Der Hauptprozess prüft alle Eingaben (IDs, Dateinamen, Avatare, SVG von Claude).
  - Eltern-Aktionen (Kind anlegen, Freigabe) laufen nur nach dem Passwort.
  - Keine Geheimnisse ins Repository, keine privaten Angaben aus Heften in Code oder Tests.
- Prüfen vor jedem Commit: `npm run typecheck`, `npm test` und `npm run build`. Der UI-Selbsttest mit `IBIS_SMOKE=bild.png IBIS_HOME=/tmp/x npx electron .` macht nach `npm run build` ein Bildschirmfoto.
- Commit-Nachrichten: ein Satz, klein geschrieben.
