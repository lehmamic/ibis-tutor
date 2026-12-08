# ADR-004: No native Rust part for now

- **Status:** Accepted
- **Date:** 2026-12-08

## Context

Magpie, the model for the principle "files are the system of record", uses Rust for the parser, index, watcher, log cursors and the write path. It pays off there: large files, several writers, a fast CLI, large logs.

Ibis Tutor has none of that: a few kilobytes of JSON per child, only the main process writes, there is no watcher and no CLI. Magpie also shows that Rust as a copy next to TypeScript needs its own parity tests.

A native part also has a lasting cost: a Rust toolchain in the build, a universal binary for Intel and Apple Silicon, extra signing and notarisation.

## Decision

Ibis Tutor stays fully TypeScript. We solve robust saving in TypeScript (CA 3).

If Ibis later needs something native (for example full-text search or offline speech), then like this:

- as a whole module and adapter behind an abstraction in `infrastructure/` (see [ADR-001](001-clean-architecture.md)),
- never in the domain or in use cases,
- never as a copy of TypeScript logic next to it,
- and only with a new ADR.

## Consequences

- No second toolchain, no extra signing work, one test run for everything.
- If performance ever becomes a problem, we measure first and decide with a new ADR.
- Details and the table of the candidates we checked are in the Rust analysis `docs/analysen/rust-native.md` (comes with CA 2, "Clean Architecture: Rust-Analyse festhalten").
