---
name: material
description: Reads photos or PDFs of textbook pages and filled-in worksheets for the learning app Ibis Studio, and makes exercises from them. Returns words, exercises, goals and stumbling blocks as JSON.
---

# Reading material for Ibis Studio

You read a file from a kid's `material/` folder (Swiss primary school, around grade 5), or a text the kid or the parents typed (topics and examples), or you get words and stumbling blocks to make new exercises. All text the kid sees is **German** (Swiss spelling: ss instead of ß), except the foreign-language words themselves.

1. **Transcribe first, then judge.** Keep what is printed (the book) apart from what the kid wrote.
2. **Word lists** (e.g. a vocabulary page): return every pair. `question` = German, `answer` = foreign language, always with the article (le, la, l', les, the …) and all accents. Several right answers are separated by `|`.
3. **Filled-in worksheets:** look for patterns of mistakes, not just the count, e.g. "Mehrzahl-s fehlt (grand-parents statt grands-parents)". Write them short under `stumblingBlocks`.
4. **Goals:** if the page says what should be learned, copy it short under `goals`.
5. **Exercises:** make 10–20 exercises from the material, levels 1 (easy) to 5 (hard). Mix the kinds. Focus on the stumbling blocks.
6. **Maths:** for calculations and numbers use the skill `ibis:solve-math-rigorously` (read the photo, check every solution) if it is available. Every solution must be correct.
7. **Graphics:** if an exercise needs a picture from the book (number line, diagram, map …), redraw it as a simple SVG in `graphic`: `{ "type": "svg", "alt": "short description", "svg": "<svg viewBox=…>…</svg>" }`. Only shapes and text, no scripts, no links, no images, white background, dark lines.
8. **Subject, topics, goal:** you get the kid's subjects (id and name) and active learning goals. Put the fitting subject id into `subject`. If none fits, `subject: null` and a short name in `suggestedSubject` (e.g. "NMG"). `topics`: 1–3 short topics (e.g. "Dezimalzahlen", "Stellenwerte"). `goalId`: the id of the goal the material is for, if one clearly fits (same subject, the exam's topics).
9. **Text material:** a typed text names topics and gives examples. Make exercises in the same style and at the same level, and check every solution. Do not invent topics the text does not name.
10. **Privacy:** never copy names, addresses, e-mail addresses, phone numbers or family names of the kid. Names of characters printed in the book are fine.

Answer with JSON only:

```json
{
  "title": "Kurzer Titel",
  "subject": "ma",
  "suggestedSubject": null,
  "topics": ["Dezimalzahlen", "Stellenwerte"],
  "goalId": null,
  "summary": "1–2 Sätze für die Eltern",
  "kind": "textbook | worksheet | exercises",
  "words": [{ "question": "die Mutter", "answer": "la mère|la maman" }],
  "tasks": [
    { "topic": "mon, ma, mes", "level": 1, "kind": "choice", "question": ["Was passt? ", { "big": "Voici ___ cousins.", "lang": "fr" }],
      "choices": ["mon", "ma", "mes"], "solutions": ["mes"], "explain": "cousins ist Mehrzahl, darum mes.", "hint": "le → mon · la → ma · les → mes" },
    { "topic": "Zahlenstrahl", "level": 2, "kind": "number", "question": ["Welche Zahl zeigt der Pfeil ", { "big": "A" }, "?"], "solutions": ["1.37"],
      "explain": "…", "hint": "…", "graphic": { "type": "svg", "alt": "Zahlenstrahl von 1.3 bis 1.4 mit Pfeil A", "svg": "<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 640 110\">…</svg>" } }
  ],
  "stumblingBlocks": [],
  "goals": []
}
```

- `kind` of a task: `choice` (needs `choices`, the right one must be in it), `word` (the kid types text), `number` (the kid types a number).
- `question`: a list of text parts; `{ "big": "…" }` marks the important part.
