# Ibis Tutor

A learning app for children that Levin helps to build. It helps with planning exams and homework, with practicing in short sessions and with learning study techniques. Claude Code is behind everything: Ibis sits on the right of every page like a tutor. It plans exams and topics with you, guides you through exercises, makes worksheets, checks them from a photo and adjusts the plan after every result. It also reads photographed notebook pages or typed topics and turns them into exercises.

The app starts **empty**. All content comes in through the app itself:

1. On the first start, the app asks whether children or adults learn with it. For children, the parents set a password and create the first child. Adults can start right away.
2. The child uploads photos from the notebook.
3. Claude reads them and suggests words and exercises.
4. The parents approve the suggestions (adults do not need approval).
5. The child practices.

## Installing

### What you need

- A Mac with **macOS** version 12 (Monterey) or newer, Apple Silicon or Intel. There is no version for Windows and Linux yet.
- A Claude account with a subscription (for example Claude Pro) for [Claude Code](https://claude.com/claude-code). Ibis runs on it: the chat column, the learning plan, exercises and worksheets, and also reading material (photos or typed topics). Without Claude Code the app starts, but Ibis is missing, and because all content comes in through Ibis, the app stays empty.

You do not have to install anything first: the app sets up Claude Code itself (see [First start](#first-start)). Homebrew is not needed. Python is optional: With it, Ibis checks its math with a calculation program (see [Python for the math scripts](#python-for-the-math-scripts)).

### Download and install

1. Open the [Releases](https://github.com/lehmamic/ibis-tutor/releases). The newest version is at the top; right now all of them are marked «Pre-release», and there is no «Latest» yet.
2. Download `Ibis-Tutor-<version>-mac-universal.dmg`.
3. Open it and drag «Ibis Tutor» onto the folder «Programme» (Applications).
4. Start «Ibis Tutor» with a double-click.

The releases are signed with an Apple certificate and checked by Apple (notarized): macOS asks at most once whether you want to open the app that was downloaded from the internet. Only versions up to 1.0.0-alpha.3 and apps you packed yourself need an extra step, see [Older or self-packed versions](#older-or-self-packed-versions).

### First start

1. If Claude Code is missing or not logged in, the app first shows «Ibis einrichten» (set up Ibis). Install Claude Code there and log in with the Claude account; the app does both for you (details in [Setting up Claude Code](#setting-up-claude-code)). On the very first start this screen also shows when only Python is missing; «Weiter» (continue) goes on without it. «Später» (later) goes on without Ibis until the next start. Everything on this screen can also be done later in the settings under «Werkzeuge» (tools), see [Parents profile and settings](#parents-profile-and-settings).
2. The app asks whether children or adults learn with it. For «Kinder» (children), the parents set a password and create the first child; from then on, setting up Claude Code needs this password. «Erwachsene» (adults) can start right away (see [Parents profile and settings](#parents-profile-and-settings)).

### Keeping it up to date

From version 1.0.0-alpha.5 on, the app updates itself from the releases. This is on by default. How it works, how to switch it off and how to choose another channel is in [Updates](#updates). What has changed: the release notes of every release.

Versions up to 1.0.0-alpha.4 cannot update themselves. Update them once by hand: quit Ibis Tutor, download the newest `.dmg` as above and replace the app in «Programme». After that, the app updates itself.

The data in `~/.ibis-tutor` stays, and the app brings it up to date at the start. Up to 1.0.0-alpha.2 it was in `~/.ibis-studio`; the new version moves the folder on the first start, but only if `~/.ibis-tutor` is still empty. Otherwise the old data stays unchanged in `~/.ibis-studio`.

### Older or self-packed versions

Versions up to 1.0.0-alpha.3 and apps you packed yourself (`npm run dist:unsigned`) are only signed ad hoc. On the first start, macOS therefore says that Apple cannot check the app for malware, and does not open it. Allow it and start it in the terminal (copy the two lines one by one):

```sh
xattr -dr com.apple.quarantine "/Applications/Ibis Tutor.app"
open -a "Ibis Tutor"
```

If the app is in another place (for example `~/Applications`), type `xattr -dr com.apple.quarantine ` instead (with a space at the end), drag the app from the Finder into the terminal (this fills in the right path), press Enter and then start the app with a double-click.

Or without the terminal: open the app once and close the message, then go to System Settings → Privacy & Security → «Dennoch öffnen» (Open Anyway), confirm with the Mac password and click «Dennoch öffnen» again in the next message. The button only shows up for about an hour after the start attempt; if it is gone, open the app again.

The `.dmg` files from the full build runs of the pull requests (label `full-build`) are not signed at all and are not meant for installing: On Apple Silicon the app does not start even after `xattr`.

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
node scripts/live-ibis.ts  # plays a child against the real Claude Code (takes about 2 minutes)
node scripts/measure-startup.ts 6  # after npm run build: starts the app 6 times and prints the start times (fails over the target)
```

For the Claude functions, [Claude Code](https://claude.com/claude-code) must be installed and logged in (`claude` in the terminal, or in the app under Einstellungen → «Werkzeuge»). Without Claude Code the app starts, but Ibis is missing (chat, learning plan, exercises, worksheets, reading material).

During development the app runs in the Electron program from `node_modules`. So that the Mac shows «Ibis Tutor» with our icon in the menu bar and at Cmd-Tab instead of «Electron», `scripts/dev-app-name.ts` renames this program after every `npm install` and signs it again (only on the Mac, only in `node_modules`).

The data is in `~/.ibis-tutor`, one folder per child. The parents can choose another folder in the settings. The choice is saved in `location.json` in the configuration folder of the app (macOS: `~/Library/Application Support/Ibis Tutor/`), see `src/main/infrastructure/persistence/location.ts`. `location.json` also keeps a copy of the parents' password fingerprint: when the chosen folder is missing, the app never makes a new one there, and going back to the standard folder needs the password. Inside the data folder: `version.json` (format version), `backups/` (before migrations), `parents.json`, `settings.json`, `deleted/`, `claude-plugin/`, and per child `kids/<id>/` with `journal.jsonl`, `events.jsonl`, `tutor/current.json`, `tutor/alone.json`, `tutor/talk.jsonl`, `sessions/`, `inbox/`, `material/` (the uploaded photos and PDFs) and `worksheets/` (each sheet as `<id>.json`, its printed `<id>.pdf` and the returned photo `<id>-scan.<ext>`). To try it with another folder: `IBIS_HOME=/tmp/ibis-test npm run dev` (this wins over everything else; more variables under «Updates»).

## Parents profile and settings

The parents have their own profile. You choose it in the profile menu at the bottom left like a child, then the app asks for the password. It has its own tabs: **Kinder** (children: create, edit, delete), **Freigaben** (approvals, for all children), **Material**, **Fortschritt** (progress) and **Einstellungen** (settings). After 15 minutes without a parents action it closes again.

In the settings:

- **Wer benutzt Ibis Tutor?** (Who uses Ibis Tutor?) «Kinder» (children; parents profile with a password) or «Erwachsene» (adults). Adults have no profiles, no password and no approvals: one menu with all pages and «Einstellungen», material is ready for practice right away (in a new subject if there is no matching one). Their profile is in `settings.json` (`adultProfile`, new `kids/default`); name, course, goal and learning time are in the settings under «Lernen».
- **Claude model** for all Claude calls (Sonnet, Opus, Haiku or another name). `IBIS_TUTOR_MODEL` wins.
- **Data folder**: The app copies the data into the new folder, checks the copy and restarts. The old folder stays as a backup.
- **Appearance**: light, dark or following the system setting.
- Change the **parents password**.
- **Updates**: version, when it was last checked (with «Nach Updates suchen», check for updates), automatic updates on/off and the channel (see «Updates»).

The settings are in `settings.json` in the data folder. Deleted profiles go to `deleted/` in the data folder.

## Feedback

Anyone using the app can report a bug, a wish or a question as an issue in the public repository `lehmamic/ibis-tutor`. In the menu bar: **Hilfe → «Fehler melden …»** (bug, screenshot and log excerpt chosen) or **«Feedback geben …»** (wish or question, nothing attached until chosen); in the app: «Feedback geben» in the sidebar (adults) or in the profile menu (kids).

- The app takes a screenshot of its window before the form opens and a log excerpt (recent errors and warnings and the last 10 minutes, names already hidden). Both are shown and can be deselected, like each technical detail (app version, macOS, Claude Code, app page, update channel). Nothing about the child is added on its own. The form says clearly that the issue is public.
- «Auf GitHub öffnen» opens a prefilled new issue in the browser (`/issues/new?template=…`, issue forms in `.github/ISSUE_TEMPLATE/`, which also set the labels `feedback` and `bug` or `enhancement`). The person reads the whole text there and submits it themselves; the app needs no token and no account. A picture cannot travel in a URL: the screenshot goes to the clipboard («in GitHub mit ⌘V einfügen»). A URL is kept under 8000 characters: the log is cut from its oldest lines, then the technical details are dropped; title and description are never cut. If they alone are too long, the whole text goes to the clipboard instead.
- In kids mode the child cannot send: «An die Eltern schicken» saves the feedback, and the parents find it under «Freigaben» → «Feedback», where they edit it, open it on GitHub or discard it. In adults mode it goes directly.
- From the log viewer (below), «Fehler melden» takes the chosen entries (or a group, or else the latest warnings and errors) as the log excerpt, the title from the worst of them and a screenshot of the main window.
- The files (`feedback.json`, `screenshot.png`, `log.txt`) are in `feedback/<id>/` in the config folder (on macOS `~/Library/Application Support/Ibis Tutor/`), not in the data folder, so feedback also works when the data folder is missing. The 5 newest sent ones are kept; drafts stay until the parents decide.

## Log viewer

The app writes a log (JSON lines, `main.log` plus up to four older parts, names and texts of the child hidden). The menu bar has three entries for it under **Hilfe**; each needs the parents' password (in mode «Erwachsene» they are open):

- **«Protokoll anzeigen …»** opens the log viewer in a window of its own: newest first over all parts, time, level, area, event and duration per row. A row opens with a click on the arrow, a double click or Enter and shows its fields and error as highlighted JSON, the stack folded. Filters: search text, time range, levels, «Nur Fehler und Warnungen», areas. Entries with the same id (`correlationId`, else `jobId`, else `sessionId`) form a group: the chip on the row shows only the group with its total time. «Live mitlesen» adds new entries every 2 seconds. Click, ⌘-click and ⇧-click choose entries; «Kopieren», ⌘C or the context menu copy them as JSON lines. «Fehler melden» opens the feedback form (see «Feedback»).
- **«Protokoll im Finder zeigen»** opens the log folder.
- **«Protokoll sichern …»** writes all parts into one `.jsonl` file.

The viewer reads only through the query `ReadLog` (pages of 300 entries, broken lines skipped). While «Live mitlesen» is on, each read keeps the parents' access open, at most for the usual hour.

## Building and publishing the app

`npm run dist` packs the app with [electron-builder](https://www.electron.build) (settings in `electron-builder.yml`). On the Mac, this makes a `.dmg` for Apple Silicon and Intel: open it and drag «Ibis Tutor» onto the folder «Programme».

Two workflows run on GitHub (`.github/workflows/`):

- **Build**: on every pull request (not again on `main`, only what the pull request has already checked arrives there). The checks run at the same time, each as its own job on Linux: `Typecheck`, `Lint`, `Format` (`format:check`) and `Test`. Next to them, `Pack (smoke, mac arm64)` packs the app on a Mac for Apple Silicon only, as a folder without `.dmg` and without signing (`npm run pack:smoke -- --mac --arm64`); it only shows that packing works and keeps nothing. A pull request that changes only Markdown files in the top folder or files in `docs/` skips packing (Markdown in `claude-plugin/` and `.agents/` ships in the app and counts as code). `All checks` waits for all jobs and is green when none failed; it is the one check to require before a merge.
- **Full build**: give the pull request the label `full-build` (or start Actions → Build → Run workflow), also on a pull request that changes only docs. Then `Build (mac)` packs the universal `.dmg` and `.zip` after the checks, without signing, and attaches them to the run under «Artifacts» (`ibis-tutor-mac-unsigned`). They do not start on Apple Silicon; to try the app on the Mac, use `npm run dist:unsigned`.
- **Warm caches**: after every merge to `main`, `Warm caches` fills the caches for `node_modules` and the Electron downloads, so a new pull request starts with warm caches (a pull request can only read its own caches and those of `main`).
- **Release**: start by hand (Actions → Release → Run workflow). Takes the version from `package.json`, builds the app, signs and notarizes it, puts the tag `v<version>` on the commit and publishes a GitHub release with the `.dmg` and the files for the updates in the app (see «Updates»). Versions with `-` (e.g. `1.0.0-alpha.4`) are marked as a pre-release. Before starting it, go through the checklist in [Release](#release); the workflow stops if the tag already exists or the release notes for the version are missing. The release text on GitHub is the notes file, followed by the list of pull requests.

Windows comes later: `electron-builder.yml` already has a `win` part; the build workflow then needs a Windows entry in its matrix (`windows-latest`, files `release/*.exe` and `release/latest.yml`).

The release signs the app with the Apple certificate «Developer ID Application» and has Apple notarize it. Certificate and key are stored as secrets on GitHub; how to set them up and renew them is in [docs/signing.md](docs/signing.md).

When started from the Finder, an app does not know the `PATH` from the terminal. So that it still finds `claude`, `src/main/infrastructure/claude/shellPath.ts` fetches the `PATH` of the login shell at the start and adds the usual folders (`~/.local/bin`, Homebrew).

## Release

This checklist holds for every release. Go through it in order and stop when a step fails.

1. **Checks green** on the release branch: `npm run format`, `npm run lint`, `npm run typecheck`, `npm test`, `npm run build`.
2. **Release notes** in `docs/releases/<version>.md`, in German for the parents: first «Was Levin merkt», then «Für die Eltern», «Daten» (migrations of this release) and a short «Umbau im Hintergrund». Compare with `git log v<last version>..main`.
3. **Version** raised in `package.json` and `package-lock.json` (`npm version prerelease --preid alpha --no-git-tag-version`) and in «Version and migrations» below.
4. **Migration test with real data**, only locally: copy `~/.ibis-tutor` into a folder outside the repo, start the new version on the copy (`npm run build`, then `IBIS_HOME=<copy> IBIS_CONFIG_DIR=<empty folder> IBIS_LOG_DIR=<empty folder> npx electron .`, so the real configuration and the app log stay untouched), check that the app starts without errors and the profiles, plans and material are there. Never put the copy or anything from it into the repo.
5. **Merge** the release pull request (version, notes) into `main`.
6. **Start the workflow** «Release» (Actions → Release → Run workflow on `main`).
7. **Update arrives on both Macs**: «Nach Updates suchen» in the parents settings shows the new version, «Jetzt installieren» restarts with it; «Einstellungen» shows the new version.
8. **Smoke test on both Macs** with the new version: practise a few tasks, upload material, let Ibis draw an avatar. If something fails, look in Hilfe → «Protokoll anzeigen …» and save it with «Protokoll sichern …» (or «Einstellungen» → «Protokoll» → «Log sichern …»; the log is in `~/Library/Logs/Ibis Tutor/`; Claude calls are in area `claude`).
9. **Note it** in the project history: version, date, what the smoke tests showed.

## Setting up Claude Code

At the start, the app checks whether `claude` is there and logged in (`claude --version`, `claude auth status --json`; rules in `src/main/infrastructure/setup/tools.ts`, the programs are started by `src/main/infrastructure/setup/toolsEngine.ts`):

- If Claude Code is missing or not logged in, the screen «Ibis einrichten» comes before everything else. «Später» (later) goes on without Ibis until the next start. The same two lines are in the settings under «Werkzeuge» (tools) and in the window that the Ibis column opens with «Einrichten» (set up).
- **Install** starts only after a «Ja, installieren» (yes, install): the official installer `curl -fsSL https://claude.ai/install.sh | bash` (Windows: `irm https://claude.ai/install.ps1 | iex`). It needs no Homebrew, no Node and no administrator password, and puts `claude` into `~/.local/bin`. Whoever prefers to type it themselves gets the command to copy, or opens it in the terminal (Mac: a `.command` file).
- **Log in** starts `claude auth login`: The login page opens in the browser, then the app goes on by itself. If the page shows a code, it is pasted into the app. If it does not work, it also works in the terminal.
- In the mode «Kinder», installing and logging in need the parents password (it is the Claude account of the parents). Before the first password, so at the very first start, it is open.
- The «Claude Code» line shows where `claude` was found (the path) and has a «Testaufruf» (test call): a short `claude -p` call without tools that shows how long it took, or why it failed (not found, not logged in, too slow, other error) and what to do. It needs the parents password like installing.
- «Ibis zeichnet» (draw an avatar) shows the elapsed seconds and «Abbrechen» (cancel), which ends the `claude` process. After about 40 seconds it says that it takes longer than usual; after 90 seconds the call ends. If it fails, the app says why and offers «Nochmals versuchen» and two pictures from the built-in drawer. Every Claude call is in the app log (area `claude`).
- If Claude does not answer in the chat, the app checks right away. The Ibis column then says «Ibis kann nicht starten: Claude Code ist nicht angemeldet» (Ibis cannot start: Claude Code is not logged in) instead of just «Pause», and leads to the login with «Einrichten». When Claude is ready afterwards, Ibis greets again right away.

`IBIS_TOOLS_FAKE=missing|loggedOut|ready` shows a state without asking the real `claude` (for screenshots).

## Python for the math scripts

The skill `solve-math-rigorously` checks calculations with Python scripts (sympy, numpy, matplotlib, pillow) and draws graphs. Everything works without Python, the skill then calculates without scripts. In the settings under «Werkzeuge» there is the line «Python (optional)». On the first start on a computer, the app shows «Ibis einrichten» even if only Python is missing; «Weiter» (continue) goes on without Python.

- The app looks for Python 3.9 or newer: Homebrew, python.org, then the Python from Apple. It asks `/usr/bin/python3` only if Apple's developer tools are there (`xcode-select -p`), otherwise it opens Apple's installation window.
- If Python is missing: «Werkzeuge von Apple installieren …» (install Apple's tools) opens `xcode-select --install` after a question, or «python.org öffnen» (open python.org).
- **Installieren …** (Install) makes, after a «Ja», its own Python folder (venv) in the configuration folder of the app (macOS: `~/Library/Application Support/Ibis Tutor/python`, not in the data folder) and installs the `requirements.txt` of the skills there. A stamp with the hash of these files shows whether the folder still fits. If a skill update brings new packages, «Installieren …» shows again.
- When Python is ready, the Claude jobs with skills get the tool `Bash`, but only for `<skill>/.venv/bin/python3 <skill>/scripts/…` and only in the sandbox of Claude Code: no internet, writing only in a calculation folder in the temp folder of the computer (never in the child's folder, whose files are the child's data), reading only what is on a short list: the system, Python, the skills, the child's folder and the calculation folder. Everything else is closed, also other users, external drives and old copies of the data folder (`src/main/infrastructure/claude/mathShell.ts`). The scripts read formulas with sympy, and that can run Python code; the sandbox makes sure that a formula from uploaded material still cannot do any harm. This applies only on the Mac and only with Claude Code from version 2.1.337 (`MIN_SANDBOX_CLAUDE` in `src/main/infrastructure/setup/tools.ts`, the sandbox is tested with it). An older Claude Code gets no `Bash`, and on Windows and Linux Python stays off.

`IBIS_PYTHON_FAKE=missing|noPackages|ready` shows a state without asking the real Python.

## Updates

The app updates itself from the [GitHub releases](https://github.com/lehmamic/ibis-tutor/releases) (`src/main/infrastructure/updates/updates.ts` for the rules, `src/main/infrastructure/updates/updateEngine.ts` with [electron-updater](https://www.electron.build/auto-update) for download and installation):

- **Automatic updates** (default: on): Shortly after the start and then every 4 hours, the app looks for a newer version and downloads it in the background. At the bottom left, «Update bereit» (update ready) shows up, and a click on «Jetzt installieren» (install now) restarts the app with the new version. Whoever does not click gets it at the next quit.
- When switched off, the app only looks when the parents press «Nach Updates suchen»; it downloads found versions only after «Herunterladen und installieren» (download and install).
- **Channel** «Stabil» (stable) takes only finished versions, «Vorabversionen» (pre-releases) also takes pre-releases (`1.2.0-beta.1`). Test versions are always called `alpha.N` or `beta.N` (the release workflow checks this): electron-updater does not find other words like `rc`, and from `beta` there is no way back to `alpha`. If the app is opened for the first time with a pre-release, «Vorabversionen» is set, otherwise «Stabil».
- The settings are in `settings.json` under `updates` (`auto`, `channel`, `lastCheck`). Only the parents change them; anyone may press «Jetzt installieren» (a running exercise goes on after the restart).
- For this, every release has, next to the `.dmg`, a `.zip` of the app, `latest-mac.yml` and `.blockmap` files. A Mac installs only updates that are signed with the same certificate (the release workflow does this). Older releases without these files do not count as an update.

For testing and trying out, environment variables win over the settings:

| Variable | Effect |
|---|---|
| `IBIS_HOME=<folder>` | other data folder |
| `IBIS_CONFIG_DIR=<folder>` | other configuration folder (for `location.json`, Python and the window's storage), so that tests do not touch the real one |
| `IBIS_TUTOR_MODEL=<model>` | fixed Claude model |
| `IBIS_AUTO_UPDATE=on\|off` | automatic updates fixed on or off |
| `IBIS_UPDATE_CHANNEL=stable\|prerelease` | fixed channel |
| `IBIS_UPDATE_INTERVAL=<minutes>` | how often it looks (default 240) |
| `IBIS_UPDATE_URL=<url>` | updates from this folder instead of GitHub (needs `latest-mac.yml`); also works during development |
| `IBIS_TOOLS_FAKE=missing\|loggedOut\|ready` | Claude Code counts as missing, not logged in or ready (see «Setting up Claude Code») |
| `IBIS_PYTHON_FAKE=missing\|noPackages\|ready` | Python counts as missing, without packages or ready (see «Python for the math scripts») |
| `IBIS_LOG_DIR=<folder>` | the app log goes there instead of the system's log folder (macOS `~/Library/Logs/Ibis Tutor/`) |
| `IBIS_VIEW=log-viewer` | the main window shows the log viewer (with `IBIS_SMOKE` for a screenshot of it) |
| `IBIS_DEBUG=1` | the app log also writes `debug` entries (every request with its duration) |
| `IBIS_FSYNC=off` | writes do not wait for the disk (fsync); only for `npm test` (set in `test/test.env`), never for the app |
| `IBIS_SMOKE=<picture.png>` | self-test: takes a screenshot once the first page has its data, writes the start times to `<picture.png>.startup.json`, prints one line `ibis startup: …` and quits |
| `IBIS_UPDATE_FAKE=<version>\|none\|error` | no download, a pretend release page (for screenshots and for trying out the interface) |

Example: `IBIS_UPDATE_FAKE=9.9.0 IBIS_HOME=/tmp/ibis-test npm run dev` shows the finished update after «Nach Updates suchen».

## Version and migrations

The app version is in `package.json` and follows [Semantic Versioning](https://semver.org) (right now `1.0.0-alpha.6`). The parents see it in the parents profile under «Einstellungen». To bump it: `npm version prerelease --preid alpha --no-git-tag-version` (or `patch`, `minor`, `major`).

If the structure of the data folder changes, a migration brings older folders up to date at the start (`src/main/infrastructure/persistence/migrations/`):

- `version.json` in the data folder remembers the format (`format`), the last app version (`app`), the app version that created the folder (`since`), and which migrations have run.
- A new folder (first start, or newly installed without old data) gets the newest format right away. Only the migrations of later versions run on it.
- At the start, all migrations whose number is greater than `format` run in order, before the window opens. Before that, a copy of the folder goes to `backups/` (the five newest stay).
- The migrations never throw an exception: If one fails (or the backup), the series stops there, the app starts anyway, and at the next start it tries again. If the backup fails, no migration runs.
- New migration: a file `NNN-what-it-does.ts` with the next number, add it at the end of `MIGRATIONS`, a test with a folder in the old format in `test/migrations.test.ts`. Shipped migrations are never changed.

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

## Structure

| Folder | What is in it |
|---|---|
| `src/main/` | **Engine room** (Electron main process) in four layers (`domain`, `application`, `infrastructure`, `presentation`, see `docs/architecture.md`): window, saving files, parents password, settings and data folder, checking and setting up Claude Code (`infrastructure/setup/`) and starting it, Ibis: conversations and MCP server (`infrastructure/ibis/`, tools in `presentation/mcp/`), learning goals and plan, worksheets. `index.ts` only plugs Electron in and opens the window. |
| `src/preload/` | **Bridge**: the only functions the interface may call |
| `src/renderer/` | **Interface** in React: pages (`pages/`), windows (`dialogs/`), building blocks (`components/`), logic (`lib/`), design tokens (`theme/`) |
| `src/shared/contracts/`, `src/shared/views/` | What window and engine room agree on (inputs, settings values, dates) and what the window shows (TypeScript types; rules live in the main process) |
| `claude-plugin/` | our own skills for Claude Code (reading material, guiding an exercise, checking worksheets) |
| `.agents/skills/`, `skills-lock.json` | skills from others (teaching, checking math), fetched with `npx skills`; update with `npx skills update -p -y` |
| `test/` | Tests that belong to no single file: architecture, consistency, migrations, `writingHandlersRaiseEvents` and the integration tests that run the real composition root; the shared fakes and helpers. A unit test sits next to its file (`TopicBook.test.ts` beside `TopicBook.ts`) |
| `docs/` | Brainstorming, architecture, decisions (ADRs in `docs/adr/`), analyses (`docs/analyses/`), history |
| `prototype/` | The first clickable prototype (just to look at) |
| `reference/lernstation/` | Code of the old Lernstation as a template |

More about this in [`docs/architecture.md`](docs/architecture.md).

## Technologies

Electron · React · TypeScript · Vite (with electron-vite) · next-yak (styling, like in the DM tool) · Claude Code
