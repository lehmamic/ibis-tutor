# Lernstation for Levin: technical approach

> **Historical document.** Purpose: how the Lernstation, the predecessor of Ibis Tutor, was built in its first sessions. · Status: not maintained, kept for the record. · Date: 2026-11-28.

This document records how the learning system for Levin came about in the first sessions: which parts exist, how the data flows, how the skills `teach` and `solve-math-rigorously` are used and what we learned on the way. At the end there is a sketch for a later standalone app that uses Claude as a helper.

## 1. Goal and roles

- **Levin** (primary school, probably 5th grade) is the learner. He enters exams himself, practises in short sessions and learns study techniques along the way.
- **Dad** is the user in the chat. He brings photos of worksheets and textbook pages and gives feedback.
- **Claude** reads the photos, diagnoses error patterns, records them and adapts the exercises. Claude does not solve homework for Levin.

Goal and success criteria are in `MISSION.md`.

## 2. Overview

```
 Photos (HEIC)         Claude Code (Magpie project tutor)              claude.ai
 outputs/ ─────────▶  1. Convert and read photos               ┌──────────────────────────┐
                      2. Skill solve-math-rigorously / analysis │ Lernstation (Artifact)   │
                      3. Write learning-records/NNNN-*.md       │  index.html + audio/*.mp4│
                      4. Adapt exercises (lernstation.html) ──▶  Database: exams,          │
                      5. Publish (Artifact tool)                │  sessions, fokus         │
                      6. Read data (ArtifactData) ◀────────────┤  Levin practises here    │
                                                               └──────────────────────────┘
                      arbeitsblatt.py ──▶ HTML ──▶ Edge headless ──▶ PDF to print
```

There are two loops:

1. **Paper:** Levin fills in a worksheet. Dad photographs it, Claude evaluates it and writes a learning record. The next sheet or the exercises then aim at the mistakes.
2. **Lernstation:** Levin practises on the computer, and the answers land in the database. Claude reads them with `ArtifactData` (task: "evaluate Levin's practice") and adapts the exercises.

## 3. Files in the project

| Path | Content |
|---|---|
| `MISSION.md` | Goal, success criteria, constraints (format from skill `teach`) |
| `RESOURCES.md` | Sources on study techniques and textbooks (format from `teach`) |
| `NOTES.md` | Working notes, e.g. that `test: true` sessions are ignored |
| `learning-records/NNNN-*.md` | One finding per file: what Levin can do, where it gets stuck, with evidence and consequences |
| `pages/erster-durchgang-mit-levin.md` | Guide card for Dad for the first run-through |
| `lernstation/lernstation.html` | Source of the Lernstation (one file, about 1300 lines of HTML, CSS and JS) |
| `lernstation/arbeitsblatt.py` | Generator for worksheets to print (decimal numbers) |
| `lernstation/make_audio.sh` | Creates the French audio files |
| `lernstation/audio/*.mp4` | 72 audio files (words, sentences, listening texts) |
| `outputs/` | Photos from Dad, generated PDFs |
| `AGENTS.md` (= `CLAUDE.md`) | Short brief for every new Claude session |
| `tasks.md`, `history.md` | Magpie: open tasks, history |

## 4. The skills

### 4.1 `teach` (`~/.agents/skills/teach`)

The skill turns a folder into a learning workspace that lasts over many sessions. We use its structure, but with one twist: the learner is not the user in the chat (Dad), but Levin.

- **`MISSION.md`** following `MISSION-FORMAT.md`: Why, Success looks like, Constraints, Out of scope.
- **`learning-records/`** following `LEARNING-RECORD-FORMAT.md`: a title written as a statement, the finding, then **Evidence** (which photos, which answers) and **Implications** (what we change because of it). So far there are three:
  - `0001`: Starting point, decimal numbers.
  - `0002`: Worksheet 1. Neighbouring numbers are understood as "± 1 unit", and when counting backwards the 0.1 is missing.
  - `0003`: French Unité 2. He understands the content, but accents and articles are shaky.
- **`RESOURCES.md`** following `RESOURCES-FORMAT.md`.
- The principles built into the Lernstation come from the learning methods of the skill: retrieve instead of re-read, spread out learning, mix exercises, use mistakes as clues, explain.

The learning sessions themselves do not happen in the chat, but in the Lernstation. Learning records come from photos and database evaluations, not from a conversation with Levin.

### 4.2 `solve-math-rigorously` (`~/.agents/skills/solve-math-rigorously`)

The skill works "solver-first": first capture the task cleanly, then solve it, then check it. It has playbooks in `references/`. We use:

- **`photo-mapping-playbook`**: First transcribe photos of worksheets completely. Separate what is printed (examples from the textbook in blue) from what Levin wrote. Only after that does the marking start.
- **`diagnostic-playbook`**: Do not just count mistakes, find the error pattern. Example: for 2.785 Levin wrote 2.6(85) and 2.8(85). So he calculates "number ± 0.1" instead of "the tenths around it". With 2.88 the mistake does not show, because both ways give the same result.
- **`primary-school-playbook`** and **`practice-playbook`**: Write tasks in a child-friendly way, with edge cases (transitions like 1.38 + 0.02 = 1.4), graded hints and explanations.
- **`verification-playbook`**: Every generated task is checked against its own solution (see section 7).

`math-olympiad` does not fit: those are competition proofs, not primary school material.

## 5. Processing photos

iPhone photos come as HEIC. macOS has everything needed:

```sh
sips -s format jpeg -Z 1800 IMG_4951.HEIC --out scratch/IMG_4951.jpg   # for viewing
sips -s format jpeg -Z 3600 IMG_4951.HEIC --out scratch/f51.jpg        # for crops
```

For handwriting that is hard to read, we cut out high-resolution crops with Pillow. Careful: the photos are often rotated. Without the EXIF rotation, the converted file has a different orientation than the view. So align it with `transpose(ROTATE_270)` or `rotate(180)` before cropping. A short Python snippet is enough:

```python
from PIL import Image
im = Image.open("f51.jpg").transpose(Image.Transpose.ROTATE_270)
f = im.size[0] / 1350                     # factor between the view and the original
im.crop((int(280*f), int(520*f), int(660*f), int(690*f))).save("a1.png")
```

Privacy: Levin's notebook contains the address, email and names of the family (profile page, family tree). Such details never go into the Lernstation. The exercises use the textbook family (Lionel) and made-up people.

## 6. The Lernstation (claude.ai Artifact)

- URL: https://claude.ai/artifact/R4hRP2P9unfXBZBy6jtASw (private, Dad's account)
- A single HTML file with no build step and no framework. A small helper `el(tag, attrs, ...kids)` builds the DOM. The views switch through the hash: `#start`, `#pruefungen`, `#ueben`, `#lerntricks`, `#verlauf`.
- Capabilities: `db` (database) and `tts` (Claude voice as a fallback for listening). Access with `await window.claude.use("db")`. If the return value is `null` (e.g. the file is opened locally), the page keeps running without saving.
- Publish with the Artifact tool, using the same `file_path` so the URL stays. The audio files go along as `files` with `root: lernstation`.

### 6.1 Data model (Artifact database)

**`exams/{id}`**: one exam, entered by Levin himself

```json
{ "fach": "Französisch", "thema": "Franz: Test Unité 2", "datum": "2026-12-04", "notiz": "Lernziele …",
  "erstellt": "2026-11-27T10:10:24Z",
  "plan": [{ "key": "ueberblick", "datum": "2026-11-27" }, { "key": "probe", "datum": "2026-12-02" }],
  "erledigt": { "ueberblick": true } }
```

The study plan is created and saved with `makePlan(exam, today)` when the exam is entered. There are six steps, each with a study technique:

| Step | Days before the exam | Study technique |
|---|---|---|
| Überblick (overview) | 10 | Themenliste (topic list) |
| Erklären (explain) | 8 | Erklären (explain) |
| Gemischt üben (practise mixed) | 7 | Mischen (mix) |
| Fehler-Jagd (mistake hunt) | 5 | Fehler-Jagd (mistake hunt) |
| Probeprüfung (mock exam) | 3 | Probeprüfung (mock exam) |
| Kurz wiederholen (repeat briefly) | 1 | Schlafen (sleep) |

If fewer than 10 days are left, `makePlan` picks the steps by priority and spreads them evenly over the remaining days.

**`sessions/{id}`**: one saved practice session

```json
{ "datum": "…", "thema": "Dezimalzahlen | Französisch: Famille", "modus": "normal|probe|fokus|karten|lz:2",
  "examId": "…", "total": 8, "richtig": 6, "minuten": 12, "gefuehl": "gerade richtig", "reflexion": "…",
  "items": [{ "typ": "nachbar", "spec": { "typ": "nachbar", "x": 2785, "unit": 100 }, "antwort": "2.6 | 2.8",
              "loesung": "2.7 und 2.8", "richtig": false, "versuche": 2, "tipps": 1,
              "tag": "Plus/minus statt Nachbarn", "wiederholung": false }] }
```

- `spec` describes a task completely. From it, the same task can be built again at any time. Repeating mistakes and the flashcard box are based on this.
- `tag` names the error pattern. The view "Verlauf" (history) counts the tags and shows them as "Meine Stolpersteine" (my stumbling blocks).
- `test: true` marks test runs by Dad. They are ignored everywhere.

**`fokus/{id}`**: stumbling blocks, kept up to date by Claude

```json
{ "aktiv": true, "titel": "Stolpersteine vom Arbeitsblatt Nr. 1", "text": "…",
  "specs": [{ "typ": "nachbar", "x": 2785, "unit": 100 }, { "typ": "zaehlen", "s": 102, "step": 2, "dir": -1, "B": 100 }] }
```

An active focus unlocks the mode "Stolpersteine". In it, the exact tasks from the worksheet come up until Levin solves them on the first try, plus new tasks of the same kind. The focus also gives more weight to the matching task types in mixed practice. Claude changes the focus with `ArtifactData`, without publishing the page again.

### 6.2 Task architecture

Every task consists of two functions:

- `genSpec(typ)` or `genFr(typ)` rolls a **spec**, a small JSON object.
- `build(spec)` turns it into the task:

```js
{ frage, visual?, fields | choice, text?, check(antworten) → { ok, tag, hint }, loesung, warum, tipps: [tipp1, tipp2] }
```

Important: `build` runs every time the page is redrawn. So nothing in `build` may be random. The order of the multiple-choice answers is fixed when the spec is created (`spec.o`).

Numbers are kept internally as whole thousandths (1.34 → 1340). Answers are parsed into millionths and compared exactly, so there are no rounding errors.

**Maths (decimal numbers):**

| Type | Content |
|---|---|
| `nachbar` | Neighbouring numbers |
| `zwischen` | A number in between |
| `strahl` | Number line as SVG |
| `zaehlen` | Counting in steps, also backwards and across boundaries |
| `vergleich` | Bigger or smaller |

Edge cases are common on purpose, e.g. the neighbouring hundredths of 3 or 0.102 counted backwards.

**French** (*dis donc!* Unité 2):

| Type | Content | Learning goal |
|---|---|---|
| `fr-wort` | Flashcard box, words p. 72 from German to French, p. 73 only from French to German | Voci |
| `fr-mmm` | mon/ma/mes | 2 |
| `fr-verbe` | est/sont, s'appelle/s'appellent | 2 |
| `fr-lien` | Lionel's family | 2 |
| `fr-devinette` | Family riddle | 2 |
| `fr-bio` | Read a short biography | 1 |
| `fr-fiche` | Profile page | 3 |
| `fr-hoer` | Listening: listening text, sentence, word, dictation | – |
| `fr-langues` | Compare languages | S, not in the test |
| `fr-k` | Language families | K, not in the test |

### 6.3 How a practice session runs

1. **Straight to the tasks.** At first there was a warm-up ("one minute from memory"). It was removed on 2026-11-28, because Levin never filled it in and the tasks are already retrieval practice.
2. **Tasks:** two hints and two tries per task. In the mock exam there are no hints and only one try.
3. **Feedback:** After a wrong try there is a concrete hint (`hint`) from the error diagnosis. After solving, there is an explanation (`warum`).
4. **Repeat mistakes:** Mistakes from the last six sessions of the same subject come back next time, at most two per round.
5. **Finish:** How was it? What did I learn? Saving ticks off the matching step in the study plan.

### 6.4 Error diagnosis (examples)

- **Maths:**
  - "Stellenwert verwechselt" (mixed up the place value): He takes the neighbours of the wrong unit.
  - "Plus/minus statt Nachbarn" (plus/minus instead of neighbours): number ± unit.
  - "Übergang beim Zählen" (transition while counting)
  - "Volle Zahl übersprungen" (skipped a whole number): left out 0.1.
  - "Länger heisst nicht grösser" (longer does not mean bigger)
- **French:** `checkFr` compares after normalising (lower case, apostrophes, "oe" = "œ", "l oncle" = "l'oncle"). Then it checks one after the other:
  1. Accent: the same without accents?
  2. Article missing?
  3. le/la or mon/ma/mes mixed up?
  4. Hyphen?
  5. Spelling: Levenshtein distance ≤ 2

  Only when none of these fits, the word counts as wrong.

### 6.5 Flashcard box (spaced repetition)

The box of each word is not saved, but calculated from the history (`cardStats()`): right on the first try means one box further (up to box 6), wrong means back to box 1. How long a word rests depends on the box:

| Box | 1 | 2 | 3 | 4 | 5 | 6 |
|---|---|---|---|---|---|---|
| Days until the next quiz | 0 | 1 | 2 | 3 | 5 | 8 |

Due words come first, then new ones (p. 72 before p. 73), then the rest. A word that was not known comes up once more at the end of the same round.

### 6.6 Listening comprehension

`make_audio.sh` gets all texts from `audioTexts()` in `lernstation.html`. To do this, it loads the JS part of the page before the marker `/* ---------- Zustand und Datenbank` (keep it) into Node, with a mini stub for `document`. Then it creates one file per text:

```sh
say -v Thomas -r 150 -o tmp/w-soeur.aiff -- "la sœur"
afconvert -f mp4f -d aac -b 48000 tmp/w-soeur.aiff audio/w-soeur.mp4
```

- The keys are `w-<word-id>`, `l-<n>` (sentences about Lionel's family) and `t-<n>` (listening texts).
- It is played with `new Audio("audio/"+key+".mp4")`. "Langsam" (slow) sets `playbackRate = 0.7`.
- Fallbacks: the French browser voice (`speechSynthesis`), then the Claude voice through the capability `tts`.
- Artifacts serve `.mp4`, but not `.m4a`.

## 7. Quality assurance

- **Test scripts with Node:** The JS part is extracted from the HTML file and run with a mini stub for `document`. These things are checked:
  - Every generated task is checked with its own solution, maths with 10,000 to 20,000 random tasks.
  - In multiple-choice tasks exactly one answer is right, and there are no duplicate answers.
  - `checkFr` gives the expected diagnosis for typical mistakes.
  - Every text has an audio file.
- **Screenshots:** The page is opened locally with Edge headless. An appended `<script>` starts a specific task:

  ```sh
  "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge" --headless --disable-gpu \
    --window-size=820,1000 --screenshot=out.png "file:///…/test.html#ueben"
  ```

  Artifact pages have no `</body>`. So the test script is appended at the end, not inserted before `</body>`.
- Mistakes found this way:
  - Counting backwards could end at 0.
  - In "Cherche l'intrus" (find the odd one out), "la madre" appeared twice (Spanish and Italian).
  - The sentence in the mon/ma/mes task changed on every redraw.

## 8. Worksheets to print

Levin did not want to practise only on the screen. A sheet to fill in by hand trains writing and can be photographed and evaluated again.

### 8.1 Approach

1. **Model: the textbook.** The photos of Levin's notebook (decimal numbers, p. 28 and 30) showed the kinds of tasks and how they look: neighbouring numbers with `<`, number line with arrows, tables for counting on. The sheet takes over these forms so that it feels familiar to Levin. Nothing is copied, the tasks are new.
2. **Teaching before design:** First we fixed the order:
   - **Six tasks**, from easy to hard, with edge cases. For each task Levin rates how sure he is.
   - **Ending:** an explain task ("Mia sagt …", Mia says …) and a box "Fertig? So lernst du am meisten" (Done? This is how you learn the most).
   - **Solution sheet** on its own page.
3. **Generator instead of a one-off:** `arbeitsblatt.py` creates the sheet from a random seed.
   - Each function (`gen_nachbar`, `gen_zwischen`, `gen_zaehlen`, `gen_vergleich`) builds the numbers for one task.
   - Fixed edge cases are mixed in on purpose, e.g. the neighbouring hundredths of 3, the neighbouring thousandths of 0.8, counting backwards across 0.1 and ordering 0.045 / 0.405 / 0.45 / 0.455 / 0.54.
   - Numbers are kept as whole thousandths, like in the Lernstation. `fmt()` turns them into "0.125".
4. **Number line as SVG:** `numline(s, e, t, maj, arrows)` draws the axis.
   - The ends are long ticks, every 5th or 10th tick is medium-length, the rest are short.
   - The arrows are small triangles with letters above them.
   - As a vector graphic, the number line stays razor sharp in the PDF.
5. **HTML with print CSS:** One `<section class="page">` per A4 page, with `@page { size: A4; margin: 14mm 15mm; }` and `page-break-after`.
6. **PDF with Edge headless** (command below), then every page was rendered as an image and looked at. This is how two mistakes showed up: labels that wrapped and uneven writing lines.
7. **Check the solutions:** All solutions on the solution sheet were recalculated.

### 8.2 Design

The sheet should look like a carefully designed textbook page: calm, lots of white space, colour only as a signpost.

| Role | Colour | Where |
|---|---|---|
| Ink (text, lines) | `#1b2747` dark navy blue | Body text, number line, circles to fill in. Softer than black, looks like ink when printed. |
| Warm accent | `#b86d22` copper/orange | Line under the title, category line at the top ("ARBEITSBLATT · DEZIMALZAHLEN"), arrows on the number line, left edge of the hints |
| Cool accent | `#1f4fd1` strong blue | Round task numbers (white digit on a blue circle), headings on the solution sheet |
| Secondary text | `#5a647e` grey-blue | Labels ("Nachbar-Zehntel"), "Wie sicher?", hints, `<` signs |
| Warm box | Background `#fcefdf`, border `#f0d6b5` (warm beige) | Used to be the warm-up, now the note for Dad (dictation) on the solution sheet |
| Box "Fertig?" | Background `#e7eeff`, border `#c9d6f7` (light blue) | Ending with the learning steps |
| Lines, borders | `#d8dce7`, writing lines `#b9bfcf` | Table dividers, box borders, lines to write on |
| Given number | Background `#f2f3f7`, border `#9aa3ba` | The number in the middle of the neighbouring-number tasks, like a small card |

Typography and elements:

- **Font:** Avenir Next (fallback Helvetica Neue, Arial), 11.5 pt, line height 1.4. The title is 20 pt in extra bold (800). The category line above it is small, in capital letters and letter-spaced.
- **Numbers:** bold and with `tabular-nums`, so digits line up under each other.
- **Header:** on the left category and title ("Nachbarn, Lücken und Sprünge"), on the right, right-aligned, name, date and time. Below that a copper line.
- **Answer fields:** dotted line (`border-bottom: 1.3px dotted`). For comparing there are empty circles where Levin writes `<`, `>` or `=`.
- **Writing lines:** single elements with `border-bottom`, each 27 px high. A `repeating-linear-gradient` looked uneven in the PDF.
- **"Wie sicher? ○○○":** three small circles on the right in every task heading, to tick. This makes the study technique "rate yourself" visible.
- **Hints:** small grey text with a copper left edge. They look like a margin note and are visible without being disturbing.
- **Layout:**
  - Tasks 1, 2 and 5 in a grid with 2 or 3 columns, task 4 as a table with dashed rows.
  - Pages 1 and 2 are the tasks, page 3 the solution sheet.
  - At the bottom of the solution sheet are the sheet number (seed) and the date. This way sheet and solution can be matched.
- **Lernstation in the same style:** It uses the same principle with ink, a warm and a cool accent, adapted to the dark screen. The ruler ornament in the header quotes the number line.

If you need a new subject as a sheet, e.g. French: reuse the CSS block `CSS` in `arbeitsblatt.py` and only swap the generators. Colours and elements stay, so that all sheets go together.

### 8.3 Commands

```sh
python3 lernstation/arbeitsblatt.py --seed 1 --out /tmp/ab.html
"/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge" --headless --disable-gpu \
  --no-pdf-header-footer --print-to-pdf=outputs/2026-11-27-arbeitsblatt-dezimalzahlen-1.pdf /tmp/ab.html
```

- Same seed, same sheet. The number is on the solution sheet.
- The sheet has three pages in the style of the textbook:
  - Page 1: tasks 1–3 (neighbouring numbers, numbers in between, number line).
  - Page 2: tasks 4–6 (counting, comparing, Mia explanation), then a box "Fertig? So lernst du am meisten".
  - Page 3: solution sheet for self-checking.
- For each task Levin ticks how sure he was. This shows whether he rates himself correctly.
- Neither reportlab nor Chrome is installed. Edge headless prints cleanly to PDF. Draw lines in writing fields as real border lines, not as a background gradient.

## 9. What we learned

- **Error patterns instead of scores:** The most valuable information is in half-erased digits and in tasks where Levin was "very sure" and was still wrong.
- **Build in edge cases on purpose:** The standard tasks would never have shown the wrong idea "± 1 unit".
- **A task is data:** Because every task is saved as a spec, Claude can rebuild mistakes exactly, move stumbling blocks from paper into the app and evaluate the history.
- **Read the exam info carefully:** The learning goals and the test formats (listening, reading, writing, writing vocabulary or only understanding it) decide the mix of the mock exam.
- **Mind the textbook colours:** Blue pages are for school, pink ones for home.
- **Privacy:** Levin's notebook contains real family data. Exercises only use made-up people or people from the book.

## 10. Outlook: an app of our own, following the Magpie principle

The model is Magpie: an app with focused screens sits on top of a folder full of files. Claude Code is built in directly and does the work in the background. The chat is only support, not the main way to use it.

### 10.1 Basic idea

| Magpie | Learning app for Levin |
|---|---|
| Workspace folder as system of record (`tasks.md`, `history.md`, `projects/…`) | Learning folder: `pruefungen/`, `uebungen/`, `faecher/franzoesisch/unite-2/`, `learning-records/`, `fotos/` |
| Screens: Today, Projects, Tasks, Inbox | Screens: Heute dran (due today), Prüfungen (exams), Üben (practise), Lernkartei (flashcards), Verlauf (history); for Dad: inbox/approvals |
| MCP server `magpie` with tools (`task_add`, `history_add` …) | MCP server `lernstation` with tools (`exam_add`, `session_list`, `fokus_set`, `vocab_import`, `record_add` …) |
| Sessions: Claude Code works on a task, linked to the task | Jobs: Claude Code evaluates a photo, reads in a Unité, creates a worksheet |
| Skills and routines | Skills `teach`, `solve-math-rigorously` and our own: `foto-auswerten`, `unite-einlesen`, `arbeitsblatt` |
| Magpie commits changes to git itself | Same: every change can be traced and undone |

### 10.2 Architecture

```
┌───────────────────────── App (Tauri/Electron or local web app) ────────────────────────────┐
│  Levin: Heute dran · Prüfungen · Üben · Lernkartei · Verlauf    (no AI call needed)       │
│  Dad:   Inbox/approvals · Upload photos · Jobs · Support chat                              │
└───────────────┬───────────────────────────────────────────┬────────────────────────────────┘
                │ reads/writes files                        │ starts jobs
                ▼                                           ▼
        Learning folder (Markdown + JSON, git)  ◀────── Claude Code (headless / Agent SDK)
                ▲                                     ├─ Skills: teach, solve-math-rigorously, own
                └──────── MCP server «lernstation» ◀──┤─ allowed tools tightly limited
                                                      └─ Result: files + entry in the inbox
```

- **Practising without AI:** Everything Levin does every day (tasks, flashcards, listening, study plan) is deterministic code. It runs at once, offline and without cost. We take over the code from `lernstation.html`: task specs, `build`/`check`, error diagnosis, flashcard box, audio.
- **Claude Code as a worker:** Buttons in the screens start jobs, not an empty chat window. Examples:
  - "Foto auswerten" (evaluate photo): `solve-math-rigorously` transcribes and diagnoses. This produces a learning record as a draft and a focus suggestion.
  - "Neue Unité einlesen" (read in a new Unité): Photos of vocabulary and learning goals become `vocab.json`, sentence lists, listening texts and audio files.
  - "Arbeitsblatt erstellen" (create worksheet): generator, PDF, saved in `fotos/` or `outputs/`.
  - "Woche auswerten" (evaluate the week): reads `uebungen/` and writes a summary for Dad.
- **Inbox with approval (like the Magpie inbox):** What Claude creates lands with Dad first. Only after his approval does Levin see new exercises or stumbling blocks.
- **Support chat:** a side panel for questions like "Why does this word come up so often?" or "Make the listening texts slower". It is meant for Dad and targeted follow-up questions, not as the main way for Levin to use the app. For Levin at most an "Erklär's mir anders" (explain it differently) button with a fixed task: do not give away solutions.
- **Controlling Claude Code:**
  - either as a command line (`claude -p "…" --output-format stream-json`) with a fixed working directory, limited tools (`--allowedTools`) and its own MCP configuration
  - or through the Claude Agent SDK, which can be built straight into the app
  - Check options and flags with the `claude-code-guide` agent or the current docs before building. The ones named here are not verified.
- **Child safety:**
  - Jobs only run with approved tools, in the learning folder, without internet access.
  - Levin's screens do not call Claude freely.
  - Private data from photos (address, family) is not taken into exercises by the job. This belongs in the skill as a rule.

### 10.3 Files instead of the Artifact database

Today's collections become files that people and Claude can read directly:

```
lern-ordner/
├─ pruefungen/2026-12-04-franz-unite-2.md      # Frontmatter: fach, datum, plan, erledigt; text: learning goals
├─ uebungen/2026-11-28-1530-franz.json         # like `sessions` today: items with spec, antwort, tag
├─ fokus/aktiv.json                            # stumbling blocks
├─ faecher/mathe/dezimalzahlen/…               # generator configuration, worksheets
├─ faecher/franzoesisch/unite-2/vocab.json     # today VOC/LIEN/HOERTEXT in the code → data
├─ faecher/franzoesisch/unite-2/audio/*.mp4
├─ learning-records/NNNN-*.md                  # format from teach
├─ fotos/                                      # inbox for photos
└─ MISSION.md, RESOURCES.md, AGENTS.md
```

Today's Lernstation can be migrated: export `exams` and `sessions` with `ArtifactData` and save them as files.

### 10.4 Steps with Levin

1. **Draw the screens:** Levin sketches on paper what he wants to see every day. This is the study technique "drawing", applied to software.
2. **Learning folder and practice screen without AI:** Take over the code from the Lernstation, data as files.
3. **First Claude job: "photograph word list → flashcards".** The job is small, easy to check and useful at once. For this you need a skill of its own, `unite-einlesen`, and the MCP server with `vocab_import`.
4. **Inbox with approval for Dad.**
5. **More jobs:** evaluate photo, create worksheet, evaluate the week. At the end, the support chat as a side panel.
