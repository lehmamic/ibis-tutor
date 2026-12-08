# Analysis: does Ibis Tutor need a native Rust part?

- **Date:** 2026-12-08
- **State on the analysis date:** Ibis Tutor `main` 6b1ff5b (1.0.0-alpha.5), Magpie 1.0.0-beta.5
- **Result:** Not now. Ibis Tutor stays fully TypeScript. The decision is [ADR-004](../adr/004-no-rust-for-now.md).

## What Magpie does in Rust

Magpie is the model for the principle "files are the system of record". Since 1.0.0-beta.5 it has a native part, `app/native/magpie-core` (about 16,000 lines). It is built twice: as a napi addon for Electron and as a binary `magpie-native` for the command line. It contains:

- the parser for `tasks.md` and the YAML records,
- an index over all projects in a memory-mapped file (mmap),
- a watcher (FSEvents, kqueue) and a change feed,
- cursors that read the Claude session logs,
- an atomic write path with locks.

Why it pays off there: many large files that people and agents edit at the same time. Agents call the CLI often, so it must start fast. The session logs are large.

**Lesson from Magpie:** TypeScript stayed the specification and Rust became a copy. The same logic exists twice and parity tests keep the two equal. If Rust, then a whole module as the only source, not a copy next to TypeScript.

## Ibis compared

| Reason at Magpie | At Ibis |
| --- | --- |
| Large amounts of data | A few kilobytes of JSON per child |
| Several writers | Only the main process writes |
| File watching | None; the renderer reloads when a `news` push comes |
| Fast CLI | No CLI; the MCP server runs in the app process |
| Large logs | Transcript and learning journal are small |
| Image and PDF processing | None; photos go to Claude unchanged, Chromium makes the PDFs |

None of Magpie's reasons applies to Ibis today.

## What an addon costs

- A Rust toolchain in every build, locally and on GitHub.
- A universal binary for Intel and Apple Silicon.
- Extra signing and notarisation of the native part (see [signing](../signing.md)).
- Agents and people working on the code need two languages instead of one.
- A second test run, and parity tests if logic exists twice.

## Where Rust could make sense later

| Case | Verdict | Note |
| --- | --- | --- |
| Robust saving: atomic append with fsync, `takeEvents` should empty the file by rename (today it truncates it with `writeFile`), fsync before rename | TypeScript is enough | About 30 lines with `FileHandle.sync()` and `rename`. Belongs in `infrastructure/persistence`, can be done now (CA 3). |
| Shrinking photos, HEIC to JPEG, before they go to Claude (saves tokens) | Rather a JS library | `sharp` is a tested native module itself. Own Rust is not worth it. |
| Page count of PDFs (`pdfPages` in `src/main/infrastructure/jobs/pdfPages.ts`, a regex today) | Rather a JS library | `pdf-lib` is enough; the number only sets a timeout. |
| Full-text search over tasks, words and material, when the content grows a lot | Rust thinkable | Only once a search is really slow. Then as a whole module (for example search with tantivy) behind `ISearchIndex`. |
| Offline speech (reading aloud, dictation for French) or local handwriting recognition | Rust thinkable | Heavy on the CPU, a real reason. Also then as its own module behind an abstraction in `infrastructure/`. |
| Domain or use cases in Rust | No | This is where most changes happen and where agents work most often. Two languages only make that harder. |

## What stays in TypeScript

Everything Ibis has today: the domain, the use cases and behaviors, IPC and MCP, saving (CA 3), checking answers, the migrations of the data folder, the UI.

## The rule if we ever need Rust

The clean architecture ([ADR-001](../adr/001-clean-architecture.md)) prepares for Rust without making it necessary. If something native is needed later:

- Measure first. Without a measured problem there is no native part.
- It comes as a whole module and adapter behind an abstraction in `infrastructure/`, for example `NativeSearchIndex` behind `ISearchIndex`. Domain and application do not notice.
- Never in the domain or in use cases.
- Never as a copy of TypeScript logic next to it.
- Only with a new ADR (see [ADR-004](../adr/004-no-rust-for-now.md)).

This avoids the mistake Magpie made.
