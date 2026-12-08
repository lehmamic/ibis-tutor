# ADR-001: Clean Architecture with four layers in `src/main`

- **Status:** Accepted
- **Date:** 2026-12-08

## Context

The main process is cut flat into modules, as in the DM tool. That no longer holds:

- `src/main/index.ts` is both the composition root and the place for about 60 IPC handlers (over 600 lines). It changes with almost every feature (16 of the last 40 commits) and has no tests.
- A use case is spread out: checks in the IPC handler, rules in the domain module, a second variant in the MCP tool. Whoever changes something must find every place.
- `src/shared/types.ts` mixes domain types, DTOs and view models.
- Agents write much of the code. They keep to boundaries that are visible in the folder tree and checked by tests, not to conventions people remember.

We rejected keeping the flat structure: there the boundaries stay a convention only. The DM tool's structure is no longer the model.

## Decision

We split `src/main` into four layers, one folder each:

- `domain/`: aggregates, value objects, rules and domain events. No IO, no imports from `node:*`, `electron` or other layers.
- `application/`: use cases as commands and queries, the interfaces to the outside (`abstractions/`) and the behaviors (`behaviors/`). Knows only `domain`.
- `infrastructure/`: implements the abstractions (files and migrations, Claude Code, PDF, updates).
- `presentation/`: IPC channels, MCP tools and the composition root. IPC channels and MCP tools know only the mediator and the contracts. The composition root is the one exception: it knows all layers and wires them together.

Dependencies point inward only: Presentation → Application → Domain; Infrastructure → Application. The renderer only displays and imports from `src/shared` only contracts and view models.

Naming follows world-builder:

- Use cases live in `application/<aggregate>/commands/<UseCase>` and `application/<aggregate>/queries/<UseCase>`.
- Types are named `XCommand` / `XCommandHandler`, `XQuery` / `XQueryHandler` and `XResponse`.
- A command (or query) and its handler may share one file `<UseCase>.ts`.
- Folders are lower case (`commands/`, `queries/`, `abstractions/`, `behaviors/`), types PascalCase.

## Consequences

- A use case lives in one place. IPC and MCP call the same handler (see [ADR-002](002-mediator-with-behaviors.md)).
- The layer rules are enforced by a test (`test/architecture.test.ts`, comes with CA 4), with an exception list for old code that may only shrink.
- Each use case needs more ceremony (command, handler, response). We accept that for clear boundaries.
- This is the target state. Existing code moves step by step (CA 4–8). Once the mediator and the layer folders exist (CA 4/5), new use cases are built only there. Until then the current ways stay valid. The migrations move unchanged to `infrastructure/persistence/migrations/`.
- Everything stays TypeScript (see [ADR-004](004-no-rust-for-now.md)).
