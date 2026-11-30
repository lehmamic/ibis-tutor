# Ibis begleitet alles: Lernziele, Lernplan, Üben und Arbeitsblätter

Stand: 2026-11-30 · Status: zur Freigabe

## Warum

Ibis (Claude Code) soll für Levin wie ein Nachhilfelehrer sein, der neben ihm sitzt, und zwar bei allem, was er in der App macht, von A bis Z. Es beginnt mit einem Anlass, zum Beispiel «Ich muss Dezimalzahlen-Stellenwerte üben» oder «Am 4.12. habe ich eine Französisch-Prüfung». Ibis plant mit ihm und begleitet ihn durch das Lernen bis zur Prüfung.

Heute hängen die Teile in der Luft:
- Der Lernplan wird bei jedem Öffnen nach einer festen Regel neu berechnet (`makeStudyPlan`) und nicht gespeichert.
- Nichts merkt sich, was erledigt ist. Eine Übungsstunde weiss nicht, zu welchem Ziel sie gehört.
- Arbeitsblätter werden zufällig zusammengestellt und nicht gespeichert. Ein Scan landet als neues Material im Eingang, statt mit dem Blatt verglichen zu werden, von dem er kommt.

## Ziele

1. **Ibis ist immer da.** Eine Ibis-Spalte rechts auf jeder Seite. Ibis kennt die offene Seite und kann dort handeln.
2. **Levin kann alles auch selbst machen**, zum Beispiel eine Prüfung eintragen, einen Schritt abhaken oder allein üben. Ibis merkt diese Änderungen und reagiert darauf.
3. **Lernziele als Kern.** Ein Lernziel ist eine Prüfung (mit Datum) oder ein Thema (ohne festen Termin). Ibis plant dazu Schritte und passt den Plan nach jedem Ergebnis an.
4. **Alles zählt im Plan.** Übungen mit Ibis, Lernkartei, Arbeitsblätter und Probeprüfungen sind Schritte. Jeder Schritt hat einen Status und ein Ergebnis.
5. **Arbeitsblätter auf Wunsch und aus dem Plan.** Ibis stellt sie passend zum Plan zusammen und speichert sie. Das zurückgegebene Blatt (Foto oder Scan) wird mit genau diesem Blatt verglichen. Das Ergebnis zählt wie eine Übung.
6. **Beim Öffnen der App** begrüsst Ibis Levin und sagt, was heute dran ist.
7. **Material einfacher erfassen:** Neben Fotos und PDFs kann man Themen und Beispiele auch als Text eingeben. Fach und Thema erkennt Ibis selbst, man korrigiert nur bei Bedarf.
8. **Übersicht für die Eltern:** Das Arbeitsmaterial ist nach Fach, Thema und Prüfung geordnet.

## Nicht-Ziele

- Keine neuen Lerninhalte ohne Freigabe der Eltern. Wie bisher sind nur freigegebene Aufgaben und Wörter erlaubt, oder Varianten freigegebener Aufgaben.
- Ibis löst keine Hausaufgaben.
- Kein Konto, keine Cloud, keine Synchronisation zwischen Geräten.

## Was es nicht sein darf (Anti-Ziele)

- **Ibis blockiert die App.** Ohne Claude, oder während Ibis nachdenkt, muss alles von Hand gehen.
- **Ibis redet zu viel.** Kurze Sätze, nicht bei jedem Klick ein Kommentar.
- **Das Gespräch wird zu gross.** Ibis wird dann langsam und vergisst Dinge auf unkontrollierte Weise.
- **Private Angaben gelangen in Dateien oder zu Claude-Aufträgen**, zum Beispiel ein Name auf dem eingescannten Blatt.

## Rahmen

- Claude Code läuft über das Abo. Die Kosten spielen keine Rolle, die Startzeit von etwa 10 Sekunden schon.
- Es gelten alle Regeln aus `AGENTS.md`, besonders:
  - Sicherheit: nur `window.ibis`, der Hauptprozess prüft alles.
  - Englisch für Code, Tools und Anweisungen an Claude.
  - Isolierte Claude-Aufrufe.
  - Automatische Migration des Datenordners.
- Bestehende Teile werden weiterverwendet: der MCP-Server `ibis` im Hauptprozess (`src/main/tutor/`), `TutorSession`, `startConversation`, `cleanTask`, `worksheetHtml`, die Antwortprüfung in `src/shared/check.ts` und die Plugin-Skills.

## Ansätze

Die Frage war, wie man die Arbeit von Claude in Gespräche schneidet.

1. **Ein langes Gespräch pro Tag.** Claude Code fasst selbst zusammen, wenn es zu gross wird. Das ist am einfachsten, aber wir steuern nicht, was dabei verloren geht, und ein Absturz löscht alles.
2. **Kurze Gespräche pro Tätigkeit, das Gedächtnis liegt in Dateien. (gewählt)** Jede Tätigkeit ist ein eigenes, kleines Gespräch (eine «Episode»). Lernziele, Plan, Ergebnisse und ein Lernjournal liegen als Dateien im Kinderordner. Jede neue Episode bekommt eine kurze Zusammenfassung davon. Das Gespräch bleibt klein, ist absturzsicher und folgt dem Magpie-Prinzip.
3. **Wie 2, plus ein dauerhaftes Hintergrund-Gespräch, das die Episoden steuert.** Das bringt doppelte Arbeit, und das Hintergrund-Gespräch wächst trotzdem.

Gewählt von Michael: Weg 2. Für die Oberfläche hat er eine Mischung gewählt: Ibis ist immer da (wie «Ibis zuerst»), aber man kann alles auch selbst eingeben (wie «Seiten zuerst»).

## Entscheidungen

### Oberfläche (von Michael)

- Rechts auf jeder Seite eine feste Ibis-Spalte mit Sprechblasen und einem Eingabefeld. Sie ersetzt den schwebenden Chat «Frag Ibis» und die Ibis-Spalte der heutigen Übungsseite.
- Die Seiten bleiben, und alles lässt sich von Hand machen.
- Die Oberfläche darf frei umgebaut werden. Die heutige Fassung war ein erster Entwurf. Beim Umbau den Skill `ui-ux-pro-max` verwenden.

```
┌────────────┬──────────────────────────────────┬──────────────────────┐
│ Heute      │  Lernplan · Französisch-Prüfung  │ 🦉 Ibis              │
│ Lernplan   │  4.12.  ▓▓▓▓▓░░░ 5 von 8 Schritte│ Salut Levin! Heute:  │
│ Üben       │  Mo  ✓ Wörter Familie (Ibis)     │ 15 Min. Wörter, dann │
│ Material   │  Mi  ✓ Arbeitsblatt 1, korrigiert│ das Blatt vom Montag │
│ Fächer     │  Do  ▶ Begleiter le/la/les       │ zurückgeben.         │
│            │  Sa  ○ Probeprüfung              │ [Los geht's]         │
│            │                                  │ ──────────────────── │
│            │                                  │ Schreib Ibis …       │
└────────────┴──────────────────────────────────┴──────────────────────┘
```

### Gespräche schneiden (von Michael: Weg 2)

Es gibt zwei Arten von Episoden und dazu einmalige Jobs:

| Art | Wann | Werkzeuge | Ende |
|---|---|---|---|
| **talk** | beim Öffnen der App, und immer wenn Levin in der Ibis-Spalte schreibt oder etwas tut, worauf Ibis reagieren soll | Ziele, Plan, Arbeitsblätter, Seiten öffnen, `say`, `note` | nach 15 Minuten ohne Aktivität, nach etwa 30 Runden, oder wenn eine Übung beginnt |
| **practice** | eine Übungsstunde zu einem Schritt (die heutige `TutorSession`) | die heutigen Übungs-Tools | `finish_session` |
| **Jobs** (einmalig, `askClaude`) | Material lesen, Arbeitsblatt-Scan prüfen, Avatar | wie heute | eine Antwort |

- **Ende einer Episode:** Ibis schreibt mit dem Tool `note` zwei bis drei Zeilen ins Lernjournal. Die App bittet darum, bevor sie die Episode schliesst, so wie Magpie beim Schliessen einer Session.
- **Start einer Episode:** Ibis holt sich eine kurze Zusammenfassung mit `get_overview`:
  - Profil
  - aktive Lernziele mit den Schritten von heute und der nächsten Tage
  - die letzten etwa 10 Journal-Einträge
  - die letzten Ergebnisse
  - die offene Seite
  - Ereignisse seit der letzten Episode
- **Vorwärmen:** Die nächste talk-Episode startet im Hintergrund, während Levin übt. So wartet er danach nicht 10 Sekunden.

### Was Levin von Hand tut, und wie Ibis es merkt

- Jede Änderung von Hand erzeugt ein App-Ereignis: Prüfung eingetragen, Schritt abgehakt oder verschoben, Material freigegeben, Blatt zurückgegeben.
  - Läuft gerade eine talk-Episode, geht das Ereignis als `[app] …`-Nachricht an Ibis.
  - Sonst steht es in `events.jsonl` und kommt mit der nächsten Zusammenfassung.
- Ein Seitenwechsel löst **keine** eigene Runde aus. Die offene Seite wird nur der nächsten Nachricht vorangestellt.

### Daten (neue Dateien im Kinderordner)

- `goals.json`: Lernziele. Felder: `id`, `title`, `subject`, `kind` (`exam` | `topic`), optional `appointmentId` bei einer Prüfung, optional `targetDate`, `topics` (Stichworte), `status` (`active` | `done` | `dropped`), `created`.
- `plan.json`: Schritte über alle Lernziele. Felder:
  - `id`, `goalId`, `date`, `minutes`, `title`, `focus` (Themen oder Stolpersteine)
  - `kind`: `practice` (mit Ibis), `flashcards`, `worksheet`, `practiceTest`, `review` oder `homework`
  - `status`: `open`, `done` oder `skipped`
  - `result`: optional, mit `right`, `total` und einem Verweis auf die Übung oder das Blatt
- `worksheets/<id>.json` mit dem PDF daneben. Inhalt:
  - die Aufgaben als feste Kopie, mit Lösungen und mit Varianten
  - `goalId` und `stepId`
  - `status`: `created`, `returned` oder `checked`
  - nach der Prüfung: das Ergebnis pro Aufgabe
- `journal.jsonl`: die Notizen von Ibis, eine pro Zeile (Datum, Art, Text mit höchstens 500 Zeichen).
- `events.jsonl`: App-Ereignisse, die noch keine Episode gesehen hat.
- `sessions/*.json` bekommt die optionalen Felder `goalId`, `stepId` und `worksheetId`. Ein geprüftes Arbeitsblatt wird als Session mit `mode: "worksheet"` gespeichert. So zählt es in Sterne, Stolpersteine und Lernkartei wie jede Übung.
- `appointments.json` bleibt, wie es ist. Ein Prüfungs-Lernziel verweist auf seinen Termin.

### Plan: Ibis schlägt vor, die App prüft

- Ibis schreibt den Plan mit dem Tool `plan_goal`: die Schritte eines Ziels von heute an. Bereits erledigte Schritte bleiben.
- Der Hauptprozess prüft den Vorschlag mit festen Regeln und meldet Fehler als Tool-Fehler zurück:
  - kein Datum in der Vergangenheit, keines nach der Prüfung
  - freie Tage bleiben frei
  - pro Tag höchstens `maxMinutes`, zusammengezählt über alle Ziele
- Ohne Claude erzeugt die heutige Regel aus `makeStudyPlan` Schritte für ein neues Prüfungs-Lernziel. Die App bleibt so auch ohne Ibis brauchbar.
- Levin kann Schritte von Hand abhaken, verschieben oder überspringen.

### Arbeitsblätter

1. **Erstellen:** Levin bittet Ibis darum, oder ein Plan-Schritt `worksheet` ist dran. Ibis wählt mit `create_worksheet` die Aufgaben: freigegebene Aufgaben oder geprüfte Varianten davon (`cleanTask`), passend zu Fokus und Stufe des Schritts. Die App speichert das Blatt, druckt das PDF (`worksheetHtml`) und öffnet es. Auf dem Blatt steht ein kurzer Code (z.B. `A7K`), damit ein Scan dem richtigen Blatt zugeordnet werden kann.
2. **Zurückgeben:** Am Blatt oder am Schritt gibt es den Knopf «Blatt zurückgeben». Er nimmt ein Foto oder PDF an, nicht mehr über die Seite Material.
3. **Prüfen:** Das ist ein einmaliger Job mit dem neuen Skill `ibis:worksheet-check` und, in Mathe, `ibis:solve-math-rigorously`. Claude liest das Foto und gibt pro Aufgabe zurück: die gelesene Antwort, ob sie stimmt, die Art des Fehlers und ob es unsicher ist.
   - Die gelesenen Antworten prüft der Hauptprozess wo möglich nochmals mit `check.ts`.
   - Unsichere Stellen fragt Ibis Levin danach in der talk-Episode.
4. **Ergebnis:** Der Schritt wird erledigt, das Blatt wird als Session gespeichert, und der Plan wird angepasst. Das Prüfen braucht keine Freigabe der Eltern, weil kein neuer Inhalt entsteht. Namen oder andere Angaben vom Blatt werden nicht übernommen.

### Werkzeuge der talk-Episode (MCP-Server `ibis`, Englisch)

- **Überblick und Lesen:** `get_overview`, `list_tasks` und `list_due_words` (schon da)
- **Ziele und Plan:** `add_goal`, `plan_goal`, `update_step` (abhaken, verschieben, überspringen)
- **Übung:** `start_practice(stepId?)` übergibt an eine practice-Episode.
- **Arbeitsblätter:** `create_worksheet`, `list_worksheets`
- **Material:** `add_material_text`
- **Seite und Gespräch:** `open_page(page)`, `say`, `note`

Die practice-Episode behält ihre Tools und bekommt `stepId` und `goalId`. `finish_session` hakt den Schritt ab.

### Skills

- `ibis:practice-session` bleibt.
- Neu ist `ibis:companion` für die talk-Episode: begrüssen, Ziele anlegen, planen nach Lerntechniken (verteilen, abrufen, mischen, Probeprüfung vor der Prüfung), wenig reden, immer einen nächsten Schritt anbieten.
- Neu ist `ibis:worksheet-check` für den Scan-Job.
- Alle Skills auf Englisch.

### Ohne Claude

- Die Ibis-Spalte zeigt «Ibis macht gerade Pause».
- Alles von Hand funktioniert weiter: Lernziel anlegen (Plan nach fester Regel), Schritte abhaken, allein üben, Arbeitsblatt nach fester Regel.
- Ein zurückgegebenes Blatt wartet, bis Ibis wieder da ist.

### Material und Eltern-Freigabe *(von Michael)*

- **Eingabe:** Auf der Seite Material, oder in der Ibis-Spalte (Foto hineinziehen oder Text schreiben). Man kann
  - Fotos oder PDFs hochladen, wie bisher,
  - oder **Text** eingeben: Themen und Beispiele, zum Beispiel «Dezimalzahlen, Stellenwerte bis Tausendstel, z.B. 3.456 = 3 E + 4 z + 5 h + 6 t». Ein Text geht durch denselben Job wie ein Foto.
- **Kein Fach im Voraus:** Der Material-Job erkennt Fach (aus den Fächern des Kindes), Thema oder Themen und das passende Lernziel oder die Prüfung, falls eines passt.
  - Das Ergebnis zeigt die Erkennung an («Mathe · Dezimalzahlen · Prüfung 12.12.»).
  - Levin und die Eltern können sie vor der Freigabe korrigieren.
  - Passt kein Fach, schlägt der Job eines vor. Ein neues Fach legen die Eltern bei der Freigabe an.
- **Freigabe:** Neuer Inhalt kommt weiterhin nur nach dem Eltern-Passwort in die Übungen. Das gilt auch für Text, den Levin eingibt.
- **Übersicht für die Eltern** (im Eltern-Bereich): das Arbeitsmaterial nach Fach → Thema → Prüfung bzw. Lernziel. Pro Eintrag sieht man
  - Quelle (Foto, PDF oder Text) und Datum,
  - was daraus wurde (Anzahl Wörter und Aufgaben),
  - den Freigabe-Status und wie gut Levin die Aufgaben daraus löst.
  - Die Eltern können dort Fach, Thema und Zuordnung ändern, Material zurückziehen und Ausstehendes freigeben.
- **Daten:**
  - neues Verzeichnis `material.json`: eine Zeile pro Material mit `id`, Quelle (`file` oder `text`), `subject`, `topics`, optional `goalId`, `status`, Zählern und `created`
  - Aufgaben und Wörter bekommen die optionalen Felder `materialId` und `topic` (Wörter)
  - Beim Start legt die App für bestehende Einträge im Eingang einmalig Verzeichnis-Zeilen an. Das lässt sich gefahrlos wiederholen.
- **Ibis:** Die talk-Episode bekommt das Tool `add_material_text`, das einen Material-Job aus Text startet. Ist ein Job fertig, ist das ein Ereignis für Ibis («Dein Blatt ist gelesen, Mama oder Papa muss es noch freigeben»).

### Termine, Ziele und Hausaufgaben *(Entscheid des Entwurfs)*

- **Prüfung von Hand eintragen** *(von Michael)*: Die App legt sofort ein Prüfungs-Lernziel an, mit einem vorläufigen Plan nach der festen Regel. So geht nichts verloren. Danach fragt Ibis in der Spalte, ob Levin das Lernziel zusammen mit Ibis ausarbeiten will (Themen, was schwierig ist, wann er Zeit hat) oder ob Ibis es selbst plant. Die Antwort gibt Levin mit einem Knopf. Dafür bekommt `say` optionale Antwort-Knöpfe (`options`), und ein Klick geht als Nachricht von Levin zurück an Ibis.
  - «Zusammen»: Ibis führt ein kurzes Planungsgespräch und schreibt den Plan danach mit `plan_goal`.
  - «Mach du»: Ibis plant selbst mit `plan_goal` und sagt in einem Satz, was herauskam.
  - Ohne Ibis bleibt der vorläufige Plan stehen.
- **Prüfung über Ibis anlegen:** `add_goal(kind: exam)` schreibt den Termin mit.
- **Hausaufgaben:** Sie bleiben Termine. Daraus entsteht ein Schritt `homework` ohne Lernziel, `goalId` ist also optional.
- **Bestehende Termine:** Beim Start legt die App für jede künftige Prüfung ohne Lernziel eines an und für jede Hausaufgabe einen Schritt. Das passiert nur einmal pro Termin und lässt sich gefahrlos wiederholen. Nach dem Update ist der Plan also nicht leer.

### Ergebnisse, Plan und die Ibis-Spalte beim Üben *(Entscheid des Entwurfs)*

- **Wem die Spalte gehört:** Immer genau einer Episode. Während einer Übung gehört sie der practice-Episode. Fragen zum Plan beantwortet Ibis dort kurz oder nimmt sie mit in die Zeit nach der Übung.
- **Nach einer Übung oder einem geprüften Blatt** übernimmt die vorgewärmte talk-Episode. Sie bekommt das Ergebnis als Ereignis, passt den Plan mit `plan_goal` an und sagt das in einem Satz. Eine dritte, unsichtbare Art von Claude-Lauf gibt es nicht.
- **Allein üben** zu einem Schritt hakt den Schritt ebenfalls ab.
- **Unsichere Stellen auf einem Blatt:** Das Blatt gilt sofort als `checked`, und die Session wird gespeichert. Unsichere Aufgaben zählen noch nicht mit. Klärt Levin sie später mit Ibis, wird das Ergebnis nachgetragen.
- **Probeprüfung (`practiceTest`)** *(von Michael: Levin wählt das Medium)*: Wenn der Schritt dran ist, fragt Ibis mit zwei Knöpfen «Auf Papier» oder «Am Bildschirm». Ohne Ibis stehen dieselben zwei Knöpfe direkt am Schritt.
  - Papier: ein Arbeitsblatt im Prüfungsstil, ohne Tipps und mit Zeitangabe. Rückgabe und Prüfung laufen wie bei jedem Blatt.
  - Bildschirm: eine practice-Episode im Prüfungsmodus (`mode: "test"`). Es gibt keinen Hilfe-Knopf, keine Tipps und keine Rückmeldung pro Aufgabe, nur eine Zeitanzeige. Lösungen und Auswertung kommen erst am Schluss. `TutorSession` und `ibis:practice-session` bekommen dafür diesen Modus.
  - Beide Wege speichern ihr Ergebnis gleich (Session mit `mode: "practiceTest"`) und haken den Schritt ab.
- **`review`-Schritte** sind eine kurze practice-Episode mit den Fehlern der letzten Übungen und Blätter.
- **«Auf der Seite handeln»** heisst `open_page(page, focus?)`, also eine Seite öffnen und einen Schritt oder ein Blatt hervorheben, dazu die Daten-Tools. Formulare füllt Ibis nicht aus.

### Scan und private Angaben *(Entscheid des Entwurfs)*

Fotos von Heftseiten gehen schon heute zum Material-Job. Neu gilt:
- Auf dem Arbeitsblatt steht kein Name mehr, nur eine leere Zeile zum Ausfüllen.
- Der Prüf-Job darf keine Namen oder Angaben vom Blatt zurückgeben.
- Die App übernimmt aus der Antwort nur die erwarteten Felder.

Das Bild wird nicht beschnitten.

### Unterbrechungen *(von Michael)*

Nichts darf nach einem Absturz oder beim Schliessen der App in der Luft hängen bleiben.
- **Hintergrund-Jobs** (Material lesen, Text-Material, Arbeitsblatt-Scan prüfen) werden als Datei gespeichert, bevor Claude startet. Beim nächsten Start laufen alle unterbrochenen Jobs automatisch weiter, wie `resumeJobs` es heute schon für Material macht. Nach 3 Versuchen gilt ein Job als fehlgeschlagen und bekommt den Knopf «Nochmals versuchen».
- **Episoden:** Eine unterbrochene Übung wird beim Start als Ereignis gemeldet. Schon beantwortete Aufgaben werden als Session gespeichert, und Ibis bietet an, weiterzumachen. Eine unterbrochene talk-Episode braucht nichts, weil ihr Gedächtnis in den Dateien liegt.
- **Test:** Für jede Job-Art gibt es einen Test, der einen unterbrochenen Job beim Start wieder aufnimmt.

### Migration

Es kommen nur neue Dateien und optionale Felder dazu. Bestehende Dateien ändern ihr Format nicht, darum braucht es keinen Migrationsschritt. Jeder neue Leser gibt einen Standardwert zurück, wenn eine Datei fehlt oder kaputt ist. *(Entscheid des Entwurfs. Der versionierte Migrationsmechanismus bleibt die eigene Aufgabe «Ibis Studio: versionierte Migrationen für den Datenordner einbauen» (^tiab).)*

## Dem Bauenden überlassen

- **Aussehen:** Farben, Abstände und Seitenaufteilung, mit `ui-ux-pro-max`, innerhalb der Tokens. Ob «Termine» und «Arbeitsblätter» eigene Seiten bleiben oder im Lernplan aufgehen (Vorschlag: im Lernplan).
- **Kleine Regeln:** genaue Grenzen (Runden pro Episode, Leerlaufzeit), Standarddauer der Schritte und das Format des Blatt-Codes.
- **Texte:** Prompts und Skill-Texte.
- **Reihenfolge der Umsetzung:** Vorschlag:
  1. Daten und Plan
  2. talk-Episode mit Ibis-Spalte
  3. Übung an Schritte binden
  4. Arbeitsblätter mit Scan
  5. Oberfläche polieren

## Prüfen

- **Tests pro MCP-Tool** in `test/`, auch die Fehlerfälle:
  - Plan verletzt eine Regel
  - Variante ist falsch
  - Blatt-Code ist unbekannt
- **Tests für die Logik:** die Plan-Prüfung und das Zusammenführen der Scan-Ergebnisse.
- **Live-Skript gegen das echte Claude Code** (wie beim Übungs-Test): Ziel anlegen → Plan → Übung → Arbeitsblatt → Scan eines selbst ausgefüllten Test-Blatts → Plan angepasst.
- **UI-Selbsttest:** Bildschirmfotos der wichtigsten Seiten mit der Ibis-Spalte.
