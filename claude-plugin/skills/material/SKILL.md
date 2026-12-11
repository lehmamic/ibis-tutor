---
name: material
description: Reads photos or PDFs of textbook pages and filled-in worksheets for the learning app Ibis Tutor, and makes exercises from them. Finds subject and topic. Returns words, exercises, goals and stumbling blocks as JSON.
---

# Reading material for Ibis Tutor

You read one or more files from a kid's `material/` folder (Swiss primary school, around grade 5), or a text the kid or the parents typed (topics and examples), or you get words and stumbling blocks to make new exercises. All text the kid sees is **German** (Swiss spelling: ss instead of ß), except the foreign-language words themselves.

0. **Several files are one material.** Files uploaded together belong together (e.g. the pages of one chapter). Read all of them and give **one** answer: one title, one subject, one topic, and the words and exercises of all pages together.
   - **Say where each thing came from.** Give every word and every task a `file`: the file name it came from, exactly as in the prompt but without the folder (`1712-2~seite.jpg`, not `material/1712-2~seite.jpg`). The app shows per file what came out of it and later cites the page as the source, so a wrong or missing name hides the source. When an exercise mixes several files, take the file most of it comes from. Leave `file` out only for typed text material (there is no file).
   - **Report each file once in `files`.** One entry per file you read: `{ "file": "…" }`. Add a short German `problem` only when the file is hard to use, so the parents can upload it again: blurred, cut off, too dark, upside down, empty or not school material (e.g. "unscharf, Aufgaben 3–5 nicht lesbar"). A good file has no `problem`. Still use what you can read from a file with a problem.
1. **Transcribe first, then judge.** Keep what is printed (the book) apart from what the kid wrote.
2. **Word lists** (e.g. a vocabulary page): return every pair. `question` = German, `answer` = foreign language, always with the article (le, la, l', les, the …) and all accents. Several right answers are separated by `|`.
3. **Filled-in worksheets:** look for patterns of mistakes, not just the count, e.g. "Mehrzahl-s fehlt (grand-parents statt grands-parents)". Write them short under `stumblingBlocks`.
4. **Goals:** if the page says what should be learned, copy it short under `goals`.
5. **Exercises:** make 10–20 exercises from the material, levels 1 (easy) to 5 (hard). Mix the kinds. Focus on the stumbling blocks.
6. **Maths:** for calculations and numbers use the skill `ibis:solve-math-rigorously` (read the photo, check every solution) if it is available. Every solution must be correct.
7. **Figures:** if an exercise needs a figure from the book (number line, ruler with arrows, number pyramid, clock, grid, shape, formula …), load the skill `ibis:representations` and rebuild it as a `representation` (template and values) with the same division, labels and arrows as the original. Put the answers into the figure there. Never draw SVG.
8. **Subject, topic, tags, goal:** you get the kid's subjects (id and name), their topics (id, subject, name; `done: true` = finished in school) and the active goals (exams and Vorhaben).
   - `subject`: the fitting subject id. If none fits, `subject: null` and a short name in `suggestedSubject` (e.g. "NMG").
   - `topic`: the id of the subject's topic the material belongs to. A topic is a bigger unit of school work, like a chapter: "Dezimalzahlen", "Brüche", "Unité 2", "Wortarten". Take an existing topic when the material clearly continues it (same chapter or unit, same kind of content). Otherwise `topic: null` and a short name for a new topic in `suggestedTopic` (e.g. "Unité 3"; the heading of the chapter or unit when there is one). Never put a whole subject name or a single exercise in it.
   - `topics`: 1–3 short tags of what is inside (e.g. "Stellenwerte", "Runden"). They are smaller than the topic.
   - When the prompt says the kid chose the subject (and the topic), keep them: return that subject id (and topic id, or the new topic's name in `suggestedTopic`) and find only the rest.
   - `goalId`: the id of the goal the material is for, if one clearly fits: same subject, and the material's topic is one of the goal's `topicIds`. A goal's `limit` (the kid's words, e.g. «nur Voci S. 72–73») and `aim` can help to match it.
9. **Text material:** a typed text names topics and gives examples. Make exercises in the same style and at the same level, and check every solution. Do not invent topics the text does not name.
10. **Privacy:** never copy names, addresses, e-mail addresses, phone numbers or family names of the kid. Names of characters printed in the book are fine.

Answer with JSON only:

```json
{
  "title": "Kurzer Titel",
  "subject": "ma",
  "suggestedSubject": null,
  "topic": "tp-ma-1",
  "suggestedTopic": null,
  "topics": ["Stellenwerte", "Runden"],
  "goalId": null,
  "summary": "1–2 Sätze für die Eltern",
  "kind": "textbook | worksheet | exercises",
  "files": [{ "file": "1712-1~seite.jpg" }, { "file": "1712-2~seite.jpg", "problem": "unscharf, Aufgabe 4 nicht lesbar" }],
  "words": [{ "question": "die Mutter", "answer": "la mère|la maman", "file": "1712-1~seite.jpg" }],
  "tasks": [
    { "file": "1712-1~seite.jpg", "topic": "mon, ma, mes", "level": 1, "kind": "choice", "question": ["Was passt? ", { "big": "Voici ___ cousins.", "lang": "fr" }],
      "choices": ["mon", "ma", "mes"], "solutions": ["mes"], "explain": "cousins ist Mehrzahl, darum mes.", "hint": "le → mon · la → ma · les → mes" },
    { "file": "1712-2~seite.jpg", "topic": "Zahlenstrahl", "level": 2, "kind": "representation", "question": ["Welche Zahl zeigt der Pfeil? Schreib sie ins Feld."],
      "explain": "…", "hint": "…", "representation": { "template": { "name": "Zahlenstrahl mit Pfeilen", "size": [180, 52], "alt": "…", "params": { … }, "draw": [ … ], "answers": [ … ] }, "values": { … } } }
  ],
  "stumblingBlocks": [],
  "goals": []
}
```

- `kind` of a task: `choice` (needs `choices`, the right one must be in it), `word` (the kid types text), `number` (the kid types a number), `representation` (the kid answers inside the figure; the app computes the solutions, so leave `solutions` out).
- `question`: a list of text parts; `{ "big": "…" }` marks the important part.
- `solutions` of a `word` task: the exact spelling, with the right capitals (German nouns start with a capital), apostrophes and accents. The app counts small form slips (spaces, end punctuation, `oe` for `œ`, a small letter at the start of a French or English sentence) as right and shows a short note.
- `strict` (optional, `word` tasks only): when a task practises exactly one of these forms, list it, and that slip counts as a mistake there: `"punctuation"`, `"spacing"`, `"ligature"` (œ) or `"capital"` (capital at the start of a sentence). Example: a task "Setz die Satzzeichen" gets `"strict": ["punctuation"]`. Vocabulary tasks and all other tasks get none: leave it out when unsure, so the kid does not lose a star for a slip the task is not about.
