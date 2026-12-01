# Designsystem von Ibis Tutor

Ein ruhiges Heft (feines Punktraster), modern gemacht: Flächen in Ebenen mit weichen Schatten, Glas für die Seitenspalten, ein Verlauf von Tintenblau zu Violett für die Hauptaktion und ein warmes Kupfer als Akzent (Prüfungen, Serien, Sterne). Hell und dunkel.

## Tokens in drei Schichten (`src/renderer/src/theme/tokens.css`)

| Schicht | Beispiele | Wann ändern |
|---|---|---|
| **1. Primitive**: rohe Werte | `--slate-50 … --slate-950`, `--indigo-*`, `--violet-*`, `--copper-*`, `--green-*`, `--red-*`, `--space-1 … 7`, `--radius-sm … xl`, `--text-xs … xl`, `--ease-out`, `--dur`, `--hit` | selten |
| **2. Semantik**: wofür ein Wert da ist | `--paper` (Hintergrund), `--sheet` (Karte), `--sheet-raised`, `--glass`, `--ink` (Text), `--muted`, `--line`, `--blue` (Hauptaktion), `--orange` (Akzent), `--good`, `--bad`, `--gradient`, `--ring` (Fokus), `--shadow-1/2/pop` | Hell und dunkel tauschen nur diese Schicht |
| **3. Komponenten**: Werte eines Bausteins | `--btn-*`, `--card-*`, `--step-*`, `--input-*`, `--nav-*`, `--panel-*`, `--icon-*`; Layout (`--sidebar-width`, `--panel-width`, `--content-max`, `--page-pad-x`); Bedienelemente (`--control-h`, `--tile-size`, `--check-size`, `--bar-h` …); Kalender und Wochen-Diagramm (`--calendar-day-min`, `--chart-h` …) | wenn ein Baustein anders aussehen soll |

Regeln:
- Komponenten benutzen nur Tokens, nie rohe Farben oder Werte. Ausnahmen sind Bildinhalte, zum Beispiel die Farben der Avatar-Zeichnungen (`src/shared/avatars.ts`, `avatarDrawer.ts`).
- Neue Farben kommen zuerst als Primitive dazu, dann als Semantik-Token. Erst danach dürfen Komponenten sie benutzen.
- Die Fachfarben (`subject.color`) sind Daten, die Palette steht in `src/shared/subjectColors.ts`. Sie färben Kacheln und Kalender über `color-mix(…)` mit den Flächen.
- **Breakpoints** stehen in `src/renderer/src/theme/breakpoints.ts` (`NARROW` 1100, `WIDE` 1500, `STEP_ROW` 600 für die Container-Query der Schritt-Karte, `SETTING_ROW` 560 für die Zeilen der Einstellungen), weil CSS-Variablen in `@media` und `@container` nicht funktionieren: `@media (max-width: ${NARROW}px)`.
- Abstände gehen in 4er-Schritten mit Zwischenstufen (`--space-1-5` = 6 px, `--space-2-5` = 10 px, `--space-3-5` = 14 px).

## Icons

- **Keine Emojis als Icons.** Icons kommen aus [Lucide](https://lucide.dev) (`lucide-react`, ISC-Lizenz), immer über `src/renderer/src/components/Icon.tsx`:
  - `<Icon of={Camera} />` neben Text: Screenreader überspringen es (`aria-hidden`).
  - `<Icon of={X} label="Schliessen" />` allein: Screenreader lesen das Label.
- Grösse 20 px als Standard, 14–18 px in kleinen Knöpfen und Listen, Strichstärke 2.
- Neue Icons in `Icon.tsx` aufnehmen (der Export dort ist die Liste aller Icons der App).
- Emojis bleiben nur als Inhalt erlaubt. Die Profilbilder sind gezeichnete SVG-Tiere (`src/shared/avatars.ts`); alte Emoji-Profilbilder werden weiter angezeigt.

## App-Icon und Ibis

- Das App-Icon ist Ibis mit Doktorhut, der ein Buch liest. Das Bild ist `resources/icon-source.png` (1024 px, generiert). `resources/icon.svg` setzt es aufs macOS-Raster (Kachel 824 px mit runden Ecken und Schatten). `resources/ibis-head.svg` schneidet daraus den Kopf ohne Buch aus (eine nachgezeichnete Maske macht den Hintergrund durchsichtig).
- `zsh scripts/make-icon.sh` macht daraus `icon.png` (Fenster und Dock), `icon.icns` (verpackte App) sowie in `src/renderer/src/assets/` die Kachel `app-icon.png` und den Kopf `ibis-head.png`.
- In der App zeigt `AppIcon` (Seitenleiste, Willkommen) die Kachel, `Ibis` den Kopf, beide in `components/Pictures.tsx`. Im dunklen Modus bekommt der Kopf einen feinen hellen Rand (`--ibis-halo`), sonst verschwindet der dunkle Hut.
- Wer das Icon ändert, ersetzt `icon-source.png`, passt bei einer anderen Zeichnung die Maske in `ibis-head.svg` an und lässt `make-icon.sh` laufen.

## Bausteine (`components/ui.styled.tsx` und Nachbarn)

| Baustein | Aussehen |
|---|---|
| `Button` | Hauptaktion: Verlauf, hebt sich beim Zeigen 1 px an, drückt beim Klicken. `ghost`: Rahmen in der Hauptfarbe. `quiet`: ohne Rahmen, Fläche erst beim Zeigen. Mindestens 40 px hoch, `$small` 34 px. |
| `Sheet` | Karte: `--card-radius` (22 px), feiner Rand, `--card-shadow` |
| `Select` | Auswahlliste statt des `<select>` vom Browser: Feld wie ein Eingabefeld mit Chevron rechts (Abstand `--input-chevron-gap`), Liste als Popover mit Häkchen beim gewählten Eintrag. Pfeiltasten, Enter, Escape und Anfangsbuchstaben. |
| `DatePicker` | Datumsfeld statt des Datumsfelds vom Browser: Feld mit Kalender-Icon, Monatskalender als Popover (Montag zuerst, heute mit Kupfer-Rand, gewählter Tag mit Verlauf, Tage vor `min` gesperrt). Pfeiltasten (öffnen und Tage), Bild auf/ab für Monate. `required` und `min` gelten wie bei einem Formularfeld. |
| `Notice` | Hinweis mit Icon links, in Blau oder Kupfer (`$tone="warm"`) |
| `Pill` | kleine Marke, Ton: neutral, warn, good, bad, past |
| `StepCard` | Schritt des Plans als kompakte Zeile: Icon-Kachel, Titel, Fakten-Zeile, Themen in einem `Fold` («Darum geht es (n)»); rechts Start-Knöpfe, runder Haken «erledigt» und «…»-Menü (Auf Papier, Verschieben, Überspringen). Wird die Karte schmal, rutschen die Knöpfe unter den Text (Container-Query) |
| `Fold` | Aufklappbare Liste mit fester Überschrift und Anzahl («Was kommt dran (5)»), für die Themen von Lernziel und Schritt |
| `Menu` | «…»-Menü für seltene Aktionen einer Karte, auf dem Popover von Select und DatePicker, mit Pfeiltasten bedienbar |
| `NavLink` | Navigation: aktive Seite mit getönter Fläche und Akzentbalken links |
| `AvatarPicker` | Profilbild: grosses Bild mit Verlaufsring, drei Reiter (Avatare, Ibis zeichnet, Foto). Während Claude zeichnet: Papier mit zeichnendem Stift, wechselnder Text, langsamer Balken; Formular und Fenster bleiben gesperrt, bis das Bild fertig ist. |
| `SettingsGroup` · `SettingRow` | Einstellungen wie in einem Einstellungsfenster: Gruppe mit Titel und kurzer Zeile daneben, darunter eine Karte mit Zeilen (links Name und Hinweis, rechts das Bedienelement, Trennlinie dazwischen). Schmaler als `SETTING_ROW` (560 px, Container-Query): das Bedienelement rutscht unter den Namen. `Segmented` wählt eines von wenigen (Kinder/Erwachsene, System/Hell/Dunkel) als Radiogruppe mit Pfeiltasten. In `pages/parents/parents.styled.tsx`. |
| `IbisPanel` | Glas-Spalte. Ibis als Karte, Levins Nachrichten im Verlauf, Denk-Punkte animiert |
| Fächer und Themen (`pages/subjects.styled.tsx`) | Die Fachfarbe kommt als `--c` und leuchtet weich in der Ecke (`--glow-mix`, `--glow-size`). Fach-Karte (`Tile`): runde Initiale (`Medallion`), Stufe, aktuelle Themen als Chips, nächste Prüfung in Kupfer. Fach und Thema beginnen mit einem `Hero`-Band in der Fachfarbe. Themen-Karte (`TopicTile`): Farbbalken links, Ring «richtig beim 1. Versuch» (`--ring-sm`, gross `--ring-lg`), Stichworte, Zahlen. Die Themenseite ist ein Bento-Raster (12 Spalten, ab `NARROW` 7 + 5): «Was drin ist» mit einem Balken pro Stichwort (schwächste zuerst, unter 60 % rot), Stolpersteine, Lernkartei, Material (verschieben), Blätter, Lernziele. Karten heben sich beim Zeigen um `--lift`, ausser bei «Bewegung reduzieren». |

- Keine Bedienelemente vom Browser für Auswahl und Datum: immer `Select` und `DatePicker` (`components/Popover.styled.tsx` teilt Feld und Popover, Werte über `--popover-*`, `--option-pad`, `--calendar-cell`).

## Bewegung und Zugänglichkeit

- Übergänge: `--dur-fast` (140 ms) für Druck und Rahmen, `--dur` (220 ms) für Flächen; immer mit `--ease-out`.
- Bei «Bewegung reduzieren» sind alle Übergänge fast null, die Denk-Punkte pulsieren dann nur.
- Fokus mit der Tastatur: `--ring` (Kupfer-Ring). Nie entfernen.
- Klickflächen mindestens `--hit` (44 px) in Navigation und Schritt-Karten.
- Kontrast: `--muted` auf `--sheet` mindestens 4.5:1, in hell und dunkel.

## Prüfen

- Bildschirmfotos im Selbsttest: `IBIS_SMOKE=bild.png IBIS_THEME=light|dark IBIS_SMOKE_SIZE=1600x1000 IBIS_VIEW=plan npx electron .`
- Fest eingetragene Werte finden: `node <skill ui-ux-pro-max>/design-system/scripts/validate-tokens.cjs --dir src/renderer/src`. Erwartet: keine px- oder rem-Werte; Hex-Farben nur in `avatars.ts` und `avatarDrawer.ts` (Bildinhalt).
