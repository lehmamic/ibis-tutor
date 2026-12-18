# Ibis Tutor

Ibis Tutor is a desktop learning app for children, built together with the child it is for. It supports planning exams and homework, practising in short sessions and learning study techniques.

Claude Code drives the app. Ibis, the tutor, sits in a column on the right of every page and:

- plans exams and topics with the child,
- guides exercises,
- makes worksheets and checks them from a photo,
- adjusts the plan after every result,
- reads photographed notebook pages or typed topics and turns them into exercises.

This README has two parts: [For users and parents](#for-users-and-parents) (install, use, settings) and [For developers](#for-developers) (build, release, configuration, data format). The architecture is in [`docs/architecture.md`](docs/architecture.md).

## Overview: the app starts empty

The app ships without content. All content comes in through the app itself:

1. On the first start, the app asks whether children or adults learn with it. For children, the parents set a password and create the first child. Adults can start right away.
2. The child uploads photos from the notebook.
3. Claude reads them and suggests words and exercises.
4. The parents approve the suggestions. Adults need no approval.
5. The child practises.

## For users and parents

The sections [Installing](#installing), [Starting](#starting), [Parents profile and settings](#parents-profile-and-settings), [Feedback](#feedback) and [Log viewer](#log-viewer) describe how to install and use the app.

## Installing

### What you need

| Requirement | Details |
|---|---|
| Mac | **macOS** 12 (Monterey) or newer, Apple Silicon or Intel. There is no version for Windows and Linux yet. |
| Claude account | A subscription (for example Claude Pro) for [Claude Code](https://claude.com/claude-code). |
| Python (optional) | Ibis checks its math with a calculation program, see [Python for the math scripts](#python-for-the-math-scripts). |

Ibis runs on Claude Code: the chat column, the learning plan, exercises, worksheets and reading material (photos or typed topics). Without Claude Code the app starts, but Ibis is missing. Because all content comes in through Ibis, the app then stays empty.

Nothing has to be installed beforehand. The app sets up Claude Code itself (see [First start](#first-start)). Homebrew is not needed.

### Download and install

1. Open the [Releases](https://github.com/lehmamic/ibis-tutor/releases). The newest version is at the top. Right now all releases are marked «Pre-release», and there is no «Latest» yet.
2. Download `Ibis-Tutor-<version>-mac-universal.dmg`.
3. Open it and drag «Ibis Tutor» onto the folder «Programme» (Applications).
4. Start «Ibis Tutor» with a double-click.

The releases are signed with an Apple certificate and notarized by Apple. macOS asks at most once whether to open the app downloaded from the internet. Only versions up to 1.0.0-alpha.3 and self-packed apps need an extra step, see [Older or self-packed versions](#older-or-self-packed-versions).

### First start

1. In a new data folder, the app first shows «Ibis einrichten» (set up Ibis).
   - It finds the agents on the computer and proposes one that is ready. Choose an agent, install it and log in; the app does both (details in [Setting up the agents](#setting-up-the-agents)).
   - With a data folder that is already set up, the screen shows on the first start on a computer when the active agent is not ready or Python is missing; «Weiter» (continue) goes on without it.
   - While the Python packages install, «Weiter» and «Später» are disabled until the installation ends (done, failed or cancelled with «Abbrechen»). Before it starts, both stay enabled because Python is optional.
   - «Später» (later) goes on without Ibis until the next start.
   - Everything on this screen is also available later in the settings under «Werkzeuge» (tools), see [Parents profile and settings](#parents-profile-and-settings).
2. The app asks whether children or adults learn with it.
   - «Kinder» (children): the parents set a password and create the first child. From then on, setting up an agent needs this password.
   - «Erwachsene» (adults): start right away (see [Parents profile and settings](#parents-profile-and-settings)).

### Keeping it up to date

| Version | How it updates |
|---|---|
| 1.0.0-alpha.5 and later | The app updates itself from the releases (on by default). Switching it off and choosing another channel: [Updates](#updates). |
| up to 1.0.0-alpha.4 | Update once by hand: quit Ibis Tutor, download the newest `.dmg` as above and replace the app in «Programme». After that, the app updates itself. |

What changed in a version is in the release notes of every release.

The data in `~/.ibis-tutor` stays; the app migrates it at start. Up to 1.0.0-alpha.2 the data was in `~/.ibis-studio`. The new version moves that folder on the first start, but only if `~/.ibis-tutor` is still empty. Otherwise the old data stays unchanged in `~/.ibis-studio`.

### Older or self-packed versions

Versions up to 1.0.0-alpha.3 and self-packed apps (`npm run dist:unsigned`) are only signed ad hoc. On the first start, macOS says that Apple cannot check the app for malware and does not open it.

**With the terminal.** Allow the app and start it (run the two lines one by one):

```sh
xattr -dr com.apple.quarantine "/Applications/Ibis Tutor.app"
open -a "Ibis Tutor"
```

If the app is in another place (for example `~/Applications`):

1. Type `xattr -dr com.apple.quarantine ` (with a space at the end).
2. Drag the app from the Finder into the terminal; this fills in the right path.
3. Press Enter.
4. Start the app with a double-click.

**Without the terminal.**

1. Open the app once and close the message.
2. Go to System Settings → Privacy & Security → «Dennoch öffnen» (Open Anyway).
3. Confirm with the Mac password.
4. Click «Dennoch öffnen» again in the next message.

The button shows up only for about an hour after the start attempt. If it is gone, open the app again.

The `.dmg` files from the full build runs of pull requests (label `full-build`) are not signed at all and are not meant for installing. On Apple Silicon the app does not start even after `xattr`.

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

### Claude Code

The Claude functions need [Claude Code](https://claude.com/claude-code), installed and logged in: `claude` in the terminal, or in the app under Einstellungen → «Werkzeuge». Without Claude Code the app starts, but Ibis is missing (chat, learning plan, exercises, worksheets, reading material).

### App name during development

During development the app runs in the Electron program from `node_modules`. After every `npm install`, `scripts/dev-app-name.ts` renames this program and signs it again (only on the Mac, only in `node_modules`).

Why: so that the Mac shows «Ibis Tutor» with the app icon in the menu bar and at Cmd-Tab instead of «Electron».

### Data folder

The data is in `~/.ibis-tutor`, one folder per child.

- The parents can choose another folder in the settings.
- The choice is saved in `location.json` in the configuration folder of the app (macOS: `~/Library/Application Support/Ibis Tutor/`), see `src/main/infrastructure/persistence/location.ts`.
- `location.json` also keeps a copy of the parents' password fingerprint. When the chosen folder is missing, the app never creates a new one there, and going back to the standard folder needs the password.
- To try the app with another folder: `IBIS_HOME=/tmp/ibis-test npm run dev`. This wins over everything else; more variables are listed under [Updates](#updates).

Contents of the data folder:

| Path | Content |
|---|---|
| `version.json` | format version |
| `backups/` | copies made before migrations |
| `parents.json` | the parents' password hash (`src/main/infrastructure/auth/password.ts`) |
| `settings.json` | settings |
| `deleted/` | deleted profiles |
| `representations/` | the shared representation library: `library.json` and the crop each version was made from as `<id>/v<n>-original.png` (ADR-023) |
| `agent-skills/` | the skill store: the copied skills in `.agents/skills/`, and the link `.claude/skills` for Claude Code (ADR 028) |
| `kids/<id>/` | one folder per child: `learning.json` (the learning state of every word and task), `ratings.json` (the child's self-rating per topic, with a date), `lessons.json` (the lessons of the child with their progress), `references.json` (the reference sheets, one per topic with all its versions), `avatars.json` (the child's own pictures: drawn by Ibis, built or uploaded, at most 24), `prints/` (the last printed PDF of each reference sheet and glossary), `journal.jsonl`, `events.jsonl`, `tutor/current.json`, `tutor/alone.json`, `tutor/talk.jsonl`, `sessions/`, `inbox/`, `material/` (the uploaded photos and PDFs), `originals/` (the crops of single exercises, `<jobId>-<n>.png`) and `worksheets/` (each sheet as `<id>.json`, its printed `<id>.pdf` and the returned photo `<id>-scan.<ext>`) |

## Parents profile and settings

The parents have their own profile.

- Choose it in the profile menu at the bottom left like a child; the app then asks for the password.
- It has its own tabs: **Kinder** (children: create, edit, delete), **Freigaben** (approvals, for all children), **Fächer** (subjects: mission, learning method per topic, learning record, glossary, sources), **Material**, **Fortschritt** (progress) and **Einstellungen** (settings).
- After 15 minutes without a parents action it closes again.

| Setting | Effect |
|---|---|
| **Wer benutzt Ibis Tutor?** (Who uses Ibis Tutor?) | «Kinder» (children; parents profile with a password) or «Erwachsene» (adults). See the adults mode below. |
| **Agents** | The list of agents in priority order; the first enabled agent is the default. Per agent: model (Claude: Sonnet, Opus, Haiku or another name) and effort («Automatisch», low, normal, high). «Automatisch» keeps each job's own effort. A change counts for the next job or conversation. `IBIS_TUTOR_MODEL` fixes the Claude agent's model. Folders before format 21 keep their Claude model: migration 021 moves `model` into `agents`. |
| **Data folder** | The app copies the data into the new folder, checks the copy and restarts. The old folder stays as a backup. |
| **Appearance** | Light, dark or following the system setting. |
| **Parents password** | Change the password. |
| **Updates** | Version, time of the last check (with «Nach Updates suchen», check for updates), automatic updates on/off and the channel (see [Updates](#updates)). |

Adults mode («Erwachsene»):

- No profiles, no password and no approvals.
- One menu with all pages and «Einstellungen».
- Material is ready for practice right away, in a new subject if no subject matches.
- The adults' profile is named in `settings.json` (`adultProfile`; new folders use `kids/default`).
- Name, course, goal and learning time are in the settings under «Lernen».

The settings are in `settings.json` in the data folder. `amounts` holds only the parents' deviations from the suggested **Übungsmenge** (`tasksPer10`, `wordsPer10`, `pagesPerSheet`, see `src/main/domain/practice/amounts.ts`); a missing or broken value means the suggestion. Deleted profiles go to `deleted/` in the data folder.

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

1. «Auf GitHub öffnen» (open on GitHub) opens a prefilled new issue in the browser (`/issues/new?template=…`). The issue forms in `.github/ISSUE_TEMPLATE/` also set the labels `feedback` and `bug` or `enhancement`.
2. The person reads the whole text there and submits it themselves. The app needs no token and no account.

Limits of the URL:

- A picture cannot travel in a URL. The screenshot goes to the clipboard.
- The form says before sending that the screenshot is pasted on GitHub with ⌘V.
- The issue has a field «Screenshot» whose prefilled text asks to paste the picture there with ⌘V. This field is never cut.
- A URL is kept under 8000 characters. The log is cut from its oldest lines first, then the technical details are dropped.
- Title and description are never cut. If they alone are too long, the whole text goes to the clipboard instead.

### Kids mode and adults mode

- In kids mode the child cannot send. «An die Eltern schicken» (send to the parents) saves the feedback as a draft.
- The parents find it under «Freigaben» → «Feedback», where they edit it, open it on GitHub or discard it.
- In adults mode it goes directly.

### From the log viewer

«Fehler melden» in the log viewer takes:

- the chosen entries (or a group) together with the usual log excerpt (recent errors and warnings and the last 10 minutes), in log order,
- the title from the worst of them,
- a screenshot of the main window.

### Files

- The files (`feedback.json`, `screenshot.png`, `log.txt`) are in `feedback/<id>/` in the config folder (on macOS `~/Library/Application Support/Ibis Tutor/`), not in the data folder. Why: feedback also works when the data folder is missing.
- The 5 newest sent ones are kept; drafts stay until the parents decide.

## Log viewer

The app writes a log: JSON lines, `main.log` plus up to four older parts, names and texts of the child hidden. Only with `IBIS_DEBUG` it also holds the texts of the conversations with the agent; feedback and «Protokoll sichern …» leave those entries out (ADR-033). The menu **Hilfe** has three entries for it. Each needs the parents' password; in mode «Erwachsene» they are open.

| Entry | Effect |
|---|---|
| **«Protokoll anzeigen …»** (show log) | Opens the log viewer in a window of its own. |
| **«Protokoll im Finder zeigen»** (show log in Finder) | Opens the log folder. |
| **«Protokoll sichern …»** (save log) | Writes all parts into one `.jsonl` file, without the conversation texts of a debug log. |

The log viewer:

- Shows entries newest first over all parts; each row has time, level, area, event and duration.
- Opens a row with a click on the arrow, a double click or Enter, and shows its fields and error as highlighted JSON, the stack folded.
- Filters by search text, time range, levels, «Nur Fehler und Warnungen» (only errors and warnings) and areas.
- Groups entries with the same id (`correlationId`, else `jobId`, else `sessionId`). The chip on a row shows only the group with its total time.
- «Live mitlesen» (follow live) adds new entries every 2 seconds.
- Click, ⌘-click and ⇧-click choose entries; «Kopieren» (copy), ⌘C or the context menu copy them as JSON lines.
- «Fehler melden» opens the feedback form (see [Feedback](#feedback)).

The viewer reads only through the query `ReadLog` (pages of 300 entries, broken lines skipped). While «Live mitlesen» is on, each read keeps the parents' access open, at most for the usual hour.

## For developers

The sections [Setting up the agents](#setting-up-the-agents), [Python for the math scripts](#python-for-the-math-scripts), [Building and publishing the app](#building-and-publishing-the-app), [Release](#release), [Updates](#updates), [Version and migrations](#version-and-migrations), [Structure](#structure) and [Technologies](#technologies) describe how the app is set up, built, released and configured. The commands are in [Starting](#starting).

## Setting up the agents

An agent is the program that does Ibis' work. The app knows Claude Code, Antigravity and Codex (ADR-032). Each has an adapter. Antigravity and Codex work only on macOS, because they run in the app's sandbox (ADR-034, ADR-037).

At the start, the app checks every agent at the same time:

| | Claude Code | Antigravity | Codex |
|---|---|---|---|
| Version | `claude --version`, at least 2.1.38 | `agy --version`, at least 1.6.0 | `codex --version`, at least 0.179.0 |
| Login | `claude auth status --json` | `agy login --status` | `codex login status` (exit code) |
| Home | the user's | Ibis' own: `agents/antigravity` in the configuration folder; the login is a file in it, not an entry in the keychain | Ibis' own: `agents/codex` in the configuration folder |
| Models | a fixed list | `agy models` | `model/list` of `codex app-server` |
| Quota | the limit a call reports | `agy usage --json`, on «Kontingent anzeigen» and when a call fails on the quota | `account/rateLimits/read` of `codex app-server`, on «Kontingent anzeigen» and when a call fails on the quota without a reset time |

- An agent is missing, too old, not logged in or ready. These are states, not errors. A version that cannot be read does not count as too old.
- The **active** agent is the first one in the settings that is switched on, has an adapter, is ready and whose quota is not used up. If there is none, it is the first one switched on that has an adapter.
- What an agent needs: its `IAgentSetup` in `src/main/infrastructure/agents/<agent>/`. The jobs (install, update, login) run in `src/main/infrastructure/setup/`.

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

- In a new data folder, the screen «Ibis einrichten» comes before everything else, with the choice of the agent. «Weiter» (continue) and «Später» (later) save the choice.
- On the first start on a computer with a known data folder, the screen shows when the active agent is not ready or Python is missing.
- Later, a problem with the active agent shows in the Ibis column, and «Einrichten» (set up) opens its setup.
- The settings under «Werkzeuge» (tools) list every agent with version, state and a switch, also one that is not logged in or cannot be used yet. The order of the list decides the default: the first agent that is switched on. The selected agent shows its details: status with quota, setup with login and test call, model and effort.
- In the mode «Kinder», installing, logging in and choosing need the parents password (it is the account of the parents). Before the first password is set, at the very first start, they are open.

### Install and log in

| Action | What happens |
|---|---|
| **Install** | Starts only after «Ja, installieren» (yes, install). Runs the official installer, `curl -fsSL https://claude.ai/install.sh \| bash`, `curl -fsSL https://antigravity.google/cli/install.sh \| bash` or `curl -fsSL https://chatgpt.com/codex/install.sh \| sh` (Windows: the `.ps1` of the same address). Needs no Homebrew, no Node and no administrator password, and puts the program into `~/.local/bin`. Whoever prefers to type it gets the command to copy, or opens it in the terminal (Mac: a `.command` file). |
| **Update** | For a program that is too old: `claude update`, `agy update` or `codex update`. A program from Homebrew gets the `brew upgrade` command to copy instead. |
| **Log in** | Starts `claude auth login`, `agy login` or `codex login`. The login page opens in the browser, then the app goes on by itself. If Claude's page shows a code, it is pasted into the app. If Antigravity's login fails, «Mit einem Code anmelden» (log in with a code) runs `agy login --no-browser`. The login also works in the terminal. |

### Checks and errors

- The setup and the status of an agent show where its program was found (the path).
- An agent has a «Testaufruf» (test call): a short call without tools, for an agent with an adapter. It shows how long the call took, or why it failed (not found, not logged in, too slow, other error) and what to do. It needs the parents password like installing.
- «Ibis zeichnet» (draw an avatar) shows the elapsed seconds and «Abbrechen» (cancel), which ends the `claude` process.
  - After about 40 seconds it says that it takes longer than usual.
  - After 90 seconds the call ends.
  - If it fails, the app says why and offers «Nochmals versuchen» (try again) and two pictures from the built-in drawer.
  - If drawing is slow, update Claude Code (`claude update`): an old version uses an older, slower model. The log field `resolvedModel` names the model.
- Every Claude call is in the app log (area `claude`).
- If Claude does not answer in the chat, the app checks right away. The Ibis column then says «Ibis kann nicht starten: Claude Code ist nicht angemeldet» (Ibis cannot start: Claude Code is not logged in) instead of just «Pause», and leads to the login with «Einrichten». When Claude is ready afterwards, Ibis greets again right away.

`IBIS_TOOLS_FAKE=claude=ready,antigravity=loggedOut,codex=ready` shows states (`missing`, `tooOld`, `loggedOut`, `ready`) without asking the real programs (for screenshots). A plain value such as `ready` means Claude Code; an agent that is not named is missing.

## Python for the math scripts

The skill `solve-math-rigorously` checks calculations with Python scripts (sympy, numpy, matplotlib, pillow) and draws graphs. Python is optional: without it, the skill calculates without scripts.

### Setup

- In the settings under «Werkzeuge» there is the line «Python (optional)».
- On the first start on a computer, the app shows «Ibis einrichten» even if only Python is missing; «Weiter» (continue) goes on without Python.
- While the Python packages install, «Weiter» and «Später» on that screen and «Fertig» (done) in the setup dialog of the Ibis panel are disabled until the installation ends (done, failed or cancelled with «Abbrechen»). Before it starts, they stay enabled because Python is optional.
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

- Only on the Mac (`sandbox-exec`). The version of Claude Code does not matter.
- On Windows and Linux, Python stays off.

`IBIS_PYTHON_FAKE=missing|noPackages|ready` shows a state without asking the real Python.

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

### Windows

Windows comes later. `electron-builder.yml` already has a `win` part. The build workflow then needs a Windows entry in its matrix (`windows-latest`, files `release/*.exe` and `release/latest.yml`).

### `PATH` of a Finder start

An app started from the Finder does not know the `PATH` from the terminal. `src/main/infrastructure/system/shellPath.ts` fetches the `PATH` of the login shell at the start and adds the usual folders (`~/.local/bin`, Homebrew).

Why: so that the app still finds `claude`.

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
7. **Update arrives on both Macs**: «Nach Updates suchen» in the parents settings shows the new version, «Jetzt installieren» restarts with it; «Einstellungen» shows the new version.
8. **Smoke test on both Macs** with the new version: practise a few tasks, upload material, let Ibis draw an avatar. If something fails:
   - look in Hilfe → «Protokoll anzeigen …» and save it with «Protokoll sichern …» (or «Einstellungen» → «Protokoll» → «Log sichern …»);
   - the log is in `~/Library/Logs/Ibis Tutor/`; Claude calls are in area `claude`.
9. **Note it** in the project history: version, date, what the smoke tests showed.

## Updates

The app updates itself from the [GitHub releases](https://github.com/lehmamic/ibis-tutor/releases).

- `src/main/infrastructure/updates/updates.ts` holds the rules.
- `src/main/infrastructure/updates/updateEngine.ts` downloads and installs with [electron-updater](https://www.electron.build/auto-update).

### Behaviour

| Setting | Behaviour |
|---|---|
| **Automatic updates** on (default) | Shortly after the start and then every 4 hours, the app looks for a newer version and downloads it in the background. At the bottom left, «Update bereit» (update ready) shows up; a click on «Jetzt installieren» (install now) restarts the app with the new version. Without the click, the update installs at the next quit. |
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
| `IBIS_TOOLS_FAKE=<agent>=<state>,…` | the agents count as `missing`, `tooOld`, `loggedOut` or `ready`; a plain state means Claude Code (see [Setting up the agents](#setting-up-the-agents)) |
| `IBIS_PYTHON_FAKE=missing\|noPackages\|ready` | Python counts as missing, without packages or ready (see [Python for the math scripts](#python-for-the-math-scripts)) |
| `IBIS_LOG_DIR=<folder>` | the app log goes there instead of the system's log folder (macOS `~/Library/Logs/Ibis Tutor/`) |
| `IBIS_VIEW=<page>` | the main window opens with this page hash, e.g. `plan` or `log-viewer` (the log viewer; with `IBIS_SMOKE` for a screenshot of it) |
| `IBIS_DEBUG=1` | the app log also writes `debug` entries: every request with its duration, and the texts sent to and answered by the agent and its tools. These hold what the child wrote; they stay on this computer ([Log viewer](#log-viewer)) |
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
| v14 | The shared representation library `representations/library.json` (templates with versions and crops), tasks with `representation.source` and `original`, crops in `kids/<id>/originals/`, jobs of kind `representation`; no data changes, the library starts empty, the version keeps an older app out | next release |
| v15 | A returned worksheet lists one photo per page (`scans`; before: one `scan`) | next release |
| v16 | Levels need more stars each (`levelFloor` and `levelFloorStars` keep the old level), the profile remembers overcome stumbling blocks (`overcomeBlocks`) and secured topics (`securedTopics`); all stars stay | next release |
| v17 | Stumbling blocks belong to topics and are derived from answers and approved sheets: subjects lose `stumblingBlocks`, an approved job without a topic gets the topic of its words and tasks; learning records gain the kind `wobbling` | next release |
| v18 | Plan steps get the kind `finalPass` (the final pass over the whole scope before an exam); no data changes, old plans stay valid, the version keeps an older app out | next release |
| v19 | Lessons: `kids/<id>/lessons.json` (lessons of app blocks with their progress), jobs of kind `lesson`, plan steps of kind `lesson` with `lessonId`, the setting `lessonApproval`; no data changes, the file starts empty, the version keeps an older app out | next release |
| v20 | Reference sheets: `kids/<id>/references.json` (one sheet per topic with its versions), jobs of kind `reference`, printed sheets and glossaries in `kids/<id>/prints/`; no data changes, the file starts empty, the version keeps an older app out | next release |
| v22 | Own pictures: `kids/<id>/avatars.json` keeps every picture Ibis drew and every uploaded photo; a profile picture that is not from the gallery (drawn SVG or photo) moves into it | next release |
| v27 | Finished jobs name the agent that did them (`timing.agent`); up to now that was always Claude | next release |
| v28 | Homework photos: jobs of kind `photo-reading` with `homework`, exercises with `homeworkJobId`; no data changes, the version keeps an older app out | next release |
| v29 | The list of agents in `settings.json` names Codex, switched off; everything else stays | next release |
| v30 | Language subjects keep a language profile (`subjects.json`: `languages`), words and tasks carry the tag of their language (`questionLang`, `answerLang`); listening stays off until the parents turn it on | next release |

## Structure

| Folder | Content |
|---|---|
| `src/main/` | Electron main process in four layers (`domain`, `application`, `infrastructure`, `presentation`, see `docs/architecture.md`): window, saving files, parents password, settings and data folder, checking and setting up Claude Code (`infrastructure/setup/`) and starting it, Ibis: conversations (`application/conversation/`), MCP server (`infrastructure/ibis/`, tools in `presentation/mcp/`), exams, plans and worksheets. `index.ts` only plugs Electron in and opens the window. |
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

Electron · React · TypeScript · Vite (with electron-vite) · next-yak (styling, like in the DM tool) · Claude Code

The role of each technology is in [`docs/architecture.md`](docs/architecture.md#technologies).
