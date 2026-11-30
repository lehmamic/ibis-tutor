# Wie Ibis Studio gebaut ist

## Das Bild im Kopf

Ibis Studio ist wie ein Restaurant:

- **Die Oberfläche** (`src/renderer`) ist der Gastraum. Dort sitzt du, siehst die Karte und bestellst.
- **Die Brücke** (`src/preload`) ist die Durchreiche zur Küche. Nur was dort durchpasst, kommt in die Küche.
- **Der Maschinenraum** (`src/main`) ist die Küche. Dort wird gespeichert, geprüft und gekocht.
- **Claude Code** ist die Gastgeberin. Beim Üben («Mit Ibis üben») begleitet sie dich durch das ganze Essen: Sie entscheidet, was als Nächstes auf den Tisch kommt, und fragt nach, wie es geschmeckt hat. Dafür hat sie ein Bestell-Tablet, mit dem sie direkt in den Gastraum zeigen kann, was kommt: den **MCP-Server** `ibis`. Für besondere Aufträge geht sie auch in die Küche, zum Beispiel «Lies dieses Foto und mach Übungen daraus».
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
4. `readMaterial` startet Claude Code mit einem festen Auftrag und dem Skill `ibis:material`. Claude darf nur lesen (`Read`) und Skills benutzen.
5. Claude antwortet mit JSON. `clean()` und `cleanTask()` werfen alles weg, was nicht passt, zum Beispiel eine Auswahlaufgabe, bei der die richtige Antwort fehlt.
6. Das Ergebnis landet im **Eingang** (`inbox/`). Die Oberfläche bekommt die Nachricht «news» und lädt neu.
7. Ein Elternteil gibt mit dem Passwort frei (`decide`). Erst dann kommen Wörter und Übungen in `words.json` und `tasks.json`.
8. Auf der Seite **Üben** führt Ibis (Claude) durch die Übung, siehe unten. Ohne Claude wählt `pickTasks` passende Übungen aus, und `nextDifficulty` passt die Stufe an.

## Üben mit Ibis: Claude führt, die Oberfläche zeigt

Beim Üben ist Claude Code die ganze Zeit dabei. Die Oberfläche entscheidet nichts selbst, sie ist nur das Gesicht von Ibis.

```
 Oberfläche (Tutor.tsx)                Maschinenraum (src/main/tutor/)                     Claude Code
 ┌─────────────────────┐  Antwort,    ┌──────────────────────────────┐  «[app] Antwort    ┌──────────────────┐
 │ Ibis-Sprechblasen   │  Hilfe,      │ TutorSession                 │   falsch, Akzent»  │ Skill            │
 │ Aufgabe, Eingabe    │ ───────────▶ │  • prüft die Antwort selbst  │ ─────────────────▶ │ ibis:practice-   │
 │ Fortschritt, Sterne │  Frage       │  • merkt sich alles          │                    │ session          │
 │                     │ ◀─────────── │  • schickt die Ansicht       │ ◀───────────────── │ (+ teach, Mathe) │
 └─────────────────────┘  Ansicht     │ MCP-Server «ibis» (HTTP)     │  show_task, say,   └──────────────────┘
                                      └──────────────────────────────┘  finish_session …
```

1. «Mit Ibis üben» ruft `window.ibis.tutorStart(…)`. Der Maschinenraum startet Claude Code und lässt es offen, solange die Übung dauert (`startConversation` in `claude.ts`, Format «stream-json»).
2. Claude bekommt den Skill `ibis:practice-session` und nur die Werkzeuge des MCP-Servers `ibis`. Der Server läuft im Maschinenraum (`tutor/server.ts`), nur auf diesem Computer und nur mit einem geheimen Schlüssel pro Übung.
3. Claude ruft die Werkzeuge auf (`tutor/tools.ts`): `get_learner` (Profil, Fächer, Prüfungen, letzte Übungen), `list_tasks`, `list_due_words`, `show_task`, `show_variant`, `say`, `show_solution` und `finish_session`. Jeder Aufruf ändert sofort, was du siehst.
4. Du antwortest. Der Maschinenraum prüft die Antwort selbst (`checkWord`, `checkNumber`) und zeigt sofort «Richtig» oder «Noch nicht ganz». Dann sagt er Claude, was passiert ist. Claude antwortet mit einem Tipp oder der nächsten Aufgabe.
5. Claude darf nur freigegebene Aufgaben zeigen, oder **Varianten** davon (gleiche Art, neue Zahlen). Varianten prüft `cleanTask`, genau wie Übungen aus dem Material.
6. Am Schluss speichert `finish_session` die Übung wie jede andere (Sterne, Lernkartei, Stufe höchstens eine Stufe anders) und eine kurze Zusammenfassung für die Eltern.
7. Antwortet Claude nicht oder fehlt Claude Code, zeigt die Seite das an. Du kannst ohne Ibis weiterüben, und «Fertig für heute» speichert, was du schon gemacht hast.

### Die Skills

Die Skills liegen im Ordner `claude-plugin/` (ein Claude-Code-Plugin namens `ibis`). Beim Start kopiert die App sie nach `~/.ibis-studio/claude-plugin/` und gibt sie jedem Claude-Aufruf mit `--plugin-dir`. So muss auf dem Computer nichts installiert sein.

| Skill | Wofür |
|---|---|
| `ibis:material` | Fotos und PDFs lesen, Übungen daraus machen |
| `ibis:practice-session` | eine Übung führen: Ablauf, Werkzeuge, Regeln |
| `ibis:teach` | wie man gut lernt: abrufen statt nachlesen, verteilt üben, gerade genug schwierig |
| `ibis:solve-math-rigorously` | Mathe lösen und prüfen, kindgerecht erklären, den ersten Fehler finden |

`teach` und `solve-math-rigorously` haben andere Leute geschrieben (MIT-Lizenz). Woher sie kommen und was wir geändert haben, steht in `claude-plugin/VENDORED.md`.

## Die Technologien

| Technologie | Wofür | Einfach erklärt |
|---|---|---|
| **Electron** | macht aus einer Webseite ein echtes Programm | Electron packt einen Browser (Chromium) und Node.js zusammen. So sieht die App aus wie eine Webseite, darf aber Dateien speichern und andere Programme starten. VS Code und Discord sind auch mit Electron gebaut. |
| **React** | baut die Oberfläche | Die Oberfläche besteht aus **Komponenten**: kleinen Bausteinen wie `<Sidebar>` oder `<Practice>`, die man zusammensteckt wie Lego. Ändern sich die Daten (der **State**), zeichnet React die betroffenen Teile von selbst neu. |
| **TypeScript** | JavaScript mit Typen | Man schreibt dazu, wie Daten aussehen, zum Beispiel «`stars` ist eine Zahl». Vertippt man sich, zeigt der Editor es rot an, bevor die App überhaupt läuft. |
| **Vite** | baut und startet die Oberfläche | Vite übersetzt TypeScript und JSX in normales JavaScript, das der Browser versteht. Beim Entwickeln lädt es Änderungen sofort neu (Hot Reload). |
| **electron-vite** | Vite für alle drei Teile | Ein Werkzeug baut Maschinenraum, Brücke und Oberfläche gleichzeitig und startet Electron. |
| **next-yak** | Styling | Man schreibt normales CSS direkt neben die Komponente: ``styled.button`…` ``. Beim Bauen macht next-yak daraus eine echte CSS-Datei, darum ist es schnell. Farben kommen aus den **Design-Tokens** (`theme/tokens.css`), genau wie im DM-Tool. |
| **Claude Code** | das «Gehirn» von Ibis | Die App startet `claude -p` mit einem festen Auftrag und eng begrenzten Werkzeugen. Beim Üben bleibt Claude offen und führt durch die ganze Übung. Daneben liest es Fotos, macht Übungen, zeichnet Avatare und beantwortet Fragen. |
| **MCP** | Werkzeuge für Claude | Das Model Context Protocol ist eine gemeinsame Sprache, mit der Claude die Werkzeuge anderer Programme benutzt. Ibis Studio bietet eigene Werkzeuge an (`show_task`, `say` …), gebaut mit `@modelcontextprotocol/sdk` und `zod`, wie in Magpie. |
| **Skills** | Anleitungen für Claude | Ein Skill ist eine Anleitung in Markdown (`claude-plugin/skills/…/SKILL.md`). Claude liest sie, bevor es loslegt, so wie man vor dem Kochen ein Rezept liest. |
| **Node Test Runner** | automatische Tests | `npm test` prüft die Logik, zum Beispiel ob «la soeur» als richtig gilt oder ob der Lernplan das Tageslimit einhält. |

## Sicherheit

- **Getrennte Welten:** Die Oberfläche läuft mit `contextIsolation` und `sandbox`. Sie kann nur die Funktionen in `window.ibis` aufrufen.
- **Alles wird geprüft:** Der Maschinenraum prüft IDs, Dateinamen und Bilder. Ein SVG von Claude wird mit `safeSvg` geprüft (keine Skripte, keine Links) und nur als `<img>` angezeigt.
- **Eltern-Schloss:**
  - Das Passwort wird nur als **Hash** gespeichert (`scrypt`). Das ist ein Fingerabdruck, aus dem man das Passwort nicht zurückrechnen kann.
  - Kinder anlegen und Inhalte freigeben geht nur nach dem Passwort.
  - Nach dem Entsperren bleibt das Schloss 15 Minuten offen.
- **Claude mit Leine:**
  - Jeder Auftrag hat einen festen System-Prompt, wenige Werkzeuge und den Ordner des Kindes als Arbeitsort. Die Aufträge verbieten, Lösungen zu verraten oder nach privaten Angaben zu fragen.
  - Claude sieht nichts von der Claude-Einrichtung des Computers (`--setting-sources project`, `--strict-mcp-config`): keine fremden Skills, Plugins, Hooks, MCP-Server und keine `CLAUDE.md` der Eltern.
  - Beim Üben entscheidet der Maschinenraum, ob eine Antwort stimmt, nicht Claude. Die Oberfläche bekommt die Lösung erst, wenn die Aufgabe vorbei ist.
  - Der MCP-Server hört nur auf `127.0.0.1` und nur mit dem geheimen Schlüssel der laufenden Übung.
- **Content Security Policy:** In der fertigen App darf die Seite nur eigenen Code laden.
