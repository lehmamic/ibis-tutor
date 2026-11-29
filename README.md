# Ibis Studio

Eine Lern-App für Levin, die er mitbaut: Er plant seine Prüfungen selbst, übt in kurzen Einheiten und lernt dabei Lerntechniken. Claude Code ist direkt eingebunden und arbeitet im Hintergrund, z.B. beim Auswerten von Fotos, beim Einlesen einer neuen Unité oder beim Erstellen von Arbeitsblättern. Die Bedienung läuft über gezielte Oberflächen. Der Chat ist nur Support.

Vorbild ist Magpie: ein Ordner voller Dateien als System of Record, darüber eine App, darunter Claude Code mit Skills und einem eigenen MCP-Server.

## Ausgangslage

Ibis Studio löst die «Lernstation» ab, ein claude.ai-Artifact aus dem Magpie-Projekt *tutor*. Sie lief vom 27. November 2026 an mit:

- **Mathe:** Dezimalzahlen
- **Französisch:** *dis donc!* Unité 2, mit Lernkartei und Hörverstehen
- **Organisation:** Prüfungen mit Lernplan, Lerntricks, Verlauf mit Stolpersteinen
- **Papier:** Arbeitsblätter zum Ausdrucken

| Pfad | Inhalt |
|---|---|
| `docs/vorgeschichte-lernstation.md` | Technische Doku der Lernstation: Datenmodell, Aufgaben-Architektur, Fehlerdiagnose, Lernkartei, Audio, Arbeitsblatt-Design, Einsatz der Skills `teach` und `solve-math-rigorously`, Ausblick (Abschnitt 10) |
| `reference/lernstation/` | Quellcode der Lernstation und der Generatoren als Vorlage. Nicht Teil der App, wird schrittweise übernommen. |

## Prototyp

`prototype/index.html` ist ein klickbarer Web-Prototyp aus dem Brainstorming (`docs/brainstorming.md`). Einfach im Browser öffnen, er braucht keinen Server. Die Daten sind Beispiele, und Ibis antwortet mit vorbereiteten Texten.

Ansichten:

- Übersicht: heute dran, Termine, Woche, Stand
- Lernplan: automatisch verteilt, mit Tageslimit und freien Tagen
- Termine
- Fächer: Stand, Stufen, Stolpersteine, Fach hinzufügen
- Üben: Schwierigkeitsstufen, «Ich verstehe es nicht»
- Material: hochladen, Ibis liest, Eingang für Papa
- Arbeitsblätter

Neu sind ein Eltern-Bereich mit Passwort (Kinder anlegen, Einstellungen, Freigaben) und grafische Übungen (Zahlenstrahl, Stammbaum). Solche Grafiken übernimmt Claude später aus den Arbeitsheften.

Dazu kommen der Chat «Frag Ibis», eigene Profile mit Nickname und Bild (Foto oder Avatar), das Wechseln zwischen Profilen (z.B. für Freunde) und Gamification (Sterne, Stufen, Tage am Stück).

## Grundsätze

- **Üben ohne KI:** Aufgaben, Lernkartei, Lernplan und Hören sind deterministischer Code. Sie laufen offline, schnell und ohne Kosten.
- **Claude für Jobs:** Claude Code übernimmt Jobs mit festem Auftrag und eng begrenzten Werkzeugen. Die Ergebnisse landen in einem Eingang, den Papa freigibt.
- **Daten als Dateien:** Markdown und JSON in einem Lern-Ordner, versioniert mit git.
- **Kindersicherheit und Datenschutz:**
  - Keine freien KI-Aufrufe aus Levins Oberflächen.
  - Private Angaben aus Heften (Adresse, Namen der Familie) kommen nie in Übungen.
  - API-Schlüssel und andere Geheimnisse gehören nie ins Repository.

## Nächste Schritte

1. Mit Levin die Oberflächen auf Papier skizzieren.
2. Electron-App aufsetzen (Entscheid im Brainstorming) und den Daten-Ordner `~/.ibis-studio` anlegen.
3. Die Üben-Oberfläche aus `reference/lernstation/` übernehmen.
4. Erster Claude-Job: «Wörterliste fotografieren → Lernkartei».
