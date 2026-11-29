# Wie Ibis Studio gebaut ist

## Das Bild im Kopf

Ibis Studio ist wie ein Restaurant:

- **Die Oberfläche** (`src/renderer`) ist der Gastraum. Dort sitzt du, siehst die Karte und bestellst.
- **Die Brücke** (`src/preload`) ist die Durchreiche zur Küche. Nur was dort durchpasst, kommt in die Küche.
- **Der Maschinenraum** (`src/main`) ist die Küche. Dort wird gespeichert, geprüft und gekocht.
- **Claude Code** ist eine Spezial-Köchin. Die Küche ruft sie für besondere Aufträge, zum Beispiel «Lies dieses Foto und mach Übungen daraus».
- **Der Ordner `~/.ibis-studio`** ist die Vorratskammer. Dort liegt alles als Dateien.

```
 Oberfläche (React)         Brücke (preload)         Maschinenraum (Electron main)        Claude Code
 ┌──────────────────┐      ┌──────────────┐       ┌───────────────────────────────┐     ┌──────────────┐
 │ Seiten, Fenster  │ ───▶ │ window.ibis  │ ───▶  │ prüft, speichert, Eltern-     │ ──▶ │ liest Fotos, │
 │ Üben, Lernplan … │ ◀─── │ (nur diese   │ ◀───  │ Schloss, startet Claude-Jobs  │ ◀── │ macht Übungen│
 └──────────────────┘      │  Funktionen) │       └───────────────┬───────────────┘     │ antwortet    │
                           └──────────────┘                       ▼                     └──────────────┘
                                                      ~/.ibis-studio/kids/<id>/*.json
```

## Ein Foto wird zur Übung

1. Auf der Seite **Material** ziehst du ein Foto hinein (`pages/Material.tsx`).
2. Die Oberfläche ruft `window.ibis.uploadMaterial(…)` auf. Die Brücke gibt das an den Maschinenraum weiter.
3. Der Maschinenraum prüft den Dateinamen, speichert das Foto in `material/` und startet `readMaterial` (`main/jobs.ts`).
4. `readMaterial` startet Claude Code mit einem festen Auftrag und dem Skill `skills/ibis-material`. Claude darf nur lesen (`Read`) und Skills benutzen.
5. Claude antwortet mit JSON. `clean()` und `cleanTask()` werfen alles weg, was nicht passt, zum Beispiel eine Auswahlaufgabe, bei der die richtige Antwort fehlt.
6. Das Ergebnis landet im **Eingang** (`inbox/`). Die Oberfläche bekommt die Nachricht «news» und lädt neu.
7. Ein Elternteil gibt mit dem Passwort frei (`decide`). Erst dann kommen Wörter und Übungen in `words.json` und `tasks.json`.
8. Auf der Seite **Üben** wählt `pickTasks` passende Übungen aus. `checkWord` und `checkNumber` prüfen die Antworten, `nextDifficulty` passt die Stufe an.

## Die Technologien

| Technologie | Wofür | Einfach erklärt |
|---|---|---|
| **Electron** | macht aus einer Webseite ein echtes Programm | Electron packt einen Browser (Chromium) und Node.js zusammen. So sieht die App aus wie eine Webseite, darf aber Dateien speichern und andere Programme starten. VS Code und Discord sind auch mit Electron gebaut. |
| **React** | baut die Oberfläche | Die Oberfläche besteht aus **Komponenten**: kleinen Bausteinen wie `<Sidebar>` oder `<Practice>`, die man zusammensteckt wie Lego. Ändern sich die Daten (der **State**), zeichnet React die betroffenen Teile von selbst neu. |
| **TypeScript** | JavaScript mit Typen | Man schreibt dazu, wie Daten aussehen, zum Beispiel «`stars` ist eine Zahl». Vertippt man sich, zeigt der Editor es rot an, bevor die App überhaupt läuft. |
| **Vite** | baut und startet die Oberfläche | Vite übersetzt TypeScript und JSX in normales JavaScript, das der Browser versteht. Beim Entwickeln lädt es Änderungen sofort neu (Hot Reload). |
| **electron-vite** | Vite für alle drei Teile | Ein Werkzeug baut Maschinenraum, Brücke und Oberfläche gleichzeitig und startet Electron. |
| **next-yak** | Styling | Man schreibt normales CSS direkt neben die Komponente: ``styled.button`…` ``. Beim Bauen macht next-yak daraus eine echte CSS-Datei, darum ist es schnell. Farben kommen aus den **Design-Tokens** (`theme/tokens.css`), genau wie im DM-Tool. |
| **Claude Code** | das «Gehirn» für schwierige Jobs | Die App startet `claude -p` mit einem festen Auftrag und eng begrenzten Werkzeugen. Claude liest Fotos, macht Übungen, zeichnet Avatare und beantwortet Fragen. |
| **Skills** | Anleitungen für Claude | Ein Skill ist eine Anleitung in Markdown (`skills/ibis-material/SKILL.md`). Claude liest sie, wenn es Material verarbeitet, so wie man vor dem Kochen ein Rezept liest. |
| **Node Test Runner** | automatische Tests | `npm test` prüft die Logik, zum Beispiel ob «la soeur» als richtig gilt oder ob der Lernplan das Tageslimit einhält. |

## Sicherheit

- **Getrennte Welten:** Die Oberfläche läuft mit `contextIsolation` und `sandbox`. Sie kann nur die Funktionen in `window.ibis` aufrufen.
- **Alles wird geprüft:** Der Maschinenraum prüft IDs, Dateinamen und Bilder. Ein SVG von Claude wird mit `safeSvg` geprüft (keine Skripte, keine Links) und nur als `<img>` angezeigt.
- **Eltern-Schloss:**
  - Das Passwort wird nur als **Hash** gespeichert (`scrypt`). Das ist ein Fingerabdruck, aus dem man das Passwort nicht zurückrechnen kann.
  - Kinder anlegen und Inhalte freigeben geht nur nach dem Passwort.
  - Nach dem Entsperren bleibt das Schloss 15 Minuten offen.
- **Claude mit Leine:** Jeder Auftrag hat einen festen System-Prompt, wenige Werkzeuge und den Ordner des Kindes als Arbeitsort. Der Chat-Auftrag verbietet, Lösungen zu verraten oder nach privaten Angaben zu fragen.
- **Content Security Policy:** In der fertigen App darf die Seite nur eigenen Code laden.
