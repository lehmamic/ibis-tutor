# Ibis Tutor

Eine Lern-App für Kinder, die Levin mitbaut. Sie hilft beim Planen von Prüfungen und Hausaufgaben, beim Üben in kurzen Einheiten und beim Lernen von Lerntechniken. Claude Code steckt hinter allem: Ibis sitzt rechts auf jeder Seite wie ein Nachhilfelehrer. Es plant mit dir Prüfungen und Themen, führt durch Übungen, macht Arbeitsblätter, prüft sie vom Foto und passt den Plan nach jedem Ergebnis an. Daneben liest es fotografierte Heftseiten oder getippte Themen und macht daraus Übungen.

Die App startet **leer**. Alle Inhalte kommen über die App selbst herein:

1. Die Eltern legen beim ersten Start ein Passwort und das erste Kind an.
2. Das Kind lädt Fotos aus dem Heft hoch.
3. Claude liest sie und schlägt Wörter und Übungen vor.
4. Die Eltern geben die Vorschläge frei.
5. Das Kind übt.

## Starten

```sh
npm install        # einmal: alle Bausteine herunterladen
npm run dev        # App zum Entwickeln starten (ändert sich sofort beim Speichern)
npm start          # fertige App bauen und starten
npm test           # automatische Tests der Logik
npm run typecheck  # TypeScript prüft alle Dateien
node scripts/live-ibis.ts  # spielt ein Kind gegen das echte Claude Code (dauert ca. 2 Minuten)
```

Für die Claude-Funktionen muss [Claude Code](https://claude.com/claude-code) installiert und angemeldet sein (`claude` im Terminal). Ohne Claude Code funktioniert alles andere weiterhin.

Beim Entwickeln läuft die App im Electron-Programm aus `node_modules`. Damit der Mac in der Menüleiste und bei Cmd-Tab «Ibis Tutor» mit unserem Icon zeigt statt «Electron», benennt `scripts/dev-app-name.ts` dieses Programm nach jedem `npm install` um und signiert es neu (nur auf dem Mac, nur in `node_modules`).

Die Daten liegen in `~/.ibis-tutor`, pro Kind ein Ordner. Zum Ausprobieren mit einem anderen Ordner: `IBIS_HOME=/tmp/ibis-test npm run dev`.

## Version und Migrationen

Die App-Version steht in `package.json` und folgt [Semantic Versioning](https://semver.org) (zurzeit `1.0.0-alpha.3`). Die Eltern sehen sie im Elternbereich unter «Daten». Hochzählen: `npm version prerelease --preid alpha --no-git-tag-version` (oder `patch`, `minor`, `major`).

Ändert sich der Aufbau des Datenordners, bringt eine Migration ältere Ordner beim Start auf den neuen Stand (`src/main/migrations/`):

- `version.json` im Datenordner merkt sich das Format (`format`), die letzte App-Version (`app`) und welche Migrationen gelaufen sind.
- Beim Start laufen alle Migrationen, deren Nummer grösser ist als `format`, der Reihe nach, bevor das Fenster aufgeht. Vorher kommt eine Kopie des Ordners nach `backups/` (die fünf neusten bleiben).
- Schlägt eine Migration fehl, hört die Reihe dort auf, die App startet trotzdem, und beim nächsten Start versucht sie es nochmals.
- Neue Migration: Datei `NNN-was-sie-macht.ts` mit der nächsten Nummer, hinten in `MIGRATIONS` eintragen, Test mit einem Ordner im alten Format in `test/migrations.test.ts`. Ausgelieferte Migrationen ändert man nie.

| Format | Migration | seit |
|---|---|---|
| v1 | Datenordner von `~/.ibis-studio` nach `~/.ibis-tutor` verschieben | 1.0.0-alpha.3 |

## Aufbau

| Ordner | Was drin ist |
|---|---|
| `src/main/` | **Maschinenraum** (Electron-Hauptprozess): Fenster, Dateien speichern, Eltern-Passwort, Claude Code starten, Ibis: Gespräche und MCP-Server (`ibis/`), Lernziele und Plan, Arbeitsblätter |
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
