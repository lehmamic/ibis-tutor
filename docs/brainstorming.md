# Brainstorming Ibis Studio

Hier sammeln wir Ideen für die App. Beim Brainstorming gibt es keine falschen Ideen: zuerst alles aufschreiben, aussortieren kommt später.

## Wer benutzt die App?

- Levin (11 Jahre)
- Papa
-

## Was soll die App können?

Schreib alles auf, was dir einfällt, auch verrückte Ideen.

- ich möchte gezielt für folgende fächer üben können:
    - Französisch
    - Mathe
    - Englisch
    - NMG (Natur Mensch Geschichte)
    - Deutsch
- Ich möchte ein neues Fach bei Bedarf hin zu fügen können
- Ich möchte mich für Prüfugen und Gymnasium Aufnahmeprüfung üben können
- Ich möchte meine Termine für Prüfungen und Hausaufgaben verwalten können
- Ich möchte zusammen mit dem Agent, in der App Übungspläne über alle Termine und Fächer machen können, so dass meine Zeit optimal genutzt ist und es mir auch nicht zu viel wird.
- Ich möchte dass ich Unterrichts Matieral für die Fächer und Prüfungen hochladen kann
- Ich möchte dass die App mir gezielte übungen erstellen kann
- Ich möchte dass dei App gezielt erkennt meien Schwächen erkennt und mich darin fördert
- Ich möchte dass es ein gezieltes schwierigkeits System gibt , dass wenn ich besser werde , schwierigere aufgaben zu erledigen gibt
- Ich möchte ein bischen Gamefication drin haben
- Ich möchte dass der Agent erkennt wenn ich etwas nicht verstehe und mir altersgerecht eine erklährung bietet
- Ich möchte dass ich den Agent selber in einem mini Chat fregen kann
- ich möchte die App auch meinen Freunden geben können, die ein anderes Alter, andere Schule, andere Ziele haben können
- Ich mcöhte auch übungsblätter ausdrucken udn wieder einsannen könne (wie in der lernstation) die ausgefühltten übungsblätter weden direkt im Plan und Status berücksichtigt
- mit eltern verwaltung passwort geschützt. kinder werden durch die eltern angelegt

## Was soll ich sehen, wenn ich die App öffne?

- Eine übersicht über meinen derzeitigen Lehrplan, Stand und Termibe (wie in Schabi)

## Was hat mir an der Lernstation gefallen?

- Design
-

## Was hat mich an der Lernstation gestört?

-
-

## Wie soll die App aussehen?

Farben, Bilder, ein Maskottchen (ein Ibis?), Name der Bildschirme …

- Ähnliches DesignSytem wie die Lernstation
- Auch die Arbeitsblätter wie diejenigen der Lernstation

## Wobei soll Claude helfen?

- Fotos von Arbeitsblättern auswerten, neue Wörter einlesen, Arbeitsblätter machen …
- Mich dierkt durch die übungen durchleiten
- Erklären und fragen beantworten
- Tipps geben
- Die Arbeitshefte haben teils graphische übungen drin, claude sollte diese graphiken übernehmen und direkt in der App mit rendern können

## Was darf die App auf keinen Fall?

-
-

## Feedback zum Prototyp

Was wir nach dem Ausprobieren geändert haben (neueste zuerst):

- **Avatar beschreiben:** Man beschreibt ein Profilbild in Worten, und Ibis zeichnet drei Vorschläge. Im Prototyp erkennt Ibis Stichwörter (Tier, Farbe, Zubehör, Ort). In der echten App zeichnet Claude.
- **Mehr Avatare:** Tiere, Ninja, Piraten und Sonstiges, insgesamt 66. Echte Figuren aus Naruto und One Piece gibt es nicht, weil sie ihren Zeichnern gehören (Urheberrecht). Selbst gezeichnete Figuren kann man als Foto hochladen.
- **«Wer lernt?» und Profil zusammengelegt:** Unten links gibt es nur noch einen Knopf mit Bild und Nickname. Ein Klick öffnet das Menü zum Wechseln und Bearbeiten.
- **Profil mit Bild und Nickname:** Eigenes Foto oder Avatar, dazu Nickname, Alter, Klasse und Ziel.
- **Sterne statt Federn:** Für richtige Antworten gibt es Sterne ⭐.

## Fragen, die wir noch klären müssen

-
-

## Skizzen

Hier kommen Fotos von deinen Zeichnungen hin (z.B. `docs/skizzen/startseite.jpg`).

-

## Technsiches

- soll skills wie /tutor und /math-skill eingettet haben
- soll eine electron app sein
- soll claude code wie magpie integrieren
- die daten sind unter ~/.ibis-studio strukturiert abgelegt