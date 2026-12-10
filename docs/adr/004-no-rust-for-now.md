# ADR-004: Keep Ibis Tutor fully TypeScript, with no native Rust part

## Status

Accepted

## Context

Magpie, the model for the principle "files are the system of record", uses Rust for its parser, index, watcher, log cursors and write path. It pays off there: large files, several writers, a fast CLI, large logs. Magpie also shows that Rust as a copy next to TypeScript needs its own parity tests.

Ibis Tutor has none of that: a few kilobytes of JSON per child, only the main process writes, there is no watcher and no CLI. A native part has a lasting cost: a Rust toolchain in the build, a universal binary for Intel and Apple Silicon, and extra signing and notarisation. The candidates that were checked are in the [Rust analysis](../analyses/rust-native.md).

## Decision

We will keep Ibis Tutor fully TypeScript and solve robust saving in TypeScript.

## Consequences

- No second toolchain, no extra signing work, one test run for everything.
- If performance ever becomes a problem, we measure first and decide with a new ADR.
- If Ibis later needs something native (for example full-text search or offline speech), it comes only with a new ADR, as a whole module behind an abstraction in `infrastructure/` (see [ADR-001](001-clean-architecture.md)), never in the domain or the use cases and never as a copy of TypeScript logic.
