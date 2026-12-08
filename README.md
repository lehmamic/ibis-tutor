# Ibis Tutor

Eine Lern-App für Kinder, die Levin mitbaut. Sie hilft beim Planen von Prüfungen und Hausaufgaben, beim Üben in kurzen Einheiten und beim Lernen von Lerntechniken. Claude Code steckt hinter allem: Ibis sitzt rechts auf jeder Seite wie ein Nachhilfelehrer. Es plant mit dir Prüfungen und Themen, führt durch Übungen, macht Arbeitsblätter, prüft sie vom Foto und passt den Plan nach jedem Ergebnis an. Daneben liest es fotografierte Heftseiten oder getippte Themen und macht daraus Übungen.

Die App startet **leer**. Alle Inhalte kommen über die App selbst herein:

1. Beim ersten Start fragt die App, ob Kinder oder Erwachsene mit ihr lernen. Für Kinder legen die Eltern ein Passwort und das erste Kind an. Erwachsene legen gleich los.
2. Das Kind lädt Fotos aus dem Heft hoch.
3. Claude liest sie und schlägt Wörter und Übungen vor.
4. Die Eltern geben die Vorschläge frei (Erwachsene brauchen keine Freigabe).
5. Das Kind übt.

## Installieren

Ibis braucht [Claude Code](https://claude.com/claude-code) und ein Claude-Konto mit Abo (zum Beispiel Claude Pro). Ibis läuft damit: die Spalte mit dem Chat, der Lernplan, Übungen und Arbeitsblätter, und auch das Lesen von Material (Fotos oder getippte Themen). Ohne Claude Code startet die App zwar, aber Ibis fehlt, und weil alle Inhalte über Ibis hereinkommen, bleibt sie leer.

Vorher installieren muss man nichts: Fehlt Claude Code oder ist es nicht angemeldet, zeigt die App beim Start «Ibis einrichten» (siehe [Claude Code einrichten](#claude-code-einrichten)). Homebrew braucht es nicht. Python ist optional: Damit prüft Ibis seine Mathe mit einem Rechenprogramm (siehe [Python für die Mathe-Skripte](#python-für-die-mathe-skripte)).

Die App selbst kommt aus den [Releases](https://github.com/lehmamic/ibis-tutor/releases). Die neuste Version steht zuoberst; zurzeit sind alle als «Pre-release» markiert, ein «Latest» gibt es noch nicht.

**macOS** ab Version 12 (Monterey), Apple Silicon und Intel: `Ibis-Tutor-<version>-mac-universal.dmg` herunterladen, öffnen und «Ibis Tutor» auf den Ordner «Programme» ziehen.

Neue Versionen sind mit einem Apple-Zertifikat signiert und von Apple geprüft (notarisiert): Sie starten mit einem Doppelklick, macOS fragt höchstens einmal, ob man die aus dem Internet geladene App öffnen will.

Versionen bis 1.0.0-alpha.3 und selbst gepackte Apps (`npm run dist:unsigned`) sind nur ad hoc signiert. Beim ersten Start meldet macOS deshalb, Apple könne die App nicht auf Schadsoftware überprüfen, und öffnet sie nicht. Im Terminal freigeben und starten (die beiden Zeilen einzeln kopieren):

```sh
xattr -dr com.apple.quarantine "/Applications/Ibis Tutor.app"
open -a "Ibis Tutor"
```

Die `.dmg` aus den Build-Läufen der Pull Requests sind gar nicht signiert und zum Installieren nicht gedacht: Auf Apple Silicon startet die App auch nach `xattr` nicht.

Liegt die App an einem anderen Ort (zum Beispiel `~/Applications`), stattdessen `xattr -dr com.apple.quarantine ` tippen (mit Leerschlag am Ende), die App aus dem Finder ins Terminal ziehen (das setzt den richtigen Pfad ein), Enter drücken und die App danach mit Doppelklick starten.

Oder ohne Terminal: die App einmal öffnen und die Meldung schliessen, dann Systemeinstellungen → Datenschutz & Sicherheit → «Dennoch öffnen», mit dem Mac-Passwort bestätigen und in der nächsten Meldung nochmals «Dennoch öffnen» klicken. Der Knopf erscheint nur etwa eine Stunde lang nach dem Startversuch; ist er weg, die App nochmals öffnen.

Für Windows und Linux gibt es noch keine Version.

Die App meldet neue Versionen nicht selbst. Eine neue Version installieren: Ibis Tutor beenden, wie oben das neue `.dmg` herunterladen und die App in «Programme» ersetzen. Ist die neue Version nicht signiert, blockiert macOS sie beim ersten Start, dann die App nochmals wie oben freigeben. Die Daten in `~/.ibis-tutor` bleiben, die App bringt sie beim Start auf den neuen Stand. Bis 1.0.0-alpha.2 lagen sie in `~/.ibis-studio`; die neue Version verschiebt den Ordner beim ersten Start, aber nur, wenn `~/.ibis-tutor` noch leer ist. Sonst bleiben die alten Daten unverändert in `~/.ibis-studio`.

Was sich geändert hat: die Release Notes bei jedem Release.

## Starten

```sh
npm install        # einmal: alle Bausteine herunterladen
npm run dev        # App zum Entwickeln starten (ändert sich sofort beim Speichern)
npm start          # fertige App bauen und starten
npm run dist       # App packen und signieren: release/Ibis-Tutor-<version>-mac-universal.dmg (auf dem Mac, bricht ohne Zertifikat im Schlüsselbund ab)
npm run dist:unsigned  # dasselbe ohne Apple-Zertifikat (nur ad hoc signiert)
npm run dist:nosign    # ganz ohne Signatur, so packt der Build der Pull Requests (startet nicht auf Apple Silicon)
npm test           # automatische Tests der Logik
npm run typecheck  # TypeScript prüft alle Dateien
node scripts/live-ibis.ts  # spielt ein Kind gegen das echte Claude Code (dauert ca. 2 Minuten)
```

Für die Claude-Funktionen muss [Claude Code](https://claude.com/claude-code) installiert und angemeldet sein (`claude` im Terminal, oder in der App unter Einstellungen → «Werkzeuge»). Ohne Claude Code startet die App, aber Ibis fehlt (Chat, Lernplan, Übungen, Arbeitsblätter, Material lesen).

Beim Entwickeln läuft die App im Electron-Programm aus `node_modules`. Damit der Mac in der Menüleiste und bei Cmd-Tab «Ibis Tutor» mit unserem Icon zeigt statt «Electron», benennt `scripts/dev-app-name.ts` dieses Programm nach jedem `npm install` um und signiert es neu (nur auf dem Mac, nur in `node_modules`).

Die Daten liegen in `~/.ibis-tutor`, pro Kind ein Ordner. Die Eltern können in den Einstellungen einen anderen Ordner wählen. Die Wahl steht in `location.json` im Konfigurationsordner der App (macOS: `~/Library/Application Support/Ibis Tutor/`), siehe `src/main/location.ts`. Zum Ausprobieren mit einem anderen Ordner: `IBIS_HOME=/tmp/ibis-test npm run dev` (geht allem anderen vor; weitere Variablen unter «Updates»).

## Eltern-Profil und Einstellungen

Die Eltern haben ein eigenes Profil. Man wählt es im Profil-Menü unten links wie ein Kind, dann fragt die App nach dem Passwort. Es hat eigene Tabs: **Kinder** (anlegen, bearbeiten, löschen), **Freigaben** (für alle Kinder), **Material**, **Fortschritt** und **Einstellungen**. Nach 15 Minuten ohne Eltern-Aktion schliesst es sich wieder.

In den Einstellungen:

- **Wer benutzt Ibis Tutor?** «Kinder» (Eltern-Profil mit Passwort) oder «Erwachsene». Erwachsene haben keine Profile, kein Passwort und keine Freigaben: ein Menü mit allen Seiten und «Einstellungen», Material ist sofort zum Üben bereit (ohne passendes Fach in einem neuen). Ihr Profil steht in `settings.json` (`adultProfile`, neu `kids/default`); Name, Kurs, Ziel und Lernzeit stehen in den Einstellungen unter «Lernen».
- **Claude-Modell** für alle Claude-Aufrufe (Sonnet, Opus, Haiku oder ein anderer Name). `IBIS_TUTOR_MODEL` geht vor.
- **Datenordner**: Die App kopiert die Daten in den neuen Ordner, prüft die Kopie und startet neu. Der alte Ordner bleibt als Sicherung liegen.
- **Darstellung**: hell, dunkel oder nach der Systemeinstellung.
- **Eltern-Passwort** ändern.
- **Updates**: Version, wann zuletzt geprüft wurde (mit «Nach Updates suchen»), automatische Updates ein/aus und der Kanal (siehe «Updates»).

Die Einstellungen stehen in `settings.json` im Datenordner. Gelöschte Profile kommen nach `deleted/` im Datenordner.

## App bauen und veröffentlichen

`npm run dist` packt die App mit [electron-builder](https://www.electron.build) (Einstellungen in `electron-builder.yml`). Auf dem Mac entsteht ein `.dmg` für Apple Silicon und Intel: öffnen und «Ibis Tutor» auf den Ordner «Programme» ziehen.

Auf GitHub laufen zwei Workflows (`.github/workflows/`):

- **Build**: bei jedem Pull Request (auf `main` nicht noch einmal, dort kommt nur an, was der Pull Request schon geprüft hat). Prüft (`typecheck`, `test`) und packt die App, ohne sie zu signieren. Das `.dmg` hängt am Lauf unter «Artifacts» (`ibis-tutor-mac-unsigned`); es zeigt nur, dass das Packen klappt, und startet nicht auf Apple Silicon. Zum Ausprobieren auf dem Mac `npm run dist:unsigned` nehmen.
- **Release**: von Hand starten (Actions → Release → Run workflow). Nimmt die Version aus `package.json`, baut die App, signiert und notarisiert sie, setzt das Tag `v<version>` auf den Commit und veröffentlicht ein GitHub-Release mit dem `.dmg` und den Dateien für die Updates in der App (siehe «Updates»). Versionen mit `-` (z.B. `1.0.0-alpha.4`) werden als Pre-Release markiert. Vorher die Version hochzählen, sonst bricht der Workflow ab, weil das Tag schon existiert.

Windows kommt später dazu: `electron-builder.yml` hat schon einen `win`-Teil, im Build-Workflow muss nur der Windows-Eintrag in der Matrix aktiviert werden.

Der Release signiert die App mit dem Apple-Zertifikat «Developer ID Application» und lässt sie von Apple notarisieren. Zertifikat und Schlüssel liegen als Secrets auf GitHub; wie man sie einrichtet und erneuert, steht in [docs/signieren.md](docs/signieren.md).

Aus dem Finder gestartet, kennt eine App den `PATH` aus dem Terminal nicht. Damit sie `claude` trotzdem findet, holt `src/main/shellPath.ts` beim Start den `PATH` der Login-Shell und ergänzt die üblichen Ordner (`~/.local/bin`, Homebrew).

## Claude Code einrichten

Die App prüft beim Start, ob `claude` da und angemeldet ist (`claude --version`, `claude auth status --json`; Regeln in `src/main/tools.ts`, die Programme startet `src/main/toolsEngine.ts`):

- Fehlt Claude Code oder ist es nicht angemeldet, kommt vor allem anderen der Bildschirm «Ibis einrichten». «Später» geht ohne Ibis weiter, bis zum nächsten Start. Dieselben zwei Zeilen stehen in den Einstellungen unter «Werkzeuge» und im Fenster, das die Ibis-Spalte mit «Einrichten» öffnet.
- **Installieren** startet erst nach einem «Ja, installieren»: den offiziellen Installer `curl -fsSL https://claude.ai/install.sh | bash` (Windows: `irm https://claude.ai/install.ps1 | iex`). Er braucht weder Homebrew noch Node noch ein Administrator-Passwort und legt `claude` nach `~/.local/bin`. Wer lieber selbst tippt, bekommt den Befehl zum Kopieren oder öffnet ihn im Terminal (Mac: eine `.command`-Datei).
- **Anmelden** startet `claude auth login`: Die Anmeldeseite öffnet sich im Browser, danach geht es in der App von selbst weiter. Zeigt die Seite einen Code, wird er in der App eingefügt. Klappt es nicht, geht es auch im Terminal.
- Installieren und Anmelden brauchen im Modus «Kinder» das Eltern-Passwort (es ist das Claude-Konto der Eltern). Vor dem ersten Passwort, also beim allerersten Start, ist es offen.
- Antwortet Claude im Gespräch nicht, prüft die App gleich nach. Die Ibis-Spalte sagt dann «Ibis kann nicht starten: Claude Code ist nicht angemeldet» statt nur «Pause» und führt mit «Einrichten» zur Anmeldung. Ist Claude danach bereit, begrüsst Ibis sofort wieder.

`IBIS_TOOLS_FAKE=missing|loggedOut|ready` zeigt einen Zustand, ohne das echte `claude` zu fragen (für Bildschirmfotos).

## Python für die Mathe-Skripte

Der Skill `solve-math-rigorously` prüft Rechnungen mit Python-Skripten (sympy, numpy, matplotlib, pillow) und zeichnet Graphen. Ohne Python geht alles, der Skill rechnet dann ohne Skripte. In den Einstellungen unter «Werkzeuge» steht die Zeile «Python (optional)». Beim ersten Start auf einem Computer zeigt die App «Ibis einrichten» auch dann, wenn nur Python fehlt; «Weiter» geht ohne Python weiter.

- Die App sucht Python 3.9 oder neuer: Homebrew, python.org, dann das Python von Apple. `/usr/bin/python3` fragt sie nur, wenn die Entwickler-Werkzeuge von Apple da sind (`xcode-select -p`), sonst öffnet es Apples Installationsfenster.
- Fehlt Python: «Werkzeuge von Apple installieren …» öffnet nach einer Rückfrage `xcode-select --install`, oder «python.org öffnen».
- **Installieren …** macht nach einem «Ja» einen eigenen Python-Ordner (venv) im Konfigurationsordner der App (macOS: `~/Library/Application Support/Ibis Tutor/python`, nicht im Datenordner) und installiert dort die `requirements.txt` der Skills. Ein Stempel mit dem Hash dieser Dateien zeigt, ob der Ordner noch passt. Bringt ein Skill-Update neue Pakete, steht wieder «Installieren …».
- Ist Python bereit, bekommen die Claude-Aufträge mit Skills das Werkzeug `Bash`, aber nur für `<skill>/.venv/bin/python3 <skill>/scripts/…` und nur in der Sandbox von Claude Code: kein Internet, schreiben nur in einem Rechen-Ordner im Temp-Ordner des Computers (nie im Ordner des Kindes, dessen Dateien sind die Daten des Kindes), lesen nur, was auf einer kurzen Liste steht: das System, Python, die Skills, den Kinderordner und den Rechen-Ordner. Alles andere ist zu, auch andere Benutzer, externe Laufwerke und alte Kopien des Datenordners (`src/main/mathShell.ts`). Die Skripte lesen Formeln mit sympy, und das kann Python-Code ausführen; die Sandbox sorgt dafür, dass eine Formel aus hochgeladenem Material trotzdem nichts anrichten kann. Das gilt nur auf dem Mac und nur mit Claude Code ab Version 2.1.337 (`MIN_SANDBOX_CLAUDE` in `src/main/tools.ts`, damit ist die Sandbox getestet). Ein älteres Claude Code bekommt kein `Bash`, auf Windows und Linux bleibt Python aus.

`IBIS_PYTHON_FAKE=missing|noPackages|ready` zeigt einen Zustand, ohne das echte Python zu fragen.

## Updates

Die App aktualisiert sich selbst aus den [GitHub-Releases](https://github.com/lehmamic/ibis-tutor/releases) (`src/main/updates.ts` für die Regeln, `src/main/updateEngine.ts` mit [electron-updater](https://www.electron.build/auto-update) für Download und Installation):

- **Automatische Updates** (Standard: an): Kurz nach dem Start und dann alle 4 Stunden sucht die App nach einer neueren Version und lädt sie im Hintergrund. Unten links erscheint «Update bereit», ein Klick auf «Jetzt installieren» startet die App mit der neuen Version neu. Wer nicht klickt, bekommt sie beim nächsten Beenden.
- Ausgeschaltet sucht die App nur, wenn die Eltern «Nach Updates suchen» drücken; gefundene Versionen lädt sie erst nach «Herunterladen und installieren».
- **Kanal** «Stabil» nimmt nur fertige Versionen, «Vorabversionen» auch Pre-Releases (`1.2.0-beta.1`). Test-Versionen heissen immer `alpha.N` oder `beta.N` (der Release-Workflow prüft das): andere Wörter wie `rc` findet electron-updater nicht, und von `beta` geht es nicht mehr zurück zu `alpha`. Wird die App zum ersten Mal mit einer Vorabversion geöffnet, ist «Vorabversionen» eingestellt, sonst «Stabil».
- Die Einstellungen stehen in `settings.json` unter `updates` (`auto`, `channel`, `lastCheck`). Nur die Eltern ändern sie; «Jetzt installieren» darf jeder (eine laufende Übung geht nach dem Neustart weiter).
- Dafür hat jedes Release neben dem `.dmg` ein `.zip` der App, `latest-mac.yml` und `.blockmap`-Dateien. Ein Mac installiert nur Updates, die mit demselben Zertifikat signiert sind (der Release-Workflow macht das). Ältere Releases ohne diese Dateien zählen nicht als Update.

Zum Testen und Ausprobieren gehen Umgebungsvariablen den Einstellungen vor:

| Variable | Wirkung |
|---|---|
| `IBIS_HOME=<ordner>` | anderer Datenordner |
| `IBIS_CONFIG_DIR=<ordner>` | anderer Konfigurationsordner (für `location.json`, Python und den Speicher des Fensters), damit Tests den echten nicht anfassen |
| `IBIS_TUTOR_MODEL=<modell>` | festes Claude-Modell |
| `IBIS_AUTO_UPDATE=on\|off` | automatische Updates fest an oder aus |
| `IBIS_UPDATE_CHANNEL=stable\|prerelease` | fester Kanal |
| `IBIS_UPDATE_INTERVAL=<minuten>` | wie oft gesucht wird (Standard 240) |
| `IBIS_UPDATE_URL=<url>` | Updates aus diesem Ordner statt von GitHub (braucht `latest-mac.yml`); geht auch beim Entwickeln |
| `IBIS_TOOLS_FAKE=missing\|loggedOut\|ready` | Claude Code gilt als fehlend, nicht angemeldet oder bereit (siehe «Claude Code einrichten») |
| `IBIS_PYTHON_FAKE=missing\|noPackages\|ready` | Python gilt als fehlend, ohne Pakete oder bereit (siehe «Python für die Mathe-Skripte») |
| `IBIS_UPDATE_FAKE=<version>\|none\|error` | kein Download, eine vorgetäuschte Release-Seite (für Bildschirmfotos und zum Ausprobieren der Oberfläche) |

Beispiel: `IBIS_UPDATE_FAKE=9.9.0 IBIS_HOME=/tmp/ibis-test npm run dev` zeigt nach «Nach Updates suchen» das fertige Update.

## Version und Migrationen

Die App-Version steht in `package.json` und folgt [Semantic Versioning](https://semver.org) (zurzeit `1.0.0-alpha.5`). Die Eltern sehen sie im Eltern-Profil unter «Einstellungen». Hochzählen: `npm version prerelease --preid alpha --no-git-tag-version` (oder `patch`, `minor`, `major`).

Ändert sich der Aufbau des Datenordners, bringt eine Migration ältere Ordner beim Start auf den neuen Stand (`src/main/migrations/`):

- `version.json` im Datenordner merkt sich das Format (`format`), die letzte App-Version (`app`), die App-Version, die den Ordner angelegt hat (`since`), und welche Migrationen gelaufen sind.
- Ein neuer Ordner (erster Start oder neu installiert ohne alte Daten) bekommt gleich das neuste Format. Auf ihm laufen nur die Migrationen späterer Versionen.
- Beim Start laufen alle Migrationen, deren Nummer grösser ist als `format`, der Reihe nach, bevor das Fenster aufgeht. Vorher kommt eine Kopie des Ordners nach `backups/` (die fünf neusten bleiben).
- Die Migrationen werfen nie eine Exception: Schlägt eine fehl (oder die Sicherung), hört die Reihe dort auf, die App startet trotzdem, und beim nächsten Start versucht sie es nochmals. Schlägt die Sicherung fehl, läuft keine Migration.
- Neue Migration: Datei `NNN-was-sie-macht.ts` mit der nächsten Nummer, hinten in `MIGRATIONS` eintragen, Test mit einem Ordner im alten Format in `test/migrations.test.ts`. Ausgelieferte Migrationen ändert man nie.

| Format | Migration | seit |
|---|---|---|
| v1 | Datenordner von `~/.ibis-studio` nach `~/.ibis-tutor` verschieben | 1.0.0-alpha.3 |
| v2 | `settings.json` mit Modus «Kinder» für Ordner, die schon Kinder oder ein Passwort haben | 1.0.0-alpha.4 |

## Aufbau

| Ordner | Was drin ist |
|---|---|
| `src/main/` | **Maschinenraum** (Electron-Hauptprozess): Fenster, Dateien speichern, Eltern-Passwort, Einstellungen und Datenordner, Claude Code prüfen, einrichten (`tools.ts`) und starten, Ibis: Gespräche und MCP-Server (`ibis/`), Lernziele und Plan, Arbeitsblätter |
| `src/preload/` | **Brücke**: die einzigen Funktionen, die die Oberfläche aufrufen darf |
| `src/renderer/` | **Oberfläche** in React: Seiten (`pages/`), Fenster (`dialogs/`), Bausteine (`components/`), Logik (`lib/`), Design-Tokens (`theme/`) |
| `src/shared/types.ts` | Wie die Daten aussehen (TypeScript-Typen), für alle drei Teile |
| `claude-plugin/` | eigene Skills für Claude Code (Material lesen, Übung führen, Arbeitsblätter prüfen) |
| `.agents/skills/`, `skills-lock.json` | fremde Skills (unterrichten, Mathe prüfen), mit `npx skills` geholt; aktualisieren mit `npx skills update -p -y` |
| `test/` | Automatische Tests |
| `docs/` | Brainstorming, Architektur, Entscheide (ADRs in `docs/adr/`), Vorgeschichte |
| `prototype/` | Der erste klickbare Prototyp (nur zum Anschauen) |
| `reference/lernstation/` | Code der alten Lernstation als Vorlage |

Mehr dazu in [`docs/architektur.md`](docs/architektur.md).

## Technologien

Electron · React · TypeScript · Vite (mit electron-vite) · next-yak (Styling, wie im DM-Tool) · Claude Code
