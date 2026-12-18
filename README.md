# Ibis Tutor

Ibis Tutor is a desktop learning app for children, built together with the child it is for. It supports planning exams and homework, practising in short sessions and learning study techniques.

Ibis, the tutor, sits in a column on the right of every page and:

- plans exams and topics with the child,
- guides exercises,
- makes worksheets and checks them from a photo,
- adjusts the plan after every result,
- reads photographed notebook pages or typed topics and turns them into exercises.

Ibis works through an **agent**: a program on the computer that thinks for Ibis. The app works with Claude Code, Antigravity and Codex. One of them is enough to learn.

This README has two parts: [For users and parents](#for-users-and-parents) (install, use, settings) and [For developers](#for-developers) (build, release, configuration, data format). The architecture is in [`docs/architecture.md`](docs/architecture.md).

## Overview: the app starts empty

The app ships without content. All content comes in through the app itself:

1. On the first start, you set up an agent. Then the app asks whether children or adults learn with it. For children, the parents set a password and create the first child. Adults can start right away.
2. The child uploads photos from the notebook.
3. Ibis reads them and suggests words and exercises.
4. The parents approve the suggestions. Adults need no approval.
5. The child practises.

## For users and parents

The sections [Installing](#installing), [Setting up an agent](#setting-up-an-agent), [Parents profile and settings](#parents-profile-and-settings), [Feedback](#feedback) and [Log viewer](#log-viewer) describe how to install and use the app.

## Installing

### What you need

| Requirement | Details |
|---|---|
| Mac | **macOS** 12 (Monterey) or newer, Apple Silicon or Intel. There is no version for Windows and Linux yet. |
| An agent with an account | One of the three below. |
| Python (optional) | Ibis checks its math with a calculation program. The app offers to set it up, see [First start](#first-start). |

| Agent | Account | Limits |
|---|---|---|
| [Claude Code](https://claude.com/claude-code) (Anthropic) | Claude account with a subscription, for example Claude Pro | None. The only agent that can search the web for sources. |
| Antigravity (Google) | Google account | Works only on macOS. No web search for sources. |
| Codex (OpenAI) | ChatGPT account, for example ChatGPT Plus | Works only on macOS. No web search for sources. |

Without an agent the app starts, but Ibis is missing: no chat, no learning plan, no exercises with Ibis, and new material is not read. Because all content comes in through Ibis, the app then stays empty.

Nothing has to be installed beforehand. The app installs the agent itself (see [Setting up an agent](#setting-up-an-agent)).

### Download and install

1. Open the [Releases](https://github.com/lehmamic/ibis-tutor/releases). The newest version is at the top. Right now all releases are marked «Pre-release», and there is no «Latest» yet.
2. Download `Ibis-Tutor-<version>-mac-universal.dmg`.
3. Open it and drag «Ibis Tutor» onto the folder «Programme» (Applications).
4. Start «Ibis Tutor» with a double-click.

The app is signed with an Apple certificate and notarized by Apple. macOS asks at most once whether to open the app downloaded from the internet.

### First start

1. In a new data folder, the app first shows «Ibis einrichten» (set up Ibis).
   - Choose an agent, install it and log in: [Setting up an agent](#setting-up-an-agent) describes each step.
   - Python is optional. «Installieren …» in the line «Python (optional)» adds what Ibis needs to check its math.
   - The button at the bottom says «Weiter» (continue) when the agent is ready, otherwise «Später» (later). It is disabled while the Python packages install.
   - With «Später» the app goes on without Ibis. «Einrichten» (set up) in the Ibis column opens the setup again.
2. The app asks whether children or adults learn with it.
   - «Kinder» (children): the parents set a password and create the first child. From then on, setting up an agent needs this password.
   - «Erwachsene» (adults): start right away (see [Parents profile and settings](#parents-profile-and-settings)).

With a data folder that is already set up, «Ibis einrichten» shows on the first start on a computer when the agent is not ready or Python is missing.

### Keeping it up to date

| Version | How it updates |
|---|---|
| 1.0.0-alpha.5 and later | The app updates itself from the releases (on by default). Switching it off and choosing another channel: [Parents profile and settings](#parents-profile-and-settings). |
| up to 1.0.0-alpha.4 | Update once by hand: quit Ibis Tutor, download the newest `.dmg` as above and replace the app in «Programme». After that, the app updates itself. |

What changed in a version is in the release notes of every release.

### Where the data is

All data is in the folder `~/.ibis-tutor` on this computer. An update keeps it; the app brings it to the newest format at the start and makes a copy first. The setting «Datenordner» moves it to another folder.

Up to 1.0.0-alpha.2 the data was in `~/.ibis-studio`. The new version moves that folder on the first start, but only if `~/.ibis-tutor` is still empty. Otherwise the old data stays unchanged in `~/.ibis-studio`.

## Setting up an agent

You set up an agent in one of two places:

- on the first start, on the screen «Ibis einrichten»,
- later under «Einstellungen» (settings) → «Werkzeuge» (tools). On the left is the list of the agents, on the right are the details of the selected one.

In the mode «Kinder», the app asks for the parents' password.

### Step by step

1. **Choose.**
   - On the first start: pick an agent under «Mit welchem Agent soll Ibis arbeiten?». The app marks one with «(Vorschlag)» (suggestion), if possible one that is already ready.
   - In the settings: select the agent in the list and turn on its switch.
2. **Install.** Click «Installieren …», then «Ja, installieren». This takes about a minute and needs no administrator password. If the agent is there but too old, click «Aktualisieren» (update).
3. **Log in.** Click «Anmelden» in the line «Anmeldung bei …». The login page opens in the browser; afterwards the app goes on by itself. If the page shows a code, paste it into the field in the app.
   - Claude Code: a login that already exists on this computer counts for Ibis too.
   - Antigravity and Codex: the login is only for Ibis Tutor. Log in here even if you already use the program yourself.
4. **Test.** Click «Testaufruf starten» (start a test call). The line shows up when the agent is ready. It says how long the answer took, or what is wrong.
5. **Model and effort** (optional, only in the settings). Under «Modell und Aufwand»:
   - «Modell»: the suggested model is a good start. A change counts from the next job on.
   - «Aufwand» (effort): how thoroughly the agent thinks, «Wenig» (low), «Normal» or «Viel» (high). More takes longer. «Automatisch (je nach Auftrag)» lets the app decide. Antigravity has no such choice; its models carry the effort in their name.

### Several agents and their order

One agent is enough. A second one helps when the quota of the first is used up.

- The first agent in the list that is switched on is the default, marked «Standard». «Nach oben» (up) and «Nach unten» (down) move the selected agent.
- At least one agent must stay switched on.
- When a quota is used up, Ibis goes on with the next agent in the list that is switched on and ready, and later returns to the first. So log in to the second agent beforehand.
- If no agent is left, the Ibis column says from when on Ibis is back.
- «Kontingent anzeigen» (show quota) tells how much is left for Antigravity and Codex. For Claude, the details show a note when the quota is almost or completely used up.
- The web search for sources always needs Claude Code, switched on and ready. It may be at any place in the list.

### If something does not work

| What you see | What to do |
|---|---|
| The installation or update fails | Check the internet connection and try again. Or click «Lieber selbst im Terminal machen»: it shows the command to copy. Then click «Erneut prüfen» (check again). |
| The agent is not found after the installation | Quit Ibis Tutor and start it again. |
| «Zu alt» (too old), but there is no button «Aktualisieren» | The program comes from Homebrew. The app shows the command for the terminal. |
| The login did not arrive | Click «Anmelden» again, or «Im Terminal anmelden». For Antigravity there is also «Mit einem Code anmelden» (log in with a code). |
| The test call took too long | Try again. If it stays slow, choose a faster model. |
| The quota is used up | Wait until the time shown, or switch on a second agent. |
| The Ibis column says «Ibis kann nicht starten: …» | Click «Einrichten» there. |
| Another error | Open the log with Hilfe → «Protokoll anzeigen …» and choose the area `claude`, `antigravity` or `codex` (see [Log viewer](#log-viewer)). «Fehler melden» there sends a report. |

## Parents profile and settings

The parents have their own profile.

- Choose it in the profile menu at the bottom left like a child; the app then asks for the password.
- It has its own tabs: **Kinder** (children: create, edit, delete), **Freigaben** (approvals, for all children), **Fächer** (subjects: mission, learning method per topic, learning record, glossary, sources), **Material**, **Fortschritt** (progress) and **Einstellungen** (settings).
- After 15 minutes without a parents action it closes again, after an hour at the latest.
- A deleted profile goes to the folder `deleted/` in the data folder.

| Group | Setting | Effect |
|---|---|---|
| **Zugang** (access) | «Wer benutzt Ibis Tutor?» (who uses Ibis Tutor?) | «Kinder» (children; parents profile with a password) or «Erwachsene» (adults). See the adults mode below. |
| | «Eltern-Passwort» | Change the parents' password. |
| | «Neue Lektionen» (new lessons) | «Zuerst anschauen»: a lesson waits for the parents. «Direkt zeigen»: the child sees it right away, and the parents can withdraw it. |
| **Werkzeuge** (tools) | The list of agents | Switch on, order, set up, model and effort, see [Setting up an agent](#setting-up-an-agent). |
| | «Python (optional)» | Lets Ibis check its math with a calculation program and draw graphs. |
| | «Ibis darf im Internet nach Quellen suchen» (web search for sources) | If material on a topic is missing, Ibis looks for a few good pages. Each one waits for the approval of the parents. Needs Claude Code. |
| **Übungsmenge** (amount of practice) | «Aufgaben pro Übung», «Voci pro Übung», «Seiten pro Arbeitsblatt» | How many tasks, words and pages Ibis plans. The app suggests a value for each. |
| **Darstellung** (appearance) | «Farben» (colours) | Light, dark or following the system setting. |
| | «Woche beginnt am» | First day of the week in the calendar. |
| **Daten** (data) | «Datenordner» | Choose another folder. The app copies the data there, checks the copy and restarts; the old folder stays as a backup. It can also start empty there, or use Ibis data that is already in the folder. |
| **Updates** | «Zuletzt geprüft» | Time of the last check, with «Nach Updates suchen» (check for updates). |
| | «Automatische Updates» | On: the app looks for new versions and downloads them by itself. Off: only «Nach Updates suchen» looks. |
| | «Kanal» (channel) | «Stabil» takes only finished versions, «Vorabversionen» also pre-releases. |
| **Protokoll** (log) | «App-Log» | «Log öffnen» opens the folder of the log, «Log sichern …» saves it as a file. |

Adults mode («Erwachsene»):

- No profiles, no password and no approvals.
- One menu with all pages and «Einstellungen».
- Material is ready for practice right away, in a new subject if no subject matches.
- Name, age, course, interests and learning time are in the settings under «Lernen».
- «Sterne und Stufen zeigen» (show stars and levels) under «Darstellung» hides the rewards.

## Feedback

Anyone using the app can report a bug, a wish or a question as an issue in the public repository `lehmamic/ibis-tutor`.

| Where | Entry | Attached by default |
|---|---|---|
| Menu bar | **Hilfe → «Fehler melden …»** (report a bug) | bug, screenshot and log excerpt chosen |
| Menu bar | **Hilfe → «Feedback geben …»** (give feedback) | wish or question, nothing attached until chosen |
| App | «Feedback geben» in the sidebar (adults) or in the profile menu (kids) | |
| Log viewer | «Fehler melden» (see [Log viewer](#log-viewer)) | the chosen entries and the usual log excerpt |

### What is attached

- The app takes a screenshot of its window before the form opens.
- It adds a log excerpt: recent errors and warnings and the last 10 minutes, names already hidden.
- Screenshot, log excerpt and each technical detail (app version, macOS, agent, app page, update channel) are shown and can be deselected.
- Nothing about the child is added on its own.
- The form says clearly that the issue is public.

### Sending

1. «Auf GitHub öffnen» (open on GitHub) opens a prefilled new issue in the browser.
2. The person reads the whole text there and submits it themselves. This needs a GitHub account.
3. The screenshot is in the clipboard. Paste it into the field «Screenshot» on GitHub with ⌘V.

### Kids mode and adults mode

- In kids mode the child cannot send. «An die Eltern schicken» (send to the parents) saves the feedback as a draft.
- The parents find it under «Freigaben» → «Feedback», where they edit it, open it on GitHub or discard it.
- In adults mode it goes directly.

### From the log viewer

«Fehler melden» in the log viewer takes:

- the chosen entries (or a group) together with the usual log excerpt (recent errors and warnings and the last 10 minutes), in log order,
- the title from the worst of them,
- a screenshot of the main window.

## Log viewer

The app writes a log of what happens in it, without names and texts of the child. The menu **Hilfe** has three entries for it. Each needs the parents' password; in mode «Erwachsene» they are open.

| Entry | Effect |
|---|---|
| **«Protokoll anzeigen …»** (show log) | Opens the log viewer in a window of its own. |
| **«Protokoll im Finder zeigen»** (show log in Finder) | Opens the log folder. |
| **«Protokoll sichern …»** (save log) | Writes the whole log into one file. |

The log viewer:

- Shows entries newest first over all parts; each row has time, level, area, event and duration.
- Opens a row with a click on the arrow, a double click or Enter, and shows its fields and error as highlighted JSON, the stack folded.
- Filters by search text, time range, levels, «Nur Fehler und Warnungen» (only errors and warnings) and areas.
- Groups entries that belong together. The chip on a row shows only the group with its total time.
- «Live mitlesen» (follow live) adds new entries every 2 seconds.
- Click, ⌘-click and ⇧-click choose entries; «Kopieren» (copy), ⌘C or the context menu copy them as JSON lines.
- «Fehler melden» opens the feedback form (see [Feedback](#feedback)).

While «Live mitlesen» is on, the parents' access stays open, at most for an hour.

## For developers

These sections describe how the app is started, built, released and configured: [Starting](#starting), [How agent setup works](#how-agent-setup-works), [Python for the math scripts](#python-for-the-math-scripts), [Feedback and log internals](#feedback-and-log-internals), [Building and publishing the app](#building-and-publishing-the-app), [Release](#release), [Updates](#updates), [Version and migrations](#version-and-migrations), [Structure](#structure) and [Technologies](#technologies).

## Starting

```sh
npm install        # once: download all building blocks
npm run dev        # start the app for development (changes show right away when you save)
npm start          # build the finished app and start it
npm run dist       # pack and sign the app: release/Ibis-Tutor-<version>-mac-universal.dmg (on the Mac, stops without a certificate in the keychain)
npm run dist:unsigned  # the same without an Apple certificate (only signed ad hoc)
npm run dist:nosign    # without any signature, this is how the full build of a pull request packs (does not start on Apple Silicon)
npm run pack:smoke -- --mac --arm64  # only the app folder for one architecture, how every pull request checks packing
npm test           # automatic tests of the logic
npm run typecheck  # TypeScript 7 checks all files (ESLint reads the types through TypeScript 6, see ADR-007)
npm run lint       # ESLint checks the code (lint:fix also sorts the imports)
npm run format     # Prettier formats the code (format:check only checks)
git config blame.ignoreRevsFile .git-blame-ignore-revs   # git blame skips the formatting commits
node scripts/live-ibis.ts  # plays a child against the real Claude Code (takes about 10 minutes), logs how long the child waits
node scripts/live-file-access.ts  # checks with the real Claude Code that a job reads its own folder, material and scans, and nothing outside (macOS, needs Microsoft Edge)
node scripts/live-antigravity.ts [files|security|practice]  # checks the Antigravity adapter with the real agy: material, a scan, a short practice, and what it must not read or do (macOS, needs agy 1.6.0 with a login in the configuration folder of the app, and Microsoft Edge)
node scripts/live-codex.ts [connection|files|security|practice|limits]  # the same for the Codex adapter with the real codex, plus the test call of the settings, a PDF, the models and the quota (macOS, needs codex 0.179.0 with a login in the configuration folder of the app, and Microsoft Edge)
node scripts/live-failover.ts [antigravity|codex]  # checks with the real Claude Code and the real second agent (default Antigravity) that an order and a running practice go on with it when the quota of Claude counts as used up (macOS, about 1 minute)
node scripts/live-skills.ts  # checks with the real Claude Code that every Ibis skill loads from the skill store, no skill of the user reaches it, and a maths script runs (macOS, needs the app's Python)
node scripts/live-representations.ts sample <folder>  # writes a synthetic maths sheet (no private data) as a PNG into <folder>
node scripts/live-representations.ts run <folder>     # one real material job per photo: library searches, drawings, images back to Claude, new templates, crops (needs rsvg-convert)
node scripts/measure-startup.ts 6  # after npm run build: starts the app 6 times and prints the start times (fails over the target)
```

### Agents

Ibis needs one agent, installed and logged in: Claude Code, Antigravity or Codex. Set it up in the app under Einstellungen → «Werkzeuge» (see [Setting up an agent](#setting-up-an-agent)). For Claude Code, a login with `claude` in the terminal counts too. Without an agent the app starts, but Ibis is missing (chat, learning plan, exercises, worksheets, reading material).

### App name during development

During development the app runs in the Electron program from `node_modules`. After every `npm install`, `scripts/dev-app-name.ts` renames this program and signs it again (only on the Mac, only in `node_modules`).

Why: so that the Mac shows «Ibis Tutor» with the app icon in the menu bar and at Cmd-Tab instead of «Electron».

### Data folder

The data is in `~/.ibis-tutor`, one folder per child.

- The parents can choose another folder in the settings.
- The choice is saved in `location.json` in the configuration folder of the app (macOS: `~/Library/Application Support/Ibis Tutor/`), see `src/main/infrastructure/persistence/location.ts`.
- `location.json` also keeps a copy of the parents' password fingerprint. When the chosen folder is missing, the app never creates a new one there, and going back to the standard folder needs the password.
- To try the app with another folder: `IBIS_HOME=/tmp/ibis-test npm run dev`. This wins over everything else; more variables are listed under [Environment variables](#environment-variables).

Contents of the data folder:

| Path | Content |
|---|---|
| `version.json` | format version |
| `backups/` | copies made before migrations |
| `parents.json` | the parents' password hash (`src/main/infrastructure/auth/password.ts`) |
| `settings.json` | settings. `adultProfile` names the adults' profile (new folders use `kids/default`). `amounts` holds only the parents' deviations from the suggested «Übungsmenge» (`tasksPer10`, `wordsPer10`, `pagesPerSheet`, see `src/main/domain/practice/amounts.ts`); a missing or broken value means the suggestion. |
| `deleted/` | deleted profiles |
| `representations/` | the shared representation library: `library.json` and the crop each version was made from as `<id>/v<n>-original.png` (ADR-023) |
| `agent-skills/` | the skill store: the copied skills in `.agents/skills/`, and the link `.claude/skills` for Claude Code (ADR 028) |
| `kids/<id>/` | one folder per child: `learning.json` (the learning state of every word and task), `ratings.json` (the child's self-rating per topic, with a date), `lessons.json` (the lessons of the child with their progress), `references.json` (the reference sheets, one per topic with all its versions), `avatars.json` (the child's own pictures: drawn by Ibis, built or uploaded, at most 24), `prints/` (the last printed PDF of each reference sheet and glossary), `journal.jsonl`, `events.jsonl`, `tutor/current.json`, `tutor/alone.json`, `tutor/talk.jsonl`, `sessions/`, `inbox/`, `material/` (the uploaded photos and PDFs), `originals/` (the crops of single exercises, `<jobId>-<n>.png`) and `worksheets/` (each sheet as `<id>.json`, its printed `<id>.pdf` and the returned photo `<id>-scan.<ext>`) |

## How agent setup works

What to click is in [Setting up an agent](#setting-up-an-agent); this section explains what the app does. An agent is the program that does Ibis' work. The app knows Claude Code, Antigravity and Codex (ADR-032). Each has an adapter. Antigravity and Codex work only on macOS, because they run in the app's sandbox (ADR-034, ADR-037).

At the start, the app checks every agent at the same time:

| | Claude Code | Antigravity | Codex |
|---|---|---|---|
| Version | `claude --version`, at least 2.1.38 | `agy --version`, at least 1.6.0 | `codex --version`, at least 0.179.0 |
| Login | `claude auth status --json` | `agy login --status` | `codex login status` (exit code) |
| Home | the user's | Ibis' own: `agents/antigravity` in the configuration folder; the login is a file in it, not an entry in the keychain | Ibis' own: `agents/codex` in the configuration folder |
| Models | a fixed list | `agy models` | `model/list` of `codex app-server` |
| Effort | yes | no, the models carry it in their name | yes |
| Quota | the limit a call reports; no «Kontingent anzeigen» | `agy usage --json`, on «Kontingent anzeigen» and when a call fails on the quota | `account/rateLimits/read` of `codex app-server`, on «Kontingent anzeigen» and when a call fails on the quota without a reset time |

- An agent is missing, too old, not logged in or ready. These are states, not errors. A version that cannot be read does not count as too old.
- The **active** agent is the first one in the settings that is switched on, has an adapter, is ready and whose quota is not used up. If the quota of every ready agent is used up, it is the first of these. If no agent is ready, it is the first one in the list that has an adapter.
- What an agent needs: its `IAgentSetup` in `src/main/infrastructure/agents/<agent>/`. The jobs (install, update, login) run in `src/main/infrastructure/setup/`.

«Automatisch» keeps each job's own effort. `IBIS_TUTOR_MODEL` fixes the model of the Claude agent.

### When a quota is used up

The app changes to the next agent of the list by itself (ADR-035).

- A job is sent again to the next agent. Its card names the agent and why it changed.
- A talk or a practice goes on at the same place. The child gets no message about it.
- The used-up agent is not asked again before its reset. Without a known reset the app waits 15 minutes. A login or a successful test call ends the wait.
- The settings show the limit, the reset and who works until then.
- If every agent is used up, the Ibis column says from when on Ibis is back.
- A search for web sources needs Claude Code. While its quota is used up, the search fails with a message.

`IBIS_LIMIT_FAKE=claude` makes the quota of an agent count as used up, `IBIS_LIMIT_FAKE=claude=60` with a reset in 60 minutes. `node scripts/live-failover.ts` uses it to check the change with the real agents.

### Where setup is offered

- In a new data folder, the screen «Ibis einrichten» comes before everything else, with the choice of the agent. Its one button, «Weiter» (continue) or «Später» (later), saves the choice: the agent moves to the first place and is switched on, the others keep their switch.
- On the first start on a computer with a known data folder, the screen shows when the active agent is not ready or Python is missing.
- Later, a problem with the active agent shows in the Ibis column, and «Einrichten» (set up) opens its setup.
- The settings under «Werkzeuge» (tools) list every agent, also one that is not logged in or cannot be used yet.
- In the mode «Kinder», installing, logging in and choosing need the parents' password (it is the account of the parents). Before the first password is set, at the very first start, they are open.

### Install and log in

| Action | What happens |
|---|---|
| **Install** | Starts only after «Ja, installieren» (yes, install). Runs the official installer, `curl -fsSL https://claude.ai/install.sh \| bash`, `curl -fsSL https://antigravity.google/cli/install.sh \| bash` or `curl -fsSL https://chatgpt.com/codex/install.sh \| sh` (Windows: the `.ps1` of the same address). Needs no Homebrew, no Node and no administrator password, and puts the program into `~/.local/bin`. Whoever prefers to type it gets the command to copy, or opens it in the terminal (Mac: a `.command` file). |
| **Update** | For a program that is too old: `claude update`, `agy update` or `codex update`. A program from Homebrew gets the `brew upgrade` command to copy instead. |
| **Log in** | Starts `claude auth login`, `agy login` or `codex login`. The login page opens in the browser, then the app goes on by itself. If Claude's page shows a code, it is pasted into the app. If Antigravity's login fails, «Mit einem Code anmelden» (log in with a code) runs `agy login --no-browser`. The login also works in the terminal. |

### Checks and errors

- The setup and the status of an agent show where its program was found (the path).
- An agent has a «Testaufruf» (test call): a short call without tools, for an agent with an adapter. It shows how long the call took, or why it failed (not found, not logged in, too slow, other error) and what to do. It ends after 30 seconds and needs the parents' password like installing.
- «Ibis zeichnet» (draw an avatar) shows the elapsed seconds and «Abbrechen» (cancel), which ends the agent's call.
  - After about 40 seconds it says that it takes longer than usual.
  - After 90 seconds the call ends.
  - If it fails, the app says why and offers «Nochmals versuchen» (try again) and two pictures from the built-in drawer.
  - If drawing is slow with Claude Code, update it (`claude update`): an old version uses an older, slower model. The log field `resolvedModel` names the model.
- Every call is in the app log, in the agent's own area (`claude`, `antigravity` or `codex`).
- If the agent does not answer in the chat, the app checks right away. The Ibis column then names the active agent, for example «Ibis kann nicht starten: Codex ist nicht angemeldet» (Ibis cannot start: Codex is not logged in), and leads to the login with «Einrichten». When the agent is ready afterwards, Ibis greets again right away.

`IBIS_TOOLS_FAKE=claude=ready,antigravity=loggedOut,codex=ready` shows states (`missing`, `tooOld`, `loggedOut`, `ready`) without asking the real programs (for screenshots). A plain value such as `ready` means Claude Code; an agent that is not named is missing.

## Python for the math scripts

The skill `solve-math-rigorously` checks calculations with Python scripts (sympy, numpy, matplotlib, pillow) and draws graphs. Python is optional: without it, the skill calculates without scripts.

### Setup

- In the settings under «Werkzeuge» there is the line «Python (optional)».
- On the first start on a computer, the app shows «Ibis einrichten» even if only Python is missing; its button goes on without Python.
- While the Python packages install, the button on that screen («Weiter» or «Später») and «Fertig» (done) in the setup dialog of the Ibis column are disabled until the installation ends (done, failed or cancelled with «Abbrechen»). Before it starts, they stay enabled because Python is optional.
- The app looks for Python 3.9 or newer, in this order: Homebrew, python.org, then the Python from Apple.
- It asks `/usr/bin/python3` only if Apple's developer tools are there (`xcode-select -p`). Why: otherwise macOS opens Apple's installation window.
- If Python is missing: «Werkzeuge von Apple installieren …» (install Apple's tools) opens `xcode-select --install` after a question, or «python.org öffnen» (open python.org).
- **Installieren …** (Install), after a «Ja», creates its own Python folder (venv) in the configuration folder of the app (macOS: `~/Library/Application Support/Ibis Tutor/python`, not in the data folder) and installs the `requirements.txt` of the skills there.
- A stamp with the hash of these files shows whether the folder still fits. If a skill update brings new packages, «Installieren …» shows again.

### Sandbox

When Python is ready, the agent gets the Ibis tool `run_skill_script(skill, script, args)` instead of a shell (ADR-029). The app runs the script itself (`src/main/infrastructure/skills/SandboxSkillScripts.ts`):

- Only a `.py` file directly in the `scripts/` folder of an installed skill; no paths, no `..`, no link out of `scripts/`, no shell.
- With the Python of the app's own folder, inside `sandbox-exec` with the profile of `src/main/infrastructure/skills/sandboxProfile.ts`.
- No internet.
- Writes only in a calculation folder in the temp folder of the computer, never in the child's folder (its files are the child's data).
- Reads only what is on a short list: the system, Python, the skill, the child's folder and the calculation folder. Everything else is closed, also other users, external drives and old copies of the data folder.
- Starts no other program than this Python.
- At most 60 seconds and 64 KiB of output per stream.

Why: the scripts read formulas with sympy, and that can run Python code. The sandbox makes sure that a formula from uploaded material cannot do any harm.

Limits:

- Only on the Mac (`sandbox-exec`). The agent and its version do not matter.
- On Windows and Linux, Python stays off.

`IBIS_PYTHON_FAKE=missing|noPackages|ready` shows a state without asking the real Python.

## Feedback and log internals

### Feedback URL and files

- The app needs no token: «Auf GitHub öffnen» opens `/issues/new?template=…`. The issue forms in `.github/ISSUE_TEMPLATE/` set the labels `feedback` and `bug` or `enhancement`.
- A picture cannot travel in a URL, so the screenshot goes to the clipboard. The prefilled text of the field «Screenshot» asks to paste it with ⌘V.
- A URL is kept under 8000 characters. The log is cut first, oldest lines first and warnings and errors last. Then the technical details are dropped, and the text of the field «Screenshot» at the very end.
- Title and description are never cut. If they alone are too long, the whole text goes to the clipboard instead.
- The files (`feedback.json`, `screenshot.png`, `log.txt`) are in `feedback/<id>/` in the config folder (on macOS `~/Library/Application Support/Ibis Tutor/`), not in the data folder. Why: feedback also works when the data folder is missing.
- The 5 newest sent ones are kept; drafts stay until the parents decide.

### Log files

- The log is JSON lines: `main.log` plus up to four older parts.
- Only with `IBIS_DEBUG` it also holds the texts of the conversations with the agent. Feedback and «Protokoll sichern …» leave those entries out (ADR-033).
- The log viewer reads only through the query `ReadLog` (pages of 300 entries, broken lines skipped).
- It groups entries with the same `correlationId`, else `jobId`, else `sessionId`.

## Building and publishing the app

`npm run dist` packs the app with [electron-builder](https://www.electron.build) (settings in `electron-builder.yml`). On the Mac, this makes a `.dmg` for Apple Silicon and Intel: open it and drag «Ibis Tutor» onto the folder «Programme».

### Workflows

Three workflows run on GitHub (`.github/workflows/`): Build (with its full build), Warm caches and Release. On `main`, only the release runs.

| Workflow | Trigger | What it does |
|---|---|---|
| **Build** | every pull request (not again on `main`: only what the pull request has already checked arrives there) | Runs the checks in parallel, each as its own job on Linux: `Typecheck`, `Lint`, `Format` (`format:check`) and `Test`. Next to them, `Pack (smoke, mac arm64)` packs the app on a Mac for Apple Silicon only (`npm run pack:smoke -- --mac --arm64`). `All checks` waits for all jobs. |
| **Full build** | label `full-build` on the pull request, or Actions → Build → Run workflow; also on a pull request that changes only docs | After the checks, `Build (mac)` packs the universal `.dmg` and `.zip` without signing and attaches them to the run under «Artifacts» (`ibis-tutor-mac-unsigned`). |
| **Warm caches** | by hand (Actions → Warm caches → Run workflow) | `Warm caches` fills `main`'s caches for `node_modules` and the Electron downloads. |
| **Release** | by hand (Actions → Release → Run workflow, asks for the version) | Builds, signs and notarizes the app and publishes a GitHub release, see below. The run is titled `Release <version>`. |

Build details:

- `Pack (smoke, mac arm64)` packs a folder without `.dmg` and without signing. It only shows that packing works and keeps nothing.
- A pull request that changes only Markdown files in the top folder or files in `docs/` skips packing. Markdown in `skills/` and `.agents/` ships in the app and counts as code.
- `All checks` is green when no job failed. It is the one check to require before a merge.
- The full build's `.dmg` and `.zip` do not start on Apple Silicon. To try the app on the Mac, use `npm run dist:unsigned`.
- A pull request can only read its own caches and those of `main`.
- A release run refreshes `main`'s Linux and mac Intel caches.
- When new pull requests start cold (for example `Pack (smoke, mac arm64)`), run Warm caches by hand.

Release details:

- Asks for the version when it starts and names the run `Release <version>` (e.g. `Release 1.0.0-alpha.8`).
- The typed version must match `package.json`, with or without a leading `v`.
- Builds the app, signs and notarizes it, puts the tag `v<version>` on the commit and publishes a GitHub release with the `.dmg` and the files for the updates in the app (see [Updates](#updates)).
- Versions with `-` (e.g. `1.0.0-alpha.4`) are marked as a pre-release.
- Before starting it, go through the checklist in [Release](#release).
- The workflow stops if the typed version differs from `package.json`, the tag already exists or the release notes for the version are missing.
- The release text on GitHub is the notes file, followed by the list of pull requests.

### Signing

The release signs the app with the Apple certificate «Developer ID Application» and has Apple notarize it. Certificate and key are stored as secrets on GitHub. Setup and renewal: [docs/signing.md](docs/signing.md).

### Self-packed apps

An app packed with `npm run dist:unsigned` is only signed ad hoc. If its `.dmg` was downloaded or sent, macOS does not open the app on the first start. Allow it in one of two ways:

- In the terminal: `xattr -dr com.apple.quarantine "/Applications/Ibis Tutor.app"`, then start it.
- In System Settings → Privacy & Security: «Dennoch öffnen» (Open Anyway), for about an hour after the start attempt.

The `.dmg` files from the full build runs of pull requests (label `full-build`) are not signed at all. On Apple Silicon they do not start, even after `xattr`.

### Windows

Windows comes later. `electron-builder.yml` already has a `win` part. The build workflow then needs a Windows entry in its matrix (`windows-latest`, files `release/*.exe` and `release/latest.yml`).

### `PATH` of a Finder start

An app started from the Finder does not know the `PATH` from the terminal. `src/main/infrastructure/system/shellPath.ts` fetches the `PATH` of the login shell at the start and adds the usual folders (`~/.local/bin`, Homebrew).

Why: so that the app still finds `claude`, `agy` and `codex`.

## Release

This checklist holds for every release. Go through it in order and stop when a step fails.

1. **Checks green** on the release branch: `npm run format`, `npm run lint`, `npm run typecheck`, `npm test`, `npm run build`.
2. **Release notes** in `docs/releases/<version>.md`, in German for the parents: first «Was das Kind merkt», then «Für die Eltern», «Daten» (migrations of this release) and a short «Umbau im Hintergrund». Compare with `git log v<last version>..main`.
3. **Version** raised in `package.json` and `package-lock.json` (`npm version prerelease --preid alpha --no-git-tag-version`) and in [Version and migrations](#version-and-migrations).
4. **Migration test with real data**, only locally:
   - Copy `~/.ibis-tutor` into a folder outside the repo.
   - Start the new version on the copy: `npm run build`, then `IBIS_HOME=<copy> IBIS_CONFIG_DIR=<empty folder> IBIS_LOG_DIR=<empty folder> npx electron .`. Why: the real configuration and the app log stay untouched.
   - Check that the app starts without errors and the profiles, plans and material are there.
   - Never put the copy or anything from it into the repo.
5. **Merge** the release pull request (version, notes) into `main`.
6. **Start the workflow** «Release» (Actions → Release → Run workflow on `main`) and type the version from `package.json`.
7. **Update arrives on both Macs**: «Nach Updates suchen» in the parents settings shows the new version, «Neu starten und installieren» (in the sidebar «Jetzt installieren») restarts with it; «Einstellungen» shows the new version.
8. **Smoke test on both Macs** with the new version: practise a few tasks, upload material, let Ibis draw an avatar. If something fails:
   - look in Hilfe → «Protokoll anzeigen …» and save it with «Protokoll sichern …» (or «Einstellungen» → «Protokoll» → «Log sichern …»);
   - the log is in `~/Library/Logs/Ibis Tutor/`; the calls are in the area of the agent in use (`claude`, `antigravity` or `codex`).
9. **Note it** in the project history: version, date, what the smoke tests showed.

## Updates

The app updates itself from the [GitHub releases](https://github.com/lehmamic/ibis-tutor/releases).

- `src/main/infrastructure/updates/updates.ts` holds the rules.
- `src/main/infrastructure/updates/updateEngine.ts` downloads and installs with [electron-updater](https://www.electron.build/auto-update).

### Behaviour

| Setting | Behaviour |
|---|---|
| **Automatic updates** on (default) | Shortly after the start and then every 4 hours, the app looks for a newer version and downloads it in the background. At the bottom left, «Update bereit» (update ready) shows up; a click on «Jetzt installieren» (install now) restarts the app with the new version. In the settings the button is called «Neu starten und installieren». Without the click, the update installs at the next quit. |
| **Automatic updates** off | The app looks only when the parents press «Nach Updates suchen». It downloads a found version only after «Herunterladen und installieren» (download and install). |
| **Channel** «Stabil» (stable) | Takes only finished versions. |
| **Channel** «Vorabversionen» (pre-releases) | Also takes pre-releases (`1.2.0-beta.1`). |

- Test versions are always called `alpha.N` or `beta.N`; the release workflow checks this. Why: electron-updater does not find other words like `rc`, and from `beta` there is no way back to `alpha`.
- If the app is opened for the first time with a pre-release, «Vorabversionen» is set, otherwise «Stabil».
- The settings are in `settings.json` under `updates` (`auto`, `channel`, `lastCheck`).
- Only the parents change them. Anyone may press «Jetzt installieren»; a running exercise goes on after the restart.

### Release files

- Every release has, next to the `.dmg`, a `.zip` of the app, `latest-mac.yml` and `.blockmap` files.
- A Mac installs only updates that are signed with the same certificate; the release workflow signs them.
- Older releases without these files do not count as an update.

### Environment variables

For testing and trying out, environment variables win over the settings.

| Variable | Effect |
|---|---|
| `IBIS_HOME=<folder>` | other data folder |
| `IBIS_CONFIG_DIR=<folder>` | other configuration folder (for `location.json`, Python, the own homes of Antigravity and Codex and the window's storage), so that tests do not touch the real one |
| `IBIS_TUTOR_MODEL=<model>` | fixed model of the Claude agent |
| `IBIS_AUTO_UPDATE=on\|off` | automatic updates fixed on or off |
| `IBIS_UPDATE_CHANNEL=stable\|prerelease` | fixed channel |
| `IBIS_UPDATE_INTERVAL=<minutes>` | how often it looks (default 240) |
| `IBIS_UPDATE_URL=<url>` | updates from this folder instead of GitHub (needs `latest-mac.yml`); also works during development |
| `IBIS_LIMIT_FAKE=<agent>[=<minutes>],…` | the quota of the agents counts as used up, with a reset in that many minutes (see [When a quota is used up](#when-a-quota-is-used-up)) |
| `IBIS_TOOLS_FAKE=<agent>=<state>,…` | the agents count as `missing`, `tooOld`, `loggedOut` or `ready`; a plain state means Claude Code (see [How agent setup works](#how-agent-setup-works)) |
| `IBIS_PYTHON_FAKE=missing\|noPackages\|ready` | Python counts as missing, without packages or ready (see [Python for the math scripts](#python-for-the-math-scripts)) |
| `IBIS_LOG_DIR=<folder>` | the app log goes there instead of the system's log folder (macOS `~/Library/Logs/Ibis Tutor/`) |
| `IBIS_VIEW=<page>` | the main window opens with this page hash, e.g. `plan` or `log-viewer` (the log viewer; with `IBIS_SMOKE` for a screenshot of it) |
| `IBIS_DEBUG=1` | the app log also writes `debug` entries: every request with its duration, and the texts sent to and answered by the agent and its tools. These hold what the child wrote; they stay on this computer ([Log files](#log-files)) |
| `IBIS_CLAUDE_LOG=<file>` | appends every raw output line of the agents to this file (used by the live scripts). It holds the conversation texts |
| `IBIS_FSYNC=off` | writes do not wait for the disk (fsync); only for `npm test` (set in `test/test.env`), never for the app |
| `IBIS_SMOKE=<picture.png>` | self-test: takes a screenshot once the first page has its data, writes the start times to `<picture.png>.startup.json`, prints one line `ibis startup: …` and quits; the window stays hidden (offscreen) and the app has no Dock icon, so it never takes the focus |
| `IBIS_THEME=light\|dark` | with `IBIS_SMOKE`: forces the light or dark theme for the screenshot |
| `IBIS_SMOKE_SIZE=<width>x<height>` | with `IBIS_SMOKE`: window size for the screenshot, e.g. `1600x1000` |
| `IBIS_SMOKE_JS=<script>` | with `IBIS_SMOKE`: JavaScript the window runs before the screenshot; its errors go to `<picture.png>.log` |
| `IBIS_UPDATE_FAKE=<version>\|none\|error` | no download, a pretend release page (for screenshots and for trying out the interface) |

Example: `IBIS_UPDATE_FAKE=9.9.0 IBIS_HOME=/tmp/ibis-test npm run dev` shows the finished update after «Nach Updates suchen».

## Version and migrations

The app version is in `package.json` and follows [Semantic Versioning](https://semver.org) (right now `1.0.0-alpha.13`).

- The parents see it in the parents profile under «Einstellungen».
- To bump it: `npm version prerelease --preid alpha --no-git-tag-version` (or `patch`, `minor`, `major`).

When the structure of the data folder changes, a migration brings older folders up to date at the start (`src/main/infrastructure/persistence/migrations/`).

- `version.json` in the data folder records the format (`format`), the last app version (`app`), the app version that created the folder (`since`) and which migrations have run.
- A new folder (first start, or newly installed without old data) gets the newest format right away. Only the migrations of later versions run on it.
- At the start, all migrations whose number is greater than `format` run in order, before the window opens.
- Before that, a copy of the folder goes to `backups/` (the five newest stay).
- Migrations never throw an exception. If one fails (or the backup), the series stops there, the app starts anyway, and the next start tries again. If the backup fails, no migration runs.

To add a migration:

1. Create a file `NNN-what-it-does.ts` with the next number.
2. Add it at the end of `MIGRATIONS`.
3. Add a test with a folder in the old format in `test/migrations.test.ts`.

Shipped migrations are never changed.

| Format | Migration | since |
|---|---|---|
| v1 | Move the data folder from `~/.ibis-studio` to `~/.ibis-tutor` | 1.0.0-alpha.3 |
| v2 | `settings.json` with mode «Kinder» for folders that already have children or a password | 1.0.0-alpha.4 |
| v3 | `settings.json` names the profile adults learn with | 1.0.0-alpha.5 |
| v4 | Remove `ibis-chat.json`: the Ibis column starts empty at every app start | 1.0.0-alpha.5 |
| v5 | Subjects have topics (`topics.json`); words, tasks and material know their job | 1.0.0-alpha.5 |
| v6 | Worksheets know the topics of their tasks | 1.0.0-alpha.5 |
| v7 | Material holds a list of files | 1.0.0-alpha.5 |
| v8 | The profile says `about` instead of `goal`; topics keep the objectives of approved material | 1.0.0-alpha.6 |
| v9 | Goals keep their topics and the old free lines in a scope (`scope.topicIds`, `scope.limit.text`) | 1.0.0-alpha.7 |
| v10 | Words and tasks share one learning state per item in `learning.json` (before: `flashcards.json` for words only); subjects have no level any more | 1.0.0-alpha.8 |
| v11 | Maths tasks may carry a `check`, a `reading` and hints in steps, wrong answers a diagnosis; no data changes, the version keeps an older app out | 1.0.0-alpha.8 |
| v12 | Jobs may search the web for sources (`source-search`) and hold finds (`source`, material with source `web`); `sources.json` may list rejected addresses; no data changes, the version keeps an older app out | 1.0.0-alpha.9 |
| v13 | The self-rating of a topic moves from the goals (`topicLevels`) to the child (`ratings.json`, per topic with a date) | 1.0.0-alpha.9 |
| v14 | The shared representation library `representations/library.json` (templates with versions and crops), tasks with `representation.source` and `original`, crops in `kids/<id>/originals/`, jobs of kind `representation`; no data changes, the library starts empty, the version keeps an older app out | 1.0.0-alpha.9 |
| v15 | A returned worksheet lists one photo per page (`scans`; before: one `scan`) | 1.0.0-alpha.9 |
| v16 | Levels need more stars each (`levelFloor` and `levelFloorStars` keep the old level), the profile remembers overcome stumbling blocks (`overcomeBlocks`) and secured topics (`securedTopics`); all stars stay | 1.0.0-alpha.9 |
| v17 | Stumbling blocks belong to topics and are derived from answers and approved sheets: subjects lose `stumblingBlocks`, an approved job without a topic gets the topic of its words and tasks; learning records gain the kind `wobbling` | 1.0.0-alpha.9 |
| v18 | Plan steps get the kind `finalPass` (the final pass over the whole scope before an exam); no data changes, old plans stay valid, the version keeps an older app out | 1.0.0-alpha.9 |
| v19 | Lessons: `kids/<id>/lessons.json` (lessons of app blocks with their progress), jobs of kind `lesson`, plan steps of kind `lesson` with `lessonId`, the setting `lessonApproval`; no data changes, the file starts empty, the version keeps an older app out | 1.0.0-alpha.10 |
| v20 | Reference sheets: `kids/<id>/references.json` (one sheet per topic with its versions), jobs of kind `reference`, printed sheets and glossaries in `kids/<id>/prints/`; no data changes, the file starts empty, the version keeps an older app out | 1.0.0-alpha.10 |
| v21 | `settings.json` keeps a list of agents (`agents`); the Claude model (`model`) moves into the Claude agent | 1.0.0-alpha.11 |
| v22 | Own pictures: `kids/<id>/avatars.json` keeps every picture Ibis drew and every uploaded photo; a profile picture that is not from the gallery (drawn SVG or photo) moves into it | 1.0.0-alpha.11 |
| v23 | The old skill folders (`claude-plugin`, `.claude/skills`) go away; the app writes `agent-skills/` at the start | 1.0.0-alpha.11 |
| v24 | Worksheets may hold the time of printing (`printedAt`), missing tasks and added photos; no data changes, the version keeps an older app out | 1.0.0-alpha.12 |
| v25 | Notes may hold feedback on a worksheet (`topicId`, `feedback`), diagnoses a text for the child (`kidText`); no data changes, the version keeps an older app out | 1.0.0-alpha.12 |
| v26 | The list of agents in `settings.json` names Antigravity, switched off; everything else stays | 1.0.0-alpha.12 |
| v27 | Finished jobs name the agent that did them (`timing.agent`); up to now that was always Claude | 1.0.0-alpha.12 |
| v28 | Homework photos: jobs of kind `photo-reading` with `homework`, exercises with `homeworkJobId`; no data changes, the version keeps an older app out | 1.0.0-alpha.13 |
| v29 | The list of agents in `settings.json` names Codex, switched off; everything else stays | 1.0.0-alpha.13 |
| v30 | Language subjects keep a language profile (`subjects.json`: `languages`), words and tasks carry the tag of their language (`questionLang`, `answerLang`); listening stays off until the parents turn it on | 1.0.0-alpha.13 |

## Structure

| Folder | Content |
|---|---|
| `src/main/` | Electron main process in four layers (`domain`, `application`, `infrastructure`, `presentation`, see `docs/architecture.md`): window, saving files, parents password, settings and data folder, setting up the agents (`infrastructure/setup/`) and running them (`infrastructure/agents/`), Ibis: conversations (`application/conversation/`), MCP server (`infrastructure/ibis/`, tools in `presentation/mcp/`), exams, plans and worksheets. `index.ts` only plugs Electron in and opens the window. |
| `src/preload/` | Preload: the only functions the renderer may call |
| `src/renderer/` | Renderer in React: pages (`pages/`), windows (`dialogs/`), building blocks (`components/`), logic (`lib/`), design tokens (`theme/`) |
| `src/shared/contracts/`, `src/shared/views/` | What the window and the main process agree on (inputs, settings values, dates) and what the window shows (TypeScript types; rules live in the main process) |
| `skills/` | our own skills for the agent (reading material, guiding an exercise, checking worksheets) |
| `.agents/skills/`, `skills-lock.json` | skills from others (teaching, checking math), fetched with `npx skills`; update by the steps in [`skills/VENDORED.md`](skills/VENDORED.md#update) |
| `test/` | Tests that belong to no single file: architecture, consistency, migrations, `writingHandlersRaiseEvents` and the integration tests that run the real composition root; the shared fakes and helpers. A unit test sits next to its file (`TopicBook.test.ts` beside `TopicBook.ts`) |
| `docs/` | Brainstorming, architecture, decisions (ADRs in `docs/adr/`), analyses (`docs/analyses/`), history |
| `prototype/` | The first clickable prototype (just to look at) |
| `reference/lernstation/` | Code of the old Lernstation as a template |

More about this in [`docs/architecture.md`](docs/architecture.md).

## Technologies

Electron · React · TypeScript · Vite (with electron-vite) · next-yak (styling, like in the DM tool) · Claude Code, Antigravity or Codex as the agent

The role of each technology is in [`docs/architecture.md`](docs/architecture.md#technologies).
