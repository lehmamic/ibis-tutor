# ADR-001: Split the main process into four layers with inward dependencies

## Status

Accepted

## Context

The main process was cut flat into modules, copied from the DM tool. `src/main/index.ts` was both the composition root and the home of about 60 IPC handlers (over 600 lines, changed in 16 of the last 40 commits, no tests). A use case was spread over the IPC handler, the domain module and a second variant in the MCP tool, and `src/shared/types.ts` mixed domain types, DTOs and view models.

Agents write much of the code. They keep to boundaries that are visible in the folder tree and checked by tests, not to conventions people remember. Keeping the flat structure was weighed and rejected: there the boundaries stay a convention. PR #23 records the architecture vision.

## Decision

We will split `src/main` into the layers `domain`, `application`, `infrastructure` and `presentation`, one folder each, with dependencies pointing inward only. Use cases are commands and queries in `application/<aggregate>/commands|queries/`.

## Consequences

- A use case lives in one place, and IPC and MCP call the same handler (see [ADR-002](002-mediator-with-behaviors.md)).
- `test/architecture.test.ts` enforces the layer rules. Its exception list for old code may only shrink. The rules and the naming of use cases (which follows the world-builder project) are in [docs/architecture.md](../architecture.md).
- Each use case needs more ceremony (command, handler, response). We accept that for clear boundaries.
- The domain has no IO, so its rules are tested without Electron and without files.
- Everything stays TypeScript (see [ADR-004](004-no-rust-for-now.md)).
