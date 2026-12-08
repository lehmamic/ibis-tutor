# Wie Ibis Tutor gebaut ist

Diese Seite beschreibt, wie der Code heute aussieht. Wohin er sich entwickelt (vier Schichten, Mediator, Domain Events), steht in den Entscheiden in [`docs/adr/`](adr/index.md).

## Das Bild im Kopf

Ibis Tutor ist wie ein Restaurant:

- **Die Oberfläche** (`src/renderer`) ist der Gastraum. Dort sitzt du, siehst die Karte und bestellst.
- **Die Brücke** (`src/preload`) ist die Durchreiche zur Küche. Nur was dort durchpasst, kommt in die Küche.
- **Der Maschinenraum** (`src/main`) ist die Küche. Dort wird gespeichert, geprüft und gekocht.
- **Claude Code** ist die Gastgeberin (Ibis). Sie sitzt bei dir am Tisch (die Ibis-Spalte rechts) und begleitet dich durch das ganze Essen: Sie plant mit dir, was es wann gibt (Lernziele und Lernplan), entscheidet beim Üben, was als Nächstes kommt, und fragt nach, wie es geschmeckt hat. Dafür hat sie ein Bestell-Tablet, mit dem sie direkt in den Gastraum zeigen kann, was kommt: den **MCP-Server** `ibis`. Für besondere Aufträge geht sie auch in die Küche, zum Beispiel «Lies dieses Foto und mach Übungen daraus».
- **Der Ordner `~/.ibis-tutor`** ist die Vorratskammer. Dort liegt alles als Dateien. Beim Start räumt die App sie zuerst auf den neusten Stand um (Migrationen, siehe `README.md`).

```
 Oberfläche (React)         Brücke (preload)         Maschinenraum (Electron main)        Claude Code
 ┌──────────────────┐      ┌──────────────┐       ┌───────────────────────────────┐     ┌──────────────┐
 │ Seiten, Fenster  │ ───▶ │ window.ibis  │ ───▶  │ prüft, speichert, Eltern-     │ ──▶ │ liest Fotos, │
 │ Üben, Lernplan … │ ◀─── │ (nur diese   │ ◀───  │ Schloss, startet Claude-Jobs  │ ◀── │ macht Übungen│
 └──────────────────┘      │  Funktionen) │       └───────────────┬───────────────┘     │ antwortet    │
                           └──────────────┘                       ▼                     └──────────────┘
                                                      ~/.ibis-tutor/kids/<id>/*.json
```

## Ibis begleitet alles: Ziele, Plan, Üben, Arbeitsblätter

Ibis sitzt rechts auf jeder Seite (`components/IbisPanel.tsx`). Du kannst alles auch selbst machen; Ibis merkt es und reagiert.

```
 Anlass                    Lernziel (goals.json)          Plan (plan.json)                   Ergebnis
 «Prüfung am 4.12.» ──▶   Prüfung oder Thema      ──▶   Schritte mit Datum:          ──▶  abgehakt, mit «7 von 9»
  (von Hand oder           erster Plan nach fester        Üben · Lernkartei · Blatt ·       ──▶ Ibis passt den Plan an
   im Gespräch)            Regel, dann fragt Ibis:        Probeprüfung · Wiederholen
                           «zusammen oder mach du?»
```

**Gespräche schneiden («Episoden»).** Ibis führt kein endloses Gespräch. Jede Tätigkeit ist ein kurzes, eigenes Claude-Gespräch (`src/main/ibis/`):

| Episode | Wann | Ende |
|---|---|---|
| **talk** (`talk.ts`, Skill `ibis:companion`) | beim Öffnen der App, wenn du Ibis schreibst | nach 15 Minuten Ruhe oder 30 Runden |
| **practice** (`practice.ts`, Skill `ibis:practice-session`) | eine Übung oder Probeprüfung am Bildschirm | `finish_session` |
| **Jobs** (`jobs.ts`) | Material lesen, Text-Material, Scan eines Blatts prüfen | eine Antwort |

- Das **Gedächtnis** liegt in Dateien, nicht im Gespräch. Am Ende einer talk-Episode schreibt Ibis eine Notiz ins Lernjournal (`journal.jsonl`). Jede neue Episode holt sich mit `get_overview` Ziele, Plan, Ergebnisse, Journal und die neuen Ereignisse. Darum beginnt die Spalte bei jedem App-Start leer mit der Begrüssung: Der Chat wird nicht gespeichert, nur das Journal trägt das Wissen weiter.
- **Gespräch ohne Notiz**: Jede Nachricht eines Gesprächs steht sofort in `tutor/talk.jsonl` (`ibis/transcript.ts`). Schreibt Ibis die Notiz, fällt sie dort weg. Endet ein Gespräch ohne Notiz (App geschlossen, Absturz, Update, Claude antwortet nicht), schreibt die App die letzten Nachrichten im Wortlaut selbst ins Journal: am Ende des Gesprächs oder beim nächsten Start. Beim Beenden wartet die App also nie auf Claude.
- **Ereignisse** (`events.jsonl`): Was du von Hand tust (Prüfung eintragen, Schritt abhaken …), geht sofort an Ibis, wenn Ibis gerade da ist. Sonst kommt es mit der nächsten Zusammenfassung (`learning.ts`, `goals.ts`).
- Während einer Übung spricht Ibis **direkt bei der Aufgabe**: eine einzige Sprechblase über der Aufgabe, die immer die neueste Nachricht zeigt, und ein Fragefeld darunter. Die Chat-Spalte tritt solange zur Seite, Nachrichten der Übung kommen nicht in den Chat. Startet Ibis eine Übung aus dem Chat, springt die App direkt zur Übung. Richtige Antworten kommentiert Ibis meistens nicht (die App zeigt «Richtig!»), Fehler, Hilfe und Fragen schon.
- Während einer Übung gehört die Spalte der Übung. Gleichzeitig startet im Hintergrund schon das nächste talk-Gespräch («vorgewärmt»). Nach der Übung ist Ibis also sofort da, hört das Ergebnis und passt den Plan an (`host.ts`).
- **Zusammen planen**: Ibis fragt mit zwei kleinen Formularen direkt in der Spalte, wie viel Zeit Levin an jedem Tag bis zur Prüfung hat (`days.json`, 0 = keine Zeit) und wie gut er jedes Thema schon kann («kann ich», «unsicher», «neu», `topicLevels` am Lernziel). Dann verteilt Ibis den Stoff auf die Tage: Neues zuerst, Unsicheres öfter, am Schluss gemischt mit Probeprüfung. Das Limit der Eltern bleibt die Obergrenze.
- **Ibis plant, die App prüft**: `plan_goal` wird mit festen Regeln geprüft (`shared/plan.ts`): kein Datum in der Vergangenheit oder nach der Prüfung, freie Tage bleiben frei, höchstens so viele Minuten pro Tag, wie die Eltern erlauben.
- **Arbeitsblätter** (`worksheets.ts`): Ibis stellt sie aus freigegebenen Aufgaben zusammen. Jeder Übungs- und Wiederholungsschritt geht auch «Auf Papier» (gemischt üben also auch). Dazu kommen freie Blätter: im Lernplan pro Lernziel zu einem Thema oder gemischt, auf der Fachseite gemischt aus dem ganzen Fach. Jedes Blatt wird gespeichert und hat einen Code (z.B. `A7K`). Offene Blätter stehen unter «Heute», alle Blätter beim Lernziel, und ein erledigter Schritt behält den Link auf sein Blatt.
- **Blatt zurückgeben**: Kommt ein Blatt als Foto zurück, liest Claude nur ab, was du geschrieben hast (Skill `ibis:worksheet-check`). Ob es stimmt, prüft die App selbst (`worksheetCheck.ts`). Das Ergebnis zählt genau wie eine Übung (gleiche Session, Stolpersteine, Sterne) und hakt den Schritt ab. Ein freies Blatt hakt den nächsten offenen Schritt mit demselben Thema ab, ein gemischtes Blatt zuerst einen gemischten Schritt (`stepForSheet`). Passt kein Schritt, zählt es als zusätzliche Übung.
- **Probeprüfung**: Du wählst «Auf Papier» (Blatt im Prüfungsstil) oder «Am Bildschirm» (Übung im Prüfungsmodus: ein Versuch, keine Tipps, Auflösung am Schluss).
- **Nichts hängt in der Luft**: Jobs stehen als Datei im Eingang, bevor Claude startet, und laufen nach einem Absturz beim nächsten Start weiter (`resumeJobs`). Eine laufende Übung liegt in `tutor/current.json` und wird nach einem Absturz gespeichert (`recoverPractice`). Ein laufendes Gespräch liegt in `tutor/talk.jsonl` und kommt nach einem Absturz ins Journal.
- **Ohne Claude** zeigt die Spalte «Ibis macht gerade Pause». Alles geht trotzdem von Hand: der Plan nach fester Regel, Arbeitsblätter nach fester Regel, allein üben.

## Ein Foto (oder ein Text) wird zur Übung

1. Auf der Seite **Material** ziehst du Fotos hinein oder schreibst auf, was du lernen musst (`pages/Material.tsx`). Ein Fach musst du nicht wählen. Was du zusammen hochlädst, ist **ein** Material (z.B. alle Seiten eines Kapitels): ein Eintrag in `material.json` mit allen Dateien (`files`), ein Job, eine Freigabe, ein Fach und ein Thema. Kommst du von einer Fach- oder Themenseite (`#material/<fach>/<thema>`; auf Ibis abgelegte Dateien ordnet Ibis immer selbst ein), geht das Material dorthin: Der Job hält Fach und Thema fest (`chosen`), Claude findet nur den Rest. Was das Kind oder die Eltern korrigieren, gilt genauso als gewählt und bleibt beim nochmaligen Lesen.
2. Die Oberfläche ruft `window.ibis.uploadMaterial(…)` mit allen Dateien auf einmal auf. Die Brücke gibt das an den Maschinenraum weiter.
3. Der Maschinenraum prüft die Dateinamen und Fach und Thema, speichert die Dateien in `material/` und startet `readMaterial` (`main/jobs.ts`). Claude liest alle Dateien eines Materials in einem Aufruf.
4. `readMaterial` (oder `addMaterialText`) startet Claude Code mit einem festen Auftrag und dem Skill `ibis:material`. Claude darf nur lesen (`Read`) und Skills benutzen. Es erkennt Fach, Thema (eines der Themen des Fachs oder den Namen für ein neues), Stichworte und das passende Lernziel; du kannst Fach und Stichworte vor der Freigabe korrigieren (Erwachsene nach der Übernahme, auf der Seite Material).
5. Claude antwortet mit JSON. `clean()` und `cleanTask()` werfen alles weg, was nicht passt, zum Beispiel eine Auswahlaufgabe, bei der die richtige Antwort fehlt.
6. Das Ergebnis landet im **Eingang** (`inbox/`). Die Oberfläche bekommt die Nachricht «news» und lädt neu.
7. Ein Elternteil gibt mit dem Passwort frei (`decide`). Erst dann kommen Wörter und Übungen in `words.json` und `tasks.json`, jedes mit dem Thema (`topicId`). Ein neues Thema wird erst bei der Freigabe angelegt; ein Thema mit gleichem Namen im Fach wird wiederverwendet. Passt kein Fach, legen die Eltern dabei ein neues an. Im Eltern-Profil gibt es eine Übersicht nach Fach und Thema (`material.ts`). Für Erwachsene (Modus «Erwachsene») gibt der Maschinenraum das Ergebnis gleich selbst frei. Ohne passendes Fach legt er eines an (Vorschlag von Claude, sonst das erste Thema), ein Fach mit gleichem Namen wird wiederverwendet.
8. Auf der Seite **Üben** führt Ibis (Claude) durch die Übung, siehe unten. Ohne Claude wählt `pickTasks` passende Übungen aus, und `nextDifficulty` passt die Stufe an.

## Fächer und Themen

Jedes Fach hat Themen (`topics.json`), zum Beispiel «Dezimalzahlen» in Mathe oder «Unité 2» in Französisch. Material, Wörter, Übungen und Arbeitsblätter gehören zu genau einem Thema (`topicId`). Darunter gibt es kleine Stichworte (`Task.topic`, z.B. «Runden»), wie bisher.

```
 Fach (subjects.json)        Thema (topics.json)              darin (topicId)
 Mathe              ──▶     Dezimalzahlen   aktuell   ──▶   Material · Wörter · Übungen · Blätter
                     ──▶     Brüche          aktuell          Stichworte: Stellenwerte, Runden …
                     ──▶     Winkel          abgeschlossen    (nur noch zum Wiederholen)
```

- **Warum:** Ibis muss nicht mehr alles eines Fachs lesen und selbst entscheiden, was dazugehört. Eine Übung, ein Blatt oder neue Übungen, die auf der Seite eines Themas starten, bleiben in diesem Thema (`practiceStart` mit `topicId`, `list_tasks` und `list_due_words` zeigen dann nur dieses Thema).
- **Wer ändert Themen:** Claude schlägt das Thema beim Lesen vor. Das Kind kann auf der Fachseite Themen anlegen, umbenennen, abschliessen, zwei zusammenführen und Material in ein anderes Thema verschieben (`src/main/topics.ts`). Übungen und Wörter gehen dabei immer mit, beim Zusammenführen auch Lernziele und Planschritte (`goals.ts`, `retagTopic`, unter der Plan-Sperre; Reihenfolge immer Inhalt vor Plan).
- **Sicher, während Ibis arbeitet:** siehe «Regeln für Daten» unten. Ein zusammengeführtes Thema wird nie gelöscht, es bleibt mit `mergedInto` als Verweis stehen. Eine alte Id, die ein laufender Job, eine offene Übung oder eine gespeicherte Übung noch hält, führt so zum neuen Thema (`shared/topics.ts`, `canonicalTopic`). Eine Übung darf zeigen, was sie schon aufgelistet hat, auch wenn das Material inzwischen verschoben wurde.
- **Wer gehört zu welchem Thema:** Jede Frage hat genau eine Regel in `src/shared/topics.ts` (oder `goals.ts`), und alle Seiten, Ibis-Tools und Prüfungen benutzen sie. Wer etwas Neues mit Themen baut, nimmt diese Regeln und erfindet keine eigene.
  - Wort, Aufgabe, Material: ihr `topicId` (das Material über seinen Job).
  - Lernziel: seine `topicIds`. Ohne `topicIds` geht es um das ganze Fach. Neues Material verknüpft sich nie selbst mit einem Ziel: Ist sein Thema nicht beim Ziel, erfährt Ibis es (`goalHint` in `jobs.ts`) und fragt das Kind (`update_goal`). Bewertungen «kann ich / unsicher / neu» gelten nur für die jetzigen Themen des Ziels (`goalLevels`).
  - Planschritt: sein `topicId`, immer eines der Themen seines Ziels (`stepTopicOf`).
  - Was geübt wird: der Lernbereich `practiceScope`, also das Thema des Schritts, sonst die Themen seines Ziels, sonst das ganze Fach. Gibt es das Thema des Schritts nicht mehr, gelten die Themen des Ziels, nie still das ganze Fach. Ob er für einen Weg reicht, sagt `scopeEnough` (Blatt, Bildschirm, Lernkartei, gemischt); `scopeWays` sagt für jeden Weg einer Seite, ob er zu dünn ist und ob das ganze Fach genug hätte. Schrittkarte, Zielkarte und Üben-Seite fragen dieselbe Regel und zeigen den Bereich gleich (`ScopePath`: «Fach › Thema, Thema» oder «Fach · ganzes Fach»). Er wird nie still erweitert; nur ein Klick des Kindes übt diesmal das ganze Fach (`wholeSubject`), nur für den Weg, der zu dünn ist, und nur angeboten, wenn das Fach genug hat.
  - Blatt: `sheetTopic`, das eine Thema, aus dem seine Aufgaben jetzt kommen (gelesen aus `tasks.json`, `sheetTaskTopics`); sind sie alle gelöscht, das Thema vom Druck.
  - Welcher Schritt ein zurückgegebenes Blatt erledigt: seine `stepId`, sonst `stepForSheet` (der nächste offene Schritt, dessen Bereich alle Aufgaben enthält, der engste zuerst; einen Schritt übers ganze Fach erledigt ein Blatt zu einem Thema nur, wenn es für sein Ziel gemacht wurde). Ein freies Blatt zu einem Thema enthält nur Aufgaben dieses Themas.
  - Thema, das Ibis angelegt hat (`fromMaterial`): verlässt sein Material es, entscheidet `dropIfEmpty` (bleibt, geht im neuen Thema auf, oder wird entfernt). Sobald das Kind über ein Thema entscheidet (umbenennen, abschliessen oder ein eigenes Thema hineinlegen, auch in einer älteren Version), gehört es dem Kind und wird nie mehr von selbst entfernt.
- **Alte Ordner:** Migration v5 legt pro Fach mit Inhalt ein Thema «Bisheriger Stoff» an und hängt alles daran. Man kann es umbenennen oder aufteilen.
- **Mehrere Dateien:** Migration v7 macht aus `file` eines Material-Eintrags die Liste `files` und räumt die Jobs auf (kein `batch` mehr, Material-Jobs ohne eigene Datei). Früher zusammen hochgeladene Dateien bleiben einzelne Materialien: Sie wurden schon einzeln gelesen und vielleicht freigegeben.
- **Viele Themen:** Levin bekommt etwa alle zwei Wochen pro Fach ein neues Thema. Als Karte erscheint ein Thema nur, solange es dran ist: neues Material oder eine Übung in den letzten 3 Wochen, oder eine Prüfung steht noch an (`RECENT_DAYS` in `renderer/src/topicStats.ts`, für «Fächer» und «Üben» gleich). Die anderen stehen eingeklappt unter «Frühere Themen», eine Zeile pro Thema, ab 8 mit Suchfeld. Gespeichert wird dafür nichts; wer ein Thema wieder übt, holt die Karte zurück. «Abschliessen» schiebt ein Thema von Hand in die Liste.
- **Die Seiten:** `#subjects` (alle Fächer), `#subjects/<fach>` (Themen des Fachs), `#subjects/<fach>/<thema>` (ein Thema: wie gut es sitzt, was drin ist, Stolpersteine, Material, Blätter, Lernziele).
- **Lernziele und Plan:** Ein Lernziel zeigt auf Themen seines Fachs (`Goal.topicIds`). Im Formular stehen die gewählten Themen als Chips in einem Feld; dort wählt das Kind ein Thema aus der Liste oder tippt den Namen eines neuen (`newTopics`), die übrigen Themen des Fachs stehen darunter als Vorschläge. Ein getippter Name zählt als das Thema des Fachs mit diesem Namen (`sameName`: ohne Gross-/Kleinschreibung und Akzente), sonst als neues. Text, den das Kind noch nicht mit Enter übernommen hat, bleibt stehen: Das Formular speichert erst, wenn es Enter drückt oder den Text löscht, so wird weder etwas still verloren noch still angelegt. Im Feld ist keine Zeile der Liste markiert, bis das Kind mit den Pfeiltasten wählt: Enter nimmt das Getippte (das Thema mit genau diesem Namen, sonst ein neues), in einem leeren Feld nichts. Das Feld bleibt auch bei 10 Themen stehen, damit Text darin gelöscht werden kann. Ein neues Thema wird erst beim Speichern des Ziels angelegt (Content-Lock vor Plan-Lock), gehört dem Kind und ist nie leer zu entfernen. Geschrieben wird zuerst das Thema, danach das Ziel, das darauf zeigt: So zeigt ein Ziel nie auf ein Thema, das fehlt; scheitert ein späterer Schritt, bleibt höchstens ein unbenutztes Thema, das das Kind zusammenführen kann. Ibis legt so keine Themen an. Ein offener Schritt gehört zu seinem Ziel, wie es jetzt ist (`alignStep` in `goals.ts`): gleiches Fach, ein Thema nur, wenn das Ziel es noch hat. Das gilt, wenn das Ziel sich ändert, und wenn ein erledigter oder übersprungener Schritt wieder geöffnet wird; erledigte Schritte bleiben, wie sie gemacht wurden. Ein Themenziel, das nur erledigt war, weil kein Schritt mehr offen war, wird beim Wieder-Öffnen wieder aktiv; ein gelöschtes Ziel oder eine vergangene Prüfung nimmt keine offenen Schritte. Ein Blatt, das das Kind aufs ganze Fach erweitert, gehört wie eine erweiterte Übung zu keinem Ziel. Die Seite «Üben» zeigt oben die aktiven Lernziele und darunter pro Fach die aktuellen Themen als Karten (wie viel drin ist, wie viel beim ersten Versuch richtig war, die nächste Prüfung), frühere Themen eingeklappt (ist keines aktuell, stehen die drei zuletzt bearbeiteten als Karten da). Ein Klick öffnet `#practice/<Fach>/<Ziel oder Thema>` mit den drei Wegen nur in diesem Bereich; ein Ziel übt seine Themen gemischt (`PracticeStart.goalId`), ohne Themen das ganze Fach. Wohin «Ohne Ibis üben», «Nochmals versuchen» und der Hinweis nach einer unterbrochenen Übung führen, kommt aus dem Start der Übung (`repeatStart`, `practicePage` in `shared/topics.ts`): gleicher Schritt, gleiches Thema, gleiches Ziel, nie breiter (die Reihenfolge ist überall Schritt, Thema, Ziel; ein Thema gewinnt über ein mitgegebenes Ziel, wie auf der Üben-Seite, die nur eines kennt; eine Übung, die das Kind aufs ganze Fach erweitert hat, zählt für kein Ziel). Ein Ziel übt nur Themen seines Fachs (`practiceScope`). Was Ibis über eine Übung hört, beim Start, am Ende, in `lastSessions` (`practised`) und nach einer Übung allein, kommt aus `scopeText` (`main/topics.ts`): Ziel und Themen mit Namen, gleich dem, was geübt wird, auch wenn das Kind «ganzes Fach» gewählt hat. `get_learner` zählt im Fach der Übung nur ihren Bereich, wie `list_tasks` und `list_due_words`. Gibt es Ziel oder Thema nicht mehr, sagt die Seite das; liegt es inzwischen in einem anderen Fach, folgt sie ihm. Die Zahlen pro Thema rechnet `renderer/src/topicStats.ts`, für «Üben» und «Fächer» gleich. Die freien Zeilen (`Goal.topics`) sind nur Notizen und entscheiden nichts. Jeder Schritt kann ein Thema haben (`PlanStep.topicId`), die Karte zeigt seinen Bereich wie die Üben-Seite (`ScopePath`). Was ein Schritt übt, ist sein **Lernbereich** (`practiceScope` in `shared/topics.ts`): sein Thema, sonst die Themen seines Ziels, sonst das ganze Fach. Üben mit Ibis, allein, auf Papier und `list_tasks`/`list_due_words` mit `stepId` fragen alle denselben Bereich. Er wird nie still erweitert: Hat er zu wenig Inhalt, sagt es die Karte (oder der Start meldet es Ibis), und nur ein Klick des Kindes übt diesmal das ganze Fach (`wholeSubject`). Ein freies Blatt hakt den nächsten offenen Schritt ab, dessen Bereich alle seine Aufgaben enthält, der engste zuerst (`stepForSheet`). Die Aufgaben auf einem Blatt sind Kopien vom Druck: Ihr Thema wird immer aus `tasks.json` gelesen, wie es jetzt ist (`sheetTaskTopics`, `sheetTopic`), so folgt ein gedrucktes Blatt verschobenem Material. Bewertungen eines Ziels gelten nur für seine jetzigen Themen (`goalLevels`). Beim Einlesen sieht Claude die Themen der Ziele (`topicIds`), nicht ihre Notizen. Wechselt Material das Fach, fällt ein Ziel des alten Fachs weg. Neues Material verknüpft Ibis nicht selbst mit einem Ziel: Die Freigabe-Meldung sagt Ibis, wenn das Thema noch nicht beim Ziel ist, und Ibis fragt das Kind (`update_goal`). Verlässt Material ein Thema, das Ibis angelegt hat, auf welchem Weg auch immer (verschoben, anderes Fach, zurückgezogen, abgelehnt, beim Warten umgestellt), gilt eine Regel (`dropIfEmpty`): Nutzt noch Inhalt das Thema, bleibt es. Hängt ein Lernziel oder offener Schritt daran, geht es im neuen Thema auf, wenn das im gleichen Fach ist (Ziele und Schritte folgen), sonst bleibt es. Sonst wird es entfernt, mit den Themen, die früher darin aufgegangen sind. Migration v6 gibt nur den Aufgaben alter Arbeitsblätter ihr Thema; alte Ziele bleiben ohne Themen, also beim ganzen Fach.

## Eine Übung mit Ibis im Detail

Beim Üben ist Claude Code die ganze Zeit dabei. Die Oberfläche entscheidet nichts selbst, sie ist nur das Gesicht von Ibis.

```
 Oberfläche (Tutor.tsx)                Maschinenraum (src/main/ibis/)                      Claude Code
 ┌─────────────────────┐  Antwort,    ┌──────────────────────────────┐  «[app] Antwort    ┌──────────────────┐
 │ Ibis-Sprechblasen   │  Hilfe,      │ PracticeEpisode              │   falsch, Akzent»  │ Skill            │
 │ Aufgabe, Eingabe    │ ───────────▶ │  • prüft die Antwort selbst  │ ─────────────────▶ │ ibis:practice-   │
 │ Fortschritt, Sterne │  Frage       │  • merkt sich alles          │                    │ session          │
 │                     │ ◀─────────── │  • schickt die Ansicht       │ ◀───────────────── │ (+ teach, Mathe) │
 └─────────────────────┘  Ansicht     │ MCP-Server «ibis» (HTTP)     │  show_task, say,   └──────────────────┘
                                      └──────────────────────────────┘  finish_session …
```

1. «Mit Ibis» an einem Schritt ruft `window.ibis.practiceStart(…)`. Der Maschinenraum startet Claude Code und lässt es offen, solange die Übung dauert (`startConversation` in `claude.ts`, Format «stream-json»).
2. Claude bekommt den Skill `ibis:practice-session` und nur die Werkzeuge des MCP-Servers `ibis`. Der Server läuft im Maschinenraum (`ibis/server.ts`), nur auf diesem Computer und nur mit einem geheimen Schlüssel pro Gespräch.
3. Claude ruft die Werkzeuge auf (`ibis/practiceTools.ts`): `get_learner` (Profil, Fächer, Prüfungen, letzte Übungen), `list_tasks`, `list_due_words`, `show_task`, `show_variant`, `say`, `show_solution` und `finish_session`. Jeder Aufruf ändert sofort, was du siehst.
4. Du antwortest. Der Maschinenraum prüft die Antwort selbst (`checkWord`, `checkNumber`) und zeigt sofort «Richtig» oder «Noch nicht ganz». Dann sagt er Claude, was passiert ist. Claude antwortet mit einem Tipp oder der nächsten Aufgabe.
5. Claude darf nur freigegebene Aufgaben zeigen, oder **Varianten** davon (gleiche Art, neue Zahlen). Varianten prüft `cleanTask`, genau wie Übungen aus dem Material.
6. Am Schluss speichert `finish_session` die Übung wie jede andere (Sterne, Lernkartei, Stufe höchstens eine Stufe anders) und eine kurze Zusammenfassung für die Eltern.
7. Antwortet Claude nicht oder fehlt Claude Code, zeigt die Seite das an. Du kannst ohne Ibis weiterüben, und «Fertig für heute» speichert, was du schon gemacht hast.

### Die Skills

Die Skills liegen im Ordner `claude-plugin/` (ein Claude-Code-Plugin namens `ibis`). Beim Start kopiert die App sie nach `~/.ibis-tutor/claude-plugin/` und gibt sie jedem Claude-Aufruf mit `--plugin-dir`. So muss auf dem Computer nichts installiert sein.

| Skill | Wofür |
|---|---|
| `ibis:material` | Fotos, PDFs und Texte lesen, Fach, Thema und Stichworte erkennen, Übungen daraus machen |
| `ibis:companion` | der Nachhilfelehrer nebenan: begrüssen, Ziele planen, auf Ergebnisse reagieren |
| `ibis:practice-session` | eine Übung führen: Ablauf, Werkzeuge, Regeln, Prüfungsmodus |
| `ibis:worksheet-check` | ein ausgefülltes Blatt vom Foto ablesen (ohne zu bewerten) |
| `ibis:teach` | wie man gut lernt: abrufen statt nachlesen, verteilt üben, gerade genug schwierig |
| `ibis:solve-math-rigorously` | Mathe lösen und prüfen, kindgerecht erklären, den ersten Fehler finden |

`teach` und `solve-math-rigorously` haben andere Leute geschrieben (MIT-Lizenz). Sie liegen unverändert in `.agents/skills/` und werden mit `npx skills update -p -y` aktualisiert. Woher sie kommen und was die App beim Kopieren anpasst, steht in `claude-plugin/VENDORED.md`. Die Python-Skripte von `solve-math-rigorously` darf Claude nur in der Sandbox von Claude Code ausführen (`src/main/mathShell.ts`, README «Python für die Mathe-Skripte»).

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
| **MCP** | Werkzeuge für Claude | Das Model Context Protocol ist eine gemeinsame Sprache, mit der Claude die Werkzeuge anderer Programme benutzt. Ibis Tutor bietet eigene Werkzeuge an (`show_task`, `say` …), gebaut mit `@modelcontextprotocol/sdk` und `zod`, wie in Magpie. |
| **Skills** | Anleitungen für Claude | Ein Skill ist eine Anleitung in Markdown (`claude-plugin/skills/…/SKILL.md`). Claude liest sie, bevor es loslegt, so wie man vor dem Kochen ein Rezept liest. |
| **Node Test Runner** | automatische Tests | `npm test` prüft die Logik, zum Beispiel ob «la soeur» als richtig gilt oder ob der Lernplan das Tageslimit einhält. |

## Regeln für Daten

Fünf Regeln gelten im ganzen Code. Sie ersetzen Sonderfälle an einzelnen Stellen; wer etwas Neues baut, hält sich an sie.

1. **Nur der Maschinenraum schreibt.** Die Oberfläche liest Dateien (`data:read`), ändert aber nie eine ganze Datei. Jede Änderung ist eine geprüfte Funktion (`addSubject`, `saveSession`, `moveMaterial` …), die die Datei frisch liest. Jede Datei gehört zu genau einer Sperre (`storage.ts`): Inhalte (`practiceLock`: Fächer, Themen, Wörter, Übungen, Lernkartei, Material, Eingang), Plan (`planLock`: Ziele, Plan, Termine, Tage), Profil (`profileLock`) und ein Blatt (`sheetLock`). Ein Fach wird nur an einer Stelle entfernt (`subjects.ts`), zusammen mit seinen Themen; darum zeigt keine Id auf ein Fach, das es nicht gibt.
2. **Herkunft statt Titel.** Jedes Wort und jede Übung kennt den Job, aus dem es kam (`jobId`), und sein Material (`materialId`). Nichts wird über einen Titel gesucht. Ältere Ordner bekommen die Ids einmal in Migration v5.
3. **Eine Quelle für jede Angabe.** Fach, Thema, Lernziel, Stichworte und Status eines Materials stehen nur in seinem Job (`inbox/<job>.json`). `material.json` listet nur, was hochgeladen wurde. `materialList` setzt beides für die Seiten zusammen.
4. **Prüfen beim Lesen.** `readKidFile` prüft jede Datei einmal (`shared/normalize.ts`): kaputte Einträge fallen weg, fehlende Felder bekommen ihren Standardwert, eine unbrauchbare Datei gibt den leeren Standardwert. Jobs prüft `jobs.ts` beim Lesen gleich (ein wartender Job ohne vorhandenes Fach zählt als Job ohne Fach). Danach prüft kein Code mehr, ob etwas eine Liste ist.
5. **Wer liest, bestimmt die Sprache.** Meldungen für Kind und Eltern sind `KidError` auf Deutsch (`errors.ts`). Alles andere ist ein Fehler im Programm oder eine falsche Eingabe von Claude: Englisch, für Claude und das Log; das Fenster zeigt dafür «Das hat nicht geklappt …». Ein Ereignis für Ibis (`pushEvent`) wirft nie: Die Änderung ist schon gespeichert.

`test/consistency.test.ts` lässt Freigeben, Verschieben, Zusammenführen, Korrigieren, Zurückziehen und neue Übungen gemischt laufen und prüft nach jedem Schritt, dass die Regeln halten (jedes Wort hat ein lebendes Thema seines Fachs und kennt seinen Job, jeder Material-Job hat genau einen Eintrag …).

## Sicherheit

- **Getrennte Welten:** Die Oberfläche läuft mit `contextIsolation` und `sandbox`. Sie kann nur die Funktionen in `window.ibis` aufrufen.
- **Alles wird geprüft:** Der Maschinenraum prüft IDs, Dateinamen und Bilder. Ein SVG von Claude wird mit `safeSvg` geprüft (keine Skripte, keine Links) und nur als `<img>` angezeigt.
- **Eltern-Schloss:**
  - Das Passwort wird nur als **Hash** gespeichert (`scrypt`). Das ist ein Fingerabdruck, aus dem man das Passwort nicht zurückrechnen kann.
  - Kinder anlegen, Inhalte freigeben und Einstellungen ändern geht nur nach dem Passwort. Das Eltern-Profil öffnet sich nur damit.
  - Nach dem Entsperren bleibt das Schloss 15 Minuten offen, jede Eltern-Aktion verlängert es.
  - Im Modus «Erwachsene» (`settings.json`) gibt es kein Schloss und kein Eltern-Profil. Erwachsene lernen mit einem eigenen Profil (`adultProfile.ts`): `settings.json` → `adultProfile` nennt es, neue Ordner bekommen `kids/default`, ältere behalten ihr zuletzt benutztes Profil (Migration v3, die anderen erscheinen im Kinder-Modus wieder). Die Kinderliste lässt es aus. Freigaben laufen pro Profil nacheinander (`decide` mit `locked`). Den Modus wechseln dürfen nur die Eltern, ausser beim allerersten Start (noch keine Profile, kein Passwort).
- **Claude mit Leine:**
  - Jeder Auftrag hat einen festen System-Prompt, wenige Werkzeuge und den Ordner des Kindes als Arbeitsort. Die Aufträge verbieten, Lösungen zu verraten oder nach privaten Angaben zu fragen.
  - Claude sieht nichts von der Claude-Einrichtung des Computers (`--setting-sources project`, `--strict-mcp-config`): keine fremden Skills, Plugins, Hooks, MCP-Server und keine `CLAUDE.md` der Eltern.
  - Beim Üben entscheidet der Maschinenraum, ob eine Antwort stimmt, nicht Claude. Die Oberfläche bekommt die Lösung erst, wenn die Aufgabe vorbei ist.
  - Der MCP-Server hört nur auf `127.0.0.1` und nur mit dem geheimen Schlüssel der laufenden Übung.
- **Content Security Policy:** In der fertigen App darf die Seite nur eigenen Code laden.
