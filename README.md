# Ibis Tutor

Eine Lern-App für Kinder, die Levin mitbaut. Sie hilft beim Planen von Prüfungen und Hausaufgaben, beim Üben in kurzen Einheiten und beim Lernen von Lerntechniken. Claude Code steckt hinter allem: Ibis sitzt rechts auf jeder Seite wie ein Nachhilfelehrer. Es plant mit dir Prüfungen und Themen, führt durch Übungen, macht Arbeitsblätter, prüft sie vom Foto und passt den Plan nach jedem Ergebnis an. Daneben liest es fotografierte Heftseiten oder getippte Themen und macht daraus Übungen.

Die App startet **leer**. Alle Inhalte kommen über die App selbst herein:

1. Beim ersten Start fragt die App, ob Kinder oder Erwachsene mit ihr lernen. Für Kinder legen die Eltern ein Passwort und das erste Kind an, Erwachsene nur ihr Profil.
2. Das Kind lädt Fotos aus dem Heft hoch.
3. Claude liest sie und schlägt Wörter und Übungen vor.
4. Die Eltern geben die Vorschläge frei (Erwachsene brauchen keine Freigabe).
5. Das Kind übt.

## Starten

```sh
npm install        # einmal: alle Bausteine herunterladen
npm run dev        # App zum Entwickeln starten (ändert sich sofort beim Speichern)
npm start          # fertige App bauen und starten
npm run dist       # App packen: release/Ibis-Tutor-<version>-mac-universal.dmg (auf dem Mac)
npm test           # automatische Tests der Logik
npm run typecheck  # TypeScript prüft alle Dateien
node scripts/live-ibis.ts  # spielt ein Kind gegen das echte Claude Code (dauert ca. 2 Minuten)
```

Für die Claude-Funktionen muss [Claude Code](https://claude.com/claude-code) installiert und angemeldet sein (`claude` im Terminal). Ohne Claude Code funktioniert alles andere weiterhin.

Beim Entwickeln läuft die App im Electron-Programm aus `node_modules`. Damit der Mac in der Menüleiste und bei Cmd-Tab «Ibis Tutor» mit unserem Icon zeigt statt «Electron», benennt `scripts/dev-app-name.ts` dieses Programm nach jedem `npm install` um und signiert es neu (nur auf dem Mac, nur in `node_modules`).

Die Daten liegen in `~/.ibis-tutor`, pro Kind ein Ordner. Die Eltern können in den Einstellungen einen anderen Ordner wählen. Die Wahl steht in `location.json` im Konfigurationsordner der App (macOS: `~/Library/Application Support/Ibis Tutor/`), siehe `src/main/location.ts`. Zum Ausprobieren mit einem anderen Ordner: `IBIS_HOME=/tmp/ibis-test npm run dev` (geht allem anderen vor).

## Eltern-Profil und Einstellungen

Die Eltern haben ein eigenes Profil. Man wählt es im Profil-Menü unten links wie ein Kind, dann fragt die App nach dem Passwort. Es hat eigene Tabs: **Kinder** (anlegen, bearbeiten, löschen), **Freigaben** (für alle Kinder), **Material**, **Fortschritt** und **Einstellungen**. Nach 15 Minuten ohne Eltern-Aktion schliesst es sich wieder.

In den Einstellungen:

- **Wer benutzt Ibis Tutor?** «Kinder» (Eltern-Profil mit Passwort) oder «Erwachsene». Erwachsene brauchen kein Passwort und keine Freigaben: Material ist sofort zum Üben bereit, und das Profil heisst «Einstellungen».
- **Claude-Modell** für alle Claude-Aufrufe (Sonnet, Opus, Haiku oder ein anderer Name). `IBIS_TUTOR_MODEL` geht vor.
- **Datenordner**: Die App kopiert die Daten in den neuen Ordner, prüft die Kopie und startet neu. Der alte Ordner bleibt als Sicherung liegen.
- **Darstellung**: hell, dunkel oder nach der Systemeinstellung.
- **Eltern-Passwort** ändern und die Version der App.

Die Einstellungen stehen in `settings.json` im Datenordner. Gelöschte Profile kommen nach `deleted/` im Datenordner.

## App bauen und veröffentlichen

`npm run dist` packt die App mit [electron-builder](https://www.electron.build) (Einstellungen in `electron-builder.yml`). Auf dem Mac entsteht ein `.dmg` für Apple Silicon und Intel: öffnen und «Ibis Tutor» auf den Ordner «Programme» ziehen.

Auf GitHub laufen zwei Workflows (`.github/workflows/`):

- **Build**: bei jedem Push auf `main` und bei jedem Pull Request. Prüft (`typecheck`, `test`) und packt die App. Das `.dmg` hängt am Lauf unter «Artifacts».
- **Release**: von Hand starten (Actions → Release → Run workflow). Nimmt die Version aus `package.json`, baut die App, setzt das Tag `v<version>` auf den Commit und veröffentlicht ein GitHub-Release mit dem `.dmg`. Versionen mit `-` (z.B. `1.0.0-alpha.4`) werden als Pre-Release markiert. Vorher die Version hochzählen, sonst bricht der Workflow ab, weil das Tag schon existiert.

Windows kommt später dazu: `electron-builder.yml` hat schon einen `win`-Teil, im Build-Workflow muss nur der Windows-Eintrag in der Matrix aktiviert werden.

Die App ist noch nicht mit einem Apple-Zertifikat signiert, nur ad hoc. Beim ersten Öffnen sagt macOS deshalb, die App könne nicht überprüft werden. Dann: Systemeinstellungen → Datenschutz & Sicherheit → «Dennoch öffnen». Oder im Terminal: `xattr -dr com.apple.quarantine "/Applications/Ibis Tutor.app"`.

Aus dem Finder gestartet, kennt eine App den `PATH` aus dem Terminal nicht. Damit sie `claude` trotzdem findet, holt `src/main/shellPath.ts` beim Start den `PATH` der Login-Shell und ergänzt die üblichen Ordner (`~/.local/bin`, Homebrew).

## Version und Migrationen

Die App-Version steht in `package.json` und folgt [Semantic Versioning](https://semver.org) (zurzeit `1.0.0-alpha.4`). Die Eltern sehen sie im Eltern-Profil unter «Einstellungen». Hochzählen: `npm version prerelease --preid alpha --no-git-tag-version` (oder `patch`, `minor`, `major`).

Ändert sich der Aufbau des Datenordners, bringt eine Migration ältere Ordner beim Start auf den neuen Stand (`src/main/migrations/`):

- `version.json` im Datenordner merkt sich das Format (`format`), die letzte App-Version (`app`) und welche Migrationen gelaufen sind.
- Beim Start laufen alle Migrationen, deren Nummer grösser ist als `format`, der Reihe nach, bevor das Fenster aufgeht. Vorher kommt eine Kopie des Ordners nach `backups/` (die fünf neusten bleiben).
- Schlägt eine Migration fehl, hört die Reihe dort auf, die App startet trotzdem, und beim nächsten Start versucht sie es nochmals.
- Neue Migration: Datei `NNN-was-sie-macht.ts` mit der nächsten Nummer, hinten in `MIGRATIONS` eintragen, Test mit einem Ordner im alten Format in `test/migrations.test.ts`. Ausgelieferte Migrationen ändert man nie.

| Format | Migration | seit |
|---|---|---|
| v1 | Datenordner von `~/.ibis-studio` nach `~/.ibis-tutor` verschieben | 1.0.0-alpha.3 |
| v2 | `settings.json` mit Modus «Kinder» für Ordner, die schon Kinder oder ein Passwort haben | 1.0.0-alpha.4 |

## Aufbau

| Ordner | Was drin ist |
|---|---|
| `src/main/` | **Maschinenraum** (Electron-Hauptprozess): Fenster, Dateien speichern, Eltern-Passwort, Einstellungen und Datenordner, Claude Code starten, Ibis: Gespräche und MCP-Server (`ibis/`), Lernziele und Plan, Arbeitsblätter |
| `src/preload/` | **Brücke**: die einzigen Funktionen, die die Oberfläche aufrufen darf |
| `src/renderer/` | **Oberfläche** in React: Seiten (`pages/`), Fenster (`dialogs/`), Bausteine (`components/`), Logik (`lib/`), Design-Tokens (`theme/`) |
| `src/shared/types.ts` | Wie die Daten aussehen (TypeScript-Typen), für alle drei Teile |
| `claude-plugin/` | Skills für Claude Code (Material lesen, Übung führen, unterrichten, Mathe prüfen) |
| `test/` | Automatische Tests |
| `docs/` | Brainstorming, Architektur, Vorgeschichte |
| `prototype/` | Der erste klickbare Prototyp (nur zum Anschauen) |
| `reference/lernstation/` | Code der alten Lernstation als Vorlage |

Mehr dazu in [`docs/architektur.md`](docs/architektur.md).

## Technologien

Electron · React · TypeScript · Vite (mit electron-vite) · next-yak (Styling, wie im DM-Tool) · Claude Code
