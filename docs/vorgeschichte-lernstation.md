# Lernstation für Levin: technisches Vorgehen

Stand: 2026-11-28. Dieses Dokument hält fest, wie das Lernsystem für Levin in den ersten Sessions entstanden ist: welche Teile es gibt, wie die Daten fliessen, wie die Skills `teach` und `solve-math-rigorously` eingesetzt werden und was wir dabei gelernt haben. Am Ende steht eine Skizze für eine spätere Standalone-App, die Claude als Hilfsmittel nutzt.

## 1. Ziel und Rollen

- **Levin** (Primarschule, vermutlich 5. Klasse) ist der Lernende. Er trägt Prüfungen selbst ein, übt in kurzen Einheiten und lernt dabei Lerntechniken.
- **Papa** ist der Nutzer im Chat. Er bringt Fotos von Arbeitsblättern und Lehrmittelseiten und gibt Rückmeldungen.
- **Claude** liest die Fotos, diagnostiziert Fehlerbilder, hält sie fest und passt die Übungen an. Claude löst keine Hausaufgaben für Levin.

Ziel und Erfolgskriterien stehen in `MISSION.md`.

## 2. Überblick

```
 Fotos (HEIC)          Claude Code (Magpie-Projekt tutor)              claude.ai
 outputs/ ─────────▶  1. Fotos konvertieren und lesen          ┌──────────────────────────┐
                      2. Skill solve-math-rigorously / Analyse │ Lernstation (Artifact)   │
                      3. learning-records/NNNN-*.md schreiben  │  index.html + audio/*.mp4│
                      4. Übungen anpassen (lernstation.html) ──▶  Datenbank: exams,       │
                      5. veröffentlichen (Artifact-Tool)        │  sessions, fokus         │
                      6. Daten lesen (ArtifactData) ◀──────────┤  Levin übt hier          │
                                                               └──────────────────────────┘
                      arbeitsblatt.py ──▶ HTML ──▶ Edge headless ──▶ PDF zum Ausdrucken
```

Es gibt zwei Kreisläufe:

1. **Papier:** Levin füllt ein Arbeitsblatt aus. Papa fotografiert es, Claude wertet es aus und schreibt einen Learning Record. Das nächste Blatt oder die Übungen zielen dann auf die Fehler.
2. **Lernstation:** Levin übt am Computer, und die Antworten landen in der Datenbank. Claude liest sie mit `ArtifactData` aus (Auftrag «werte Levins Übung aus») und passt die Übungen an.

## 3. Dateien im Projekt

| Pfad | Inhalt |
|---|---|
| `MISSION.md` | Ziel, Erfolgskriterien, Rahmen (Format aus Skill `teach`) |
| `RESOURCES.md` | Quellen zu Lerntechniken und Lehrmitteln (Format aus `teach`) |
| `NOTES.md` | Arbeitsnotizen, z.B. dass `test: true`-Sessions ignoriert werden |
| `learning-records/NNNN-*.md` | Ein Befund pro Datei: was Levin kann, wo es hakt, mit Belegen und Folgen |
| `pages/erster-durchgang-mit-levin.md` | Begleitkarte für Papa für den ersten Durchgang |
| `lernstation/lernstation.html` | Quelle der Lernstation (eine Datei, etwa 1300 Zeilen HTML, CSS und JS) |
| `lernstation/arbeitsblatt.py` | Generator für Arbeitsblätter zum Ausdrucken (Dezimalzahlen) |
| `lernstation/make_audio.sh` | Erzeugt die französischen Sprachdateien |
| `lernstation/audio/*.mp4` | 72 Sprachdateien (Wörter, Sätze, Hörtexte) |
| `outputs/` | Fotos von Papa, erzeugte PDFs |
| `AGENTS.md` (= `CLAUDE.md`) | Kurzbrief für jede neue Claude-Session |
| `tasks.md`, `history.md` | Magpie: offene Aufgaben, Verlauf |

## 4. Die Skills

### 4.1 `teach` (`~/.agents/skills/teach`)

Der Skill macht aus einem Verzeichnis einen Lern-Workspace, der über viele Sessions trägt. Wir nutzen seine Struktur, aber mit einer Besonderheit: Der Lernende ist nicht der Nutzer im Chat (Papa), sondern Levin.

- **`MISSION.md`** nach `MISSION-FORMAT.md`: Why, Success looks like, Constraints, Out of scope.
- **`learning-records/`** nach `LEARNING-RECORD-FORMAT.md`: ein Titel als Aussage, der Befund, dann **Evidence** (welche Fotos, welche Antworten) und **Implications** (was wir daraus ändern). Bisher gibt es drei:
  - `0001`: Ausgangslage Dezimalzahlen.
  - `0002`: Arbeitsblatt 1. Nachbarzahlen werden als «± 1 Einheit» verstanden, beim Rückwärtszählen fehlt die 0.1.
  - `0003`: Französisch Unité 2. Den Inhalt versteht er, Akzente und Begleiter wackeln.
- **`RESOURCES.md`** nach `RESOURCES-FORMAT.md`.
- Aus der Lerndidaktik des Skills stammen die Prinzipien, die in die Lernstation eingebaut sind: Abrufen statt Wiederlesen, verteilt lernen, Aufgaben mischen, Fehler als Hinweise nutzen, erklären.

Die Lerneinheiten selbst finden nicht im Chat statt, sondern in der Lernstation. Learning Records entstehen aus Fotos und Datenbank-Auswertungen, nicht aus einem Gespräch mit Levin.

### 4.2 `solve-math-rigorously` (`~/.agents/skills/solve-math-rigorously`)

Der Skill arbeitet «solver-first»: zuerst die Aufgabe sauber erfassen, dann lösen, dann prüfen. Er hat Playbooks in `references/`. Wir verwenden:

- **`photo-mapping-playbook`**: Fotos von Arbeitsblättern zuerst vollständig transkribieren. Dabei trennen, was gedruckt ist (Beispiele des Lehrmittels in Blau) und was Levin geschrieben hat. Erst danach wird bewertet.
- **`diagnostic-playbook`**: Fehler nicht nur zählen, sondern das Fehlerbild finden. Beispiel: Bei 2.785 schrieb Levin 2.6(85) und 2.8(85). Er rechnet also «Zahl ± 0.1» statt «umschliessende Zehntel». Bei 2.88 fällt der Fehler nicht auf, weil beide Wege dasselbe ergeben.
- **`primary-school-playbook`** und **`practice-playbook`**: Aufgaben kindgerecht formulieren, mit Grenzfällen (Übergänge wie 1.38 + 0.02 = 1.4), gestuften Tipps und Erklärungen.
- **`verification-playbook`**: Jede erzeugte Aufgabe wird gegen ihre eigene Lösung geprüft (siehe Abschnitt 7).

`math-olympiad` passt nicht: Das sind Wettbewerbsbeweise, nicht Primarschulstoff.

## 5. Fotos verarbeiten

iPhone-Fotos kommen als HEIC. macOS bringt alles Nötige mit:

```sh
sips -s format jpeg -Z 1800 IMG_4951.HEIC --out scratch/IMG_4951.jpg   # zum Ansehen
sips -s format jpeg -Z 3600 IMG_4951.HEIC --out scratch/f51.jpg        # für Ausschnitte
```

Für schwer lesbare Handschrift schneiden wir mit Pillow Ausschnitte in hoher Auflösung zu. Achtung: Die Fotos sind oft gedreht. Die konvertierte Datei hat ohne EXIF-Drehung eine andere Ausrichtung als die Ansicht, deshalb vor dem Zuschneiden mit `transpose(ROTATE_270)` bzw. `rotate(180)` ausrichten. Ein Python-Snippet genügt:

```python
from PIL import Image
im = Image.open("f51.jpg").transpose(Image.Transpose.ROTATE_270)
f = im.size[0] / 1350                     # Faktor zwischen Ansicht und Original
im.crop((int(280*f), int(520*f), int(660*f), int(690*f))).save("a1.png")
```

Datenschutz: Levins Heft enthält Adresse, E-Mail und Namen der Familie (Steckbrief, Stammbaum). Solche Angaben kommen nie in die Lernstation. Die Übungen arbeiten mit der Buchfamilie (Lionel) und mit erfundenen Personen.

## 6. Die Lernstation (claude.ai-Artifact)

- URL: https://claude.ai/artifact/R4hRP2P9unfXBZBy6jtASw (privat, Papas Konto)
- Eine einzige HTML-Datei ohne Build-Schritt und ohne Framework. Ein kleiner Helfer `el(tag, attrs, ...kids)` baut das DOM. Die Ansichten wechseln über den Hash: `#start`, `#pruefungen`, `#ueben`, `#lerntricks`, `#verlauf`.
- Capabilities: `db` (Datenbank) und `tts` (Claude-Stimme als Notlösung fürs Hören). Zugriff mit `await window.claude.use("db")`. Ist der Rückgabewert `null` (z.B. Datei lokal geöffnet), läuft die Seite ohne Speichern weiter.
- Veröffentlichen mit dem Artifact-Tool, gleiche `file_path`, damit die URL bleibt. Die Sprachdateien gehen als `files` mit `root: lernstation` mit.

### 6.1 Datenmodell (Artifact-Datenbank)

**`exams/{id}`**: eine Prüfung, von Levin selbst eingetragen

```json
{ "fach": "Französisch", "thema": "Franz: Test Unité 2", "datum": "2026-12-04", "notiz": "Lernziele …",
  "erstellt": "2026-11-27T10:10:24Z",
  "plan": [{ "key": "ueberblick", "datum": "2026-11-27" }, { "key": "probe", "datum": "2026-12-02" }],
  "erledigt": { "ueberblick": true } }
```

Der Lernplan wird beim Eintragen mit `makePlan(prüfung, heute)` erzeugt und gespeichert. Es gibt sechs Schritte, jeweils mit einem Lerntrick:

| Schritt | Tage vor der Prüfung | Lerntrick |
|---|---|---|
| Überblick | 10 | Themenliste |
| Erklären | 8 | Erklären |
| Gemischt üben | 7 | Mischen |
| Fehler-Jagd | 5 | Fehler-Jagd |
| Probeprüfung | 3 | Probeprüfung |
| Kurz wiederholen | 1 | Schlafen |

Bleiben weniger als 10 Tage, wählt `makePlan` die Schritte nach Priorität aus und verteilt sie gleichmässig auf die verbleibenden Tage.

**`sessions/{id}`**: eine gespeicherte Übung

```json
{ "datum": "…", "thema": "Dezimalzahlen | Französisch: Famille", "modus": "normal|probe|fokus|karten|lz:2",
  "examId": "…", "total": 8, "richtig": 6, "minuten": 12, "gefuehl": "gerade richtig", "reflexion": "…",
  "items": [{ "typ": "nachbar", "spec": { "typ": "nachbar", "x": 2785, "unit": 100 }, "antwort": "2.6 | 2.8",
              "loesung": "2.7 und 2.8", "richtig": false, "versuche": 2, "tipps": 1,
              "tag": "Plus/minus statt Nachbarn", "wiederholung": false }] }
```

- `spec` beschreibt eine Aufgabe vollständig. Daraus lässt sich dieselbe Aufgabe jederzeit wieder bauen. Darauf beruhen die Wiederholung von Fehlern und die Lernkartei.
- `tag` benennt das Fehlerbild. Die Ansicht «Verlauf» zählt die Tags und zeigt sie als «Meine Stolpersteine».
- `test: true` markiert Testläufe von Papa. Sie werden überall ignoriert.

**`fokus/{id}`**: Stolpersteine, von Claude gepflegt

```json
{ "aktiv": true, "titel": "Stolpersteine vom Arbeitsblatt Nr. 1", "text": "…",
  "specs": [{ "typ": "nachbar", "x": 2785, "unit": 100 }, { "typ": "zaehlen", "s": 102, "step": 2, "dir": -1, "B": 100 }] }
```

Ein aktiver Fokus schaltet den Modus «Stolpersteine» frei. Darin kommen die genauen Aufgaben vom Blatt, bis Levin sie beim ersten Versuch löst, dazu neue Aufgaben derselben Art. Ausserdem gewichtet der Fokus die passenden Aufgabentypen auch beim gemischten Üben stärker. Claude ändert den Fokus mit `ArtifactData`, ohne die Seite neu zu veröffentlichen.

### 6.2 Aufgaben-Architektur

Jede Aufgabe besteht aus zwei Funktionen:

- `genSpec(typ)` bzw. `genFr(typ)` würfelt eine **Spec**, ein kleines JSON-Objekt.
- `build(spec)` macht daraus die Aufgabe:

```js
{ frage, visual?, fields | choice, text?, check(antworten) → { ok, tag, hint }, loesung, warum, tipps: [tipp1, tipp2] }
```

Wichtig: `build` läuft bei jedem Neuzeichnen. Darum darf in `build` nichts zufällig sein. Die Reihenfolge der Auswahlantworten wird beim Erzeugen der Spec festgelegt (`spec.o`).

Zahlen werden intern als ganze Tausendstel geführt (1.34 → 1340). Antworten werden in Millionstel geparst und exakt verglichen, so entstehen keine Rundungsfehler.

**Mathe (Dezimalzahlen):**

| Typ | Inhalt |
|---|---|
| `nachbar` | Nachbarzahlen |
| `zwischen` | Zahl dazwischen |
| `strahl` | Zahlenstrahl als SVG |
| `zaehlen` | Zählen in Schritten, auch rückwärts und über Grenzen |
| `vergleich` | grösser oder kleiner |

Grenzfälle sind absichtlich häufig, z.B. die Nachbar-Hundertstel von 3 oder 0.102 rückwärts.

**Französisch** (*dis donc!* Unité 2):

| Typ | Inhalt | Lernziel |
|---|---|---|
| `fr-wort` | Lernkartei, Wörter S. 72 von Deutsch nach Französisch, S. 73 nur von Französisch nach Deutsch | Voci |
| `fr-mmm` | mon/ma/mes | 2 |
| `fr-verbe` | est/sont, s'appelle/s'appellent | 2 |
| `fr-lien` | Lionels Familie | 2 |
| `fr-devinette` | Familienrätsel | 2 |
| `fr-bio` | Kurzbiografie lesen | 1 |
| `fr-fiche` | Steckbrief | 3 |
| `fr-hoer` | Hören: Hörtext, Satz, Wort, Diktat | – |
| `fr-langues` | Sprachen vergleichen | S, nicht im Test |
| `fr-k` | Sprachfamilien | K, nicht im Test |

### 6.3 Ablauf einer Übung

1. **Direkt zu den Aufgaben.** Ein Aufwärmen («eine Minute aus dem Kopf») gab es anfangs. Es wurde am 2026-11-28 entfernt, weil Levin es nie ausfüllte und die Aufgaben selbst schon Abrufübungen sind.
2. **Aufgaben:** zwei Tipps und zwei Versuche pro Aufgabe. In der Probeprüfung gibt es keine Tipps und nur einen Versuch.
3. **Rückmeldung:** Nach einem falschen Versuch kommt ein konkreter Hinweis (`hint`) aus der Fehlerdiagnose. Nach dem Lösen kommt eine Erklärung (`warum`).
4. **Fehler wiederholen:** Fehler aus den letzten sechs Übungen desselben Fachs kommen beim nächsten Mal wieder, höchstens zwei pro Runde.
5. **Abschluss:** Wie war es? Was habe ich gelernt? Speichern hakt den passenden Schritt im Lernplan ab.

### 6.4 Fehlerdiagnose (Beispiele)

- **Mathe:**
  - «Stellenwert verwechselt»: Er nimmt die Nachbarn der falschen Einheit.
  - «Plus/minus statt Nachbarn»: Zahl ± Einheit.
  - «Übergang beim Zählen»
  - «Volle Zahl übersprungen»: 0.1 ausgelassen.
  - «Länger heisst nicht grösser»
- **Französisch:** `checkFr` vergleicht nach dem Normalisieren (Kleinschreibung, Apostrophe, «oe» = «œ», «l oncle» = «l'oncle»). Dann prüft es nacheinander:
  1. Akzent: gleich ohne Akzente?
  2. Begleiter fehlt?
  3. le/la bzw. mon/ma/mes verwechselt?
  4. Bindestrich?
  5. Rechtschreibung: Levenshtein-Distanz ≤ 2

  Erst wenn nichts davon passt, gilt das Wort als falsch.

### 6.5 Lernkartei (verteiltes Wiederholen)

Das Fach jedes Worts wird nicht gespeichert, sondern aus dem Verlauf berechnet (`cardStats()`): Richtig beim ersten Versuch heisst ein Fach weiter (bis Fach 6), falsch heisst zurück in Fach 1. Wie lange ein Wort pausiert, hängt vom Fach ab:

| Fach | 1 | 2 | 3 | 4 | 5 | 6 |
|---|---|---|---|---|---|---|
| Tage bis zur nächsten Abfrage | 0 | 1 | 2 | 3 | 5 | 8 |

Zuerst kommen fällige Wörter, dann neue (S. 72 vor S. 73), dann die übrigen. Ein nicht gewusstes Wort kommt am Ende derselben Runde nochmals.

### 6.6 Hörverstehen

`make_audio.sh` holt alle Texte aus `audioTexts()` in `lernstation.html`. Dazu lädt es den JS-Teil der Seite in Node, mit einem Mini-Stub für `document`. Dann erzeugt es pro Text eine Datei:

```sh
say -v Thomas -r 150 -o tmp/w-soeur.aiff -- "la sœur"
afconvert -f mp4f -d aac -b 48000 tmp/w-soeur.aiff audio/w-soeur.mp4
```

- Die Schlüssel lauten `w-<wort-id>`, `l-<n>` (Sätze zu Lionels Familie) und `t-<n>` (Hörtexte).
- Abgespielt wird mit `new Audio("audio/"+key+".mp4")`. «Langsam» setzt `playbackRate = 0.7`.
- Notlösungen: die französische Browser-Stimme (`speechSynthesis`), dann die Claude-Stimme über die Capability `tts`.
- Artifacts liefern `.mp4` aus, aber nicht `.m4a`.

## 7. Qualitätssicherung

- **Testskripte mit Node:** Der JS-Teil wird aus der HTML-Datei extrahiert und mit einem Mini-Stub für `document` ausgeführt. Geprüft wird:
  - Jede erzeugte Aufgabe wird mit ihrer eigenen Lösung geprüft, Mathe mit 10 000 bis 20 000 zufälligen Aufgaben.
  - Bei Auswahlaufgaben ist genau eine Antwort richtig, und es gibt keine doppelten Antworten.
  - `checkFr` liefert bei typischen Fehlern die erwartete Diagnose.
  - Zu jedem Text gibt es eine Sprachdatei.
- **Screenshots:** Die Seite wird lokal mit Edge headless geöffnet. Ein angehängtes `<script>` startet eine bestimmte Aufgabe:

  ```sh
  "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge" --headless --disable-gpu \
    --window-size=820,1000 --screenshot=out.png "file:///…/test.html#ueben"
  ```

  Artifact-Seiten haben kein `</body>`. Das Testskript wird deshalb ans Ende angehängt, nicht vor `</body>` eingefügt.
- Fehler, die so gefunden wurden:
  - Rückwärtszählen konnte bei 0 landen.
  - Bei «Cherche l'intrus» kam «la madre» doppelt vor (Spanisch und Italienisch).
  - Der Satz in der mon/ma/mes-Aufgabe wechselte bei jedem Neuzeichnen.

## 8. Arbeitsblätter zum Ausdrucken

Levin wollte nicht nur am Bildschirm üben. Ein Blatt zum Ausfüllen von Hand trainiert das Schreiben und lässt sich wieder fotografieren und auswerten.

### 8.1 Vorgehen

1. **Vorbild Lehrmittel:** Die Fotos von Levins Heft (Dezimalzahlen, S. 28 und 30) zeigten Aufgabenarten und Darstellung: Nachbarzahlen mit `<`, Zahlenstrahl mit Pfeilen, Tabellen zum Weiterzählen. Das Blatt übernimmt diese Formen, damit es Levin vertraut ist. Kopiert wird nichts, die Aufgaben sind neu.
2. **Didaktik vor Design:** Zuerst legten wir die Abfolge fest:
   - **Sechs Aufgaben**, von leicht zu schwer, mit Grenzfällen. Bei jeder Aufgabe schätzt Levin ein, wie sicher er ist.
   - **Abschluss:** eine Erklär-Aufgabe («Mia sagt …») und ein Kasten «Fertig? So lernst du am meisten».
   - **Lösungsblatt** auf einer eigenen Seite.
3. **Generator statt Einzelstück:** `arbeitsblatt.py` erzeugt das Blatt aus einem Zufalls-Seed.
   - Jede Funktion (`gen_nachbar`, `gen_zwischen`, `gen_zaehlen`, `gen_vergleich`) baut die Zahlen für eine Aufgabe.
   - Feste Grenzfälle werden absichtlich eingestreut, z.B. die Nachbar-Hundertstel von 3, die Nachbar-Tausendstel von 0.8, Rückwärtszählen über 0.1 und das Ordnen von 0.045 / 0.405 / 0.45 / 0.455 / 0.54.
   - Zahlen werden wie in der Lernstation als ganze Tausendstel geführt, `fmt()` macht daraus «0.125».
4. **Zahlenstrahl als SVG:** `numline(s, e, t, maj, arrows)` zeichnet die Achse.
   - Die Enden sind lange Striche, jeder 5. bzw. 10. Strich ist mittellang, die übrigen kurz.
   - Die Pfeile sind kleine Dreiecke mit Buchstaben darüber.
   - Als Vektorgrafik bleibt der Zahlenstrahl im PDF gestochen scharf.
5. **HTML mit Druck-CSS:** Eine `<section class="page">` pro A4-Seite, mit `@page { size: A4; margin: 14mm 15mm; }` und `page-break-after`.
6. **PDF mit Edge headless** (Befehl unten), danach jede Seite als Bild gerendert und angeschaut. So fielen zwei Fehler auf: umgebrochene Beschriftungen und unregelmässige Schreiblinien.
7. **Lösungen prüfen:** Alle Lösungen des Lösungsblatts wurden nachgerechnet.

### 8.2 Design

Das Blatt soll aussehen wie eine sorgfältig gestaltete Lehrmittelseite: ruhig, viel Weissraum, Farbe nur als Wegweiser.

| Rolle | Farbe | Wo |
|---|---|---|
| Tinte (Text, Linien) | `#1b2747` dunkles Marineblau | Fliesstext, Zahlenstrahl, Kreise zum Ausfüllen. Weicher als Schwarz, wirkt gedruckt wie Tinte. |
| Akzent warm | `#b86d22` Kupfer/Orange | Linie unter dem Titel, Kategorie-Zeile oben («ARBEITSBLATT · DEZIMALZAHLEN»), Pfeile am Zahlenstrahl, linker Rand der Tipps |
| Akzent kühl | `#1f4fd1` kräftiges Blau | runde Aufgabennummern (weisse Ziffer auf blauem Kreis), Überschriften im Lösungsblatt |
| Sekundärtext | `#5a647e` Grau-Blau | Beschriftungen («Nachbar-Zehntel»), «Wie sicher?», Tipps, `<`-Zeichen |
| Warmer Kasten | Hintergrund `#fcefdf`, Rand `#f0d6b5` (warmes Beige) | früher das Aufwärmen, jetzt der Hinweis für Papa (Diktat) auf dem Lösungsblatt |
| Kasten «Fertig?» | Hintergrund `#e7eeff`, Rand `#c9d6f7` (helles Blau) | Abschluss mit den Lernschritten |
| Linien, Rahmen | `#d8dce7`, Schreiblinien `#b9bfcf` | Tabellen-Trennlinien, Kastenränder, Linien zum Schreiben |
| Vorgegebene Zahl | Hintergrund `#f2f3f7`, Rand `#9aa3ba` | die Zahl in der Mitte bei den Nachbarzahlen, wie ein Kärtchen |

Typografie und Elemente:

- **Schrift:** Avenir Next (Fallback Helvetica Neue, Arial), 11.5 pt, Zeilenhöhe 1.4. Der Titel hat 20 pt in Extra-Bold (800). Die Kategorie-Zeile darüber ist klein, in Grossbuchstaben und gesperrt.
- **Zahlen:** fett und mit `tabular-nums`, damit Ziffern untereinander stehen.
- **Kopf:** links Kategorie und Titel («Nachbarn, Lücken und Sprünge»), rechts rechtsbündig Name, Datum und Zeit. Darunter eine Linie in Kupfer.
- **Antwortfelder:** gepunktete Linie (`border-bottom: 1.3px dotted`). Zum Vergleichen gibt es leere Kreise, in die Levin `<`, `>` oder `=` schreibt.
- **Schreiblinien:** einzelne Elemente mit `border-bottom`, je 27 px hoch. Ein `repeating-linear-gradient` sah im PDF unregelmässig aus.
- **«Wie sicher? ○○○»:** drei kleine Kreise rechts in jeder Aufgabenüberschrift, zum Ankreuzen. Das macht die Lerntechnik «sich selbst einschätzen» sichtbar.
- **Tipps:** kleine graue Schrift mit kupferfarbenem linkem Rand. Sie wirken wie eine Randnotiz und sind sichtbar, ohne zu stören.
- **Layout:**
  - Aufgaben 1, 2 und 5 im Raster mit 2 bzw. 3 Spalten, Aufgabe 4 als Tabelle mit gestrichelten Zeilen.
  - Seite 1 und 2 sind die Aufgaben, Seite 3 das Lösungsblatt.
  - Unten auf dem Lösungsblatt stehen Blatt-Nummer (Seed) und Datum. So lassen sich Blatt und Lösung zuordnen.
- **Lernstation im gleichen Stil:** Sie nutzt dasselbe Prinzip mit Tinte, einem warmen und einem kühlen Akzent, abgestimmt auf den dunklen Bildschirm. Das Lineal-Ornament im Kopf zitiert den Zahlenstrahl.

Wer ein neues Fach als Blatt braucht, z.B. Französisch: Den CSS-Block `CSS` in `arbeitsblatt.py` wiederverwenden, nur die Generatoren austauschen. Farben und Elemente bleiben, damit alle Blätter zusammenpassen.

### 8.3 Befehle

```sh
python3 lernstation/arbeitsblatt.py --seed 1 --out /tmp/ab.html
"/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge" --headless --disable-gpu \
  --no-pdf-header-footer --print-to-pdf=outputs/2026-11-27-arbeitsblatt-dezimalzahlen-1.pdf /tmp/ab.html
```

- Gleicher Seed, gleiches Blatt. Die Nummer steht auf dem Lösungsblatt.
- Das Blatt hat drei Seiten im Stil des Lehrmittels:
  - Seite 1: Aufgaben 1–3 (Nachbarzahlen, Zahlen dazwischen, Zahlenstrahl).
  - Seite 2: Aufgaben 4–6 (Zählen, Vergleichen, Mia-Erklärung), dann ein Kasten «Fertig? So lernst du am meisten».
  - Seite 3: Lösungsblatt zur Selbstkontrolle.
- Bei jeder Aufgabe kreuzt Levin an, wie sicher er war. So sieht man, ob er sich richtig einschätzt.
- Weder reportlab noch Chrome sind installiert. Edge headless druckt sauber nach PDF. Linien in Schreibfeldern als echte Rahmenlinien zeichnen, nicht als Hintergrundverlauf.

## 9. Was wir gelernt haben

- **Fehlerbilder statt Punktzahlen:** Die wertvollste Information steckt in halb wegradierten Ziffern und in Aufgaben, bei denen Levin «sehr sicher» war und trotzdem falsch lag.
- **Grenzfälle gezielt einbauen:** Die Standardaufgaben hätten den Denkfehler «± 1 Einheit» nie gezeigt.
- **Eine Aufgabe ist Daten:** Weil jede Aufgabe als Spec gespeichert ist, kann Claude Fehler exakt nachbauen, Stolpersteine vom Papier in die App übertragen und den Verlauf auswerten.
- **Prüfungsinfo genau lesen:** Die Lernziele und die Testformate (Hören, Lesen, Schreiben, Voci schreiben oder nur verstehen) bestimmen die Mischung der Probeprüfung.
- **Lehrmittel-Farben beachten:** Blaue Seiten sind für die Schule, pinke für zu Hause.
- **Datenschutz:** Levins Heft enthält echte Familiendaten. In Übungen kommen nur erfundene oder Buch-Personen vor.

## 10. Ausblick: eigene App nach dem Magpie-Prinzip

Vorbild ist Magpie: Eine App mit gezielten Oberflächen liegt auf einem Ordner voller Dateien. Claude Code ist direkt eingebunden und erledigt die Arbeit im Hintergrund. Der Chat ist nur noch Support, nicht die Hauptbedienung.

### 10.1 Grundidee

| Magpie | Lern-App für Levin |
|---|---|
| Workspace-Ordner als System of Record (`tasks.md`, `history.md`, `projects/…`) | Lern-Ordner: `pruefungen/`, `uebungen/`, `faecher/franzoesisch/unite-2/`, `learning-records/`, `fotos/` |
| Oberflächen: Today, Projekte, Tasks, Inbox | Oberflächen: Heute dran, Prüfungen, Üben, Lernkartei, Verlauf, für Papa: Eingang/Freigaben |
| MCP-Server `magpie` mit Tools (`task_add`, `history_add` …) | MCP-Server `lernstation` mit Tools (`exam_add`, `session_list`, `fokus_set`, `vocab_import`, `record_add` …) |
| Sessions: Claude Code arbeitet an einer Aufgabe, verknüpft mit Task | Jobs: Claude Code wertet ein Foto aus, liest eine Unité ein, erstellt ein Arbeitsblatt |
| Skills und Routinen | Skills `teach`, `solve-math-rigorously` und eigene: `foto-auswerten`, `unite-einlesen`, `arbeitsblatt` |
| Magpie committet Änderungen selbst in git | dito: jede Änderung nachvollziehbar und rückgängig zu machen |

### 10.2 Architektur

```
┌───────────────────────── App (Tauri/Electron oder lokale Web-App) ─────────────────────────┐
│  Levin: Heute dran · Prüfungen · Üben · Lernkartei · Verlauf    (kein KI-Aufruf nötig)     │
│  Papa:  Eingang/Freigaben · Fotos hochladen · Jobs · Support-Chat                          │
└───────────────┬───────────────────────────────────────────┬────────────────────────────────┘
                │ liest/schreibt Dateien                    │ startet Jobs
                ▼                                           ▼
        Lern-Ordner (Markdown + JSON, git)  ◀────── Claude Code (headless / Agent SDK)
                ▲                                     ├─ Skills: teach, solve-math-rigorously, eigene
                └──────── MCP-Server «lernstation» ◀──┤─ erlaubte Tools eng begrenzt
                                                      └─ Ergebnis: Dateien + Eintrag im Eingang
```

- **Üben ohne KI:** Alles, was Levin täglich tut (Aufgaben, Lernkartei, Hören, Lernplan), ist deterministischer Code. Er läuft sofort, offline und ohne Kosten. Den Code aus `lernstation.html` übernehmen wir: Aufgaben-Specs, `build`/`check`, Fehlerdiagnose, Lernkartei, Audio.
- **Claude Code als Arbeiter:** Knöpfe in der Oberfläche starten Jobs, nicht ein leeres Chatfenster. Beispiele:
  - «Foto auswerten»: `solve-math-rigorously` transkribiert und diagnostiziert. Daraus entstehen ein Learning Record als Entwurf und ein Fokus-Vorschlag.
  - «Neue Unité einlesen»: Fotos von Vocabulaire und Lernzielen werden zu `vocab.json`, Satzlisten, Hörtexten und Sprachdateien.
  - «Arbeitsblatt erstellen»: Generator, PDF, Ablage in `fotos/` bzw. `outputs/`.
  - «Woche auswerten»: liest `uebungen/` und schreibt eine Zusammenfassung für Papa.
- **Eingang mit Freigabe (wie die Magpie-Inbox):** Was Claude erzeugt, landet zuerst bei Papa. Erst nach seiner Freigabe sieht Levin neue Übungen oder Stolpersteine.
- **Support-Chat:** ein Seitenpanel für Fragen wie «Warum kommt dieses Wort so oft?» oder «Mach die Hörtexte langsamer». Gemeint ist es für Papa und gezielte Nachfragen, nicht als Hauptbedienung für Levin. Für Levin höchstens ein «Erklär's mir anders»-Knopf mit festem Auftrag: keine Lösungen verraten.
- **Steuerung von Claude Code:**
  - entweder als Kommandozeile (`claude -p "…" --output-format stream-json`) mit festem Arbeitsverzeichnis, begrenzten Tools (`--allowedTools`) und eigener MCP-Konfiguration
  - oder über das Claude Agent SDK, das sich direkt in die App einbauen lässt
  - Optionen und Flags vor dem Bauen mit dem `claude-code-guide`-Agenten bzw. der aktuellen Doku prüfen. Die hier genannten sind nicht verifiziert.
- **Kindersicherheit:**
  - Jobs laufen nur mit freigegebenen Tools, im Lern-Ordner, ohne Internetzugriff.
  - Levins Oberflächen rufen Claude nicht frei auf.
  - Private Daten aus Fotos (Adresse, Familie) werden im Job nicht in Übungen übernommen. Das gehört als Regel in den Skill.

### 10.3 Dateien statt Artifact-Datenbank

Die heutigen Sammlungen werden zu Dateien, die Mensch und Claude direkt lesen können:

```
lern-ordner/
├─ pruefungen/2026-12-04-franz-unite-2.md      # Frontmatter: fach, datum, plan, erledigt; Text: Lernziele
├─ uebungen/2026-11-28-1530-franz.json         # wie heute `sessions`: items mit spec, antwort, tag
├─ fokus/aktiv.json                            # Stolpersteine
├─ faecher/mathe/dezimalzahlen/…               # Generator-Konfiguration, Arbeitsblätter
├─ faecher/franzoesisch/unite-2/vocab.json     # heute VOC/LIEN/HOERTEXT im Code → Daten
├─ faecher/franzoesisch/unite-2/audio/*.mp4
├─ learning-records/NNNN-*.md                  # Format aus teach
├─ fotos/                                      # Eingang für Fotos
└─ MISSION.md, RESOURCES.md, AGENTS.md
```

Die heutige Lernstation lässt sich migrieren: `exams` und `sessions` mit `ArtifactData` exportieren und als Dateien ablegen.

### 10.4 Schritte mit Levin

1. **Oberflächen zeichnen:** Levin skizziert auf Papier, was er täglich sehen will. Das ist der Lerntrick «Zeichnen», angewendet auf Software.
2. **Lern-Ordner und Üben-Oberfläche ohne KI:** Code aus der Lernstation übernehmen, Daten als Dateien.
3. **Erster Claude-Job: «Wörterliste fotografieren → Lernkartei».** Der Job ist klein, gut prüfbar und hat sofort Nutzen. Dafür braucht es einen eigenen Skill `unite-einlesen` und den MCP-Server mit `vocab_import`.
4. **Eingang mit Freigabe für Papa.**
5. **Weitere Jobs:** Foto auswerten, Arbeitsblatt erstellen, Woche auswerten. Zum Schluss der Support-Chat als Seitenpanel.
