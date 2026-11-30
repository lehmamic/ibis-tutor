# Ibis Studio

Eine Lern-App für Kinder, die Levin mitbaut. Sie hilft beim Planen von Prüfungen und Hausaufgaben, beim Üben in kurzen Einheiten und beim Lernen von Lerntechniken. Claude Code steckt hinter allem: In «Mit Ibis üben» führt es durch die ganze Übung, wählt die Aufgaben, gibt Tipps und passt die Stufe an. Daneben liest es fotografierte Heftseiten, macht daraus Übungen und beantwortet Fragen im Mini-Chat «Frag Ibis».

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
```

Für die Claude-Funktionen muss [Claude Code](https://claude.com/claude-code) installiert und angemeldet sein (`claude` im Terminal). Ohne Claude Code funktioniert alles andere weiterhin.

Die Daten liegen in `~/.ibis-studio`, pro Kind ein Ordner. Zum Ausprobieren mit einem anderen Ordner: `IBIS_HOME=/tmp/ibis-test npm run dev`.

## Aufbau

| Ordner | Was drin ist |
|---|---|
| `src/main/` | **Maschinenraum** (Electron-Hauptprozess): Fenster, Dateien speichern, Eltern-Passwort, Claude Code starten, MCP-Server für «Mit Ibis üben» (`tutor/`) |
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
