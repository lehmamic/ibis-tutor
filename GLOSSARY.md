# Ibis Tutor

The words of the learning model: what a child learns, how it is planned and practised, and what Ibis keeps about it. The app speaks German, so each term is the German word the child sees, with the English name used in code in brackets. One word for each thing.

## Subject and mission

**Fach** (`subject`):
A school subject of one child, such as Französisch or Mathematik. It is the workspace of the `teach` skill: everything below belongs to one **Fach**.

**Mission** (`mission`):
Why the child learns a **Fach** and how it will notice that it works. A **Fach** has at most one.
_Avoid_: Ziel, Lernziel

**Thema** (`topic`):
A chapter of a **Fach**, such as «Unité 2» or «Brüche».

**Lernziel** (`objective`):
A sentence from the textbook that says what the child can do after a **Thema**, such as «Ich kann meine Familie vorstellen».
_Avoid_: Kann-Satz; «Lernziel» for a **Prüfung** or a **Vorhaben**

**Lerninhalt** (`word`, `task`):
One word or one task to learn. It belongs to a **Thema**.

**Stichwort** (`tag`):
A small label on a task that says what it is about.

## What the child can do

**Meine Bilder** (`own avatars`, `OwnAvatar`):
The pictures of one child that Ibis drew, that were built after a failed drawing, or that the child uploaded as a photo; kept in `avatars.json` (at most 24), newest first, and offered first in the picture choice.
_Avoid_: Galerie (that is the fixed set of avatars in the app)

**Lernstand** (`learning state`):
What the child can do, kept for the child and each **Lerninhalt**.
_Avoid_: Stufe

**Themenstand** (`topic state`):
The **Lernstand** of a whole **Thema**, computed from its **Lerninhalte**: how many are **nie geübt**, **in Arbeit** or **Sicher**, how many sit in which **Fach im Karteikasten**, and the **Lernphase**.

**Nie geübt** (`never practised`):
A **Lerninhalt** without any answer yet.

**In Arbeit** (`in progress`):
A **Lerninhalt** practised at least once but not yet **Sicher**.

**Fach-Seite** (`subject page`):
The page of one **Fach** for the child: a read view of its workspace (mission, **Themen**, glossary, sources with gaps and finds, active learning records, contact persons, notes). The parents correct it in the parents area.

**Sicher** (`secure`):
Known right at the first try, again and again over several days. In the **Karteikasten** it is the fifth compartment.

**Selbsteinschätzung** (`self-rating`):
What the child says about a **Thema**: «kann ich», «unsicher» or «neu», with a date (`ratings.json`). It counts only while the **Thema** has no answers; afterwards it stands next to the **Lernstand** for comparison and does not replace it.

**Fehler-Etikett** (`mistake tag`):
The name of a kind of mistake on one wrong answer. In maths it comes only from the **Diagnose** (a fixed list, such as «Übertrag» or «Stellenwert»); in other subjects it is the tag the check gave. A form mistake (œ, Leerschlag, Satzzeichen, Grossbuchstabe) is no **Fehler-Etikett** for a **Stolperstein**.

**Diagnose** (`diagnosis`):
What Ibis found out about one wrong maths answer: a **Fehler-Etikett**, the **Fehlschritt**, the smallest correction and a short text for the child (`kidText`). Without that text the child reads a fixed one per **Fehler-Etikett**.

**Fehlschritt** (`wrong step`):
The first step of a calculation that is not right.

**Stolperstein** (`stumbling block`):
A pattern of mistakes in a **Thema**, computed from all its answers: the same **Fehler-Etikett** at least 3 times on at least 2 days. It goes when the last 5 matching answers were right. A worksheet photo brings its **Stolpersteine** to the **Thema** of its material; such a **Stolperstein** goes only after answers in practice carry its **Fehler-Etikett** and the last 5 answers to those items were right. A **Stolperstein** that stays despite practice is «stuck»: Ibis explains it another way.

## What Ibis keeps

**Lernprotokoll** (`learning record`):
Numbered insights about the child (LR-0001, LR-0002, …), each with a **Fach**, a kind and evidence. The app suggests an entry when the answers show it (a **Stolperstein** overcome, the overview done, a whole **Thema** secure, a secure **Thema** wobbling again); Ibis only words it. A «wobbling» entry («Wackelt wieder») replaces the entry that called the **Thema** secure, until a new secure entry replaces it. Nothing in it is deleted; a newer entry replaces an older one.
_Avoid_: Journal

**Journal** (`journal`):
Ibis' own notes about its conversations with the child.

**Glossar** (`glossary`):
The subject words the child uses correctly, with a short explanation. Vocabulary of a language is not in it. The child reads it sorted on its own page per **Fach** and can print it.

**Notiz** (`note`):
A preference about how the child learns, from Ibis or the parents, or a **Rückmeldung zum Blatt** from the child.

**Rückmeldung zum Blatt** (`sheet feedback`):
What did not fit on a checked worksheet, for one task or the whole sheet: another way than at school, looks different, too hard, too easy or unclear, with free text and an optional photo. It is a **Notiz** at the **Thema**; the child changes and deletes it there.
_Avoid_: Feedback (that is a report about the app)

**Lösungsweg der Schule** (`school way`):
How the child solves a kind of task at school, in its own words. It comes from a **Rückmeldung zum Blatt** and decides the method of every explanation, before the source and the maths skill; the result must still be right.

## Material and sources

**Material** (`material`):
Everything that comes into the app to learn from: photos, PDFs, typed text.

**Sprach-Kennung** (`LanguageTag`):
The short international name of a language and its region (BCP 47), for example `fr-FR`. Every word and text in a language carries one.

**Sprach-Profil** (`LanguageProfile`):
What a **Fach** knows about one of its languages: script, special characters, what counts only as a slip, articles, pronunciation, voice. Claude recognises it in the material, the parents approve it.

**Hausaufgabe als Foto** (`homework`, job kind `photo-reading`):
A photo of a maths homework the child still has to solve. Ibis transcribes it and helps with the next thinking step; no solution is stored. It is open for 14 days from the upload and is never a source. Its **Freigabe** means: make similar exercises with other numbers.
_Avoid_: Abgabe, Arbeitsblatt (that is a sheet Ibis made)

**Abschrift** (`homework reading`):
What stands on a **Hausaufgabe als Foto**: each exercise, its **Lesesicherheit** and what the child already wrote, without any solution.

**Freigabe** (`approval`):
The parents' yes to new content before the child sees it.

**Lesesicherheit** (`reading`):
How surely Claude read a maths task from a photo: clear, inferred from the page, or unsure. The parents compare the unsure ones with the page.

**Prüfung der Lösung** (`check`):
How the solution of a maths task was checked a second time (put in, calculated backwards, solved another way) and what came out. The app refuses a maths task from Claude without it.
_Avoid_: Prüfung alone (that is an exam)

**Quelle** (`source`):
Approved **Material** with one line that says what it is good for.

**Fund** (`find`):
A page from the internet that the source-search job found or the parents added; it waits for the **Freigabe** and is then a **Quelle**.

**Quellensuche** (`source-search`):
The background job that searches the internet for at most three **Funde** for one **Lücke** (ADR-021).

**Lücke** (`gap`):
Something to learn that has no **Quelle** yet.

**Ansprechperson** (`contact`):
Someone the child can ask: the teacher, the parents or the class.

**Darstellung** (`representation`):
A figure in a task, such as a number line, a number pyramid or a clock, drawn by the app from a **Vorlage** and its values. The child can answer inside it.
_Avoid_: Grafik, Bild (for a figure made of **Bausteine**)

**Vorlage** (`template`):
The description of a **Darstellung** with params, such as «Zahlenstrahl mit Bereich, Einteilung und Pfeilen». A task uses a **Vorlage** with concrete values; a variant changes only the values.

**Baustein** (`block`):
One element of the language a **Vorlage** is written in: a drawing block (line, ticks, text …), an answer block (input, point, pointer …) or a rule (param, computed value, expression).

**Darstellungs-Bibliothek** (`RepresentationLibrary`):
The shared store of every **Vorlage** of the installation, for all children, with numbered versions. Claude searches it before it builds a new **Vorlage**.
_Avoid_: Katalog, Vorlagenliste

**Version** (`TemplateVersion`):
One state of a **Vorlage** in the **Darstellungs-Bibliothek**: waiting for approval, approved or rejected. A task keeps the version it was made with.

**Original-Ausschnitt** (`original`):
The crop of one exercise from the photo of the material, shown as «aus dem Heft» when no **Darstellung** fits and next to a new **Vorlage** for the parents' approval.

**Rückmeldung zur Darstellung** (`RepresentationMismatchReported`):
The child's or the parents' «Sieht anders aus als in der Schule» on a task. It starts a job that proposes a new **Version**.

## Plans

**Ziel** (`goal`):
A **Prüfung** or a **Vorhaben**. It belongs to one **Fach**; a **Fach** can have several at the same time.
_Avoid_: Lernziel

**Prüfung** (`exam`):
A stage with a date in a **Fach**, also called Lernzielkontrolle; a Voci test is one too. It is not a **Mission**. The Gymiprüfung is one **Prüfung** per **Fach**.

**Umfang** (`scope`):
The **Themen** of a **Ziel** (`scope.topicIds`, finished ones too) plus its **Eingrenzung**. Without **Themen** it is the whole **Fach**.

**Eingrenzung** (`limit`):
A narrower part of the **Umfang** in the child's words (`text`, such as «nur Voci S. 72–73») and what Ibis resolved from it once the child said yes: kind (`kinds`: words, tasks), material (`materialIds`) and tags (`tags`). Until it is resolved it is open: it narrows nothing yet, and Ibis resolves it. It is never widened silently; a part without material is a gap.

**Prüfungsziel** (`aim`):
A sentence in the child's words that can be checked on the day of the **Prüfung**, such as «Am 12.12. kann ich alle 42 Wörter von S. 72–73 mit Begleiter schreiben». No grade.

**Vorhaben** (`plan without exam`):
A plan without a **Prüfung** that the child takes on freely.
_Avoid_: Übungsziel

**Lernplan** (`plan`):
The steps with dates that lead to a **Prüfung** or through a **Vorhaben**.

**Schlussdurchgang** (`finalPass`):
A step of an exam plan in which the whole **Umfang** comes once, the items practised longest ago first, like going through the whole Karteikasten once more. Its last part lies one or two days before the **Prüfung**; a long one is split over several days. It runs only with Ibis on screen. A **Vorhaben** has none.

**Bereit-Anzeige** (`readiness`):
What the app computes per **Ziel** from its **Umfang** and the learning state: practised, secure, never practised, open stumbling blocks and the last practice test. It is never stored. `enough` says the child practised enough: for a **Prüfung** everything practised, no open stumbling block and a practice test with at least 4 of 5 right; for a **Vorhaben** everything secure.

**Probeprüfung** (practice mode `test`):
A practice like the **Prüfung**: one try per task, no help. **Spickzettel** and **Glossar** are closed while it runs.

**Mappe** (`worksheet folder`):
The overview of all worksheets of a **Thema** on its page, and of all worksheets of a **Fach** on the **Fach-Seite**, grouped by **Thema**. Each sheet shows its state: erstellt, gedruckt, zurückgegeben, wird gelesen, geprüft. From there the child prints a sheet again, prints the solution sheet, gives a sheet back, sees its result or removes it.

**Fehlende Aufgabe** (`missing`):
A task of a returned worksheet that Ibis found on no photo, for example because a page was not photographed. It counts for nothing until the child adds a photo or types what is on the sheet.

**Nachreichen** (`AddWorksheetPhotos`):
Giving more photos of a checked worksheet that has **fehlende Aufgaben**. Ibis reads only the new photos and only the missing tasks; their results join the same check and session.

**Übungsmenge** (`amounts`):
How much goes into a practice or onto a worksheet: tasks and words per 10 planned minutes, pages per worksheet. The app computes a round from the planned minutes of the step (else the daily time of the profile); the parents change the pace in the settings.

**Vorschlag** (`suggested`):
The value of an **Übungsmenge** the app suggests (a task every 2 minutes, a word a minute, 2 pages of about 15 tasks). The settings store only deviations from it.

## Ways to learn

**Lernmethode** (`method`):
A way to learn with fixed rules: what comes next, what an answer changes in the **Lernstand**, and when something is **Sicher**. Every **Thema** has one.

**Karteikasten** (`flashcards`):
The **Lernmethode** for learning by heart with five compartments, for words and tasks. Its id in code is `flashcards`.
_Avoid_: Lernkartei, Flashcards

**Richtung** (`direction`):
A way to practise a word by ear: **Diktat** or hear and understand. Each has its own **Lernstand** next to the one for writing.

**Hören** (`listening`):
Practising by ear. The parents turn it on per **Fach**; a **Ziel** takes it in separately.

**Diktat** (`hear-write`):
The child hears a word and writes it.

**Hörverstehen** (`hear-meaning`, `listen`):
The child hears a word or a short text and shows that it understood it.

**Fach im Karteikasten** (`box`):
One of the five compartments, with a rest of 0, 1, 3, 7 and 14 days. Three times in a row right moves a **Lerninhalt** one on, wrong moves it back to the first.
_Avoid_: **Fach** alone, when the school subject could be meant

**Lektion** (`lesson`):
A short page in the app that explains one thing of a **Thema** before the child practises it, built from **Bausteine** and only from approved material. Its questions unlock the next part. It is the teaching method next to the **Karteikasten**.
_Avoid_: Lerneinheit, Kurs

**Baustein** (`block`):
One part of a **Lektion** that the app can show: text, example, rule (Merksatz), picture, question, glossary link or lesson link. Every content block names its source.
_Avoid_: Asset, Modul

**Lernphase** (`phase`):
Where a **Thema** stands, computed from the **Lernstand** and never stored: **Überblick**, **Festigen** or **Halten**.

**Überblick** (`overview`):
Every **Lerninhalt** once; it also shows where the child stands. A **Thema** is in it while one **Lerninhalt** was never practised.

**Festigen** (`consolidate`):
Every **Lerninhalt** was practised once; now what is due and the stumbling blocks come.

**Halten** (`maintain`):
Every **Lerninhalt** is **Sicher**; it comes only now and then, mixed with other **Themen** of the **Fach**.


**Schlussdurchgang** (`final round`):
The whole **Umfang** once more, shortly before the **Prüfung**.

**Lektion** (`lesson`):
A short unit that explains and then practises at once, with a **Quelle**.

**Spickzettel** (`reference`):
The main points of one **Thema** on one printable A4 page, built from **Bausteine** without questions and only from approved material. Each new **Lektion** extends it; every extension is a new **Fassung**, and the parents see the older ones. Closed during a **Probeprüfung**.
_Avoid_: cheat sheet, Merkblatt

**Fassung** (`version`):
One state of a **Spickzettel**. A new one is added, the older ones stay.

**Baustein** (`block`):
A ready part of the app that **Lektionen** and **Spickzettel** are built from.

## Rewards

**Stern** (`star`):
What the child earns for learning: a little for a right answer, much more for progress in the **Lernstand**. Rules: `docs/rewards.md`.

**Stufe** (`level`):
The level of the child, reached with **Sterne**; each one needs more than the one before. The word means nothing else in the app.

**Abzeichen** (`badge`):
A sign the child gets once for something it learned, such as «10 Wörter sicher» or «Stolperstein besiegt».

**Schwierigkeit** (`difficulty`):
How hard one task is, 1 to 5, shown as dots.
_Avoid_: Stufe

## Agents

**Agent** (`agent`):
A program that does Ibis' work: conversations and jobs. Known are Claude (Claude Code), Antigravity and Codex; Ibis works only with one that has an adapter (`runnable`): Claude everywhere, Antigravity (`agy`) and Codex on macOS. The parents choose model and **Aufwand** per agent in the settings (`settings.json`, `agents`).
_Avoid_: model, provider

**Standard-Agent** (`defaultAgent`):
The first enabled **Agent** in the list that has an adapter. The order of the list is the priority.

**Active agent** (`active`):
The **Agent** Ibis works with right now: the first enabled one that has an adapter, is ready and whose **Limit** is not used up, else the **Standard-Agent**.

**Roster** (`AgentRoster`):
The `IAgent` in front of all adapters. It chooses the **Agent** for each order and changes to the next one when a **Limit** is used up (ADR-035).

**Recap** (`recap`):
What the next **Agent** gets when it takes over a running **Episode**: the state and the last messages, never the solution of an open task.

**Agent state** (`AgentState`):
What the setup found: `missing`, `tooOld`, `loggedOut` or `ready`. A state is not an error.

**Aufwand** (`effort`):
How much an **Agent** thinks per call: `low`, `normal` or `high`; without one each job keeps its own. The agent's adapter translates it (Claude: `normal` → `medium`).

**Agent-Schnittstelle** (`IAgent`):
The one port through which Ibis reaches every **Agent** (ADR-027): `ask` for a one-shot call, `converse` for a **Gespräch**, `capabilities` and the **Formulierung**. Only the agent's adapter in `infrastructure/agents/` starts its program.
_Avoid_: runner, Claude runner

**Fähigkeit** (`capability`):
What an **Agent**'s adapter can do (`AgentCapabilities`: one-shot JSON, several turns, app tools over HTTP or in the process, skills, web, effort levels, limit events), or what one call may do (`AgentAccess`: read files, skills, skill scripts, web, app tools). A call names capabilities, never the tool names of one agent.
_Avoid_: tools (for the access of a call)

**Skill-Skript** (`skill script`):
A Python file in the `scripts/` folder of a skill (for example `math_verify.py` of `solve-math-rigorously`). An **Agent** runs it only through the app tool `run_skill_script`, and the app starts it in its own sandbox (ADR-029).
_Avoid_: maths shell, Bash

**Limit** (`limit`):
An event of an **Agent** that its usage limit is near (`warning`) or used up (`exhausted`), with the time it resets when the agent says it. Claude Code reports it as `rate_limit_event`, Codex as `account/rateLimits/updated`, Antigravity only as an error. A used-up agent is locked until the reset.
_Avoid_: quota, rate limit (in app texts)

## How Ibis talks

**Gespräch** (`conversation`):
The module of the app that runs Ibis' talks and practices (`application/conversation/`): when a talk starts, ends after 30 turns or 15 quiet minutes, writes its **Journal** note, is warmed up during a practice, and which events it hands over. It reaches the agent only through a port.
_Avoid_: Session, Chat

**Episode** (`episode`):
One short conversation with the agent inside the **Gespräch**: a talk, a practice or a job call. A talk or practice runs as one session of `IAgent.converse`, a job call as one `IAgent.ask`. Antigravity and Codex run each one in an episode folder of its own that is removed at the end (ADR-034, ADR-037).

**Auftrag** (`agent order`):
What one use case tells the agent (`AgentOrder`; sent with `IAgent.ask` or as the first message of a session): its role, task, rules and answer format, in plain words without the name of an agent. The use case builds it from the rules of the domain.
_Avoid_: Prompt (in code only for the data sent with it)

**Formulierung** (`agent wording`):
How one agent names a skill and asks for an answer format, such as the skill name `material` and «Answer with JSON only» for Claude. It turns an **Auftrag** into the text one agent reads.
