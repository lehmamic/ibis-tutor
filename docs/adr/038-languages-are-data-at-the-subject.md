# ADR-038: Languages are data at the subject

## Status

Accepted

## Context

A subject can teach any language. Until now the code knew a few: the check of a word had fixed lists of French, English and German articles and slips, the window had fixed rows of special characters, and nothing named the language of a word. Another language needed a release.

- Reading aloud needs the exact language of every text, for both sides of a word.
- What counts as a slip differs per language: in Russian «ё» and «е» are written for each other, in French a missing accent is a mistake.
- Claude sees the language when it reads the material. The parents approve the material anyway.

## Decision

We will keep languages as data. The code names no taught language.

- **Tag:** words, solutions, question parts, choices and listening texts carry a BCP 47 tag. `languageTag` (`domain/languages/`) checks it with `Intl`; an invalid tag is dropped, never guessed. The only language constant is the app's own (`APP_LANGUAGE`). Another base language than that counts as foreign.
- **Profile:** a subject keeps one `LanguageProfile` per language in `subjects.json`: script, special characters, keyboard rows, slips, equal letters, articles, pronunciation, voice. The first one is the main language.
- **Source:** the material job sends the profile of a language the subject does not know. The domain cleans it, the approval card shows it, the approval saves it. A later job never overwrites a saved profile.
- **Use:** the check of an answer, the letter keys and the choice of the voice read the profile. Without a profile the check works as without a language.

We considered:

| Alternative | Why not |
| --- | --- |
| A table of languages in the code | Every new language needs a release, and the table is never complete. |
| One profile per app | Two subjects can use the same language with other rules, for example another region. |
| Recognise the language from the text at the moment of reading aloud | Short words («on», «die») exist in several languages. |

## Consequences

- A subject in a new language works without a code change; `test/material.test.ts` proves it with a language the code does not name.
- A wrong profile makes the check wrong in that subject. The parents see it before the approval and can remove the language.
- Migration v30 gives existing language subjects a profile and their words a tag. Its table is history and not read by the app.
- A tag that is missing means no speaker button, never a wrong voice.
