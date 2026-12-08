# ADR-002: One mediator with behaviors for IPC and MCP

- **Status:** Accepted
- **Date:** 2026-12-08

## Context

Ibis Tutor has two entry points into the same use cases: IPC channels for the UI and MCP tools for Claude. Each entry point does the cross-cutting work itself:

- IPC checks input with `text(x, n)` and similar helpers, MCP with zod schemas.
- Parent actions call `parentsOnly()` by hand.
- Each handler organises locks (`planLock`, `…Now` twins of functions), saving and events itself.

A new entry point or tool can forget a check, the parent password or an event without anyone noticing.

## Decision

We introduce a mediator. It is the only way IPC channels and MCP tools start a use case: they build a command or a query and send it to the mediator, nothing else.

The mediator sends every request through a fixed chain of behaviors, then to the handler:

1. **RequestLogging**: logs request, duration and errors, and turns errors into messages for the child (today `KidError` → `forKid`).
2. **DataFolder**: makes sure the data folder is ready (it exists, and no move is running; today `handle()` in `index.ts`). Migrations still run at app start.
3. **Validation**: checks the input with the zod schema attached to the command.
4. **Authorization**: checks the permissions on the command (for example "parents only") against the actor from `ICurrentActor` (child, Ibis, app, parent). Replaces calling `parentsOnly()` by hand.
5. **UnitOfWork**: one lock per child, saves atomically and then writes the domain events (see [ADR-003](003-domain-events.md)).

## Consequences

- Validation, parent permissions, locks and saving live in one place and are tested once. A new MCP tool or IPC channel inherits all of it.
- The lock convention with `planLock` and `…Now` twins goes away.
- Handlers can be tested with in-memory repositories, without Electron and without files.
- Reading the code has one more indirection: the way from the IPC channel to the code goes through the command type.
- Once the mediator exists (CA 4/5), new use cases go through it only. Until then the old ways stay valid.
